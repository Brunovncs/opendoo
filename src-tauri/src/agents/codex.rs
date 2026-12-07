//! O Codex pelo `codex exec --json`, sempre com o sandbox só de leitura.

use super::*;

// ---------- Codex ----------

/// Um texto TOML (o valor dos `-c` do Codex). As regras de escape do JSON valem no TOML.
fn toml_str(text: &str) -> String {
    serde_json::to_string(text).unwrap_or_default()
}

fn toml_list<'a>(items: impl IntoIterator<Item = &'a str>) -> String {
    format!("[{}]", items.into_iter().map(toml_str).collect::<Vec<_>>().join(", "))
}

/// Os MCPs do OpenDoo como `-c mcp_servers.<id>.*` do Codex.
///
/// O Codex roda com `approval_policy="never"`, então o que estiver ligado roda sem perguntar. Na primeira passada
/// (sem `elevated`) só ficam ligadas as ferramentas de leitura: nos embutidos o servidor nem lista as outras
/// (`--read-only`) e o `enabled_tools` repete a lista; nos de pacote valem as de leitura que o OpenDoo mandou em
/// `grant` (`mcp__<id>__<ferramenta>`), e sem nenhuma o MCP fica de fora. Depois que a pessoa confirma
/// (`elevated`), as ferramentas dos MCPs ficam todas ligadas e aprovadas: a confirmação já foi a do OpenDoo. Os MCPs
/// rodam fora do sandbox do Codex (ele os abre como filhos diretos), então o sandbox dos comandos continua só de
/// leitura e não depende disto.
fn codex_mcp_overrides(servers: &[McpLaunch], grant: &[String], elevated: bool) -> Vec<String> {
    let mut out = vec![];
    for s in servers {
        let key = format!("mcp_servers.{}", s.id);
        let mut args = s.args.clone();
        let mut enabled: Vec<String> =
            grant.iter().filter_map(|g| g.strip_prefix(&format!("mcp__{}__", s.id))).filter(|t| valid_tool_rule(t)).map(str::to_owned).collect();
        if let Some(group) = s.builtin {
            enabled.extend(crate::opendoo_mcp::read_only_tools(group).into_iter().map(str::to_owned));
            if !elevated && !args.iter().any(|a| a == "--read-only") {
                args.push("--read-only".into());
            }
        }
        enabled.sort();
        enabled.dedup();
        // Fica de fora de vez: um `enabled=false` sozinho, sem `command`, faz o Codex recusar o config inteiro
        // ("invalid transport").
        if !elevated && enabled.is_empty() {
            continue;
        }
        out.push(format!("{key}.command={}", toml_str(&s.command)));
        out.push(format!("{key}.args={}", toml_list(args.iter().map(String::as_str))));
        if !s.env.is_empty() {
            let env: Vec<String> = s.env.iter().map(|(k, v)| format!("{k} = {}", toml_str(v))).collect();
            out.push(format!("{key}.env={{ {} }}", env.join(", ")));
        }
        if !elevated {
            out.push(format!("{key}.enabled_tools={}", toml_list(enabled.iter().map(String::as_str))));
        }
        out.push(format!("{key}.default_tools_approval_mode=\"approve\""));
        // O npx baixa o pacote no primeiro uso, e a busca de arquivos repetidos leva até um minuto.
        out.push(format!("{key}.startup_timeout_sec=120"));
        out.push(format!("{key}.tool_timeout_sec=600"));
    }
    out
}

/// O `codex exec` desta execução.
fn codex_command(agent: &Located, req: &RunRequest, workspace: &Path, servers: &[McpLaunch]) -> Result<Command, String> {
    let mut cmd = agent.command();
    cmd.arg("exec");
    if req.session.is_some() {
        cmd.arg("resume");
    }
    cmd.args(["--json", "--skip-git-repo-check"]);
    cmd.args(codex_policy());
    for over in codex_mcp_overrides(servers, &req.grant, req.elevated) {
        cmd.arg("-c").arg(over);
    }
    // Também passa por cima de um modelo do config.toml da pessoa que a conta não aceita.
    if let Some(model) = req.model() {
        cmd.arg("-c").arg(format!("model=\"{model}\""));
    }
    if let Some(session) = &req.session {
        if !valid_session(session) {
            return Err(tr!("Invalid session.", "Sessão inválida.", "Sesión no válida.").into());
        }
        cmd.arg(session);
    }
    cmd.arg("-");
    cmd.current_dir(workspace).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    Ok(cmd)
}

