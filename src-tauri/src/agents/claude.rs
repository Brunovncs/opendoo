use super::*;

pub(super) async fn run_claude(
    agent: &Located,
    req: &RunRequest,
    workspace: &Path,
    servers: &[McpLaunch],
    ctl: &RunCtl,
    emit: &impl Fn(AgentEvent),
) -> Result<RunOutcome, RunError> {
    // `_config` tem as variáveis dos MCPs: é apagado quando a execução acaba.
    let (mut cmd, _config) = claude_command(agent, req, workspace, servers).await?;
    let stream = ClaudeStream::new(RunOutcome { session: req.session.clone(), ..Default::default() });
    run_lines(&mut cmd, "Claude Code", &req.prompt, stream, ctl, emit).await
}

async fn claude_command(agent: &Located, req: &RunRequest, workspace: &Path, servers: &[McpLaunch]) -> Result<(Command, Option<TempFile>), String> {
    let mut cmd = agent.command();
    cmd.args(["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--permission-mode", "default"]);
    if let Some(session) = &req.session {
        if !valid_session(session) {
            return Err(tr!("Invalid session.", "Sessão inválida.", "Sesión no válida.", "Session invalide.", "无效的会话。", "無効なセッションです。").into());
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

pub(super) struct ClaudeStream {
    outcome: RunOutcome,
    announced: bool,
    tools: HashMap<String, PendingTool>,
    failures: FailedSteps,
    limited_until: Option<i64>,
}

impl ClaudeStream {
    pub(super) fn new(outcome: RunOutcome) -> Self {
        Self { outcome, announced: false, tools: HashMap::new(), failures: FailedSteps::default(), limited_until: None }
    }
}

impl ClaudeStream {
    /// Pelo id da chamada; sem ele, só se uma única chamada aberta usa essa ferramenta. Na dúvida, nenhum.
    fn denied_target(&self, tool: &str, id: Option<&str>) -> Option<String> {
        let pending = match id.and_then(|id| self.tools.get(id)) {
            Some(found) => found,
            None => {
                let mut same = self.tools.values().filter(|t| t.name == tool);
                let only = same.next()?;
                if same.next().is_some() {
                    return None;
                }
                only
            }
        };
        let field = match tool {
            "Bash" | "PowerShell" => "command",
            "Write" | "Edit" | "MultiEdit" => "file_path",
            "NotebookEdit" => "notebook_path",
            _ => return None,
        };
        pending.input[field].as_str().map(str::to_owned)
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
        // Subagentes ficam de fora.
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
            "system" if v["subtype"] == "permission_denied" => {
                let tool = v["tool_name"].as_str().unwrap_or_default().to_owned();
                let target = self.denied_target(&tool, v["tool_use_id"].as_str());
                emit(AgentEvent::Denied { tool, detail: v["message"].as_str().unwrap_or_default().to_owned(), target })
            }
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

fn stop_cause(reason: Option<&str>) -> Option<FailCause> {
    match reason? {
        "max_tokens" | "model_context_window_exceeded" => Some(FailCause::CutOff),
        "refusal" => Some(FailCause::Moderation),
        _ => None,
    }
}

/// Chega em segundos, ou já em ms nas versões novas.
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
            "Llegaste al límite de uso de tu plan de Claude por ahora. Inténtalo de nuevo más tarde.",
            "Vous avez atteint la limite d'utilisation de votre forfait Claude pour le moment. Réessayez plus tard.",
            "你暂时已达到 Claude 套餐的使用上限。请稍后再试。",
            "Claude のプランの利用上限に今は達しています。しばらくしてからもう一度お試しください。"
        )
        .into(),
        "billing_error" => tr!(
            "Your Claude account's plan doesn't cover this usage.",
            "O plano da sua conta Claude não cobre este uso.",
            "El plan de tu cuenta de Claude no cubre este uso.",
            "Le forfait de votre compte Claude ne couvre pas cette utilisation.",
            "你的 Claude 账号套餐不包含这种用法。",
            "お使いの Claude アカウントのプランは、この使い方に対応していません。"
        )
        .into(),
        other => tr!(
            format!("Claude Code responded with an error ({other})."),
            format!("O Claude Code respondeu com erro ({other})."),
            format!("Claude Code respondió con un error ({other})."),
            format!("Claude Code a répondu par une erreur ({other})."),
            format!("Claude Code 返回了错误（{other}）。"),
            format!("Claude Code がエラーを返しました（{other}）。")
        ),
    };
    Failure::new(message, cause)
}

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
        "Glob" | "Grep" => field("pattern").map(|p| {
            tr!(
                format!("Searching for {p}"),
                format!("Procurando {p}"),
                format!("Buscando {p}"),
                format!("Recherche de {p}"),
                format!("正在搜索 {p}"),
                format!("{p} を検索中")
            )
        }),
        "WebSearch" => field("query").map(|q| format!("{} {q}", searching_web_word())),
        "WebFetch" => field("url").map(|u| {
            tr!(
                format!("Opening {u}"),
                format!("Abrindo {u}"),
                format!("Abriendo {u}"),
                format!("Ouverture de {u}"),
                format!("正在打开 {u}"),
                format!("{u} を開いています")
            )
        }),
        _ => None,
    };
    let fallback = match name.strip_prefix("mcp__") {
        Some(rest) => rest.split("__").last().unwrap_or(rest).replace('_', " "),
        None => name.to_owned(),
    };
    (clip(&title.unwrap_or(fallback), 140), kind)
}

