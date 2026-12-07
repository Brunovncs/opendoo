//! Os agentes ACP (Agent Client Protocol, JSON-RPC por stdio): sessão, eventos e pedidos de permissão.

use super::*;

// ---------- ACP ----------

pub(super) fn initialize_params() -> Value {
    json!({
        "protocolVersion": 1,
        "clientCapabilities": { "fs": { "readTextFile": false, "writeTextFile": false }, "terminal": false },
        "clientInfo": { "name": "opendoo", "title": "OpenDoo", "version": env!("CARGO_PKG_VERSION") },
    })
}

/// O que passa sem perguntar: pensar, e ler ou procurar fora dos lugares privados. Abrir um endereço (`fetch`) sempre
/// pergunta, porque a URL pode levar para fora o que a IA leu; um texto injetado numa página ou arquivo poderia mandar
/// ler `~\.ssh` e enviar. As ferramentas de MCP que o OpenDoo marcou como de leitura (`grant`) também passam, fora
/// dos lugares privados. O resto (comandos, mudanças em arquivos) pergunta.
fn acp_passes_alone(kind: ToolKind, call: &Value, grant: &[String]) -> bool {
    match kind {
        ToolKind::Think => true,
        ToolKind::Read | ToolKind::Search => !touches_private(call),
        _ => granted_mcp_call(call, grant) && !touches_private(call),
    }
}

/// A chamada é exatamente uma das ferramentas de MCP liberadas em `grant` (`mcp__<servidor>__<ferramenta>`). O nome
/// vem do campo `name`, que o agente preenche com a ferramenta de verdade (o Antigravity manda
/// `mcp_file-scout_files_scan`). O título é uma frase escrita pelo modelo e nunca conta.
fn granted_mcp_call(call: &Value, grant: &[String]) -> bool {
    let Some(name) = call["name"].as_str() else { return false };
    grant
        .iter()
        .filter_map(|g| g.strip_prefix("mcp__")?.split_once("__"))
        .any(|(server, tool)| name == format!("mcp__{server}__{tool}") || name == format!("mcp_{server}_{tool}"))
}

/// Algum caminho do pedido (os `locations`, qualquer texto do `rawInput` ou o título) aponta para um lugar privado.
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

/// Pastas e arquivos com chaves, senhas e sessões: SSH, nuvem, GPG, Docker, `.env`, certificados, cofres de senha e os
/// dados dos navegadores e do Windows.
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

/// `run_acp` com o processo já montado (nos testes, o agente falso de fakes.rs).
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
    // Armado no cancelamento: depois do prazo a execução acaba, e o processo é encerrado junto com `_tree`.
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
                                tr!("The AI refused the task.", "A IA recusou a tarefa.", "La IA rechazó la tarea."),
                                FailCause::Moderation,
                            )),
                            Some("max_tokens") => outcome.cause = Some(FailCause::CutOff),
                            _ => {}
                        }
                    }
                    Err(e) if !ctl.is_cancelled() => outcome.fail(rpc.error(e)),
                    Err(_) => {}
                }
                // O agente manda os últimos pedaços logo antes da resposta: os que ainda estão no canal vão para a tela.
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

/// Os MCPs do OpenDoo no formato do ACP. O pedido de permissão do ACP não diz qual ferramenta é (o título é uma frase
/// do próprio agente), então, como no Codex, os embutidos vão só de leitura (`--read-only`) até a pessoa confirmar uma
/// mudança num cartão do OpenDoo (`elevated`): antes disso, nenhum "Permitir tudo" libera uma ferramenta que escreve.
fn acp_mcp_servers(servers: &[McpLaunch], elevated: bool) -> Vec<Value> {
    servers
        .iter()
        .map(|s| {
            let mut args = s.args.clone();
            if s.builtin.is_some() && !elevated && !args.iter().any(|a| a == "--read-only") {
                args.push("--read-only".into());
            }
            json!({ "name": s.id, "command": s.command, "args": args, "env": s.env.iter().map(|(k, v)| json!({ "name": k, "value": v })).collect::<Vec<_>>() })
        })
        .collect()
}

/// Na build de desenvolvimento, o JSON de um pedido do agente ACP, sem segredos: para escrever as regras de permissão
/// em cima do que cada agente manda de verdade.
fn acp_trace(label: &str, value: &Value) {
    if cfg!(debug_assertions) {
        eprintln!("[acp] {label}: {}", clip(&crate::redact::redact(&value.to_string()), 4000));
    }
}