/// Sempre só leitura, mesmo depois da confirmação: o que a pessoa aprovou são as ferramentas dos MCPs (ligadas por
/// `codex_mcp_overrides`), não comandos livres com escrita no computador. E nunca pede para sair do sandbox: com
/// `approvals_reviewer = "auto_review"` no config.toml da pessoa, um comando barrado pelo modo só leitura era aprovado
/// por outra IA e rodava com escrita, sem passar pela confirmação do OpenDoo.
fn codex_policy() -> [&'static str; 4] {
    ["-c", "sandbox_mode=read-only", "-c", "approval_policy=\"never\""]
}

pub(super) async fn run_codex(
    agent: &Located,
    req: &RunRequest,
    workspace: &Path,
    servers: &[McpLaunch],
    ctl: &RunCtl,
    emit: &impl Fn(AgentEvent),
) -> Result<RunOutcome, RunError> {
    let mut cmd = codex_command(agent, req, workspace, servers)?;
    let stream = CodexStream::new(RunOutcome { session: req.session.clone(), ..Default::default() });
    run_lines(&mut cmd, "Codex", &req.prompt, stream, ctl, emit).await
}

/// O que o `codex exec --json` já disse nesta execução.
pub(super) struct CodexStream {
    outcome: RunOutcome,
    /// Já veio texto: o próximo pedaço começa num parágrafo novo.
    wrote: bool,
    failures: FailedSteps,
}

impl LineStream for CodexStream {
    fn looping(&mut self) -> Option<String> {
        self.failures.take()
    }

    fn into_outcome(self) -> (RunOutcome, bool) {
        (self.outcome, self.wrote)
    }

    fn handle(&mut self, v: &Value, emit: &impl Fn(AgentEvent)) {
        let item = &v["item"];
        match v["type"].as_str().unwrap_or_default() {
            "thread.started" => {
                if let Some(id) = v["thread_id"].as_str() {
                    self.outcome.session = Some(id.to_owned());
                    emit(AgentEvent::Session { id: id.to_owned() });
                }
            }
            "item.started" => {
                if let Some((title, kind)) = codex_tool(item) {
                    emit(AgentEvent::tool_started(item["id"].as_str().unwrap_or_default().to_owned(), title, kind));
                }
            }
            "item.completed" => self.completed(item, emit),
            "turn.completed" => {
                self.outcome.input_tokens = v.pointer("/usage/input_tokens").and_then(Value::as_u64);
                self.outcome.output_tokens = v.pointer("/usage/output_tokens").and_then(Value::as_u64);
            }
            "turn.failed" => self.outcome.set_error(codex_error(v.pointer("/error/message").and_then(Value::as_str).unwrap_or_default())),
            "error" => self.outcome.set_error(codex_error(v["message"].as_str().unwrap_or_default())),
            _ => {}
        }
    }
}

impl CodexStream {
    pub(super) fn new(outcome: RunOutcome) -> Self {
        Self { outcome, wrote: false, failures: FailedSteps::default() }
    }

