use super::*;

#[derive(Serialize, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct Status {
    installed: bool,
    path: Option<String>,
    version: Option<String>,
    managed: bool,
    signed_in: Option<bool>,
    account: Option<String>,
    plan: Option<String>,
    detail: Option<String>,
    models: Vec<ModelOption>,
    default_model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    blocked: Option<String>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct ModelOption {
    id: String,
    name: String,
    description: Option<String>,
}

impl ModelOption {
    fn from_keys(m: &Value, id_key: &str, name_key: &str) -> Option<Self> {
        let id = m[id_key].as_str()?;
        Some(Self { id: id.into(), name: m[name_key].as_str().unwrap_or(id).into(), description: m["description"].as_str().map(Into::into) })
    }
}

#[tauri::command]
pub async fn agent_status(app: AppHandle, hub: State<'_, AgentHub>, id: AgentId) -> Result<Status, String> {
    let Some(agent) = Located::find(id).await else { return Ok(Status::default()) };
    let version = hub.version(&agent).await;
    let blocked = match &version {
        Some(v) => blocklist::reason(id, v).await,
        None => None,
    };
    let mut status = Status { installed: true, path: Some(agent.exe.display().to_string()), version, managed: agent.managed, blocked, ..Default::default() };
    let workspace = workspace(&app).await?;
    match spec(id).protocol {
        Protocol::Claude => claude_status(&agent, &workspace, &mut status).await,
        Protocol::Codex => codex_status(&agent, &workspace, &mut status).await,
        Protocol::Acp { .. } => match tokio::time::timeout(STATUS_TIMEOUT, acp_probe(&agent, &workspace)).await {
            Ok(Ok((signed, models, current))) => {
                status.signed_in = Some(signed);
                status.models = models;
                status.default_model = current;
            }
            Ok(Err(e)) => status.detail = Some(e),
            Err(_) => {
                status.detail = Some(
                    tr!(
                        "The AI took too long to respond.",
                        "A IA demorou demais para responder.",
                        "La IA tardó demasiado en responder.",
                        "L'IA a mis trop de temps à répondre.",
                        "AI 响应时间太长。",
                        "AI の応答に時間がかかりすぎました。"
                    )
                    .into(),
                )
            }
        },
    }
    Ok(status)
}

async fn claude_status(agent: &Located, workspace: &Path, status: &mut Status) {
    let mut cmd = agent.command();
    cmd.args(["auth", "status", "--json"]);
    let (auth, models) = tokio::join!(process::output(&mut cmd, STATUS_TIMEOUT), claude_models(agent, workspace));
    (status.models, status.default_model) = models;
    let Some(out) = auth else {
        status.detail = Some(
            tr!(
                "Claude Code didn't respond.",
                "O Claude Code não respondeu.",
                "Claude Code no respondió.",
                "Claude Code n'a pas répondu.",
                "Claude Code 没有响应。",
                "Claude Code が応答しませんでした。"
            )
            .into(),
        );
        return;
    };
    match serde_json::from_slice::<Value>(&out.stdout) {
        Ok(v) => {
            status.signed_in = Some(v["loggedIn"].as_bool().unwrap_or(false));
            status.account = v["email"].as_str().map(str::to_owned);
            // Fora do login claude.ai (conta da API), o uso é cobrado por uso, não pela assinatura.
            status.plan =
                if v["authMethod"].as_str().is_some_and(|m| m != "claude.ai") { Some("api".into()) } else { v["subscriptionType"].as_str().map(str::to_owned) };
        }
        Err(_) => status.detail = Some(tail_text(&out.stderr)),
    }
}

async fn codex_status(agent: &Located, workspace: &Path, status: &mut Status) {
    let mut cmd = agent.command();
    cmd.args(["login", "status"]);
    let (auth, models) = tokio::join!(process::output(&mut cmd, STATUS_TIMEOUT), codex_models(agent, workspace));
    (status.models, status.default_model) = models;
    let Some(out) = auth else {
        status.detail = Some(
            tr!(
                "Codex didn't respond.",
                "O Codex não respondeu.",
                "Codex no respondió.",
                "Codex n'a pas répondu.",
                "Codex 没有响应。",
                "Codex が応答しませんでした。"
            )
            .into(),
        );
        return;
    };
    let text = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    let signed = out.status.success() && text.contains("Logged in");
    status.signed_in = Some(signed);
    if signed {
        status.plan = Some(if text.contains("ChatGPT") {
            "ChatGPT".into()
        } else {
            tr!("API key", "Chave de API", "Clave de API", "Clé API", "API 密钥", "API キー").into()
        });
    }
}