/// As chamadas de ferramenta abertas (a entrada de cada uma) e as que falharam, para achar um laço.
#[derive(Default)]
struct AcpTools {
    inputs: HashMap<String, (String, Value)>,
    failures: FailedSteps,
}

/// Abre (ou retoma) a sessão. Devolve o id, a resposta (que traz os modelos e as opções da sessão) e se a sessão
/// pedida se perdeu (a IA começou uma nova, sem a conversa anterior).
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
                    "No se pudo continuar la conversación anterior; la IA empezó una nueva."
                )
                .into(),
            }),
        }
    }
    let created = rpc.request("session/new", json!({ "cwd": workspace, "mcpServers": servers }), Duration::from_secs(120)).await.map_err(|e| rpc.error(e))?;
    let id = created["sessionId"].as_str().map(str::to_owned).ok_or(tr!(
        "The AI didn't open the conversation.",
        "A IA não abriu a conversa.",
        "La IA no abrió la conversación."
    ))?;
    Ok((id, created, previous.is_some()))
}

/// Ao carregar uma sessão, o agente repete a conversa inteira como notificações e só depois responde ao
/// `session/load`. O que já está no canal é essa repetição, que não pode voltar à tela.
async fn discard_replay(rpc: &Acp, incoming: &mut mpsc::UnboundedReceiver<Incoming>) {
    while let Ok(message) = incoming.try_recv() {
        if let Incoming::Request { id, .. } = message {
            let _ = rpc
                .respond_error(
                    id,
                    -32603,
                    tr!("OpenDoo was still opening the session.", "O OpenDoo ainda estava abrindo a sessão.", "OpenDoo todavía estaba abriendo la sesión."),
                )
                .await;
        }
    }
}