    fn completed(&mut self, item: &Value, emit: &impl Fn(AgentEvent)) {
        match item["type"].as_str().unwrap_or_default() {
            "agent_message" => {
                let text = item["text"].as_str().unwrap_or_default();
                emit(AgentEvent::Text { text: if self.wrote { format!("\n\n{text}") } else { text.to_owned() } });
                self.wrote = true;
            }
            "reasoning" => emit(AgentEvent::Thought { text: format!("{}\n", item["text"].as_str().unwrap_or_default()) }),
            "error" => emit(AgentEvent::Notice { text: item["message"].as_str().unwrap_or_default().to_owned() }),
            _ => {
                if let Some((title, kind)) = codex_tool(item) {
                    let id = item["id"].as_str().unwrap_or_default().to_owned();
                    let failed = item["status"] == "failed" || item["exit_code"].as_i64().is_some_and(|c| c != 0);
                    if failed {
                        // O que define a chamada, sem o id nem a saída (que mudam a cada vez).
                        let input = json!([item["command"], item["changes"], item["server"], item["tool"], item["arguments"], item["query"]]);
                        self.failures.note(item["type"].as_str().unwrap_or_default(), &input, &title);
                    }
                    emit(if failed {
                        AgentEvent::tool_failed(id, title, kind, clip(item["aggregated_output"].as_str().unwrap_or_default(), 300))
                    } else if item["type"] == "mcp_tool_call" {
                        let name = format!("mcp__{}__{}", item["server"].as_str().unwrap_or_default(), item["tool"].as_str().unwrap_or_default());
                        AgentEvent::tool_done(id, title, kind, Some(name), mcp_output(codex_output(item)))
                    } else {
                        AgentEvent::tool_done(id, title, kind, None, None)
                    });
                }
            }
        }
    }
}

/// O Codex às vezes manda o erro da API como JSON dentro do texto.
fn codex_error(message: &str) -> Failure {
    let inner = serde_json::from_str::<Value>(message).ok().and_then(|v| v.pointer("/error/message").and_then(Value::as_str).map(str::to_owned));
    let text = inner.unwrap_or_else(|| message.to_owned());
    if text.contains("not supported when using Codex with a ChatGPT account") {
        let message = tr!(
            format!("{text} Switch the model in Codex (the config.toml file or the /model command) to one your ChatGPT plan includes."),
            format!("{text} Troque o modelo no Codex (arquivo config.toml ou o comando /model) por um que o seu plano do ChatGPT inclua."),
            format!("{text} Cambia el modelo en Codex (el archivo config.toml o el comando /model) por uno que incluya tu plan de ChatGPT.")
        );
        return Failure::new(message, FailCause::NoModel);
    }
    Failure::new(clip(&text, 400), text_cause(&text).unwrap_or(FailCause::Unknown))
}

