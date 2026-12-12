use super::*;

pub(super) fn initialize_params() -> Value {
    json!({
        "protocolVersion": 1,
        "clientCapabilities": { "fs": { "readTextFile": false, "writeTextFile": false }, "terminal": false },
        "clientInfo": { "name": "opendoo", "title": "OpenDoo", "version": env!("CARGO_PKG_VERSION") },
    })
}

/// `fetch` sempre pergunta, mesmo liberado no turno aprovado: a URL pode levar para fora o que a IA leu (texto injetado).
fn acp_passes_alone(kind: ToolKind, call: &Value, grant: &[String]) -> bool {
    match kind {
        ToolKind::Think => true,
        ToolKind::Fetch => false,
        ToolKind::Read | ToolKind::Search => !touches_private(call),
        _ => granted_mcp_call(call, grant) && !touches_private(call),
    }
}

/// O título é escrito pelo modelo e nunca conta; vale o `name`, a ferramenta de verdade.
fn granted_mcp_call(call: &Value, grant: &[String]) -> bool {
    let Some(name) = call["name"].as_str() else { return false };
    grant
        .iter()
        .filter_map(|g| g.strip_prefix("mcp__")?.split_once("__"))
        .filter(|(_, tool)| !crate::mcp::ALWAYS_ASK.contains(tool))
        .any(|(server, tool)| name == format!("mcp__{server}__{tool}") || name == format!("mcp_{server}_{tool}"))
}

fn touches_private(call: &Value) -> bool {
    fn walk<'a>(v: &'a Value, out: &mut Vec<&'a str>, depth: usize) {
        if depth > 6 || out.len() > 200 {
            return;
        }
        match v {
            Value::String(s) => out.push(s),
            Value::Array(items) => items.iter().for_each(|i| walk(i, out, depth + 1)),
            Value::Object(map) => map.values().for_each(|i| walk(i, out, depth + 1)),
            _ => {}
        }
    }
    let mut texts = Vec::new();
    walk(&call["locations"], &mut texts, 0);
    walk(&call["rawInput"], &mut texts, 0);
    walk(&call["title"], &mut texts, 0);
    texts.into_iter().any(is_private_path)
}

fn is_private_path(text: &str) -> bool {
    const DIRS: &[&str] = &[".ssh", ".aws", ".gnupg", ".azure", ".kube", ".password-store", ".1password", "keepass", "keepassxc", "bitwarden", "1password"];
    const FILES: &[&str] =
        &[".netrc", "_netrc", ".git-credentials", ".npmrc", ".pypirc", ".pgpass", "credentials", "credentials.json", ".credentials.json", "auth.json"];
    const EXTENSIONS: &[&str] = &[".pem", ".key", ".pfx", ".p12", ".ppk", ".kdbx", ".keychain", ".gpg", ".asc"];
    const KEY_FILES: &[&str] = &["id_rsa", "id_ed25519", "id_ecdsa", "id_dsa"];
    const PLACES: &[&str] = &[
        ".docker/config.json",
        ".config/gcloud",
        ".config/gh",
        "google/chrome/user data",
        "microsoft/edge/user data",
        "bravesoftware/brave-browser",
        "chromium/user data",
        "vivaldi/user data",
        "opera software",
        "mozilla/firefox",
        "thunderbird/profiles",
        "microsoft/credentials",
        "microsoft/protect",
        "microsoft/vault",
        "github cli",
    ];
    let lower = text.to_lowercase().replace('\\', "/");
    if PLACES.iter().any(|p| lower.contains(p)) {
        return true;
    }
    lower.split(['/', ' ', '"', '\'', '\t', '\n', '\r', ',', ';', '=', ':', '(', ')', '[', ']', '{', '}', '<', '>', '|']).any(|part| {
        let part = part.trim_matches(['*', '?']);
        DIRS.contains(&part)
            || FILES.contains(&part)
            || part == ".env"
            || part.starts_with(".env.")
            || EXTENSIONS.iter().any(|e| part.ends_with(e))
            || KEY_FILES.iter().any(|k| part.starts_with(k))
    })
}

pub(super) async fn run_acp(
    agent: &Located,
    req: &RunRequest,
    workspace: &Path,
    servers: &[McpLaunch],
    ctl: &RunCtl,
    emit: &impl Fn(AgentEvent),
) -> Result<RunOutcome, RunError> {
    run_acp_with(&mut Acp::command(agent, workspace)?, req, workspace, servers, ctl, emit).await
}