/// Sem login, `session/new` responde -32000. Nunca chama `authenticate`, que abriria o navegador.
async fn acp_probe(agent: &Located, workspace: &Path) -> Result<(bool, Vec<ModelOption>, Option<String>), String> {
    let (rpc, mut incoming, _tree) = Acp::spawn(agent, workspace)?;
    tokio::spawn(async move { while incoming.recv().await.is_some() {} });
    rpc.request("initialize", initialize_params(), Duration::from_secs(40)).await.map_err(|e| rpc.text(e))?;
    match rpc.request("session/new", json!({ "cwd": workspace, "mcpServers": [] }), Duration::from_secs(40)).await {
        Ok(v) => {
            // Sem modelos também é sem conta (o Copilot responde assim).
            let no_models = v.pointer("/models/availableModels").and_then(Value::as_array).is_some_and(|m| m.is_empty());
            let (models, current) = acp_models(&v);
            Ok((!no_models, models, current))
        }
        Err(RpcError::Remote { code, message }) if code == -32000 || message.to_lowercase().contains("auth") => Ok((false, Vec::new(), None)),
        Err(e) => Err(rpc.text(e)),
    }
}

pub(super) fn acp_models(session: &Value) -> (Vec<ModelOption>, Option<String>) {
    if let Some(list) = session.pointer("/models/availableModels").and_then(Value::as_array).filter(|l| !l.is_empty()) {
        let models = list.iter().filter_map(|m| ModelOption::from_keys(m, "modelId", "name")).collect();
        return (models, session.pointer("/models/currentModelId").and_then(Value::as_str).map(Into::into));
    }
    let Some(option) = model_config_option(session) else { return (Vec::new(), None) };
    let models = option["options"].as_array().into_iter().flatten().filter_map(|o| ModelOption::from_keys(o, "value", "name")).collect();
    (models, option["currentValue"].as_str().map(Into::into))
}

pub(super) fn model_config_option(session: &Value) -> Option<&Value> {
    session["configOptions"].as_array()?.iter().find(|o| o["category"] == "model" && o["type"] == "select")
}

pub(super) struct LineChild {
    stdin: ChildStdin,
    stdout: BufReader<tokio::process::ChildStdout>,
    buf: Vec<u8>,
    _tree: Tree,
}

impl LineChild {
    fn spawn(mut cmd: Command) -> Option<Self> {
        cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
        let mut tree = Tree::spawn(&mut cmd).ok()?;
        let stdin = tree.stdin.take()?;
        let stdout = BufReader::new(tree.stdout.take()?);
        Some(Self { stdin, stdout, buf: Vec::new(), _tree: tree })
    }

    pub(super) async fn send(&mut self, message: &Value) -> Option<()> {
        self.stdin.write_all(format!("{message}\n").as_bytes()).await.ok()?;
        self.stdin.flush().await.ok()
    }

    pub(super) async fn until<T>(&mut self, mut pick: impl FnMut(&Value) -> Option<T>) -> Option<T> {
        while let Some(line) = process::read_line_lossy(&mut self.stdout, &mut self.buf).await {
            if let Ok(value) = serde_json::from_str::<Value>(&line)
                && let Some(found) = pick(&value)
            {
                return Some(found);
            }
        }
        None
    }

    pub(super) async fn open_claude(agent: &Located, workspace: &Path, request_id: &str) -> Option<(Self, Value)> {
        let mut cmd = agent.command();
        cmd.args(["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"]).current_dir(workspace);
        let mut child = Self::spawn(cmd)?;
        child.send(&json!({ "type": "control_request", "request_id": request_id, "request": { "subtype": "initialize" } })).await?;
        let response = child.until(|v| (v["type"] == "control_response").then(|| v["response"].clone())).await?;
        Some((child, response))
    }

