//! O Claude Code no modo `-p --output-format stream-json`.

use super::*;

// ---------- Claude Code ----------

pub(super) async fn run_claude(
    agent: &Located,
    req: &RunRequest,
    workspace: &Path,
    servers: &[McpLaunch],
    ctl: &RunCtl,
    emit: &impl Fn(AgentEvent),
) -> Result<RunOutcome, RunError> {
    // `_config` é apagado quando a execução acaba de qualquer jeito (erro, cancelamento, prazo): tem as variáveis dos MCPs.
    let (mut cmd, _config) = claude_command(agent, req, workspace, servers).await?;
    let stream = ClaudeStream::new(RunOutcome { session: req.session.clone(), ..Default::default() });
    run_lines(&mut cmd, "Claude Code", &req.prompt, stream, ctl, emit).await
}

/// O `claude -p` desta execução e, com MCPs, o arquivo de configuração deles (apagado quando sai de escopo).
async fn claude_command(agent: &Located, req: &RunRequest, workspace: &Path, servers: &[McpLaunch]) -> Result<(Command, Option<TempFile>), String> {
    let mut cmd = agent.command();
    cmd.args(["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--permission-mode", "default"]);
    if let Some(session) = &req.session {
        if !valid_session(session) {
            return Err(tr!("Invalid session.", "Sessão inválida.", "Sesión no válida.").into());
        }
        cmd.args(["--resume", session]);
    }
    if let Some(model) = req.model() {
        cmd.args(["--model", model]);
    }
    let config = if servers.is_empty() {
        None
    } else {
        let config: serde_json::Map<String, Value> = servers
            .iter()
            .map(|s| (s.id.clone(), json!({ "command": s.command, "args": s.args, "env": s.env.iter().cloned().collect::<HashMap<_, _>>() })))
            .collect();
        let file = TempFile(workspace.join(format!("mcp-{}.json", sanitize(&req.run_id))));
        tokio::fs::write(&file.0, json!({ "mcpServers": config }).to_string()).await.map_err(|e| e.to_string())?;
        cmd.arg("--mcp-config").arg(&file.0);
        Some(file)
    };
    let grant: Vec<&String> = req.grant.iter().filter(|t| valid_tool_rule(t)).collect();
    if !grant.is_empty() {
        cmd.arg("--allowedTools");
        cmd.args(grant);
    }
    cmd.current_dir(workspace).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    Ok((cmd, config))
}

/// O que o stream-json do Claude Code já disse nesta execução.
pub(super) struct ClaudeStream {
    outcome: RunOutcome,
    announced: bool,
    tools: HashMap<String, PendingTool>,
    failures: FailedSteps,
    /// Quando o limite do plano que recusou a execução zera (ms desde 1970), do `rate_limit_event` "rejected".
    limited_until: Option<i64>,
}

impl ClaudeStream {
    pub(super) fn new(outcome: RunOutcome) -> Self {
        Self { outcome, announced: false, tools: HashMap::new(), failures: FailedSteps::default(), limited_until: None }
    }
}