pub(super) async fn run_acp_with(
    cmd: &mut Command,
    req: &RunRequest,
    workspace: &Path,
    servers: &[McpLaunch],
    ctl: &RunCtl,
    emit: &impl Fn(AgentEvent),
) -> Result<RunOutcome, RunError> {
    let (rpc, mut incoming, _tree) = Acp::open(cmd)?;
    let mcp_servers = acp_mcp_servers(servers, req.elevated);

    let init = rpc.request("initialize", initialize_params(), Duration::from_secs(60)).await.map_err(|e| rpc.failure(e))?;
    let (session, opened, session_lost) = open_session(&rpc, &init, req.session.as_deref(), workspace, &mcp_servers, &mut incoming, emit).await?;
    emit(AgentEvent::Session { id: session.clone() });
    if let Some(model) = req.model() {
        choose_acp_model(&rpc, &session, &opened, model, emit).await;
    }

    let prompt = rpc.request("session/prompt", json!({ "sessionId": session, "prompt": [{ "type": "text", "text": req.prompt }] }), RUN_TIMEOUT);
    tokio::pin!(prompt);
    // Só vale depois de armado no cancelamento.
    let grace = tokio::time::sleep(Duration::ZERO);
    tokio::pin!(grace);
    let mut outcome = RunOutcome { session: Some(session.clone()), session_lost, ..Default::default() };
    let mut cancel_sent = false;
    let mut tools = AcpTools::default();
    loop {
        tokio::select! {
            result = &mut prompt => {
                match result {
                    Ok(v) => {
                        outcome.input_tokens = v.pointer("/usage/inputTokens").and_then(Value::as_u64);
                        outcome.output_tokens = v.pointer("/usage/outputTokens").and_then(Value::as_u64);
                        match v["stopReason"].as_str() {
                            Some("refusal") => outcome.set_error(Failure::new(
                                tr!("The AI refused the task.", "A IA recusou a tarefa.", "La IA rechazó la tarea.", "L'IA a refusé la tâche.", "AI 拒绝了这项任务。", "AI がタスクを断りました。"),
                                FailCause::Moderation,
                            )),
                            Some("max_tokens") => outcome.cause = Some(FailCause::CutOff),
                            _ => {}
                        }
                    }
                    Err(e) if !ctl.is_cancelled() => outcome.fail(rpc.error(e)),
                    Err(_) => {}
                }
                // O agente manda os últimos pedaços logo antes da resposta.
                while let Ok(message) = incoming.try_recv() {
                    handle_acp_message(&rpc, message, &session, &req.grant, ctl, &mut tools, emit).await;
                }
                break;
            }
            message = incoming.recv() => {
                let Some(message) = message else {
                    if !ctl.is_cancelled() {
                        outcome.set_error(rpc.failure(RpcError::Closed));
                    }
                    break;
                };
                ctl.touch();
                handle_acp_message(&rpc, message, &session, &req.grant, ctl, &mut tools, emit).await;
                if let Some(step) = tools.failures.take() {
                    ctl.stop_for(looping(step));
                }
            }
            _ = ctl.cancelled(), if !cancel_sent => {
                cancel_sent = true;
                let _ = rpc.notify("session/cancel", json!({ "sessionId": session })).await;
                grace.as_mut().reset(tokio::time::Instant::now() + ACP_CANCEL_GRACE);
            }
            _ = &mut grace, if cancel_sent => break,
        }
    }
    Ok(outcome)
}

/// O pedido do ACP não diz a ferramenta: só leitura até a pessoa confirmar um cartão. Nos embutidos, o próprio grupo
/// serve só as leituras; nos do npm, o `--npx --read-only` esconde e recusa o resto (`npx_filter`).
fn acp_mcp_servers(servers: &[McpLaunch], elevated: bool) -> Vec<Value> {
    servers
        .iter()
        .map(|s| {
            let mut args = s.args.clone();
            if !elevated && !args.iter().any(|a| a == "--read-only") {
                match s.builtin {
                    Some(_) => args.push("--read-only".into()),
                    None if args.first().is_some_and(|a| a == "--npx") => args.insert(1, "--read-only".into()),
                    None => {}
                }
            }
            json!({ "name": s.id, "command": s.command, "args": args, "env": s.env.iter().map(|(k, v)| json!({ "name": k, "value": v })).collect::<Vec<_>>() })
        })
        .collect()
}

