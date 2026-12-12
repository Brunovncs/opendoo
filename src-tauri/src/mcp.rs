use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    process::Stdio,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, Manager, State};
use tokio::process::Command;

use crate::{
    jsonrpc::{Incoming, Rpc, RpcError},
    node_runtime::{self, Node, NodeRuntime},
    opendoo_mcp::Group,
    process::{self, StderrTail, Tree},
    runs::{CmdError, FailCause, Failure},
};

const PROTOCOL: &str = "2025-06-18";

type Reply = Result<Value, String>;

struct Server {
    rpc: Arc<Rpc>,
    stderr: StderrTail,
    tree: Mutex<Tree>,
}

struct Running {
    server: Arc<Server>,
    info: StartInfo,
    /// O que roda sem bilhete: as leituras do grupo embutido ou de `NPM_PACKAGES`, nunca o que o servidor anuncia.
    reads: Vec<&'static str>,
}

#[derive(Default)]
pub struct McpHub {
    servers: tokio::sync::Mutex<HashMap<String, Running>>,
    /// Fora de `servers`: baixar e iniciar um MCP leva minutos e não pode travar os outros.
    starting: Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>,
    /// Uma partida que termina depois de um `mcp_stop` vê o número mudar e fecha o processo.
    stops: Mutex<HashMap<String, u64>>,
    grants: crate::approval::Grants,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct McpSpec {
    pub id: String,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub package: Option<String>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional, as = "Option<crate::opendoo_mcp::Group>"))]
    pub builtin: Option<String>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub node: Option<u32>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable))]
    pub args: Vec<String>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable))]
    pub env: HashMap<String, String>,
}

#[derive(Debug, PartialEq)]
pub enum Launch<'a> {
    Package { package: &'a str, node: u32 },
    Builtin { group: Group },
}

const BUILTIN_ARGS: &[&str] = &["--read-only"];

impl McpSpec {
    /// O webview não escolhe o comando: só nome de pacote e argumentos validados.
    pub fn launch(&self) -> Result<Launch<'_>, String> {
        if !valid_id(&self.id) {
            return Err(tr!("Invalid tool.", "Ferramenta inválida.", "Herramienta no válida.", "Outil invalide.", "无效的工具。", "無効なツールです。").into());
        }
        let launch = match (self.package.as_deref(), self.builtin.as_deref()) {
            (Some(package), None) if valid_package(package) => {
                let id = &self.id;
                if npm_package(package).is_none() {
                    return Err(tr!(
                        format!("The tool {id} isn't in OpenDoo's catalog: {package}"),
                        format!("A ferramenta {id} não está no catálogo do OpenDoo: {package}"),
                        format!("La herramienta {id} no está en el catálogo de OpenDoo: {package}"),
                        format!("L'outil {id} n'est pas dans le catalogue d'OpenDoo : {package}"),
                        format!("工具 {id} 不在 OpenDoo 的目录中：{package}"),
                        format!("ツール {id} は OpenDoo のカタログにありません：{package}")
                    ));
                }
                let node = self.node.ok_or_else(|| {
                    tr!(
                        format!("The tool {id} doesn't say which Node.js it needs."),
                        format!("A ferramenta {id} não diz qual Node.js precisa."),
                        format!("La herramienta {id} no dice qué Node.js necesita."),
                        format!("L'outil {id} n'indique pas de quel Node.js il a besoin."),
                        format!("工具 {id} 没有说明需要哪个 Node.js。"),
                        format!("ツール {id} は必要な Node.js を示していません。")
                    )
                })?;
                Launch::Package { package, node }
            }
            (None, Some(group)) if let Ok(group) = group.parse::<Group>() => {
                if let Some(bad) = self.args.iter().find(|a| !BUILTIN_ARGS.contains(&a.as_str())) {
                    return Err(arg_not_allowed(bad));
                }
                Launch::Builtin { group }
            }
            _ => {
                let id = &self.id;
                return Err(tr!(
                    format!("Invalid tool: {id}"),
                    format!("Ferramenta inválida: {id}"),
                    format!("Herramienta no válida: {id}"),
                    format!("Outil invalide : {id}"),
                    format!("无效的工具：{id}"),
                    format!("無効なツールです：{id}")
                ));
            }
        };
        if let Some(bad) = self.args.iter().find(|a| !valid_arg(a)) {
            return Err(arg_not_allowed(bad));
        }
        if let Some((k, _)) = self.env.iter().find(|(k, v)| !valid_env_key(k) || !valid_arg(v)) {
            return Err(tr!(
                format!("Environment variable not allowed: {k}. OpenDoo only passes on the known settings from the catalog."),
                format!("Variável de ambiente não permitida: {k}. O OpenDoo só repassa as configurações conhecidas do catálogo."),
                format!("Variable de entorno no permitida: {k}. OpenDoo solo pasa las configuraciones conocidas del catálogo."),
                format!("Variable d'environnement non autorisée : {k}. OpenDoo ne transmet que les réglages connus du catalogue."),
                format!("不允许的环境变量：{k}。OpenDoo 只会传递目录中已知的设置。"),
                format!("許可されていない環境変数です：{k}。OpenDoo はカタログにある既知の設定だけを渡します。")
            ));
        }
        Ok(launch)
    }
}

fn arg_not_allowed(arg: &str) -> String {
    tr!(
        format!("Argument not allowed: {arg}"),
        format!("Argumento não permitido: {arg}"),
        format!("Argumento no permitido: {arg}"),
        format!("Argument non autorisé : {arg}"),
        format!("不允许的参数：{arg}"),
        format!("許可されていない引数です：{arg}")
    )
}