impl LineStream for ClaudeStream {
    fn handle(&mut self, v: &Value, emit: &impl Fn(AgentEvent)) {
        if !self.announced
            && let Some(id) = v["session_id"].as_str()
        {
            self.announced = true;
            self.outcome.session = Some(id.to_owned());
            emit(AgentEvent::Session { id: id.to_owned() });
        }
        // Mensagens de subagentes ficam de fora: a conversa mostra só o agente principal.
        if !v["parent_tool_use_id"].is_null() {
            return;
        }
        match v["type"].as_str().unwrap_or_default() {
            "stream_event" => {
                let delta = &v["event"]["delta"];
                match delta["type"].as_str() {
                    Some("text_delta") => emit(AgentEvent::Text { text: delta["text"].as_str().unwrap_or_default().to_owned() }),
                    Some("thinking_delta") => emit(AgentEvent::Thought { text: delta["thinking"].as_str().unwrap_or_default().to_owned() }),
                    _ => {}
                }
            }
            "assistant" => {
                match v["message"]["error"].as_str().or_else(|| v["error"].as_str()) {
                    Some("authentication_failed") => self.outcome.sign_in_again = true,
                    Some(error) => self.outcome.set_error(claude_error(error, self.limited_until)),
                    None => {}
                }
                for block in v["message"]["content"].as_array().into_iter().flatten() {
                    if block["type"] == "tool_use" {
                        let id = block["id"].as_str().unwrap_or_default().to_owned();
                        let name = block["name"].as_str().unwrap_or_default();
                        let (title, kind) = claude_tool(name, &block["input"]);
                        self.tools.insert(id.clone(), PendingTool { title: title.clone(), kind, name: name.to_owned(), input: block["input"].clone() });
                        emit(AgentEvent::tool_started(id, title, kind));
                    }
                }
            }
            "user" => {
                for block in v["message"]["content"].as_array().into_iter().flatten() {
                    if block["type"] != "tool_result" {
                        continue;
                    }
                    let id = block["tool_use_id"].as_str().unwrap_or_default().to_owned();
                    let failed = block["is_error"].as_bool().unwrap_or(false);
                    let PendingTool { title, kind, name, input } = self.tools.remove(&id).unwrap_or_else(|| PendingTool {
                        title: tool_word().into(),
                        kind: ToolKind::Other,
                        name: String::new(),
                        input: Value::Null,
                    });
                    if failed {
                        self.failures.note(&name, &input, &title);
                    }
                    emit(if failed {
                        AgentEvent::tool_failed(id, title, kind, clip(&text_of(&block["content"]), 300))
                    } else if name.starts_with("mcp__") {
                        AgentEvent::tool_done(id, title, kind, Some(name), mcp_output(text_of(&block["content"])))
                    } else {
                        AgentEvent::tool_done(id, title, kind, None, None)
                    });
                }
            }
            "system" if v["subtype"] == "permission_denied" => emit(AgentEvent::Denied {
                tool: v["tool_name"].as_str().unwrap_or_default().to_owned(),
                detail: v["message"].as_str().unwrap_or_default().to_owned(),
            }),
            "rate_limit_event" => {
                let info = &v["rate_limit_info"];
                if info["status"] == "rejected" {
                    self.limited_until = reset_ms(&info["resetsAt"]);
                }
                // Versões antigas mandam uma janela só, com o tipo em `rateLimitType`.
                let single = info["rateLimitType"].as_str().map(|kind| json!({ kind: info }));
                let windows = single.as_ref().unwrap_or(&info["unifiedWindows"]);
                let (five, seven) = (&windows["five_hour"], &windows["seven_day"]);
                if five.is_object() || seven.is_object() {
                    emit(AgentEvent::Limits {
                        five_hour: five["utilization"].as_f64(),
                        seven_day: seven["utilization"].as_f64(),
                        five_hour_resets_at: reset_ms(&five["resetsAt"]),
                        seven_day_resets_at: reset_ms(&seven["resetsAt"]),
                    });
                }
            }
            "result" => self.result(v),
            _ => {}
        }
    }

    fn looping(&mut self) -> Option<String> {
        self.failures.take()
    }

    fn into_outcome(self) -> (RunOutcome, bool) {
        let answered = !self.outcome.text.is_empty();
        (self.outcome, answered)
    }
}

impl ClaudeStream {
    fn result(&mut self, v: &Value) {
        let outcome = &mut self.outcome;
        outcome.text = v["result"].as_str().unwrap_or_default().to_owned();
        outcome.cost_usd = v["total_cost_usd"].as_f64();
        outcome.input_tokens = v.pointer("/usage/input_tokens").and_then(Value::as_u64).map(|n| {
            n + v.pointer("/usage/cache_read_input_tokens").and_then(Value::as_u64).unwrap_or(0)
                + v.pointer("/usage/cache_creation_input_tokens").and_then(Value::as_u64).unwrap_or(0)
        });
        outcome.output_tokens = v.pointer("/usage/output_tokens").and_then(Value::as_u64);
        if v["is_error"].as_bool().unwrap_or(false) && outcome.error.is_none() && !outcome.sign_in_again {
            let errors = v["errors"].as_array().map(|e| e.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(" ")).unwrap_or_default();
            let message = if errors.is_empty() { clip(&outcome.text, 400) } else { clip(&errors, 400) };
            let cause = match text_cause(&message) {
                Some(FailCause::UsageLimit { .. }) => FailCause::UsageLimit { resets_at: self.limited_until },
                Some(cause) => cause,
                None => FailCause::Unknown,
            };
            outcome.set_error(Failure::new(message, cause));
        } else if outcome.error.is_none()
            && let Some(cause) = stop_cause(v["stop_reason"].as_str())
        {
            outcome.cause = Some(cause);
        }
    }
}

/// Por que a resposta parou no meio, pelo `stop_reason` do fim. `None`: terminou normalmente.
fn stop_cause(reason: Option<&str>) -> Option<FailCause> {
    match reason? {
        "max_tokens" | "model_context_window_exceeded" => Some(FailCause::CutOff),
        "refusal" => Some(FailCause::Moderation),
        _ => None,
    }
}