fn acp_trace(label: &str, value: &Value) {
    if cfg!(debug_assertions) {
        eprintln!("[acp] {label}: {}", clip(&crate::redact::redact(&value.to_string()), 4000));
    }
}

#[derive(Default)]
struct AcpTools {
    inputs: HashMap<String, (String, Value)>,
    failures: FailedSteps,
}

async fn open_session(
    rpc: &Acp,
    init: &Value,
    previous: Option<&str>,
    workspace: &Path,
    servers: &[Value],
    incoming: &mut mpsc::UnboundedReceiver<Incoming>,
    emit: &impl Fn(AgentEvent),
) -> Result<(String, Value, bool), RunError> {
    let caps = &init["agentCapabilities"];
    if let Some(id) = previous {
        let params = json!({ "sessionId": id, "cwd": workspace, "mcpServers": servers });
        let resumed = if caps.pointer("/sessionCapabilities/resume").is_some() {
            Some(rpc.request("session/resume", params, Duration::from_secs(120)).await)
        } else if caps["loadSession"].as_bool().unwrap_or(false) {
            let loaded = rpc.request("session/load", params, Duration::from_secs(120)).await;
            discard_replay(rpc, incoming).await;
            Some(loaded)
        } else {
            None
        };
        match resumed {
            Some(Ok(response)) => return Ok((id.to_owned(), response, false)),
            _ => emit(AgentEvent::Notice {
                text: tr!(
                    "Couldn't continue the previous conversation; the AI started a new one.",
                    "Não deu para continuar a conversa anterior; a IA começou uma nova.",
                    "No se pudo continuar la conversación anterior; la IA empezó una nueva.",
                    "Impossible de reprendre la conversation précédente ; l'IA en a commencé une nouvelle.",
                    "无法继续之前的对话；AI 开始了一个新对话。",
                    "前の会話を続けられなかったため、AI は新しい会話を始めました。"
                )
                .into(),
            }),
        }
    }
    let created = rpc.request("session/new", json!({ "cwd": workspace, "mcpServers": servers }), Duration::from_secs(120)).await.map_err(|e| rpc.error(e))?;
    let id = created["sessionId"].as_str().map(str::to_owned).ok_or(tr!(
        "The AI didn't open the conversation.",
        "A IA não abriu a conversa.",
        "La IA no abrió la conversación.",
        "L'IA n'a pas ouvert la conversation.",
        "AI 没有打开对话。",
        "AI が会話を開きませんでした。"
    ))?;
    Ok((id, created, previous.is_some()))
}

/// No `session/load` o agente repete a conversa como notificações antes de responder.
async fn discard_replay(rpc: &Acp, incoming: &mut mpsc::UnboundedReceiver<Incoming>) {
    while let Ok(message) = incoming.try_recv() {
        if let Incoming::Request { id, .. } = message {
            let _ = rpc
                .respond_error(
                    id,
                    -32603,
                    tr!(
                        "OpenDoo was still opening the session.",
                        "O OpenDoo ainda estava abrindo a sessão.",
                        "OpenDoo todavía estaba abriendo la sesión.",
                        "OpenDoo était encore en train d'ouvrir la session.",
                        "OpenDoo 还在打开会话。",
                        "OpenDoo はまだセッションを開いている途中でした。"
                    ),
                )
                .await;
        }
    }
}

async fn choose_acp_model(rpc: &Rpc, session: &str, opened: &Value, model: &str, emit: &impl Fn(AgentEvent)) {
    if opened.pointer("/models/currentModelId").and_then(Value::as_str) == Some(model) {
        return;
    }
    let listed = opened.pointer("/models/availableModels").and_then(Value::as_array).is_some_and(|l| l.iter().any(|m| m["modelId"] == model));
    let option = model_config_option(opened).filter(|o| o["options"].as_array().is_some_and(|l| l.iter().any(|x| x["value"] == model)));
    let result = match (listed, option) {
        (false, Some(option)) => {
            rpc.request("session/set_config_option", json!({ "sessionId": session, "configId": option["id"], "value": model }), Duration::from_secs(30)).await
        }
        // Uma sessão retomada nem sempre manda os modelos: tenta assim mesmo.
        _ => rpc.request("session/set_model", json!({ "sessionId": session, "modelId": model }), Duration::from_secs(30)).await,
    };
    if result.is_err() {
        emit(AgentEvent::Notice {
            text: tr!(
                "The AI didn't accept the chosen model and used the default one.",
                "A IA não aceitou o modelo escolhido e usou o padrão.",
                "La IA no aceptó el modelo elegido y usó el predeterminado.",
                "L'IA n'a pas accepté le modèle choisi et a utilisé celui par défaut.",
                "AI 没有接受所选的模型，改用了默认模型。",
                "AI が選んだモデルを受け付けず、既定のモデルを使いました。"
            )
            .into(),
        });
    }
}