fn no_exe(e: std::io::Error) -> String {
    tr!(
        format!("Couldn't find the OpenDoo program file: {e}"),
        format!("Não achei o executável do OpenDoo: {e}"),
        format!("No encontré el ejecutable de OpenDoo: {e}"),
        format!("Impossible de trouver le fichier du programme OpenDoo : {e}"),
        format!("找不到 OpenDoo 的程序文件：{e}"),
        format!("OpenDoo のプログラム ファイルが見つかりませんでした：{e}")
    )
}

/// Só estas: `NODE_OPTIONS`, `PATH`, `COMSPEC` e `npm_config_*` trocam o programa que roda.
const ALLOWED_ENV: &[&str] =
    &["AGENTICDISK_HOME", "DDG_MAX_RESULTS", "DDG_MAX_SNIPPET_LENGTH", "DDG_OUTPUT_FORMAT", "RATE_LIMIT_PER_SECOND", "LOG_LEVEL", "DEFAULT_LIMIT"];

/// Um pacote do npm que o OpenDoo abre, na versão revisada, e as ferramentas dele que só leem.
pub struct NpmPackage {
    pub package: &'static str,
    pub read_only: &'static [&'static str],
}

const FILESYSTEM_READ_ONLY: &[&str] = &[
    "list_allowed_directories",
    "list_directory",
    "list_directory_with_sizes",
    "directory_tree",
    "search_files",
    "get_file_info",
    "read_file",
    "read_text_file",
    "read_media_file",
    "read_multiple_files",
];

/// Só estes abrem, nem que o webview peça outro. O catálogo (`src/data/catalog.ts`) repete os pacotes e as leituras;
/// o teste de contrato confere com `src/bindings/npm-packages.json`.
pub const NPM_PACKAGES: &[NpmPackage] = &[
    NpmPackage {
        package: "agenticdisk@0.1.1",
        read_only: &["pc_goals", "pc_overview", "pc_plan", "pc_preview", "pc_inspect", "pc_disk", "pc_explain", "pc_history", "pc_clean_preview", "pc_rules"],
    },
    NpmPackage { package: "@modelcontextprotocol/server-filesystem@2.2.0", read_only: FILESYSTEM_READ_ONLY },
    NpmPackage { package: "@ericthered926/duckduckgo-mcp-server@0.6.0", read_only: &["duckduckgo_web_search", "duckduckgo_news_search"] },
];

/// Contatam um endereço que a IA escolhe: nunca passam sem um cartão com o endereço, nem liberadas no turno aprovado.
pub const ALWAYS_ASK: &[&str] = &["web_read", "youtube_transcript", "link_visit"];

pub fn npm_package(package: &str) -> Option<&'static NpmPackage> {
    NPM_PACKAGES.iter().find(|p| p.package == package)
}

/// `--npx [--read-only] --node <pasta> -y <pacote> ...`, para os agentes: o npx do Node do OpenDoo, num job que leva
/// junto o que ele abrir. Não por `cmd /c npx`: o cmd interpretaria `&`, `%` e `^` dos caminhos ("Empresa & Cia").
/// Com `--read-only`, o agente só vê e só chama as ferramentas de leitura do pacote.
pub fn run_npx(args: &[String]) -> i32 {
    let (read_only, args) = match args.split_first() {
        Some((flag, rest)) if flag == "--read-only" => (true, rest),
        _ => (false, args),
    };
    let found = match args {
        [flag, dir, y, package, ..] if flag == "--node" && y == "-y" => npm_package(package).zip(node_runtime::verified_at(Path::new(dir))),
        _ => None,
    };
    let Some((package, node)) = found else {
        eprintln!("Pedido inválido para o npx.");
        return 2;
    };
    let mut cmd = std::process::Command::new(&node.exe);
    cmd.arg(&node.npx_cli).args(&args[2..]).env("PATH", node.path_env());
    let ran = if read_only { crate::npx_filter::run(cmd, package.read_only) } else { process::run_attached(cmd) };
    ran.unwrap_or_else(|e| {
        eprintln!("Não consegui rodar o npx: {e}");
        1
    })
}

pub fn npx_command(node: &Node, package: &str, args: impl IntoIterator<Item = String>) -> Result<(String, Vec<String>), String> {
    let program = std::env::current_exe().map_err(no_exe)?.display().to_string();
    let mut all = vec!["--npx".to_owned(), "--node".to_owned(), node.dir().display().to_string(), "-y".to_owned(), package.to_owned()];
    all.extend(args);
    Ok((program, all))
}

/// O Node.js do OpenDoo, baixado agora se ainda faltar; um download que já esteja em andamento é o mesmo.
pub async fn package_node(app: &AppHandle, required: u32) -> Result<Node, String> {
    if let Some(problem) = node_runtime::unsupported(required) {
        return Err(problem);
    }
    app.state::<NodeRuntime>().ensure(&|_| {}).await
}

pub fn builtin_command(group: Group, args: &[String]) -> Result<(PathBuf, Vec<String>), String> {
    let exe = std::env::current_exe().map_err(no_exe)?;
    let mut all = vec!["--mcp".to_owned(), group.as_str().to_owned()];
    all.extend(args.iter().cloned());
    all.extend(["--lang".to_owned(), crate::i18n::code().to_owned()]);
    Ok((exe, all))
}

#[derive(Debug, Serialize, Clone, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct StartInfo {
    pub tools: Vec<Value>,
    pub instructions: Option<String>,
    pub server_name: Option<String>,
    pub server_version: Option<String>,
    pub ms: u64,
    pub first_run: bool,
}