fn codex_tool(item: &Value) -> Option<(String, ToolKind)> {
    let field = |k: &str| item[k].as_str().unwrap_or_default();
    match field("type") {
        "command_execution" => Some((clip(field("command"), 140), ToolKind::Execute)),
        "file_change" => {
            let paths: Vec<&str> = item["changes"].as_array().map(|c| c.iter().filter_map(|x| x["path"].as_str()).collect()).unwrap_or_default();
            Some((clip(&format!("{} {}", editing_word(), paths.join(", ")), 140), ToolKind::Edit))
        }
        "mcp_tool_call" => Some((format!("{} · {}", field("server"), field("tool").replace('_', " ")), ToolKind::Other)),
        "web_search" => Some((clip(&format!("{} {}", searching_web_word(), field("query")), 140), ToolKind::Search)),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agents::tests::{finished, servers};

    /// O sandbox dos comandos é só de leitura nas duas voltas; a confirmação só liga as ferramentas dos MCPs.
    #[test]
    fn codex_sandbox_is_always_read_only() {
        assert!(codex_policy().contains(&"sandbox_mode=read-only"));
        assert!(!codex_policy().iter().any(|a| a.contains("danger-full-access") || a.contains("workspace-write")));
        for elevated in [false, true] {
            let request = RunRequest {
                run_id: "x".into(),
                agent: AgentId::Codex,
                prompt: String::new(),
                session: None,
                mcps: vec![],
                grant: vec![],
                elevated,
                model: None,
            };
            let cmd =
                codex_command(&Located { id: AgentId::Codex, exe: "codex".into(), managed: false, path: None }, &request, Path::new("."), &servers()).unwrap();
            let args: Vec<String> = cmd.as_std().get_args().map(|a| a.to_string_lossy().into_owned()).collect();
            assert!(args.iter().any(|a| a == "sandbox_mode=read-only"), "{args:?}");
            assert!(!args.iter().any(|a| a.contains("danger-full-access")), "{args:?}");
            assert_eq!(args.iter().any(|a| a.contains("enabled_tools")), !elevated, "{args:?}");
        }
    }

    #[test]
    fn codex_gets_only_read_tools_before_confirmation() {
        let grant = vec!["mcp__agenticdisk__pc_plan".to_owned(), "mcp__agenticdisk__pc_overview".into(), "Read".into()];
        let first = codex_mcp_overrides(&servers(), &grant, false);
        let has = |list: &[String], line: &str| list.iter().any(|l| l == line);
        assert!(has(&first, r#"mcp_servers.arquivos.command="C:\\Program Files\\OpenDoo\\opendoo.exe""#), "{first:#?}");
        assert!(has(&first, r#"mcp_servers.arquivos.args=["--mcp", "files", "--read-only"]"#), "{first:#?}");
        assert!(
            has(&first, r#"mcp_servers.arquivos.enabled_tools=["files_backup_plan", "files_duplicates", "files_find", "files_organize", "files_scan"]"#),
            "{first:#?}"
        );
        assert!(has(&first, r#"mcp_servers.agenticdisk.enabled_tools=["pc_overview", "pc_plan"]"#), "{first:#?}");
        assert!(has(&first, r#"mcp_servers.agenticdisk.env={ AGENTICDISK_HOME = "C:\\Users\\Ana\\data" }"#), "{first:#?}");
        // Um MCP de pacote sem nenhuma ferramenta de leitura conhecida fica de fora.
        assert!(!first.iter().any(|l| l.starts_with("mcp_servers.busca.")), "{first:#?}");

        let elevated = codex_mcp_overrides(&servers(), &grant, true);
        assert!(has(&elevated, r#"mcp_servers.arquivos.args=["--mcp", "files"]"#), "{elevated:#?}");
        assert!(!elevated.iter().any(|l| l.contains("enabled_tools")), "{elevated:#?}");
        assert!(has(&elevated, r#"mcp_servers.busca.command="npx""#), "{elevated:#?}");
        assert!(has(&elevated, r#"mcp_servers.agenticdisk.args=["--npx", "-y", "agenticdisk"]"#), "{elevated:#?}");
        assert!(has(&elevated, r#"mcp_servers.busca.default_tools_approval_mode="approve""#));
    }

    #[test]
    fn codex_errors() {
        let raw = r#"{"type":"error","status":400,"error":{"message":"The 'x' model is not supported when using Codex with a ChatGPT account."}}"#;
        let failure = codex_error(raw);
        assert!(failure.message.starts_with("The 'x' model") && failure.message.contains("Switch the model"));
        assert_eq!(failure.cause, FailCause::NoModel);
        assert_eq!(codex_error("You've hit your usage limit. Upgrade to Pro").cause, FailCause::UsageLimit { resets_at: None });
        assert_eq!(codex_error("stream disconnected before completion").cause, FailCause::Network);
    }

    #[test]
    fn mcp_results_reach_the_screen() {
        let events = std::sync::Mutex::new(Vec::new());
        let emit = |e: AgentEvent| events.lock().unwrap().push(e);
        let mut codex = CodexStream::new(RunOutcome::default());
        codex.handle(
            &json!({ "type": "item.completed", "item": { "id": "3", "type": "mcp_tool_call", "server": "agenticdisk", "tool": "pc_plan", "status": "completed",
                "result": { "content": [{ "type": "text", "text": "{\"plan\":\"space-2\"}" }] } } }),
            &emit,
        );
        let done = finished(&events);
        assert_eq!(done[0]["name"], "mcp__agenticdisk__pc_plan");
        assert_eq!(done[0]["output"], "{\"plan\":\"space-2\"}");
    }
}