async fn handle_acp_message(rpc: &Acp, message: Incoming, session: &str, grant: &[String], ctl: &RunCtl, tools: &mut AcpTools, emit: &impl Fn(AgentEvent)) {
    match message {
        Incoming::Notification { method, params } if method == "session/update" => {
            if params["sessionId"].as_str().is_some_and(|s| s != session) {
                return;
            }
            let u = &params["update"];
            match u["sessionUpdate"].as_str().unwrap_or_default() {
                "agent_message_chunk" => {
                    if let Some(text) = u.pointer("/content/text").and_then(Value::as_str) {
                        emit(AgentEvent::Text { text: text.to_owned() });
                    }
                }
                "agent_thought_chunk" => {
                    if let Some(text) = u.pointer("/content/text").and_then(Value::as_str) {
                        emit(AgentEvent::Thought { text: text.to_owned() });
                    }
                }
                "tool_call" => {
                    acp_trace("tool_call", u);
                    let name = u["name"].as_str().or(u["title"].as_str()).unwrap_or_default().to_owned();
                    tools.inputs.insert(u["toolCallId"].as_str().unwrap_or_default().to_owned(), (name, u["rawInput"].clone()));
                    emit(AgentEvent::tool_started(u["toolCallId"].as_str().unwrap_or_default().to_owned(), acp_title(u), ToolKind::of(&u["kind"])));
                }
                "tool_call_update" => {
                    acp_trace("tool_call_update", u);
                    let id = u["toolCallId"].as_str().unwrap_or_default().to_owned();
                    let kind = ToolKind::of(&u["kind"]);
                    match u["status"].as_str() {
                        Some("completed") => {
                            // O ACP não diz qual chamada é de MCP: as "other" levam o resultado.
                            let mcp = kind == ToolKind::Other;
                            let name = mcp.then(|| u["name"].as_str().or(u["title"].as_str()).unwrap_or_default().to_owned()).filter(|n| !n.is_empty());
                            let output = if mcp { mcp_output(acp_output(u)) } else { None };
                            emit(AgentEvent::tool_done(id, acp_title(u), kind, name, output));
                        }
                        Some("failed") => {
                            let title = acp_title(u);
                            let (name, input) = tools.inputs.remove(&id).unwrap_or_else(|| (title.clone(), u["rawInput"].clone()));
                            tools.failures.note(&name, &input, &title);
                            emit(AgentEvent::tool_failed(id, title, kind, clip(&text_of(&u["rawOutput"]), 300)));
                        }
                        _ => {}
                    }
                }
                _ => {}
            }
        }
        Incoming::Notification { .. } => {}
        Incoming::Request { id, method, params } => {
            if method != "session/request_permission" {
                let _ = rpc
                    .respond_error(
                        id,
                        -32601,
                        tr!(
                            "OpenDoo doesn't offer this feature to the AI.",
                            "O OpenDoo não oferece este recurso à IA.",
                            "OpenDoo no ofrece esta función a la IA.",
                            "OpenDoo ne propose pas cette fonction à l'IA.",
                            "OpenDoo 不向 AI 提供这项功能。",
                            "OpenDoo はこの機能を AI に提供していません。"
                        ),
                    )
                    .await;
                return;
            }
            let call = &params["toolCall"];
            acp_trace("request_permission", &params);
            let kind = ToolKind::of(&call["kind"]);
            let options = params["options"].as_array().cloned().unwrap_or_default();
            let pick = |prefix: &str| {
                options.iter().find(|o| o["kind"].as_str().is_some_and(|k| k.starts_with(prefix))).and_then(|o| o["optionId"].as_str()).map(str::to_owned)
            };
            let allowed = acp_passes_alone(kind, call, grant) || ask_permission(ctl, acp_title(call), kind, acp_detail(call), emit).await;
            let outcome = if ctl.is_cancelled() {
                json!({ "outcome": "cancelled" })
            } else {
                match pick(if allowed { "allow_once" } else { "reject_once" }).or_else(|| pick(if allowed { "allow" } else { "reject" })) {
                    Some(option) => json!({ "outcome": "selected", "optionId": option }),
                    None => json!({ "outcome": "cancelled" }),
                }
            };
            let _ = rpc.respond(id, json!({ "outcome": outcome })).await;
        }
    }
}