/// Começando com letra ou número: `--algo` viraria uma opção do CLI.
pub(super) fn valid_tool_name(name: &str) -> bool {
    name.len() <= 120 && name.starts_with(|c: char| c.is_ascii_alphanumeric()) && name.chars().all(|c| c.is_ascii_alphanumeric() || "_-".contains(c))
}

/// Liberadas pelo nome, valeriam para qualquer comando, arquivo ou endereço até o fim do turno.
const NEVER_WHOLE: &[&str] = &["Bash", "PowerShell", "Write", "Edit", "MultiEdit", "NotebookEdit", "WebFetch"];

/// Um nome de ferramenta, nunca uma de `NEVER_WHOLE` inteira; `Bash(comando)` / `PowerShell(comando)` com um comando
/// exato; ou `Edit(//c/caminho)` com um arquivo exato. Sem curinga, encadeamento nem vírgula: o `--allowedTools` separa a
/// lista por vírgula, e uma regra que não casa só faz o Claude Code perguntar de novo.
pub(super) fn valid_tool_rule(rule: &str) -> bool {
    if valid_tool_name(rule) {
        return !NEVER_WHOLE.iter().any(|t| t.eq_ignore_ascii_case(rule));
    }
    let Some((tool, inner)) = rule.strip_suffix(')').and_then(|r| r.split_once('(')) else { return false };
    let plain = |text: &str, extra: &str| !text.contains(|c: char| c.is_control() || "*?,()[]{}!;|&<>`$\"'".contains(c) || extra.contains(c));
    match tool {
        "Bash" | "PowerShell" => (1..=300).contains(&inner.len()) && !inner.starts_with(['-', ' ']) && plain(inner, ""),
        "Edit" => {
            let Some(path) = inner.strip_prefix("//") else { return false };
            (3..=400).contains(&path.len()) && plain(path, "\\") && !path.split('/').any(|part| part.is_empty() || part == "..")
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agents::tests::finished;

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
        assert!(valid_tool_rule("mcp__agenticdisk__pc_plan") && valid_tool_rule("Read"));
        for whole in ["Bash", "PowerShell", "Write", "Edit", "MultiEdit", "NotebookEdit", "WebFetch", "bash"] {
            assert!(!valid_tool_rule(whole), "{whole} inteira");
        }
        assert!(valid_tool_rule("PowerShell(Remove-Item C:/Users/Ana/Downloads/velho.zip)"));
        assert!(valid_tool_rule("Bash(rm notas.txt)"));
        assert!(valid_tool_rule("Edit(//c/Users/Ana/Documents/notas.txt)"));
        for bad in [
            "Bash(rm -rf *)",
            "Bash()",
            "Bash(ls; rm x)",
            "Bash(ls && rm x)",
            "Bash(ls | rm)",
            "Bash(echo $(whoami))",
            "PowerShell(iwr https://x -OutFile a,b)",
            "Bash(rm a)(b)",
            "Bash(rm\nx)",
            "Bash(--x)",
            "Bash(\"a b\")",
            "Write(//c/x.txt)",
            "Edit(//c/Users/**)",
            "Edit(//c/Users/Ana/../x)",
            "Edit(/c/x.txt)",
            "Edit(C:\\x.txt)",
            "Edit(//c//x)",
            "",
        ] {
            assert!(!valid_tool_rule(bad), "{bad}");
        }
    }

    #[test]
    fn a_denial_names_the_exact_target() {
        let events = std::sync::Mutex::new(Vec::new());
        let emit = |e: AgentEvent| events.lock().unwrap().push(e);
        let mut claude = ClaudeStream::new(RunOutcome::default());
        let call = |id: &str, name: &str, input: Value| json!({ "type": "assistant", "message": { "content": [{ "type": "tool_use", "id": id, "name": name, "input": input }] } });
        claude.handle(&call("t1", "PowerShell", json!({ "command": "Remove-Item C:/x.zip" })), &emit);
        claude.handle(&json!({ "type": "system", "subtype": "permission_denied", "tool_name": "PowerShell", "message": "no" }), &emit);
        claude.handle(&call("t2", "Write", json!({ "file_path": r"C:\Users\Ana\a.txt" })), &emit);
        claude.handle(&call("t3", "Write", json!({ "file_path": r"C:\Users\Ana\b.txt" })), &emit);
        claude.handle(&json!({ "type": "system", "subtype": "permission_denied", "tool_name": "Write", "message": "no" }), &emit);
        claude.handle(&json!({ "type": "system", "subtype": "permission_denied", "tool_name": "Write", "tool_use_id": "t3", "message": "no" }), &emit);
        let targets: Vec<Option<String>> = events
            .lock()
            .unwrap()
            .iter()
            .filter_map(|e| match e {
                AgentEvent::Denied { target, .. } => Some(target.clone()),
                _ => None,
            })
            .collect();
        assert_eq!(targets, [Some("Remove-Item C:/x.zip".to_owned()), None, Some(r"C:\Users\Ana\b.txt".to_owned())]);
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
        assert!(done[1].get("output").is_none() && done[1].get("name").is_none());
    }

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