    /// Os pedidos seguintes começam no id 2.
    pub(super) async fn open_codex(agent: &Located, workspace: &Path) -> Option<Self> {
        let mut cmd = agent.command();
        cmd.arg("app-server").current_dir(workspace);
        let mut child = Self::spawn(cmd)?;
        child
            .send(&json!({ "id": 1, "method": "initialize", "params": { "clientInfo": { "name": "opendoo", "version": env!("CARGO_PKG_VERSION") } } }))
            .await?;
        child.until(|v| (v["id"] == 1).then_some(())).await?;
        child.send(&json!({ "method": "initialized" })).await?;
        Some(child)
    }
}

async fn claude_models(agent: &Located, workspace: &Path) -> (Vec<ModelOption>, Option<String>) {
    let ask = async {
        let (_child, response) = LineChild::open_claude(agent, workspace, "opendoo-models").await?;
        Some(response.pointer("/response/models").or_else(|| response.get("models")).cloned().unwrap_or(Value::Null))
    };
    let Ok(Some(list)) = tokio::time::timeout(STATUS_TIMEOUT, ask).await else { return (Vec::new(), None) };
    let models: Vec<ModelOption> = list.as_array().into_iter().flatten().filter_map(|m| ModelOption::from_keys(m, "value", "displayName")).collect();
    let default = models.iter().any(|m| m.id == "default").then(|| "default".to_owned());
    (models, default)
}

async fn codex_models(agent: &Located, workspace: &Path) -> (Vec<ModelOption>, Option<String>) {
    let ask = async {
        let mut child = LineChild::open_codex(agent, workspace).await?;
        let mut all = Vec::new();
        let mut cursor = Value::Null;
        for page in 2..8 {
            child.send(&json!({ "id": page, "method": "model/list", "params": { "cursor": cursor } })).await?;
            let result = child.until(|v| (v["id"] == page).then(|| v["result"].clone())).await?;
            all.extend(result["data"].as_array().cloned().unwrap_or_default());
            cursor = result["nextCursor"].clone();
            if cursor.is_null() {
                break;
            }
        }
        Some(all)
    };
    let Ok(Some(list)) = tokio::time::timeout(STATUS_TIMEOUT, ask).await else { return (Vec::new(), None) };
    let mut default = None;
    let models = list
        .iter()
        .filter(|m| m["hidden"] != true)
        .filter_map(|m| {
            let option = ModelOption::from_keys(m, "model", "displayName").or_else(|| ModelOption::from_keys(m, "id", "displayName"))?;
            if m["isDefault"] == true {
                default = Some(option.id.clone());
            }
            Some(option)
        })
        .collect();
    (models, default)
}

#[derive(Serialize, Clone)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase", rename_all_fields = "camelCase", tag = "type")]
pub enum SignInEvent {
    Url { url: String },
}

#[tauri::command]
pub async fn agent_sign_in(app: AppHandle, hub: State<'_, AgentHub>, id: AgentId, api: Option<bool>, on_event: Channel<SignInEvent>) -> Result<(), CmdError> {
    let agent = Located::find(id).await.ok_or(tr!(
        "The program isn't installed on this computer.",
        "O programa não está instalado neste computador.",
        "El programa no está instalado en esta computadora.",
        "Le programme n'est pas installé sur cet ordinateur.",
        "这台电脑上没有安装这个程序。",
        "このプログラムはこのコンピューターにインストールされていません。"
    ))?;
    let (_running, cancel) = hub.sign_ins.start_alone(id);
    let spec = spec(id);
    let result = match spec.sign_in {
        _ if api == Some(true) => match spec.protocol.api_sign_in() {
            Some(args) => sign_in_command(&agent, args, &on_event, &cancel).await,
            None => Err(tr!(
                "This AI has no sign-in with an API account.",
                "Esta IA não tem login com conta da API.",
                "Esta IA no tiene inicio de sesión con cuenta de API.",
                "Cette IA n'a pas de connexion avec un compte API.",
                "这个 AI 不支持用 API 账号登录。",
                "この AI には API アカウントでのサインインがありません。"
            )
            .to_owned()),
        },
        SignIn::External => Err(tr!(
            "This AI doesn't need to sign in through OpenDoo.",
            "Esta IA não precisa de login no OpenDoo.",
            "Esta IA no necesita iniciar sesión en OpenDoo.",
            "Cette IA n'a pas besoin de se connecter via OpenDoo.",
            "这个 AI 不需要通过 OpenDoo 登录。",
            "この AI は OpenDoo からサインインする必要はありません。"
        )
        .to_owned()),
        SignIn::Command(args) => sign_in_command(&agent, args, &on_event, &cancel).await,
        SignIn::Acp(method) => sign_in_acp(&agent, method, &workspace(&app).await?, &cancel).await,
    };
    result.map_err(|e| CmdError::or_cancelled(e, &cancel))
}