async fn ask_permission(ctl: &RunCtl, title: String, kind: ToolKind, detail: Option<String>, emit: &impl Fn(AgentEvent)) -> bool {
    let request = ctl.next_permission.fetch_add(1, Ordering::SeqCst);
    let (tx, rx) = oneshot::channel();
    {
        // `stop` marca antes de esvaziar a lista: nenhum pedido entra depois do cancelamento.
        let Ok(mut pending) = ctl.permissions.lock() else { return false };
        if ctl.is_cancelled() {
            return false;
        }
        pending.insert(request, tx);
    }
    emit(AgentEvent::Permission { request, title, kind, detail });
    rx.await.unwrap_or(false)
}

fn acp_title(call: &Value) -> String {
    let raw = &call["rawInput"];
    for candidate in [raw["toolSummary"].as_str(), call["title"].as_str(), raw["CommandLine"].as_str(), raw["command"].as_str()] {
        if let Some(text) = candidate.map(str::trim).filter(|t| !t.is_empty()) {
            return clip(text, 140);
        }
    }
    call["name"].as_str().unwrap_or(tool_word()).to_owned()
}

fn acp_detail(call: &Value) -> Option<String> {
    let raw = &call["rawInput"];
    let command = raw["CommandLine"].as_str().or_else(|| raw["command"].as_str()).map(str::to_owned);
    let paths: Vec<&str> = call["locations"].as_array().map(|l| l.iter().filter_map(|x| x["path"].as_str()).collect()).unwrap_or_default();
    let path = raw["Path"].as_str().or_else(|| raw["path"].as_str()).or_else(|| raw["file_path"].as_str());
    let url = raw["url"].as_str().or_else(|| raw["Url"].as_str());
    command
        .or_else(|| url.map(str::to_owned))
        .or_else(|| (!paths.is_empty()).then(|| paths.join("\n")))
        .or_else(|| path.map(str::to_owned))
        .map(|d| clip(&d, 600))
}

pub(super) struct Acp {
    rpc: Arc<Rpc>,
    stderr: StderrTail,
}

impl Acp {
    pub(super) fn spawn(agent: &Located, cwd: &Path) -> Result<(Acp, mpsc::UnboundedReceiver<Incoming>, Tree), String> {
        Self::open(&mut Self::command(agent, cwd)?)
    }

    fn command(agent: &Located, cwd: &Path) -> Result<Command, String> {
        let mut cmd = agent.command();
        let Protocol::Acp { args } = spec(agent.id).protocol else { return Err(format!("{} não fala ACP", agent.id.slug())) };
        cmd.args(args).current_dir(cwd).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        Ok(cmd)
    }

    fn open(cmd: &mut Command) -> Result<(Acp, mpsc::UnboundedReceiver<Incoming>, Tree), String> {
        let mut tree = Tree::spawn(cmd).map_err(|e| {
            tr!(
                format!("Couldn't open the AI: {e}"),
                format!("Não consegui abrir a IA: {e}"),
                format!("No pude abrir la IA: {e}"),
                format!("Impossible d'ouvrir l'IA : {e}"),
                format!("无法打开 AI：{e}"),
                format!("AI を開けませんでした：{e}")
            )
        })?;
        let stdin = tree.stdin.take().ok_or("sem stdin")?;
        let stdout = tree.stdout.take().ok_or("sem stdout")?;
        let stderr = StderrTail::collect(&mut tree);
        let (rpc, incoming) = Rpc::spawn(stdin, stdout);
        Ok((Acp { rpc, stderr }, incoming, tree))
    }