pub fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 40 && id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// Sempre `nome@x.y.z`: sem versão, o npx pegaria a mais nova publicada.
pub fn valid_package(p: &str) -> bool {
    let (body, version) = match p.rfind('@') {
        Some(i) if i > 0 => (&p[..i], &p[i + 1..]),
        _ => return false,
    };
    let part = |s: &str| {
        !s.is_empty()
            && s.len() <= 214
            && s.chars().next().is_some_and(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
            && s.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || "._-".contains(c))
    };
    let body_ok = match body.strip_prefix('@') {
        Some(scoped) => scoped.split_once('/').is_some_and(|(scope, name)| part(scope) && part(name)),
        None => part(body),
    };
    body_ok && exact_version(version)
}

fn exact_version(v: &str) -> bool {
    let (core, pre) = match v.split_once('-') {
        Some((core, pre)) => (core, Some(pre)),
        None => (v, None),
    };
    let numbers: Vec<&str> = core.split('.').collect();
    numbers.len() == 3
        && numbers.iter().all(|n| !n.is_empty() && n.len() <= 9 && n.chars().all(|c| c.is_ascii_digit()))
        && pre.is_none_or(|p| !p.is_empty() && p.len() <= 40 && p.chars().all(|c| c.is_ascii_alphanumeric() || c == '.'))
}

pub fn valid_arg(a: &str) -> bool {
    !a.is_empty() && a.len() <= 200 && a.chars().all(|c| c.is_ascii_alphanumeric() || "._:/=@{}-".contains(c))
}

pub fn valid_env_key(k: &str) -> bool {
    ALLOWED_ENV.contains(&k)
}

pub struct Folders {
    pub data: PathBuf,
    pub home: PathBuf,
    pub downloads: PathBuf,
    pub documents: PathBuf,
    pub desktop: PathBuf,
}

impl Folders {
    /// Do Windows, não `home\Documents`: com o backup do OneDrive elas ficam dentro dele.
    pub fn of(data: PathBuf) -> Self {
        use crate::places::{Folder, home, known};
        Self { home: home(), downloads: known(Folder::Downloads), documents: known(Folder::Documents), desktop: known(Folder::Desktop), data }
    }
}

pub fn expand(value: &str, folders: &Folders) -> String {
    let path = |p: &Path| p.display().to_string();
    value
        .replace("{data}", &path(&folders.data))
        .replace("{downloads}", &path(&folders.downloads))
        .replace("{documents}", &path(&folders.documents))
        .replace("{desktop}", &path(&folders.desktop))
        .replace("{home}", &path(&folders.home))
}

impl Server {
    async fn request(&self, method: &str, params: Value, timeout: Duration) -> Reply {
        self.rpc.request(method, params, timeout).await.map_err(|e| match e {
            RpcError::Closed => self.dead_message(),
            RpcError::Timeout { .. } => {
                let secs = timeout.as_secs();
                tr!(
                    format!("The tool didn't respond within {secs} s ({method})."),
                    format!("A ferramenta não respondeu em {secs} s ({method})."),
                    format!("La herramienta no respondió en {secs} s ({method})."),
                    format!("L'outil n'a pas répondu dans les {secs} s ({method})."),
                    format!("工具在 {secs} 秒内没有响应（{method}）。"),
                    format!("ツールが {secs} 秒以内に応答しませんでした（{method}）。")
                )
            }
            RpcError::Remote { message, .. } if message.is_empty() => tr!(
                "The tool responded with an error.",
                "A ferramenta respondeu com um erro.",
                "La herramienta respondió con un error.",
                "L'outil a répondu par une erreur.",
                "工具返回了错误。",
                "ツールがエラーを返しました。"
            )
            .into(),
            // O erro vem do pacote de terceiros e pode repetir a chave ou o token que ele recebeu.
            RpcError::Remote { message, .. } => crate::redact::redact(&message),
        })
    }

    fn dead_message(&self) -> String {
        let tail = self.stderr.reason(6);
        if tail.is_empty() {
            tr!(
                "The tool closed without explaining why.",
                "A ferramenta fechou sem explicar o motivo.",
                "La herramienta se cerró sin explicar el motivo.",
                "L'outil s'est fermé sans expliquer pourquoi.",
                "工具关闭了，没有说明原因。",
                "ツールが理由を示さずに終了しました。"
            )
            .into()
        } else {
            let tail = tail.join(" | ");
            tr!(
                format!("The tool closed: {tail}"),
                format!("A ferramenta fechou: {tail}"),
                format!("La herramienta se cerró: {tail}"),
                format!("L'outil s'est fermé : {tail}"),
                format!("工具已关闭：{tail}"),
                format!("ツールが終了しました：{tail}")
            )
        }
    }

    fn alive(&self) -> bool {
        self.rpc.is_alive()
    }

    fn kill(&self) {
        if let Ok(mut tree) = self.tree.lock() {
            tree.kill();
        }
    }
}

impl McpHub {
    pub fn stop_all_blocking(&self) {
        if let Ok(servers) = self.servers.try_lock() {
            for running in servers.values() {
                running.server.kill();
            }
        }
    }

    fn generation(&self, id: &str) -> u64 {
        self.stops.lock().map(|stops| stops.get(id).copied().unwrap_or(0)).unwrap_or(0)
    }

    async fn stop(&self, id: &str) {
        if let Ok(mut stops) = self.stops.lock() {
            *stops.entry(id.to_owned()).or_default() += 1;
        }
        if let Some(Running { server, .. }) = self.servers.lock().await.remove(id) {
            server.kill();
        }
    }