/// O instante de um `resetsAt` do Claude Code em ms desde 1970: chega em segundos (ou já em ms, nas versões novas).
fn reset_ms(v: &Value) -> Option<i64> {
    let n = v.as_f64().filter(|n| n.is_finite() && *n > 0.0)?;
    Some(if n > 100_000_000_000.0 { n as i64 } else { (n * 1000.0) as i64 })
}

fn claude_error(code: &str, limited_until: Option<i64>) -> Failure {
    let cause = match code {
        "rate_limit" => FailCause::UsageLimit { resets_at: limited_until },
        "billing_error" => FailCause::Credits,
        "server_error" => FailCause::Down,
        "max_output_tokens" => FailCause::CutOff,
        _ => FailCause::Unknown,
    };
    let message = match code {
        "rate_limit" => tr!(
            "You've reached your Claude plan's usage limit for now. Try again later.",
            "Você chegou ao limite de uso do seu plano Claude por agora. Tente de novo mais tarde.",
            "Llegaste al límite de uso de tu plan de Claude por ahora. Inténtalo de nuevo más tarde."
        )
        .into(),
        "billing_error" => tr!(
            "Your Claude account's plan doesn't cover this usage.",
            "O plano da sua conta Claude não cobre este uso.",
            "El plan de tu cuenta de Claude no cubre este uso."
        )
        .into(),
        other => tr!(
            format!("Claude Code responded with an error ({other})."),
            format!("O Claude Code respondeu com erro ({other})."),
            format!("Claude Code respondió con un error ({other}).")
        ),
    };
    Failure::new(message, cause)
}

/// O título e o tipo de uma ferramenta do Claude Code, no formato do ACP.
fn claude_tool(name: &str, input: &Value) -> (String, ToolKind) {
    let field = |k: &str| input[k].as_str().map(str::to_owned);
    let kind = match name {
        "Bash" | "PowerShell" => ToolKind::Execute,
        "Write" | "Edit" | "MultiEdit" | "NotebookEdit" => ToolKind::Edit,
        "Read" | "LS" => ToolKind::Read,
        "Glob" | "Grep" | "WebSearch" | "ToolSearch" => ToolKind::Search,
        "WebFetch" => ToolKind::Fetch,
        _ => ToolKind::Other,
    };
    let title = match name {
        "Bash" | "PowerShell" => field("description").or_else(|| field("command")),
        "Write" | "Edit" | "MultiEdit" | "Read" => {
            field("file_path").map(|p| format!("{} {}", if kind == ToolKind::Read { reading_word() } else { editing_word() }, p))
        }
        "Glob" | "Grep" => field("pattern").map(|p| tr!(format!("Searching for {p}"), format!("Procurando {p}"), format!("Buscando {p}"))),
        "WebSearch" => field("query").map(|q| format!("{} {q}", searching_web_word())),
        "WebFetch" => field("url").map(|u| tr!(format!("Opening {u}"), format!("Abrindo {u}"), format!("Abriendo {u}"))),
        _ => None,
    };
    let fallback = match name.strip_prefix("mcp__") {
        Some(rest) => rest.split("__").last().unwrap_or(rest).replace('_', " "),
        None => name.to_owned(),
    };
    (clip(&title.unwrap_or(fallback), 140), kind)
}