/// Troca o modelo da sessão: pela lista de modelos do ACP (`session/set_model`) ou pela opção de configuração da
/// categoria `model` (`session/set_config_option`). Se o agente não aceitar, segue com o padrão dele e avisa.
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
        // Na lista, ou sem informação (uma sessão retomada nem sempre manda os modelos): tenta o caminho padrão.
        _ => rpc.request("session/set_model", json!({ "sessionId": session, "modelId": model }), Duration::from_secs(30)).await,
    };
    if result.is_err() {
        emit(AgentEvent::Notice {
            text: tr!(
                "The AI didn't accept the chosen model and used the default one.",
                "A IA não aceitou o modelo escolhido e usou o padrão.",
                "La IA no aceptó el modelo elegido y usó el predeterminado."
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
                            // Os agentes ACP não dizem qual chamada é de MCP: as de tipo "other" levam o resultado, e a
                            // tela só desenha o que reconhece pelo nome da ferramenta.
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
                            "OpenDoo no ofrece esta función a la IA."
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
        // Conferido com a lista travada: `stop` marca antes de esvaziar a lista, então um pedido nunca entra depois
        // do cancelamento (ficaria esperando até o fim do prazo da execução).
        let Ok(mut pending) = ctl.permissions.lock() else { return false };
        if ctl.is_cancelled() {
            return false;
        }
        pending.insert(request, tx);
    }
    emit(AgentEvent::Permission { request, title, kind, detail });
    rx.await.unwrap_or(false)
}

/// Um título curto para a ferramenta: o que o agente descreveu, ou o comando, ou o arquivo.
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
    command.or_else(|| (!paths.is_empty()).then(|| paths.join("\n"))).or_else(|| path.map(str::to_owned)).map(|d| clip(&d, 600))
}

// ---------- ACP por stdio ----------

/// Um agente ACP aberto: o JSON-RPC (jsonrpc.rs) e o fim do stderr, para explicar por que ele fechou.
pub(super) struct Acp {
    rpc: Arc<Rpc>,
    stderr: StderrTail,
}

impl Acp {
    /// O processo fica com quem chamou: sair de escopo encerra o agente e o que ele abriu.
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
        let mut tree = Tree::spawn(cmd)
            .map_err(|e| tr!(format!("Couldn't open the AI: {e}"), format!("Não consegui abrir a IA: {e}"), format!("No pude abrir la IA: {e}")))?;
        let stdin = tree.stdin.take().ok_or("sem stdin")?;
        let stdout = tree.stdout.take().ok_or("sem stdout")?;
        let stderr = StderrTail::collect(&mut tree);
        let (rpc, incoming) = Rpc::spawn(stdin, stdout);
        Ok((Acp { rpc, stderr }, incoming, tree))
    }

    /// O erro em texto, com o fim do stderr quando o agente fechou.
    pub(super) fn text(&self, e: RpcError) -> String {
        match e {
            RpcError::Closed => self.dead_message(),
            RpcError::Timeout { method } => {
                tr!(format!("The AI didn't respond ({method})."), format!("A IA não respondeu ({method})."), format!("La IA no respondió ({method})."))
            }
            RpcError::Remote { message, .. } if message.is_empty() => tr!("AI error", "erro da IA", "error de la IA").into(),
            RpcError::Remote { message, .. } => crate::redact::redact(&message),
        }
    }

    /// Como `text`, com a causa.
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

    /// Como `failure`, mas o pedido de login vira `RunError::SignInAgain`.
    fn error(&self, e: RpcError) -> RunError {
        match &e {
            RpcError::Remote { code, message } if *code == -32000 || message.to_lowercase().contains("authentication required") => RunError::SignInAgain,
            _ => RunError::Failed(self.failure(e)),
        }
    }

    fn dead_message(&self) -> String {
        tail_summary(&self.stderr)
            .map(|t| tr!(format!("The AI closed: {t}"), format!("A IA fechou: {t}"), format!("La IA se cerró: {t}")))
            .unwrap_or_else(|| tr!("The AI closed without responding.", "A IA fechou sem responder.", "La IA se cerró sin responder.").into())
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

    /// Nos agentes ACP os MCPs embutidos vão só de leitura até a pessoa confirmar uma mudança; os de pacote não mudam.
    #[test]
    fn acp_builtin_mcps_are_read_only_until_confirmed() {
        let args = |elevated: bool, id: &str| acp_mcp_servers(&servers(), elevated).into_iter().find(|s| s["name"] == id).map(|s| s["args"].clone()).unwrap();
        assert_eq!(args(false, "arquivos"), json!(["--mcp", "files", "--read-only"]));
        assert_eq!(args(true, "arquivos"), json!(["--mcp", "files"]));
        assert_eq!(args(false, "agenticdisk"), json!(["--npx", "-y", "agenticdisk"]));
        let env = &acp_mcp_servers(&servers(), false)[1]["env"];
        assert_eq!(env, &json!([{ "name": "AGENTICDISK_HOME", "value": r"C:\Users\Ana\data" }]));
    }

    /// O pedido do Antigravity como ele chega: o título é do modelo, o `name` é a ferramenta de verdade.
    #[test]
    fn acp_read_only_mcp_tools_pass_by_their_real_name() {
        let grant = vec!["mcp__file-scout__files_scan".to_owned(), "mcp__agenticdisk__pc_plan".to_owned()];
        let call = |name: &str, title: &str| json!({ "kind": "other", "name": name, "title": title, "rawInput": { "toolSummary": "Medição das pastas pessoais" }, "status": "pending" });
        assert!(acp_passes_alone(ToolKind::Other, &call("mcp_file-scout_files_scan", "Run mcp_file-scout_files_scan"), &grant));
        assert!(acp_passes_alone(ToolKind::Other, &call("mcp__agenticdisk__pc_plan", "x"), &grant));
        // Escrever não está na lista, e um título que imita uma leitura não engana.
        assert!(!acp_passes_alone(ToolKind::Other, &call("mcp_file-scout_files_to_recycle_bin", "Run mcp_file-scout_files_scan"), &grant));
        assert!(!acp_passes_alone(ToolKind::Other, &json!({ "kind": "other", "title": "mcp_file-scout_files_scan" }), &grant));
        assert!(!acp_passes_alone(ToolKind::Other, &call("mcp_file-scout_files_scan_all", "x"), &grant));
        assert!(!acp_passes_alone(ToolKind::Execute, &call("run_shell_command", "x"), &grant));
        // Uma leitura liberada que aponta para um lugar privado ainda pergunta.
        let private = json!({ "kind": "other", "name": "mcp_file-scout_files_scan", "rawInput": { "pastas": [r"C:\Users\Ana\.ssh"] } });
        assert!(!acp_passes_alone(ToolKind::Other, &private, &grant));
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
        // Uma busca que procura chaves em qualquer lugar também pergunta.
        assert!(!acp_passes_alone(ToolKind::Search, &json!({ "kind": "search", "rawInput": { "pattern": "**/*.pem" } }), &[]));
        assert!(acp_passes_alone(ToolKind::Search, &json!({ "kind": "search", "rawInput": { "pattern": "*.txt", "path": "C:/x" } }), &[]));
        // Abrir endereço sempre pergunta.
        assert!(!acp_passes_alone(ToolKind::Fetch, &json!({ "rawInput": { "url": "https://exemplo.com" } }), &[]));
        assert!(!acp_passes_alone(ToolKind::Execute, &json!({}), &[]));
        // Não confunde nomes comuns com os privados.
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