#[tauri::command]
pub async fn agent_sign_in_cancel(hub: State<'_, AgentHub>, id: AgentId) -> Result<(), String> {
    hub.sign_ins.cancel(&id);
    Ok(())
}

async fn sign_in_command(agent: &Located, args: &[&str], on_event: &Channel<SignInEvent>, cancel: &CancelToken) -> Result<(), String> {
    let mut cmd = agent.command();
    cmd.args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = Tree::spawn(&mut cmd).map_err(|e| {
        tr!(
            format!("Couldn't open the sign-in: {e}"),
            format!("Não consegui abrir o login: {e}"),
            format!("No pude abrir el inicio de sesión: {e}"),
            format!("Impossible d'ouvrir la connexion : {e}"),
            format!("无法打开登录：{e}"),
            format!("サインインを開けませんでした：{e}")
        )
    })?;
    let output = Arc::new(Mutex::new(String::new()));
    if let Some(stdout) = child.stdout.take() {
        watch_sign_in(stdout, output.clone(), on_event.clone());
    }
    if let Some(stderr) = child.stderr.take() {
        watch_sign_in(stderr, output.clone(), on_event.clone());
    }
    tokio::select! {
        status = tokio::time::timeout(SIGN_IN_TIMEOUT, child.wait()) => match status {
            Ok(Ok(s)) if s.success() => Ok(()),
            Ok(Ok(_)) => {
                let text = output.lock().map(|o| o.clone()).unwrap_or_default();
                Err(last_lines(&text).unwrap_or_else(|| tr!("The sign-in didn't finish.", "O login não terminou.", "El inicio de sesión no terminó.", "La connexion ne s'est pas terminée.", "登录没有完成。", "サインインが完了しませんでした。").into()))
            }
            Ok(Err(e)) => Err(e.to_string()),
            Err(_) => Err(tr!(
                "The sign-in took more than 10 minutes and was canceled.",
                "O login passou de 10 minutos e foi cancelado.",
                "El inicio de sesión superó los 10 minutos y se canceló.",
                "La connexion a pris plus de 10 minutes et a été annulée.",
                "登录超过了 10 分钟，已被取消。",
                "サインインに 10 分以上かかったため、キャンセルされました。"
            )
            .into()),
        },
        _ = cancel.cancelled() => Err("cancelado".into()),
    }
}

fn watch_sign_in(pipe: impl AsyncRead + Unpin + Send + 'static, output: Arc<Mutex<String>>, on_event: Channel<SignInEvent>) {
    tokio::spawn(async move {
        let mut reader = BufReader::new(pipe);
        let mut buf = Vec::new();
        let mut sent = false;
        while let Some(line) = process::read_line_lossy(&mut reader, &mut buf).await {
            if !sent && let Some(url) = first_url(&line) {
                sent = true;
                let _ = on_event.send(SignInEvent::Url { url });
            }
            if let Ok(mut out) = output.lock() {
                out.push_str(&line);
                out.push('\n');
            }
        }
    });
}