    async fn keep(&self, id: &str, generation: u64, running: Running) -> bool {
        let mut servers = self.servers.lock().await;
        if self.generation(id) != generation {
            running.server.kill();
            return false;
        }
        servers.insert(id.to_owned(), running);
        true
    }
}

fn mcp_base(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("mcp"))
}

pub async fn dirs(app: &AppHandle, id: &str) -> Result<(PathBuf, PathBuf, PathBuf), String> {
    let base = mcp_base(app)?;
    let cache = base.join("npm-cache");
    let data = base.join("data").join(id);
    let marker = base.join("installed").join(id);
    for d in [&cache, &data, &base.join("installed")] {
        tokio::fs::create_dir_all(d).await.map_err(|e| {
            let d = d.display();
            tr!(
                format!("Couldn't create {d}: {e}"),
                format!("Não consegui criar {d}: {e}"),
                format!("No pude crear {d}: {e}"),
                format!("Impossible de créer {d} : {e}"),
                format!("无法创建 {d}：{e}"),
                format!("{d} を作成できませんでした：{e}")
            )
        })?;
    }
    Ok((cache, data, marker))
}

/// Um npx interrompido no meio (app fechado, agente parado) deixa a pasta sem `package.json`, e todo npx seguinte
/// daquele pacote falha com ENOENT. Uma pasta assim nunca é uma instalação que funciona.
fn remove_broken_npx(npx: &Path) {
    let Ok(entries) = std::fs::read_dir(npx) else { return };
    for entry in entries.flatten() {
        let dir = entry.path();
        if dir.is_dir() && !dir.join("package.json").exists() {
            let _ = std::fs::remove_dir_all(&dir);
        }
    }
}