    pub(super) fn text(&self, e: RpcError) -> String {
        match e {
            RpcError::Closed => self.dead_message(),
            RpcError::Timeout { method } => {
                tr!(
                    format!("The AI didn't respond ({method})."),
                    format!("A IA não respondeu ({method})."),
                    format!("La IA no respondió ({method})."),
                    format!("L'IA n'a pas répondu ({method})."),
                    format!("AI 没有响应（{method}）。"),
                    format!("AI が応答しませんでした（{method}）。")
                )
            }
            RpcError::Remote { message, .. } if message.is_empty() => {
                tr!("AI error", "erro da IA", "error de la IA", "Erreur de l'IA", "AI 出错", "AI のエラー").into()
            }
            RpcError::Remote { message, .. } => crate::redact::redact(&message),
        }
    }

    fn failure(&self, e: RpcError) -> Failure {
        let cause = match &e {
            RpcError::Timeout { .. } => FailCause::Timeout,
            RpcError::Closed => tail_summary(&self.stderr).and_then(|t| text_cause(&t)).unwrap_or(FailCause::Unknown),
            RpcError::Remote { message, .. } => text_cause(message).unwrap_or(FailCause::Unknown),
        };
        let reference = match &e {
            RpcError::Remote { code, .. } => Some(format!("rpc/{code}")),
            _ => None,
        };
        let failure = Failure::new(self.text(e), cause);
        match reference {
            Some(r) => failure.reference(r),
            None => failure,
        }
    }

    fn error(&self, e: RpcError) -> RunError {
        match &e {
            RpcError::Remote { code, message } if *code == -32000 || message.to_lowercase().contains("authentication required") => RunError::SignInAgain,
            _ => RunError::Failed(self.failure(e)),
        }
    }

    fn dead_message(&self) -> String {
        tail_summary(&self.stderr)
            .map(|t| {
                tr!(
                    format!("The AI closed: {t}"),
                    format!("A IA fechou: {t}"),
                    format!("La IA se cerró: {t}"),
                    format!("L'IA s'est fermée : {t}"),
                    format!("AI 已关闭：{t}"),
                    format!("AI が終了しました：{t}")
                )
            })
            .unwrap_or_else(|| {
                tr!(
                    "The AI closed without responding.",
                    "A IA fechou sem responder.",
                    "La IA se cerró sin responder.",
                    "L'IA s'est fermée sans répondre.",
                    "AI 没有响应就关闭了。",
                    "AI が応答せずに終了しました。"
                )
                .into()
            })
    }
}

impl Deref for Acp {
    type Target = Rpc;