/// Regras do `--allowedTools`: `Write`, `PowerShell` ou `mcp__servidor__ferramenta`. Nada de espaços ou aspas, e
/// começando com letra ou número (`--algo` viraria uma opção do CLI).
pub(super) fn valid_tool_rule(rule: &str) -> bool {
    rule.len() <= 120 && rule.starts_with(|c: char| c.is_ascii_alphanumeric()) && rule.chars().all(|c| c.is_ascii_alphanumeric() || "_-".contains(c))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agents::tests::finished;

    /// O login recusado chega tipado: o Claude Code manda `authentication_failed`, o ACP responde -32000.
    #[test]
    fn sign_in_again_is_typed() {
        let mut claude = ClaudeStream::new(RunOutcome::default());
        claude.handle(&json!({ "type": "assistant", "error": "authentication_failed", "message": { "content": [] } }), &|_| {});
        assert!(claude.outcome.sign_in_again && claude.outcome.error.is_none());
        let mut outcome = RunOutcome::default();
        outcome.fail(RunError::Failed(Failure::new("x", FailCause::Unknown)));
        outcome.fail(RunError::SignInAgain);
        assert_eq!((outcome.error.as_deref(), outcome.sign_in_again), (Some("x"), true));
    }

    #[test]
    fn tool_rules() {
        assert!(valid_tool_rule("Write"));
        assert!(valid_tool_rule("mcp__agenticdisk__pc_plan"));
        assert!(!valid_tool_rule("Bash(rm -rf *)"));
        assert!(!valid_tool_rule(""));
    }

    #[test]
    fn titles() {
        let (title, kind) = claude_tool("PowerShell", &json!({ "command": "Get-Date", "description": "Mostra a data" }));
        assert_eq!((title.as_str(), kind), ("Mostra a data", ToolKind::Execute));
        let (title, _) = claude_tool("mcp__agenticdisk__pc_plan", &json!({}));
        assert_eq!(title, "pc plan");
    }

    #[test]
    fn mcp_results_reach_the_screen() {
        let events = std::sync::Mutex::new(Vec::new());
        let emit = |e: AgentEvent| events.lock().unwrap().push(e);
        let mut claude = ClaudeStream::new(RunOutcome::default());
        for line in [
            json!({ "type": "assistant", "message": { "content": [
                { "type": "tool_use", "id": "1", "name": "mcp__agenticdisk__pc_plan", "input": { "goal": "space" } },
                { "type": "tool_use", "id": "2", "name": "Read", "input": { "file_path": "C:\\a.txt" } }
            ] } }),
            json!({ "type": "user", "message": { "content": [
                { "type": "tool_result", "tool_use_id": "1", "content": [{ "type": "text", "text": "{\"plan\":\"space-1\"}" }] },
                { "type": "tool_result", "tool_use_id": "2", "content": "segredo do arquivo" }
            ] } }),
        ] {
            claude.handle(&line, &emit);
        }
        let done = finished(&events);
        assert_eq!(done[0]["name"], "mcp__agenticdisk__pc_plan");
        assert_eq!(done[0]["output"], "{\"plan\":\"space-1\"}");
        // O que não é MCP (um arquivo lido) nunca sai com o conteúdo.
        assert!(done[1].get("output").is_none() && done[1].get("name").is_none());
    }

    /// O limite do plano chega com a hora em que zera; a recusa por limite leva essa hora na causa.
    #[test]
    fn limits_carry_the_reset() {
        let events = std::sync::Mutex::new(Vec::new());
        let emit = |e: AgentEvent| events.lock().unwrap().push(serde_json::to_value(e).unwrap());
        let mut claude = ClaudeStream::new(RunOutcome::default());
        claude.handle(
            &json!({ "type": "rate_limit_event", "rate_limit_info": { "unifiedWindows": {
                "five_hour": { "utilization": 0.5, "resetsAt": 1_800_000_000 },
                "seven_day": { "utilization": 0.2 }
            } } }),
            &emit,
        );
        claude.handle(
            &json!({ "type": "rate_limit_event", "rate_limit_info": { "status": "rejected", "rateLimitType": "five_hour", "resetsAt": 1_800_000_000 } }),
            &emit,
        );
        claude.handle(&json!({ "type": "assistant", "error": "rate_limit", "message": { "content": [] } }), &emit);
        let events = events.into_inner().unwrap();
        assert_eq!(events[0]["fiveHourResetsAt"], 1_800_000_000_000_i64);
        assert!(events[0].get("sevenDayResetsAt").is_none());
        assert_eq!(claude.outcome.cause, Some(FailCause::UsageLimit { resets_at: Some(1_800_000_000_000) }));
    }

    #[test]
    fn cut_off_answers_say_so() {
        let mut claude = ClaudeStream::new(RunOutcome::default());
        claude.handle(&json!({ "type": "result", "result": "metade", "stop_reason": "max_tokens" }), &|_| {});
        assert_eq!((claude.outcome.error.as_deref(), claude.outcome.cause.clone()), (None, Some(FailCause::CutOff)));
    }

    /// A mesma ferramenta, com a mesma entrada (em outra ordem), falhando 4 vezes: a IA está em laço.
    #[test]
    fn repeated_failures_are_a_loop() {
        let mut claude = ClaudeStream::new(RunOutcome::default());
        let mut looped = Vec::new();
        for (i, input) in
            [json!({ "a": 1, "b": 2 }), json!({ "b": 2, "a": 1 }), json!({ "a": 1, "b": 2 }), json!({ "a": 1, "b": 3 }), json!({ "a": 1, "b": 2 })]
                .into_iter()
                .enumerate()
        {
            let id = i.to_string();
            claude
                .handle(&json!({ "type": "assistant", "message": { "content": [{ "type": "tool_use", "id": id, "name": "Grep", "input": input }] } }), &|_| {});
            claude.handle(
                &json!({ "type": "user", "message": { "content": [{ "type": "tool_result", "tool_use_id": id, "is_error": true, "content": "x" }] } }),
                &|_| {},
            );
            looped.push(claude.looping());
        }
        assert_eq!(looped[..4], [None, None, None, None]);
        assert!(looped[4].is_some());
    }
}