/// `prefer_offline`: as versões são fixas, então o pacote do cache serve sem perguntar ao registro antes de abrir.
/// `ignore_scripts`: nenhum `postinstall` de uma dependência roda ao instalar.
pub fn npm_env(cache: &Path) -> [(&'static str, String); 7] {
    [
        ("npm_config_cache", cache.display().to_string()),
        ("npm_config_ignore_scripts", "true".into()),
        ("npm_config_prefer_offline", "true".into()),
        ("npm_config_update_notifier", "false".into()),
        ("npm_config_fund", "false".into()),
        ("npm_config_audit", "false".into()),
        ("npm_config_yes", "true".into()),
    ]
}

fn spawn_builtin(group: Group, spec: &McpSpec) -> Result<Arc<Server>, String> {
    let (exe, args) = builtin_command(group, &spec.args)?;
    let mut cmd = Command::new(exe);
    cmd.args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    for (k, v) in &spec.env {
        cmd.env(k, v);
    }
    let tree = Tree::spawn(&mut cmd).map_err(|e| {
        tr!(
            format!("Couldn't open one of OpenDoo's own tools: {e}"),
            format!("Não consegui abrir uma ferramenta do próprio OpenDoo: {e}"),
            format!("No pude abrir una herramienta del propio OpenDoo: {e}"),
            format!("Impossible d'ouvrir l'un des outils d'OpenDoo : {e}"),
            format!("无法打开 OpenDoo 自带的某个工具：{e}"),
            format!("OpenDoo 自身のツールを開けませんでした：{e}")
        )
    })?;
    Server::attach(tree)
}

fn spawn_package(node: &Node, package: &str, spec: &McpSpec, cache: &Path, data: PathBuf) -> Result<Arc<Server>, String> {
    let folders = Folders::of(data);

    let mut cmd = Command::new(&node.exe);
    cmd.arg(&node.npx_cli).arg("-y").arg(package);
    for a in &spec.args {
        cmd.arg(expand(a, &folders));
    }
    cmd.current_dir(&folders.data).envs(npm_env(cache)).env("PATH", node.path_env()).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    for (k, v) in &spec.env {
        cmd.env(k, expand(v, &folders));
    }

    let tree = Tree::spawn(&mut cmd).map_err(|e| {
        tr!(
            format!("Couldn't open the tool: {e}"),
            format!("Não consegui abrir a ferramenta: {e}"),
            format!("No pude abrir la herramienta: {e}"),
            format!("Impossible d'ouvrir l'outil : {e}"),
            format!("无法打开工具：{e}"),
            format!("ツールを開けませんでした：{e}")
        )
    })?;
    Server::attach(tree)
}

impl Server {
    fn attach(mut tree: Tree) -> Result<Arc<Self>, String> {
        let stdin = tree.stdin.take().ok_or("sem stdin")?;
        let stdout = tree.stdout.take().ok_or("sem stdout")?;
        let stderr = StderrTail::collect(&mut tree);
        let (rpc, mut incoming) = Rpc::spawn(stdin, stdout);

        let responder = rpc.clone();
        tokio::spawn(async move {
            while let Some(message) = incoming.recv().await {
                let Incoming::Request { id, method, .. } = message else { continue };
                let _ = match method.as_str() {
                    "ping" => responder.respond(id, json!({})).await,
                    "roots/list" => responder.respond(id, json!({ "roots": [] })).await,
                    _ => responder.respond_error(id, -32601, "Não suportado pelo OpenDoo").await,
                };
            }
        });
        Ok(Arc::new(Server { rpc, stderr, tree: Mutex::new(tree) }))
    }
}

async fn handshake(server: &Server) -> Result<(Value, Vec<Value>), String> {
    let init = server
        .request(
            "initialize",
            json!({ "protocolVersion": PROTOCOL, "capabilities": {}, "clientInfo": { "name": "opendoo", "version": env!("CARGO_PKG_VERSION") } }),
            Duration::from_secs(240),
        )
        .await?;
    server.rpc.notify("notifications/initialized", Value::Null).await.map_err(|_| server.dead_message())?;
    let mut tools = vec![];
    let mut cursor: Option<String> = None;
    for _ in 0..20 {
        let params = match &cursor {
            Some(c) => json!({ "cursor": c }),
            None => json!({}),
        };
        let page = server.request("tools/list", params, Duration::from_secs(60)).await?;
        tools.extend(page.get("tools").and_then(Value::as_array).cloned().unwrap_or_default());
        cursor = page.get("nextCursor").and_then(Value::as_str).map(str::to_owned);
        if cursor.is_none() {
            break;
        }
    }
    Ok((init, tools))
}

#[tauri::command]
pub async fn mcp_start(app: AppHandle, hub: State<'_, McpHub>, spec: McpSpec) -> Result<StartInfo, CmdError> {
    let gate = hub.starting.lock().map_err(|_| CmdError::from("estado travado"))?.entry(spec.id.clone()).or_default().clone();
    let result = {
        let _starting = gate.lock().await;
        start(&app, &hub, &spec).await
    };
    if let Ok(mut starting) = hub.starting.lock()
        && Arc::strong_count(&gate) == 2
    {
        starting.remove(&spec.id);
    }
    Ok(result?)
}

async fn start(app: &AppHandle, hub: &McpHub, spec: &McpSpec) -> Result<StartInfo, Failure> {
    if let Some(running) = hub.servers.lock().await.get(&spec.id)
        && running.server.alive()
    {
        return Ok(running.info.clone());
    }
    let generation = hub.generation(&spec.id);
    // O tempo conta do processo para a frente: um download do Node.js, na primeira vez, tem o próprio passo.
    let started;
    let launch = spec.launch()?;
    let reads = reads_of(&launch);
    let (server, installed) = match launch {
        Launch::Package { package, node } => {
            let node = package_node(app, node).await.map_err(|e| Failure::new(e, FailCause::NodeMissing))?;
            started = Instant::now();
            let (cache, data, marker) = dirs(app, &spec.id).await?;
            let first_run = !tokio::fs::try_exists(&marker).await.unwrap_or(false);
            if tokio::fs::read_to_string(&marker).await.ok().as_deref() != Some(package) {
                let npx = cache.join("_npx");
                let _ = tokio::task::spawn_blocking(move || remove_broken_npx(&npx)).await;
            }
            (spawn_package(&node, package, spec, &cache, data)?, Some((package, marker, first_run)))
        }
        Launch::Builtin { group } => {
            started = Instant::now();
            (spawn_builtin(group, spec)?, None)
        }
    };
    let (init, tools) = match handshake(&server).await {
        Ok(ok) => ok,
        Err(e) => {
            server.kill();
            return Err(e.into());
        }
    };
    if let Some((package, marker, _)) = &installed {
        let _ = tokio::fs::write(marker, package).await;
    }
    let info = StartInfo {
        tools,
        instructions: init.get("instructions").and_then(Value::as_str).map(str::to_owned),
        server_name: init.pointer("/serverInfo/name").and_then(Value::as_str).map(str::to_owned),
        server_version: init.pointer("/serverInfo/version").and_then(Value::as_str).map(str::to_owned),
        ms: started.elapsed().as_millis() as u64,
        first_run: installed.is_some_and(|(_, _, first_run)| first_run),
    };
    if !hub.keep(&spec.id, generation, Running { server, info: info.clone(), reads }).await {
        return Err(tr!(
            "The tool was closed while it was starting.",
            "A ferramenta foi fechada enquanto iniciava.",
            "La herramienta se cerró mientras se iniciaba.",
            "L'outil a été fermé pendant son démarrage.",
            "工具在启动过程中被关闭了。",
            "ツールは起動中に閉じられました。"
        )
        .into());
    }
    Ok(info)
}

fn reads_of(launch: &Launch<'_>) -> Vec<&'static str> {
    match launch {
        Launch::Builtin { group } => crate::opendoo_mcp::read_only_tools(*group),
        Launch::Package { package, .. } => npm_package(package).map(|p| p.read_only.to_vec()).unwrap_or_default(),
    }
}

fn not_open() -> String {
    tr!(
        "This tool isn't open.",
        "Esta ferramenta não está aberta.",
        "Esta herramienta no está abierta.",
        "Cet outil n'est pas ouvert.",
        "这个工具没有打开。",
        "このツールは開いていません。"
    )
    .into()
}

fn object_or_empty(arguments: Value) -> Value {
    if arguments.is_object() { arguments } else { json!({}) }
}

impl McpHub {
    async fn grant(&self, id: &str, name: &str, arguments: &Value) -> Result<String, String> {
        if !self.servers.lock().await.contains_key(id) {
            return Err(not_open());
        }
        self.grants.issue(crate::approval::key(id, name, arguments), Instant::now())
    }

    /// Uma leitura passa; o resto só com o bilhete desta chamada, que sai gasto.
    async fn authorized(&self, id: &str, name: &str, arguments: &Value, approval: Option<&str>) -> Result<Arc<Server>, String> {
        let (server, read) = self.servers.lock().await.get(id).map(|r| (r.server.clone(), r.reads.contains(&name))).ok_or_else(not_open)?;
        if read || self.grants.take(approval.unwrap_or_default(), &crate::approval::key(id, name, arguments), Instant::now()) {
            Ok(server)
        } else {
            Err(crate::approval::not_approved())
        }
    }
}

/// O bilhete de uma chamada que a pessoa permitiu; `mcp_call` o confere e gasta.
#[tauri::command]
pub async fn approval_grant(hub: State<'_, McpHub>, id: String, name: String, arguments: Value) -> Result<String, String> {
    hub.grant(&id, &name, &object_or_empty(arguments)).await
}

#[tauri::command]
pub async fn mcp_call(hub: State<'_, McpHub>, id: String, name: String, arguments: Value, approval: Option<String>) -> Result<Value, String> {
    let arguments = object_or_empty(arguments);
    let server = hub.authorized(&id, &name, &arguments, approval.as_deref()).await?;
    let result = server.request("tools/call", json!({ "name": name, "arguments": arguments }), Duration::from_secs(300)).await?;
    Ok(crate::limits::cap_tool_result(redact_tool_error(result)))
}

/// O motivo de uma falha pode repetir a chave recebida; o sucesso fica como veio.
fn redact_tool_error(mut result: Value) -> Value {
    if result["isError"] == true
        && let Some(content) = result.get_mut("content").and_then(Value::as_array_mut)
    {
        for item in content {
            if let Some(redacted) = item.get("text").and_then(Value::as_str).map(crate::redact::redact) {
                item["text"] = Value::String(redacted);
            }
        }
    }
    result
}

#[tauri::command]
pub async fn mcp_stop(hub: State<'_, McpHub>, id: String) -> Result<(), String> {
    hub.stop(&id).await;
    Ok(())
}

/// Este pacote, nesta versão, já abriu uma vez: o npx o acha no cache, sem baixar nada.
#[tauri::command]
pub async fn mcp_cached(app: AppHandle, spec: McpSpec) -> Result<bool, String> {
    let Launch::Package { package, .. } = spec.launch()? else { return Ok(true) };
    let marker = mcp_base(&app)?.join("installed").join(&spec.id);
    Ok(tokio::fs::read_to_string(marker).await.is_ok_and(|done| done == package))
}

#[tauri::command]
pub async fn mcp_running(hub: State<'_, McpHub>) -> Result<Vec<String>, String> {
    Ok(hub.servers.lock().await.iter().filter(|(_, r)| r.server.alive()).map(|(id, _)| id.clone()).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    const FAKE_MCP: &str = r#"
const rl = require("readline").createInterface({ input: process.stdin });
const send = m => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
let waiting = null;
rl.on("line", line => {
  const m = JSON.parse(line);
  if (m.method === "initialize") send({ id: m.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "teste", version: "1" } } });
  else if (m.method === "tools/list") send({ id: m.id, result: m.params && m.params.cursor ? { tools: [{ name: "b" }] } : { tools: [{ name: "a" }], nextCursor: "2" } });
  else if (m.method === "tools/call" && m.params.name === "eco") send({ id: m.id, result: { content: [{ type: "text", text: "eco " + m.params.arguments.x }] } });
  else if (m.method === "tools/call" && m.params.name === "raizes") { waiting = m.id; send({ id: 9999, method: "roots/list" }); }
  else if (m.method === "tools/call" && m.params.name === "morrer") throw new Error("falhou de propósito");
  else if (m.id === 9999 && !m.method) send({ id: waiting, result: m.result });
});
"#;

    #[tokio::test]
    async fn talks_to_a_real_process() {
        // Qualquer Node.js serve para o MCP de mentira; sem nenhum no PATH, não há o que rodar.
        if process::output(Command::new("node").arg("--version"), Duration::from_secs(15)).await.is_none_or(|out| !out.status.success()) {
            return;
        }
        let script = std::env::temp_dir().join(format!("opendoo-fake-mcp-{}.js", std::process::id()));
        std::fs::write(&script, FAKE_MCP).unwrap();
        let mut cmd = Command::new("node");
        cmd.arg(&script).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let server = Server::attach(Tree::spawn(&mut cmd).unwrap()).unwrap();
        let (init, tools) = handshake(&server).await.unwrap();
        assert_eq!(init["serverInfo"]["name"], "teste");
        assert_eq!(tools.iter().map(|t| t["name"].as_str().unwrap()).collect::<Vec<_>>(), ["a", "b"]);

        let call = |name: &str, args: Value| server.request("tools/call", json!({ "name": name, "arguments": args }), Duration::from_secs(10));
        assert_eq!(call("eco", json!({ "x": "oi" })).await.unwrap()["content"][0]["text"], "eco oi");
        assert_eq!(call("raizes", json!({})).await.unwrap(), json!({ "roots": [] }));

        let died = call("morrer", json!({})).await.unwrap_err();
        assert!(died.starts_with("The tool closed") && died.contains("Error: falhou de propósito"), "{died}");
        assert!(!died.contains("node:internal"), "{died}");
        assert!(!server.alive());
        let _ = std::fs::remove_file(script);

        let hub = McpHub::default();
        let running = || Running { server: server.clone(), info: StartInfo::default(), reads: vec![] };
        let generation = hub.generation("x");
        hub.stop("x").await;
        assert!(!hub.keep("x", generation, running()).await);
        assert!(hub.servers.lock().await.is_empty());
        assert!(hub.keep("x", hub.generation("x"), running()).await);
        hub.stop("x").await;
        assert!(hub.servers.lock().await.is_empty());
    }

    #[tokio::test]
    async fn only_reads_run_without_a_grant() {
        let hub = McpHub::default();
        let mut cmd = Command::new("cmd");
        cmd.args(["/c", "exit"]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let server = Server::attach(Tree::spawn(&mut cmd).unwrap()).unwrap();
        let reads = reads_of(&Launch::Builtin { group: Group::Files });
        assert!(reads.contains(&"files_scan") && !reads.contains(&"files_to_recycle_bin"));
        assert!(hub.keep("file-scout", hub.generation("file-scout"), Running { server, info: StartInfo::default(), reads }).await);

        let args = json!({ "arquivos": ["~/a.txt"] });
        assert!(hub.authorized("file-scout", "files_scan", &json!({}), None).await.is_ok());
        assert!(hub.authorized("file-scout", "files_to_recycle_bin", &args, None).await.is_err());
        assert!(hub.authorized("file-scout", "ferramenta_nova", &json!({}), None).await.is_err(), "o que não está na lista pede bilhete");

        let token = hub.grant("file-scout", "files_to_recycle_bin", &args).await.unwrap();
        let other = json!({ "arquivos": ["~/b.txt"] });
        assert!(hub.authorized("file-scout", "files_to_recycle_bin", &other, Some(&token)).await.is_err(), "outro arquivo");
        let token = hub.grant("file-scout", "files_to_recycle_bin", &args).await.unwrap();
        assert!(hub.authorized("file-scout", "files_copy", &args, Some(&token)).await.is_err(), "outra ferramenta");
        let token = hub.grant("file-scout", "files_to_recycle_bin", &args).await.unwrap();
        assert!(hub.authorized("pc-doctor", "files_to_recycle_bin", &args, Some(&token)).await.is_err(), "servidor fechado");
        assert!(hub.authorized("file-scout", "files_to_recycle_bin", &args, Some(&token)).await.is_ok());
        assert!(hub.authorized("file-scout", "files_to_recycle_bin", &args, Some(&token)).await.is_err(), "o bilhete vale uma vez");
        assert!(hub.grant("pc-doctor", "x", &json!({})).await.is_err(), "nada de bilhete para um servidor fechado");

        let fetch = reads_of(&Launch::Builtin { group: Group::Web });
        assert!(fetch.is_empty(), "ler uma página sempre pede bilhete");
        let npm = reads_of(&Launch::Package { package: "agenticdisk@0.1.1", node: 22 });
        assert!(npm.contains(&"pc_preview") && !npm.contains(&"pc_apply"));
        assert!(reads_of(&Launch::Package { package: "left-pad@1.3.0", node: 22 }).is_empty());
        hub.stop("file-scout").await;
    }

    #[test]
    fn package_names() {
        for ok in ["agenticdisk@0.1.1", "@modelcontextprotocol/server-filesystem@2.2.0", "mcp-fetch-server@1.1.2", "x@1.2.3-beta.1"] {
            assert!(valid_package(ok), "{ok}");
        }
        for bad in [
            "",
            "agenticdisk",
            "@modelcontextprotocol/server-filesystem",
            "x@latest",
            "x@^1.2.3",
            "x@~1.2.3",
            "x@1.2",
            "x@1.2.x",
            "x@>=1.0.0",
            "Agentic@1.0.0",
            "foo bar@1.0.0",
            "foo&calc@1.0.0",
            "@scope@1.0.0",
            "@/x@1.0.0",
            "../x@1.0.0",
            "x@",
            "x@1;rm",
            "x@1.0.0-",
        ] {
            assert!(!valid_package(bad), "{bad}");
        }
    }

    #[test]
    fn only_catalog_packages_open() {
        for p in NPM_PACKAGES {
            assert!(valid_package(p.package), "{}", p.package);
            let ok = spec(json!({ "id": "x", "package": p.package, "node": 18 }));
            assert!(ok.launch().is_ok(), "{}", p.package);
        }
        for bad in ["agenticdisk@0.1.2", "left-pad@1.3.0", "mcp-fetch-server@1.1.2"] {
            let err = spec(json!({ "id": "x", "package": bad, "node": 18 })).launch().unwrap_err();
            assert!(err.contains(bad), "{err}");
        }
        assert!(npm_package("mcp-fetch-server@1.1.2").is_none(), "ler páginas é do OpenDoo (opendoo --mcp web), não de um pacote npm");
    }

    #[test]
    fn npm_never_runs_install_scripts() {
        let env = npm_env(Path::new("C:/cache"));
        assert!(env.contains(&("npm_config_ignore_scripts", "true".to_owned())));
    }

    fn spec(value: Value) -> McpSpec {
        serde_json::from_value(value).expect("spec")
    }

    #[test]
    fn specs_are_package_or_builtin() {
        assert_eq!(spec(json!({ "id": "pc", "builtin": "pc" })).launch(), Ok(Launch::Builtin { group: Group::Pc }));
        assert_eq!(spec(json!({ "id": "arquivos", "builtin": "files", "args": ["--read-only"] })).launch(), Ok(Launch::Builtin { group: Group::Files }));
        assert_eq!(
            spec(json!({ "id": "agenticdisk", "package": "agenticdisk@0.1.1", "node": 18, "args": ["mcp"] })).launch(),
            Ok(Launch::Package { package: "agenticdisk@0.1.1", node: 18 })
        );
        for bad in [
            json!({ "id": "x" }),
            json!({ "id": "x", "builtin": "pc", "package": "agenticdisk@0.1.1", "node": 18 }),
            json!({ "id": "x", "builtin": "shell" }),
            json!({ "id": "x", "builtin": "pc", "args": ["--outra-coisa"] }),
            json!({ "id": "x", "builtin": "pc", "env": { "path": "x" } }),
            json!({ "id": "X Y", "builtin": "pc" }),
            json!({ "id": "x", "package": "agenticdisk@0.1.1" }),
            json!({ "id": "x", "package": "agenticdisk", "node": 18 }),
            json!({ "id": "x", "package": "foo&calc", "node": 18 }),
            json!({ "id": "x", "package": "agenticdisk@0.1.1", "node": 18, "args": ["a b"] }),
        ] {
            assert!(spec(bad.clone()).launch().is_err(), "{bad}");
        }
        let (exe, args) = builtin_command(Group::Net, &["--read-only".into()]).unwrap();
        assert!(exe.is_file());
        assert_eq!(args, ["--mcp", "net", "--read-only", "--lang", "en"]);
    }

    #[test]
    fn args_and_placeholders() {
        assert!(valid_arg("mcp") && valid_arg("{downloads}") && valid_arg("--port=3000") && valid_arg("--read-only"));
        assert!(!valid_arg("a b") && !valid_arg("x&y") && !valid_arg("\"q\"") && !valid_arg("%PATH%"));
        assert!(!valid_env_key("path") && valid_env_key("AGENTICDISK_HOME") && valid_env_key("DDG_MAX_RESULTS"));
    }

    #[test]
    fn env_is_an_allow_list() {
        for bad in [
            "NODE_OPTIONS",
            "NODE_PATH",
            "PATH",
            "PATHEXT",
            "COMSPEC",
            "NPM_CONFIG_PREFIX",
            "npm_config_registry",
            "PYTHONPATH",
            "PYTHONSTARTUP",
            "LD_PRELOAD",
            "OUTRA",
        ] {
            assert!(!valid_env_key(bad), "{bad}");
            let err = spec(json!({ "id": "x", "package": "agenticdisk@0.1.1", "node": 18, "env": HashMap::from([(bad, "x")]) })).launch().unwrap_err();
            assert!(err.contains(bad), "{err}");
        }
        assert!(spec(json!({ "id": "x", "package": "agenticdisk@0.1.1", "node": 18, "env": { "AGENTICDISK_HOME": "{data}" } })).launch().is_ok());
    }

    #[test]
    fn tool_errors_are_redacted() {
        let failed = json!({ "isError": true, "content": [{ "type": "text", "text": "401: token=abc123 inválido" }] });
        assert_eq!(redact_tool_error(failed)["content"][0]["text"], "401: token=[hidden] inválido");
        let ok = json!({ "content": [{ "type": "text", "text": "token=abc123" }] });
        assert_eq!(redact_tool_error(ok.clone()), ok);
    }

    #[test]
    fn broken_npx_folders_go_away() {
        let npx = std::env::temp_dir().join(format!("opendoo-npx-cache-{}", std::process::id()));
        let (broken, whole) = (npx.join("686604a13d5b24b4"), npx.join("0123456789abcdef"));
        std::fs::create_dir_all(broken.join("node_modules")).unwrap();
        std::fs::create_dir_all(&whole).unwrap();
        std::fs::write(whole.join("package.json"), b"{}").unwrap();
        remove_broken_npx(&npx);
        assert!(!broken.exists() && whole.join("package.json").is_file());
        remove_broken_npx(&npx.join("nao-existe"));
        let _ = std::fs::remove_dir_all(npx);
    }

    #[test]
    fn npx_requests() {
        let dir = std::env::temp_dir().join(format!("opendoo-npx-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("node_modules/npm/bin")).unwrap();
        std::fs::write(dir.join("node.exe"), b"").unwrap();
        std::fs::write(dir.join("node_modules/npm/bin/npx-cli.js"), b"").unwrap();
        let shown = dir.display().to_string();
        let ask = |parts: &[&str]| run_npx(&parts.iter().map(|p| (*p).to_owned()).collect::<Vec<_>>());
        assert_eq!(ask(&["-y", "agenticdisk@0.1.1"]), 2, "sem o Node do OpenDoo");
        assert_eq!(ask(&["--node", "C:/nada", "-y", "agenticdisk@0.1.1"]), 2);
        assert_eq!(ask(&["--node", &shown, "-y", "agenticdisk@0.1.1"]), 2, "uma pasta qualquer com node.exe");
        assert_eq!(ask(&["--read-only", "--node", &shown, "-y", "agenticdisk@0.1.1"]), 2);
        assert_eq!(ask(&["--node", &shown, "-y", "foo&calc"]), 2);
        assert_eq!(ask(&["--node", &shown, "agenticdisk@0.1.1"]), 2);

        let node = Node::at(dir.join("node.exe")).unwrap();
        let (program, args) = npx_command(&node, "agenticdisk@0.1.1", ["mcp".to_owned()]).unwrap();
        assert!(program.ends_with(".exe") || !cfg!(windows), "{program}");
        assert_eq!(args, ["--npx", "--node", &shown, "-y", "agenticdisk@0.1.1", "mcp"]);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn placeholders_follow_the_real_folders() {
        let home = PathBuf::from("C:/Users/me");
        let folders = Folders {
            data: PathBuf::from("C:/d"),
            downloads: home.join("Downloads"),
            documents: home.join("OneDrive").join("Documentos"),
            desktop: home.join("OneDrive").join("Desktop"),
            home,
        };
        assert!(expand("{downloads}", &folders).ends_with("Downloads"));
        assert!(expand("{documents}", &folders).ends_with("Documentos") && expand("{documents}", &folders).contains("OneDrive"));
        assert!(expand("{desktop}", &folders).contains("OneDrive"));
        assert_eq!(expand("--dir={data}", &folders), "--dir=C:/d");
        assert_eq!(expand("{home}", &folders), "C:/Users/me");
    }
}