async fn sign_in_acp(agent: &Located, method: &str, workspace: &Path, cancel: &CancelToken) -> Result<(), String> {
    let (rpc, mut incoming, _tree) = Acp::spawn(agent, workspace)?;
    tokio::spawn(async move { while incoming.recv().await.is_some() {} });
    let init = rpc.request("initialize", initialize_params(), Duration::from_secs(40)).await.map_err(|e| rpc.text(e))?;
    let offered = init["authMethods"].as_array().is_some_and(|m| m.iter().any(|x| x["id"] == method));
    if !offered {
        return Err(tr!(
            "This version of the program doesn't offer sign-in through the browser. Update the program and try again.",
            "Esta versão do programa não oferece o login pelo navegador. Atualize o programa e tente de novo.",
            "Esta versión del programa no ofrece el inicio de sesión desde el navegador. Actualiza el programa e inténtalo de nuevo.",
            "Cette version du programme ne propose pas la connexion par le navigateur. Mettez le programme à jour et réessayez.",
            "这个版本的程序不支持通过浏览器登录。请更新程序后再试。",
            "このバージョンのプログラムはブラウザーでのサインインに対応していません。プログラムを更新して、もう一度お試しください。"
        )
        .into());
    }
    tokio::select! {
        r = rpc.request("authenticate", json!({ "methodId": method }), SIGN_IN_TIMEOUT) => r.map(|_| ()).map_err(|e| rpc.text(e)),
        _ = cancel.cancelled() => Err("cancelado".into()),
    }
}

fn first_url(line: &str) -> Option<String> {
    let start = line.find("https://")?;
    let url: String = line[start..].chars().take_while(|c| !c.is_whitespace() && !"\"'<>)".contains(*c)).collect();
    (url.len() > 12).then_some(url)
}

fn last_lines(text: &str) -> Option<String> {
    let lines: Vec<&str> = text.lines().map(str::trim).filter(|l| !l.is_empty()).collect();
    let tail = crate::redact::redact(&lines[lines.len().saturating_sub(3)..].join(" "));
    (!tail.is_empty()).then(|| clip(&tail, 400))
}

fn tail_text(bytes: &[u8]) -> String {
    last_lines(&String::from_utf8_lossy(bytes))
        .unwrap_or_else(|| tr!("No response.", "Sem resposta.", "Sin respuesta.", "Pas de réponse.", "没有响应。", "応答がありません。").into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn urls() {
        assert_eq!(first_url("Open https://claude.ai/oauth?x=1 in your browser").as_deref(), Some("https://claude.ai/oauth?x=1"));
        assert_eq!(first_url("nothing here"), None);
    }

    /// Agentes reais: `cargo test --lib agents::tests::real_models -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn real_models() {
        let workspace = std::env::temp_dir().join("opendoo-models-test");
        std::fs::create_dir_all(&workspace).unwrap();
        for id in ALL {
            let Some(agent) = Located::find_now(id) else { continue };
            let (models, default) = match spec(id).protocol {
                Protocol::Claude => claude_models(&agent, &workspace).await,
                Protocol::Codex => codex_models(&agent, &workspace).await,
                Protocol::Acp { .. } => acp_probe(&agent, &workspace).await.map(|(_, m, d)| (m, d)).unwrap_or_default(),
            };
            println!("{id:?}: padrão {default:?}, {} modelos: {:?}", models.len(), models.iter().map(|m| m.id.as_str()).collect::<Vec<_>>());
        }
    }

    #[test]
    fn models_from_acp() {
        let listed = json!({ "models": { "currentModelId": "b", "availableModels": [{ "modelId": "a", "name": "A" }, { "modelId": "b" }] } });
        let (models, current) = acp_models(&listed);
        assert_eq!(models.iter().map(|m| (m.id.as_str(), m.name.as_str())).collect::<Vec<_>>(), [("a", "A"), ("b", "b")]);
        assert_eq!(current.as_deref(), Some("b"));
        let options = json!({ "configOptions": [
            { "id": "mode", "category": "mode", "type": "select", "options": [{ "value": "x" }] },
            { "id": "model", "category": "model", "type": "select", "currentValue": "m2", "options": [{ "value": "m1", "name": "Um" }, { "value": "m2" }] }
        ] });
        let (models, current) = acp_models(&options);
        assert_eq!(models.len(), 2);
        assert_eq!(models[0].name, "Um");
        assert_eq!(current.as_deref(), Some("m2"));
        assert_eq!(acp_models(&json!({})), (Vec::new(), None));
    }
}