    fn deref(&self) -> &Rpc {
        &self.rpc
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agents::tests::servers;

    #[test]
    fn acp_builtin_mcps_are_read_only_until_confirmed() {
        let args = |elevated: bool, id: &str| acp_mcp_servers(&servers(), elevated).into_iter().find(|s| s["name"] == id).map(|s| s["args"].clone()).unwrap();
        assert_eq!(args(false, "arquivos"), json!(["--mcp", "files", "--read-only"]));
        assert_eq!(args(true, "arquivos"), json!(["--mcp", "files"]));
        assert_eq!(args(false, "agenticdisk"), json!(["--npx", "--read-only", "--node", "C:/node", "-y", "agenticdisk"]));
        assert_eq!(args(true, "agenticdisk"), json!(["--npx", "--node", "C:/node", "-y", "agenticdisk"]));
        let env = &acp_mcp_servers(&servers(), false)[1]["env"];
        assert_eq!(env, &json!([{ "name": "AGENTICDISK_HOME", "value": r"C:\Users\Ana\data" }]));
    }

    #[test]
    fn acp_read_only_mcp_tools_pass_by_their_real_name() {
        let grant = vec!["mcp__file-scout__files_scan".to_owned(), "mcp__agenticdisk__pc_plan".to_owned()];
        let call = |name: &str, title: &str| json!({ "kind": "other", "name": name, "title": title, "rawInput": { "toolSummary": "Medição das pastas pessoais" }, "status": "pending" });
        assert!(acp_passes_alone(ToolKind::Other, &call("mcp_file-scout_files_scan", "Run mcp_file-scout_files_scan"), &grant));
        assert!(acp_passes_alone(ToolKind::Other, &call("mcp__agenticdisk__pc_plan", "x"), &grant));
        assert!(!acp_passes_alone(ToolKind::Other, &call("mcp_file-scout_files_to_recycle_bin", "Run mcp_file-scout_files_scan"), &grant));
        assert!(!acp_passes_alone(ToolKind::Other, &json!({ "kind": "other", "title": "mcp_file-scout_files_scan" }), &grant));
        assert!(!acp_passes_alone(ToolKind::Other, &call("mcp_file-scout_files_scan_all", "x"), &grant));
        assert!(!acp_passes_alone(ToolKind::Execute, &call("run_shell_command", "x"), &grant));
        let private = json!({ "kind": "other", "name": "mcp_file-scout_files_scan", "rawInput": { "pastas": [r"C:\Users\Ana\.ssh"] } });
        assert!(!acp_passes_alone(ToolKind::Other, &private, &grant));
    }

    #[test]
    fn acp_fetch_always_asks_and_shows_the_url() {
        let grant = vec!["mcp__web-fetch__web_read".to_owned(), "mcp__link-check__link_visit".to_owned()];
        let fetch = json!({ "kind": "fetch", "name": "mcp__web-fetch__web_read", "title": "Lendo", "rawInput": { "url": "https://x.example/?q=segredo" } });
        assert!(!acp_passes_alone(ToolKind::Fetch, &fetch, &grant), "nem liberada no turno aprovado");
        assert!(!acp_passes_alone(ToolKind::Other, &fetch, &grant), "nem com outro tipo");
        assert!(!acp_passes_alone(ToolKind::Other, &json!({ "name": "mcp_link-check_link_visit", "rawInput": { "url": "https://x" } }), &grant));
        let video = json!({ "kind": "other", "name": "mcp__web-fetch__youtube_transcript", "rawInput": { "url": "https://youtu.be/x" } });
        assert!(!acp_passes_alone(ToolKind::Other, &video, &[String::from("mcp__web-fetch__youtube_transcript")]));
        assert_eq!(acp_detail(&fetch).as_deref(), Some("https://x.example/?q=segredo"));
    }

    #[test]
    fn acp_reads_private_places_only_with_permission() {
        let read = |path: &str| json!({ "kind": "read", "title": "Lendo", "locations": [{ "path": path }], "rawInput": { "path": path } });
        assert!(acp_passes_alone(ToolKind::Read, &read(r"C:\Users\Ana\AppData\Local\OpenDoo\agent\workspace\nota.txt"), &[]));
        assert!(acp_passes_alone(ToolKind::Think, &json!({}), &[]));
        for private in [
            r"C:\Users\Ana\.ssh\id_ed25519",
            "~/.ssh",
            r"C:\Users\Ana\.aws\credentials",
            r"C:\Users\Ana\.docker\config.json",
            r"C:\Users\Ana\AppData\Local\Google\Chrome\User Data\Default\Login Data",
            r"C:\Users\Ana\AppData\Roaming\Microsoft\Credentials\X",
            r"C:\projeto\.env",
            r"C:\projeto\.env.local",
            r"C:\certs\servidor.pem",
            r"C:\Users\Ana\Documents\senhas.kdbx",
            r"C:\Users\Ana\.gnupg",
        ] {
            assert!(!acp_passes_alone(ToolKind::Read, &read(private), &[]), "{private}");
        }
        assert!(!acp_passes_alone(ToolKind::Search, &json!({ "kind": "search", "rawInput": { "pattern": "**/*.pem" } }), &[]));
        assert!(acp_passes_alone(ToolKind::Search, &json!({ "kind": "search", "rawInput": { "pattern": "*.txt", "path": "C:/x" } }), &[]));
        assert!(!acp_passes_alone(ToolKind::Fetch, &json!({ "rawInput": { "url": "https://exemplo.com" } }), &[]));
        assert!(!acp_passes_alone(ToolKind::Execute, &json!({}), &[]));
        for ok in [r"C:\x\process.env.ts", r"C:\x\monkey.txt", r"C:\x\keys.md"] {
            assert!(!is_private_path(ok), "{ok}");
        }
    }

    #[test]
    fn titles() {
        let call = json!({ "title": "Get-Date", "rawInput": { "CommandLine": "Get-Date", "toolSummary": "Run PowerShell Get-Date" } });
        assert_eq!(acp_title(&call), "Run PowerShell Get-Date");
        assert_eq!(acp_detail(&call).as_deref(), Some("Get-Date"));
    }
}
