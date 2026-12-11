//! Confere o download: sha512 do npm, sha256 do GitHub; a Cursor não publica hash, então vale o HTTPS.
//! Nunca mexe no PATH nem numa instalação que a pessoa já tenha.

use std::{
    fs::File,
    path::{Component, Path, PathBuf},
    sync::{
        Arc, OnceLock,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use base64::Engine;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256, Sha512};
use tauri::{AppHandle, Manager, State, ipc::Channel};
use tokio::io::AsyncWriteExt;

use crate::{
    agents::{self, AgentId, blocklist::Blocklist},
    runs::{CancelToken, CmdError, Registry},
};

const MANIFEST: &str = "current.json";
const STAGING_PREFIX: &str = ".download-";
const NPM: &str = "https://registry.npmjs.org";
const CURSOR_REGISTRY: &str = "https://raw.githubusercontent.com/agentclientprotocol/registry/main/cursor/agent.json";
const METADATA_TIMEOUT: Duration = Duration::from_secs(30);
const SPACE_MARGIN: u64 = 300 * 1024 * 1024;
const MAX_DOWNLOAD: u64 = 800 * 1024 * 1024;
const MAX_UNPACKED: u64 = 3 * 1024 * 1024 * 1024;
/// Vale também depois de um redirecionamento (o GitHub manda para `*.githubusercontent.com`).
const ALLOWED_HOSTS: &[&str] = &["registry.npmjs.org", "api.github.com", "github.com", "downloads.cursor.com", "nodejs.org"];
const ALLOWED_HOST_SUFFIXES: &[&str] = &[".githubusercontent.com"];

static ROOT: OnceLock<PathBuf> = OnceLock::new();
/// O que o OpenDoo usa por baixo, como o Node.js dos MCPs: fora de `agents`, que lista só agentes.
static RUNTIME: OnceLock<PathBuf> = OnceLock::new();

pub fn init(app: &AppHandle) {
    if let Ok(dir) = app.path().app_local_data_dir() {
        let _ = ROOT.set(dir.join("agents"));
        let _ = RUNTIME.set(dir.join("runtime"));
    }
}

pub(crate) fn runtime_dir(name: &str) -> Option<PathBuf> {
    Some(RUNTIME.get()?.join(name))
}

fn root() -> Result<&'static PathBuf, String> {
    ROOT.get().ok_or_else(|| {
        tr!(
            "OpenDoo's folder isn't available.",
            "A pasta do OpenDoo não está disponível.",
            "La carpeta de OpenDoo no está disponible.",
            "Le dossier d'OpenDoo n'est pas disponible.",
            "OpenDoo 的文件夹不可用。",
            "OpenDoo のフォルダーが使えません。"
        )
        .to_owned()
    })
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    version: String,
    dir: String,
    executable: String,
    #[serde(default)]
    path_dirs: Vec<String>,
    source: String,
    digest: String,
}

pub struct Managed {
    pub exe: PathBuf,
    pub path_dirs: Vec<PathBuf>,
    pub version: String,
}

pub fn managed(id: AgentId) -> Option<Managed> {
    managed_at(&ROOT.get()?.join(id.slug()))
}

pub(crate) fn managed_at(base: &Path) -> Option<Managed> {
    let manifest: Manifest = serde_json::from_slice(&std::fs::read(base.join(MANIFEST)).ok()?).ok()?;
    if !is_relative_inside(&manifest.dir) || !is_relative_inside(&manifest.executable) || manifest.path_dirs.iter().any(|d| !is_relative_inside(d)) {
        return None;
    }
    let dir = base.join(&manifest.dir);
    let exe = dir.join(&manifest.executable);
    exe.is_file().then(|| Managed { exe, path_dirs: manifest.path_dirs.iter().map(|d| dir.join(d)).collect(), version: manifest.version })
}

fn is_relative_inside(path: &str) -> bool {
    !path.is_empty() && Path::new(path).components().all(|c| matches!(c, Component::Normal(_)))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Arch {
    X64,
    Arm64,
}

impl Arch {
    pub(crate) fn current() -> Result<Self, String> {
        if !cfg!(windows) {
            return Err(tr!(
                "For now, OpenDoo can install agents only on Windows. Use the install command.",
                "Por enquanto o OpenDoo instala os agentes só no Windows. Use o comando de instalação.",
                "Por ahora, OpenDoo instala los agentes solo en Windows. Usa el comando de instalación.",
                "Pour l'instant, OpenDoo ne peut installer les agents que sur Windows. Utilisez la commande d'installation.",
                "目前 OpenDoo 只能在 Windows 上安装智能体。请使用安装命令。",
                "今のところ、OpenDoo がエージェントをインストールできるのは Windows だけです。インストール コマンドを使ってください。"
            )
            .into());
        }
        match std::env::consts::ARCH {
            "x86_64" => Ok(Self::X64),
            "aarch64" => Ok(Self::Arm64),
            other => Err(tr!(
                format!("This computer ({other}) has no ready-made version of this program."),
                format!("Este computador ({other}) não tem uma versão pronta deste programa."),
                format!("Esta computadora ({other}) no tiene una versión lista de este programa."),
                format!("Cet ordinateur ({other}) n'a pas de version prête de ce programme."),
                format!("这台电脑（{other}）没有此程序的现成版本。"),
                format!("このコンピューター（{other}）向けのこのプログラムは用意されていません。")
            )),
        }
    }

    fn npm(self) -> &'static str {
        match self {
            Self::X64 => "x64",
            Self::Arm64 => "arm64",
        }
    }

    fn rust(self) -> &'static str {
        match self {
            Self::X64 => "x86_64",
            Self::Arm64 => "aarch64",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum Expected {
    Sha512(Vec<u8>),
    Sha256(Vec<u8>),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Archive {
    NpmTgz,
    Zip,
}

#[derive(Debug)]
pub(crate) struct Artifact {
    version: String,
    url: String,
    /// `None` só para quem não publica hash (Cursor): aí vale o HTTPS do domínio oficial.
    expected: Option<Expected>,
    size: Option<u64>,
    unpacked: Option<u64>,
    archive: Archive,
    exe_names: &'static [&'static str],
    path_dirs: &'static [&'static str],
    source: String,
}

impl Artifact {
    /// Um zip de versão fixa, conferido pelo sha256 gravado no OpenDoo: não consulta nenhum servidor antes.
    pub(crate) fn pinned_zip(version: &str, url: String, sha256: &str, size: u64, unpacked: u64, exe_names: &'static [&'static str], source: &str) -> Self {
        Self {
            version: version.to_owned(),
            url,
            expected: decode_hex(sha256).map(Expected::Sha256),
            size: Some(size),
            unpacked: Some(unpacked),
            archive: Archive::Zip,
            exe_names,
            path_dirs: &[],
            source: source.to_owned(),
        }
    }
}

pub(crate) fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(concat!("OpenDoo/", env!("CARGO_PKG_VERSION")))
        // Vale nos redirecionamentos; no Cursor, sem hash, o HTTPS é tudo o que confere o arquivo.
        .https_only(true)
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 10 {
                attempt.error(tr!(
                    "too many redirects",
                    "redirecionamentos demais",
                    "demasiadas redirecciones",
                    "trop de redirections",
                    "重定向次数过多",
                    "リダイレクトが多すぎます"
                ))
            } else if attempt.url().host_str().is_some_and(allowed_host) {
                attempt.follow()
            } else {
                attempt.error(tr!(
                    "redirect to a domain that isn't the maker's",
                    "redirecionamento para um domínio que não é do fabricante",
                    "redirección a un dominio que no es del fabricante",
                    "redirection vers un domaine qui n'est pas celui de l'éditeur",
                    "重定向到了不属于开发商的域名",
                    "開発元のものではないドメインへのリダイレクト"
                ))
            }
        }))
        .connect_timeout(Duration::from_secs(20))
        .read_timeout(Duration::from_secs(90))
        .build()
        .map_err(|e| {
            tr!(
                format!("Couldn't prepare the download: {e}"),
                format!("Não consegui preparar o download: {e}"),
                format!("No pude preparar la descarga: {e}"),
                format!("Impossible de préparer le téléchargement : {e}"),
                format!("无法准备下载：{e}"),
                format!("ダウンロードの準備ができませんでした：{e}")
            )
        })
}

fn allowed_host(host: &str) -> bool {
    ALLOWED_HOSTS.contains(&host) || ALLOWED_HOST_SUFFIXES.iter().any(|s| host.ends_with(s))
}

async fn get_json(client: &reqwest::Client, url: &str, accept: Option<&str>) -> Result<Value, String> {
    get_json_status(client, url, accept).await.map_err(|(_, message)| message)
}

async fn get_json_status(client: &reqwest::Client, url: &str, accept: Option<&str>) -> Result<Value, (u16, String)> {
    let mut request = client.get(url).timeout(METADATA_TIMEOUT);
    if let Some(accept) = accept {
        request = request.header(reqwest::header::ACCEPT, accept);
    }
    let resp = request.send().await.map_err(|e| (0, network_error(e)))?;
    let status = resp.status();
    if !status.is_success() {
        return Err((status.as_u16(), http_error(status.as_u16())));
    }
    resp.json::<Value>().await.map_err(|_| (0, odd_format()))
}

fn odd_format() -> String {
    tr!(
        "The maker's server replied in an unexpected format.",
        "A resposta do servidor do fabricante veio num formato inesperado.",
        "La respuesta del servidor del fabricante llegó en un formato inesperado.",
        "Le serveur de l'éditeur a répondu dans un format inattendu.",
        "开发商的服务器返回了意外的格式。",
        "開発元のサーバーが予期しない形式で応答しました。"
    )
    .to_owned()
}

fn http_error(code: u16) -> String {
    match code {
        403 | 429 => tr!(
            "The maker's server asked us to wait a bit. Try again in a few minutes.",
            "O servidor do fabricante pediu para esperar um pouco. Tente de novo em alguns minutos.",
            "El servidor del fabricante pidió esperar un poco. Inténtalo de nuevo en unos minutos.",
            "Le serveur de l'éditeur nous a demandé d'attendre un peu. Réessayez dans quelques minutes.",
            "开发商的服务器要求稍等一下。请几分钟后再试。",
            "開発元のサーバーから少し待つよう求められました。数分後にもう一度お試しください。"
        )
        .into(),
        404 => tr!(
            "The maker has no version for this computer.",
            "O fabricante não tem uma versão para este computador.",
            "El fabricante no tiene una versión para esta computadora.",
            "L'éditeur n'a pas de version pour cet ordinateur.",
            "开发商没有适用于这台电脑的版本。",
            "開発元にはこのコンピューター向けのバージョンがありません。"
        )
        .into(),
        code => tr!(
            format!("The maker's server answered {code}. Try again later."),
            format!("O servidor do fabricante respondeu {code}. Tente de novo mais tarde."),
            format!("El servidor del fabricante respondió {code}. Inténtalo de nuevo más tarde."),
            format!("Le serveur de l'éditeur a répondu {code}. Réessayez plus tard."),
            format!("开发商的服务器返回了 {code}。请稍后再试。"),
            format!("開発元のサーバーが {code} を返しました。しばらくしてからもう一度お試しください。")
        ),
    }
}

fn network_error(e: reqwest::Error) -> String {
    if e.is_timeout() {
        tr!(
            "The connection got too slow. Check the internet and try again.",
            "A conexão ficou lenta demais. Confira a internet e tente de novo.",
            "La conexión se volvió demasiado lenta. Revisa la conexión a internet e inténtalo de nuevo.",
            "La connexion est devenue trop lente. Vérifiez Internet et réessayez.",
            "连接变得太慢。请检查网络后再试。",
            "接続が遅くなりすぎました。インターネットを確認して、もう一度お試しください。"
        )
        .into()
    } else if e.is_connect() {
        tr!(
            "Couldn't connect. Check the internet and try again.",
            "Não consegui conectar. Confira a internet e tente de novo.",
            "No pude conectarme. Revisa la conexión a internet e inténtalo de nuevo.",
            "Impossible de se connecter. Vérifiez Internet et réessayez.",
            "无法连接。请检查网络后再试。",
            "接続できませんでした。インターネットを確認して、もう一度お試しください。"
        )
        .into()
    } else {
        tr!(
            format!("The connection dropped during the download. Try again. ({e})"),
            format!("A conexão caiu no meio do download. Tente de novo. ({e})"),
            format!("La conexión se cayó en medio de la descarga. Inténtalo de nuevo. ({e})"),
            format!("La connexion a été coupée pendant le téléchargement. Réessayez. ({e})"),
            format!("下载过程中连接中断了。请再试一次。（{e}）"),
            format!("ダウンロード中に接続が切れました。もう一度お試しください。（{e}）")
        )
    }
}

async fn resolve(client: &reqwest::Client, id: AgentId, arch: Arch) -> Result<Artifact, String> {
    let latest = resolve_latest(client, id, arch).await?;
    let blocklist = agents::blocklist::current().await;
    let Some(reason) = blocklist.reason(id, &latest.version) else { return Ok(latest) };
    resolve_allowed(client, id, arch, &blocklist).await.map_err(|_| {
        let version = &latest.version;
        tr!(
            format!("Version {version} has a known problem ({reason}) and there's no earlier version to install now. Try again later."),
            format!("A versão {version} tem um problema conhecido ({reason}) e não há uma versão anterior para instalar agora. Tente mais tarde."),
            format!("La versión {version} tiene un problema conocido ({reason}) y no hay una versión anterior para instalar ahora. Inténtalo más tarde."),
            format!("La version {version} a un problème connu ({reason}) et il n'y a pas de version antérieure à installer pour l'instant. Réessayez plus tard."),
            format!("版本 {version} 存在已知问题（{reason}），目前也没有更早的版本可以安装。请稍后再试。"),
            format!("バージョン {version} には既知の問題（{reason}）があり、今はインストールできる以前のバージョンもありません。しばらくしてからもう一度お試しください。")
        )
    })
}

const NPM_ABBREVIATED: &str = "application/vnd.npm.install-v1+json";

async fn npm_versions(client: &reqwest::Client, package: &str) -> Result<Vec<String>, String> {
    let doc = get_json(client, &format!("{NPM}/{}", package.replace('/', "%2f")), Some(NPM_ABBREVIATED)).await?;
    Ok(doc["versions"].as_object().map(|v| v.keys().cloned().collect()).unwrap_or_default())
}

async fn resolve_allowed(client: &reqwest::Client, id: AgentId, arch: Arch, blocklist: &Blocklist) -> Result<Artifact, String> {
    let a = arch.npm();
    let none = || String::from("sem versão permitida");
    let npm_package = |package: String, exe: &'static [&'static str]| async move {
        let versions = npm_versions(client, &package).await?;
        let version = blocklist.newest_allowed(id, versions.iter().map(String::as_str)).ok_or_else(none)?;
        npm(client, &package, version, exe, &[]).await
    };
    match id {
        AgentId::ClaudeCode => npm_package(format!("@anthropic-ai/claude-code-win32-{a}"), &["claude.exe"]).await,
        AgentId::Copilot => npm_package(format!("@github/copilot-win32-{a}"), &["copilot.exe"]).await,
        AgentId::Opencode => npm_package(format!("opencode-windows-{a}"), &["opencode.exe"]).await,
        AgentId::Codex => {
            let versions = npm_versions(client, "@openai/codex").await?;
            let suffix = format!("-win32-{a}");
            let with_binary = versions.iter().filter_map(|v| v.strip_suffix(&suffix)).filter(|v| versions.iter().any(|x| x == v));
            let version = blocklist.newest_allowed(id, with_binary).ok_or_else(none)?;
            let mut artifact = npm(client, "@openai/codex", &format!("{version}{suffix}"), &["codex.exe"], &["codex-path"]).await?;
            artifact.version = version.to_owned();
            Ok(artifact)
        }
        AgentId::Antigravity => {
            let repo = "google-antigravity/antigravity-cli";
            let releases = get_json(client, &format!("https://api.github.com/repos/{repo}/releases?per_page=30"), Some("application/vnd.github+json")).await?;
            let stable: Vec<&Value> = releases.as_array().into_iter().flatten().filter(|r| r["draft"] != true && r["prerelease"] != true).collect();
            let version = blocklist.newest_allowed(id, stable.iter().filter_map(|r| r["tag_name"].as_str())).ok_or_else(none)?;
            let release = stable.iter().find(|r| r["tag_name"] == version).ok_or_else(none)?;
            github_from_api(release, repo, &format!("agy_cli_windows_{a}.zip"), &["agy.exe", "antigravity.exe"])
        }
        AgentId::Cursor => Err(none()),
    }
}

async fn resolve_latest(client: &reqwest::Client, id: AgentId, arch: Arch) -> Result<Artifact, String> {
    let a = arch.npm();
    match id {
        AgentId::ClaudeCode => npm(client, &format!("@anthropic-ai/claude-code-win32-{a}"), "latest", &["claude.exe"], &[]).await,
        AgentId::Codex => {
            // As versões por plataforma ficam no próprio pacote `@openai/codex`, como `<versão>-win32-x64`.
            let latest = get_json(client, &format!("{NPM}/@openai%2fcodex/latest"), None).await?;
            let version = latest["version"].as_str().filter(|v| valid_version(v)).ok_or(tr!(
                "npm didn't report the Codex version.",
                "O npm não informou a versão do Codex.",
                "npm no informó la versión de Codex.",
                "npm n'a pas indiqué la version de Codex.",
                "npm 没有提供 Codex 的版本。",
                "npm が Codex のバージョンを返しませんでした。"
            ))?;
            let mut artifact = npm(client, "@openai/codex", &format!("{version}-win32-{a}"), &["codex.exe"], &["codex-path"]).await?;
            artifact.version = version.to_owned();
            Ok(artifact)
        }
        AgentId::Copilot => npm(client, &format!("@github/copilot-win32-{a}"), "latest", &["copilot.exe"], &[]).await,
        AgentId::Opencode => npm(client, &format!("opencode-windows-{a}"), "latest", &["opencode.exe"], &[]).await,
        AgentId::Antigravity => {
            github(client, "google-antigravity/antigravity-cli", &format!("agy_cli_windows_{a}.zip"), &["agy.exe", "antigravity.exe"]).await
        }
        AgentId::Cursor => cursor(client, arch).await,
    }
}

async fn npm(
    client: &reqwest::Client,
    package: &str,
    version: &str,
    exe_names: &'static [&'static str],
    path_dirs: &'static [&'static str],
) -> Result<Artifact, String> {
    let meta = get_json(client, &format!("{NPM}/{}/{version}", package.replace('/', "%2f")), None).await?;
    let version = meta["version"].as_str().filter(|v| valid_version(v)).ok_or(tr!(
        "npm didn't report the version.",
        "O npm não informou a versão.",
        "npm no informó la versión.",
        "npm n'a pas indiqué la version.",
        "npm 没有提供版本。",
        "npm がバージョンを返しませんでした。"
    ))?;
    let url = meta.pointer("/dist/tarball").and_then(Value::as_str).ok_or(tr!(
        "npm didn't report the package address.",
        "O npm não informou o endereço do pacote.",
        "npm no informó la dirección del paquete.",
        "npm n'a pas indiqué l'adresse du paquet.",
        "npm 没有提供软件包的地址。",
        "npm がパッケージのアドレスを返しませんでした。"
    ))?;
    require_host(url, &["registry.npmjs.org"])?;
    let integrity = meta.pointer("/dist/integrity").and_then(Value::as_str).ok_or(tr!(
        "npm didn't publish the package hash.",
        "O npm não publicou o hash do pacote.",
        "npm no publicó el hash del paquete.",
        "npm n'a pas publié l'empreinte du paquet.",
        "npm 没有发布软件包的哈希值。",
        "npm がパッケージのハッシュを公開していません。"
    ))?;
    Ok(Artifact {
        version: version.to_owned(),
        url: url.to_owned(),
        expected: Some(parse_integrity(integrity)?),
        size: None,
        unpacked: meta.pointer("/dist/unpackedSize").and_then(Value::as_u64),
        archive: Archive::NpmTgz,
        exe_names,
        path_dirs,
        source: format!("npm {package}@{version}"),
    })
}

/// A API anônima aceita 60 consultas/h por IP (muitos dividem um IP): recusada, valem as páginas públicas.
async fn github(client: &reqwest::Client, repo: &str, asset: &str, exe_names: &'static [&'static str]) -> Result<Artifact, String> {
    match get_json_status(client, &format!("https://api.github.com/repos/{repo}/releases/latest"), Some("application/vnd.github+json")).await {
        Ok(release) => github_from_api(&release, repo, asset, exe_names),
        Err((403 | 429, _)) => github_from_pages(client, repo, asset, exe_names).await,
        Err((_, message)) => Err(message),
    }
}

fn github_from_api(release: &Value, repo: &str, asset: &str, exe_names: &'static [&'static str]) -> Result<Artifact, String> {
    let tag = release["tag_name"].as_str().ok_or(tr!(
        "GitHub didn't report the version.",
        "O GitHub não informou a versão.",
        "GitHub no informó la versión.",
        "GitHub n'a pas indiqué la version.",
        "GitHub 没有提供版本。",
        "GitHub がバージョンを返しませんでした。"
    ))?;
    let version = tag.trim_start_matches('v');
    if !valid_version(version) {
        return Err(tr!(
            "GitHub reported an odd version. Try again later.",
            "O GitHub informou uma versão estranha. Tente de novo mais tarde.",
            "GitHub informó una versión extraña. Inténtalo de nuevo más tarde.",
            "GitHub a indiqué une version bizarre. Réessayez plus tard.",
            "GitHub 提供的版本号很奇怪。请稍后再试。",
            "GitHub が不自然なバージョンを返しました。しばらくしてからもう一度お試しください。"
        )
        .into());
    }
    let found = release["assets"].as_array().and_then(|list| list.iter().find(|a| a["name"] == asset)).ok_or(tr!(
        "This version has no file for this computer.",
        "Esta versão não tem um arquivo para este computador.",
        "Esta versión no tiene un archivo para esta computadora.",
        "Cette version n'a pas de fichier pour cet ordinateur.",
        "这个版本没有适用于这台电脑的文件。",
        "このバージョンには、このコンピューター向けのファイルがありません。"
    ))?;
    let url = found["browser_download_url"].as_str().ok_or(tr!(
        "GitHub didn't report the file address.",
        "O GitHub não informou o endereço do arquivo.",
        "GitHub no informó la dirección del archivo.",
        "GitHub n'a pas indiqué l'adresse du fichier.",
        "GitHub 没有提供文件的地址。",
        "GitHub がファイルのアドレスを返しませんでした。"
    ))?;
    require_host(url, &["github.com"])?;
    let digest = found["digest"].as_str().ok_or(tr!(
        "GitHub didn't publish the file hash, so I won't install it.",
        "O GitHub não publicou o hash do arquivo, então não instalo.",
        "GitHub no publicó el hash del archivo, así que no lo instalo.",
        "GitHub n'a pas publié l'empreinte du fichier, donc je ne l'installe pas.",
        "GitHub 没有发布文件的哈希值，所以我不会安装它。",
        "GitHub がファイルのハッシュを公開していないため、インストールしません。"
    ))?;
    Ok(Artifact {
        version: version.to_owned(),
        url: url.to_owned(),
        expected: Some(parse_github_digest(digest)?),
        size: found["size"].as_u64(),
        unpacked: None,
        archive: Archive::Zip,
        exe_names,
        path_dirs: &[],
        source: format!("github {repo} {tag}"),
    })
}

async fn cursor(client: &reqwest::Client, arch: Arch) -> Result<Artifact, String> {
    let entry = get_json(client, CURSOR_REGISTRY, None).await?;
    let version = entry["version"].as_str().filter(|v| valid_version(v)).ok_or(tr!(
        "The registry didn't report the Cursor version.",
        "O registro não informou a versão do Cursor.",
        "El registro no informó la versión de Cursor.",
        "Le registre n'a pas indiqué la version de Cursor.",
        "注册表没有提供 Cursor 的版本。",
        "レジストリが Cursor のバージョンを返しませんでした。"
    ))?;
    let key = format!("windows-{}", arch.rust());
    let url = entry.pointer(&format!("/distribution/binary/{key}/archive")).and_then(Value::as_str).ok_or(tr!(
        "Cursor has no version for this computer.",
        "O Cursor não tem uma versão para este computador.",
        "Cursor no tiene una versión para esta computadora.",
        "Cursor n'a pas de version pour cet ordinateur.",
        "Cursor 没有适用于这台电脑的版本。",
        "Cursor にはこのコンピューター向けのバージョンがありません。"
    ))?;
    require_host(url, &["downloads.cursor.com"])?;
    if !url.ends_with(".zip") {
        return Err(tr!(
            "Cursor changed the download format. Use the install page.",
            "O Cursor mudou o formato do download. Use a página de instalação.",
            "Cursor cambió el formato de la descarga. Usa la página de instalación.",
            "Cursor a changé le format de téléchargement. Utilisez la page d'installation.",
            "Cursor 更改了下载格式。请使用安装页面。",
            "Cursor のダウンロード形式が変わりました。インストール ページを使ってください。"
        )
        .into());
    }
    Ok(Artifact {
        version: version.to_owned(),
        url: url.to_owned(),
        expected: None,
        size: None,
        unpacked: None,
        archive: Archive::Zip,
        exe_names: &["cursor-agent.cmd"],
        path_dirs: &[],
        source: format!("cursor {version}"),
    })
}

fn require_host(url: &str, hosts: &[&str]) -> Result<(), String> {
    let parsed = url::Url::parse(url).map_err(|_| {
        tr!(
            "Invalid download address.",
            "Endereço de download inválido.",
            "Dirección de descarga no válida.",
            "Adresse de téléchargement invalide.",
            "无效的下载地址。",
            "ダウンロードのアドレスが無効です。"
        )
        .to_owned()
    })?;
    if parsed.scheme() == "https" && parsed.host_str().is_some_and(|h| hosts.contains(&h)) {
        Ok(())
    } else {
        Err(tr!(
            format!("The download address isn't the maker's ({url}). I won't install it."),
            format!("O endereço de download não é do fabricante ({url}). Não instalo."),
            format!("La dirección de descarga no es del fabricante ({url}). No lo instalo."),
            format!("L'adresse de téléchargement n'est pas celle de l'éditeur ({url}). Je ne l'installe pas."),
            format!("下载地址不属于开发商（{url}）。我不会安装它。"),
            format!("ダウンロードのアドレスが開発元のものではありません（{url}）。インストールしません。")
        ))
    }
}

/// Vira nome de pasta.
fn valid_version(v: &str) -> bool {
    !v.is_empty() && v.len() <= 64 && v.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '+')) && !v.starts_with('.')
}

fn parse_integrity(integrity: &str) -> Result<Expected, String> {
    // O npm pode listar mais de um hash separado por espaço; vale o sha512.
    let b64 = integrity.split_whitespace().find_map(|h| h.strip_prefix("sha512-")).ok_or(tr!(
        "npm didn't publish a sha512 for the package.",
        "O npm não publicou um sha512 do pacote.",
        "npm no publicó un sha512 del paquete.",
        "npm n'a pas publié de sha512 pour le paquet.",
        "npm 没有为软件包发布 sha512。",
        "npm がパッケージの sha512 を公開していません。"
    ))?;
    let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|_| {
        tr!(
            "The hash npm published is unreadable.",
            "O hash publicado pelo npm está ilegível.",
            "El hash que publicó npm es ilegible.",
            "L'empreinte publiée par npm est illisible.",
            "npm 发布的哈希值无法读取。",
            "npm が公開したハッシュを読み取れません。"
        )
        .to_owned()
    })?;
    if bytes.len() != 64 {
        return Err(tr!(
            "The hash npm published is unreadable.",
            "O hash publicado pelo npm está ilegível.",
            "El hash que publicó npm es ilegible.",
            "L'empreinte publiée par npm est illisible.",
            "npm 发布的哈希值无法读取。",
            "npm が公開したハッシュを読み取れません。"
        )
        .into());
    }
    Ok(Expected::Sha512(bytes))
}

async fn github_from_pages(client: &reqwest::Client, repo: &str, asset: &str, exe_names: &'static [&'static str]) -> Result<Artifact, String> {
    // `/releases/latest` redireciona para `/releases/tag/<tag>`: o endereço final diz a versão.
    let resp = client.get(format!("https://github.com/{repo}/releases/latest")).timeout(METADATA_TIMEOUT).send().await.map_err(network_error)?;
    if !resp.status().is_success() {
        return Err(http_error(resp.status().as_u16()));
    }
    let tag = resp.url().path().rsplit_once("/releases/tag/").map(|(_, tag)| tag.to_owned()).ok_or(tr!(
        "GitHub didn't report the version.",
        "O GitHub não informou a versão.",
        "GitHub no informó la versión.",
        "GitHub n'a pas indiqué la version.",
        "GitHub 没有提供版本。",
        "GitHub がバージョンを返しませんでした。"
    ))?;
    let version = tag.trim_start_matches('v');
    if !valid_version(&tag) || !valid_version(version) {
        return Err(tr!(
            "GitHub reported an odd version. Try again later.",
            "O GitHub informou uma versão estranha. Tente de novo mais tarde.",
            "GitHub informó una versión extraña. Inténtalo de nuevo más tarde.",
            "GitHub a indiqué une version bizarre. Réessayez plus tard.",
            "GitHub 提供的版本号很奇怪。请稍后再试。",
            "GitHub が不自然なバージョンを返しました。しばらくしてからもう一度お試しください。"
        )
        .into());
    }
    let page = client.get(format!("https://github.com/{repo}/releases/expanded_assets/{tag}")).timeout(METADATA_TIMEOUT).send().await.map_err(network_error)?;
    if !page.status().is_success() {
        return Err(http_error(page.status().as_u16()));
    }
    let html = page.text().await.map_err(|_| odd_format())?;
    let digest = page_digest(&html, asset).ok_or(tr!(
        "GitHub didn't publish the file hash, so I won't install it.",
        "O GitHub não publicou o hash do arquivo, então não instalo.",
        "GitHub no publicó el hash del archivo, así que no lo instalo.",
        "GitHub n'a pas publié l'empreinte du fichier, donc je ne l'installe pas.",
        "GitHub 没有发布文件的哈希值，所以我不会安装它。",
        "GitHub がファイルのハッシュを公開していないため、インストールしません。"
    ))?;
    Ok(Artifact {
        version: version.to_owned(),
        url: format!("https://github.com/{repo}/releases/download/{tag}/{asset}"),
        expected: Some(parse_github_digest(&digest)?),
        size: None,
        unpacked: None,
        archive: Archive::Zip,
        exe_names,
        path_dirs: &[],
        source: format!("github {repo} {tag} (release page)"),
    })
}

/// Só vale se o `value="sha256:…"` estiver no próprio botão `aria-label="... digest for <arquivo>"`.
fn page_digest(html: &str, asset: &str) -> Option<String> {
    let anchor = format!("digest for {asset}\"");
    let start = html.find(&anchor)? + anchor.len();
    let rest = &html[start..];
    let button = &rest[..rest.find('>')?];
    let value = button.split("value=\"").nth(1)?.split('"').next()?;
    let hex = value.strip_prefix("sha256:")?;
    (hex.len() == 64 && hex.chars().all(|c| c.is_ascii_hexdigit())).then(|| value.to_owned())
}

fn parse_github_digest(digest: &str) -> Result<Expected, String> {
    let hex = digest.strip_prefix("sha256:").ok_or(tr!(
        "GitHub published a hash that isn't sha256.",
        "O GitHub publicou um hash que não é sha256.",
        "GitHub publicó un hash que no es sha256.",
        "GitHub a publié une empreinte qui n'est pas en sha256.",
        "GitHub 发布的哈希值不是 sha256。",
        "GitHub が公開したハッシュは sha256 ではありません。"
    ))?;
    let bytes = decode_hex(hex).ok_or(tr!(
        "The hash GitHub published is unreadable.",
        "O hash publicado pelo GitHub está ilegível.",
        "El hash que publicó GitHub es ilegible.",
        "L'empreinte publiée par GitHub est illisible.",
        "GitHub 发布的哈希值无法读取。",
        "GitHub が公開したハッシュを読み取れません。"
    ))?;
    if bytes.len() != 32 {
        return Err(tr!(
            "The hash GitHub published is unreadable.",
            "O hash publicado pelo GitHub está ilegível.",
            "El hash que publicó GitHub es ilegible.",
            "L'empreinte publiée par GitHub est illisible.",
            "GitHub 发布的哈希值无法读取。",
            "GitHub が公開したハッシュを読み取れません。"
        )
        .into());
    }
    Ok(Expected::Sha256(bytes))
}

fn decode_hex(hex: &str) -> Option<Vec<u8>> {
    if !hex.len().is_multiple_of(2) {
        return None;
    }
    (0..hex.len()).step_by(2).map(|i| u8::from_str_radix(hex.get(i..i + 2)?, 16).ok()).collect()
}

fn encode_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[derive(Serialize, Clone, Debug)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase", rename_all_fields = "camelCase", tag = "phase")]
pub enum InstallEvent {
    Resolving,
    Downloading { version: String, received: u64, total: Option<u64> },
    Verifying,
    Extracting,
    Checking,
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct InstallOutcome {
    version: String,
    path: String,
    updated: bool,
}

pub(crate) type InstallCtl = CancelToken;

const CANCELLED: &str = "cancelado";

fn check(ctl: &InstallCtl) -> Result<(), String> {
    if ctl.is_cancelled() { Err(CANCELLED.into()) } else { Ok(()) }
}

#[derive(Default)]
pub struct Installs {
    running: Registry<AgentId>,
}

impl Installs {
    pub fn cancel_all(&self) {
        self.running.cancel_all();
    }
}

#[tauri::command]
pub async fn agent_install(installs: State<'_, Installs>, id: AgentId, on_event: Channel<InstallEvent>) -> Result<InstallOutcome, CmdError> {
    let ctl = InstallCtl::default();
    let _running = installs.running.try_add(id, ctl.clone()).ok_or(tr!(
        "I'm already setting up this program.",
        "Já estou preparando este programa.",
        "Ya estoy preparando este programa.",
        "Je suis déjà en train d'installer ce programme.",
        "我已经在安装这个程序了。",
        "このプログラムはすでに準備中です。"
    ))?;
    install(id, &ctl, &|event| {
        let _ = on_event.send(event);
    })
    .await
    .map_err(|e| CmdError::or_cancelled(e, &ctl))
}

#[tauri::command]
pub async fn agent_install_cancel(installs: State<'_, Installs>, id: AgentId) -> Result<(), String> {
    installs.running.cancel(&id);
    Ok(())
}

/// Só a cópia do OpenDoo; uma instalação feita pela pessoa nunca é tocada.
#[tauri::command]
pub async fn agent_uninstall(installs: State<'_, Installs>, id: AgentId) -> Result<(), String> {
    if installs.running.contains(&id) {
        return Err(tr!(
            "Wait for the installation to finish.",
            "Espere a instalação terminar.",
            "Espera a que termine la instalación.",
            "Attendez la fin de l'installation.",
            "请等待安装完成。",
            "インストールが終わるまでお待ちください。"
        )
        .into());
    }
    let base = root()?.join(id.slug());
    if !tokio::fs::try_exists(&base).await.unwrap_or(false) {
        return Ok(());
    }
    // O manifesto sai primeiro: mesmo se algum arquivo estiver em uso, o OpenDoo para de usar esta cópia.
    let _ = tokio::fs::remove_file(base.join(MANIFEST)).await;
    tokio::task::spawn_blocking(move || std::fs::remove_dir_all(&base)).await.map_err(|e| e.to_string())?.map_err(|_| {
        tr!(
            "Couldn't delete all the files: close anything that is using the program and try again.",
            "Não consegui apagar todos os arquivos: feche o que estiver usando o programa e tente de novo.",
            "No pude borrar todos los archivos: cierra lo que esté usando el programa e inténtalo de nuevo.",
            "Impossible de supprimer tous les fichiers : fermez ce qui utilise le programme et réessayez.",
            "无法删除所有文件：请关闭正在使用该程序的内容后再试。",
            "すべてのファイルは削除できませんでした：プログラムを使っているものを閉じて、もう一度お試しください。"
        )
        .to_owned()
    })
}

async fn install(id: AgentId, ctl: &InstallCtl, emit: &impl Fn(InstallEvent)) -> Result<InstallOutcome, String> {
    let arch = Arch::current()?;
    let root = root()?.clone();
    emit(InstallEvent::Resolving);
    let client = client()?;
    let artifact = tokio::select! {
        r = resolve(&client, id, arch) => r?,
        _ = ctl.cancelled() => return Err(CANCELLED.into()),
    };
    if let Some(current) = managed(id)
        && current.version == artifact.version
    {
        return Ok(InstallOutcome { version: current.version, path: current.exe.display().to_string(), updated: false });
    }

    let probe = move |exe: PathBuf, path: Vec<PathBuf>| async move { agents::probe_version(&exe, id, &path).await.is_some() };
    let exe = install_artifact(&client, &root.join(id.slug()), &artifact, ctl, emit, probe).await?;
    Ok(InstallOutcome { version: artifact.version, path: exe.display().to_string(), updated: true })
}

/// Baixa, confere, abre e testa numa pasta temporária; só o manifesto, no fim, passa a apontar para a cópia nova.
pub(crate) async fn install_artifact<F>(
    client: &reqwest::Client,
    base: &Path,
    artifact: &Artifact,
    ctl: &InstallCtl,
    emit: &impl Fn(InstallEvent),
    probe: impl Fn(PathBuf, Vec<PathBuf>) -> F,
) -> Result<PathBuf, String>
where
    F: Future<Output = bool>,
{
    if artifact.size.is_some_and(|s| s > MAX_DOWNLOAD) {
        return Err(too_big());
    }

    let staging = base.join(format!("{STAGING_PREFIX}{}", millis()));
    prepare(base, &staging, artifact).await?;
    let _cleanup = RemoveOnDrop(staging.clone());
    let package = staging.join("pacote");
    let digest = download(client, artifact, &package, ctl, emit).await?;

    emit(InstallEvent::Extracting);
    let files = staging.join("files");
    unpack(artifact.archive, &package, &files, ctl).await?;
    let _ = tokio::fs::remove_file(&package).await;
    check(ctl)?;

    // A pasta definitiva antes do teste: no Windows, renomear uma pasta logo depois de rodar algo dela pode falhar.
    let placed = place(base, &files, artifact).await?;
    let target_guard = RemoveOnDrop(placed.target.clone());
    let exe = placed.target.join(&placed.exe_rel);

    emit(InstallEvent::Checking);
    let check_path = placed.path_dirs.iter().map(|d| placed.target.join(d)).collect::<Vec<_>>();
    if !probe(exe.clone(), check_path).await {
        return Err(tr!(
            "The downloaded program didn't open on this computer. If your antivirus warned about something, check it and try again.",
            "O programa baixado não abriu neste computador. Se o antivírus avisou algo, confira e tente de novo.",
            "El programa descargado no abrió en esta computadora. Si el antivirus avisó algo, revísalo e inténtalo de nuevo.",
            "Le programme téléchargé ne s'est pas ouvert sur cet ordinateur. Si votre antivirus a signalé quelque chose, vérifiez-le et réessayez.",
            "下载的程序无法在这台电脑上打开。如果杀毒软件发出了警告，请检查后再试。",
            "ダウンロードしたプログラムがこのコンピューターで開きませんでした。ウイルス対策ソフトが何か警告していたら、確認してからもう一度お試しください。"
        )
        .into());
    }

    let manifest = Manifest {
        version: artifact.version.clone(),
        dir: placed.dir_name.clone(),
        executable: to_slash(&placed.exe_rel),
        path_dirs: placed.path_dirs.iter().map(|d| to_slash(d)).collect(),
        source: artifact.source.clone(),
        digest,
    };
    // O teste pode levar até 30 segundos: um cancelamento nesse meio não pode virar instalação.
    check(ctl)?;
    commit(base, &manifest).await?;
    target_guard.disarm();
    remove_old_versions(base.to_owned(), placed.dir_name).await;
    Ok(exe)
}

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tokio::task::spawn_blocking(work).await.map_err(|e| e.to_string())
}

fn too_big() -> String {
    let mb = MAX_DOWNLOAD / (1024 * 1024);
    tr!(
        format!("The download went over {mb} MB, much more than expected for this program, so I stopped. Try again later."),
        format!("O download passou de {mb} MB, bem mais que o esperado para este programa, então parei. Tente de novo mais tarde."),
        format!("La descarga pasó de {mb} MB, mucho más de lo esperado para este programa, así que me detuve. Inténtalo de nuevo más tarde."),
        format!("Le téléchargement a dépassé {mb} Mo, bien plus que prévu pour ce programme, alors je l'ai arrêté. Réessayez plus tard."),
        format!("下载超过了 {mb} MB，远超这个程序的预期大小，所以我停止了。请稍后再试。"),
        format!("ダウンロードが {mb} MB を超え、このプログラムとしては大きすぎるため止めました。しばらくしてからもう一度お試しください。")
    )
}

async fn prepare(base: &Path, staging: &Path, artifact: &Artifact) -> Result<(), String> {
    let (base, staging) = (base.to_owned(), staging.to_owned());
    let (size, unpacked) = (artifact.size, artifact.unpacked);
    blocking(move || {
        std::fs::create_dir_all(&base).map_err(|e| {
            tr!(
                format!("Couldn't create the program's folder: {e}"),
                format!("Não consegui criar a pasta do programa: {e}"),
                format!("No pude crear la carpeta del programa: {e}"),
                format!("Impossible de créer le dossier du programme : {e}"),
                format!("无法创建程序文件夹：{e}"),
                format!("プログラムのフォルダーを作成できませんでした：{e}")
            )
        })?;
        remove_leftovers(&base);
        check_space(&base, size, unpacked)?;
        std::fs::create_dir_all(&staging).map_err(|e| {
            tr!(
                format!("Couldn't create the download folder: {e}"),
                format!("Não consegui criar a pasta do download: {e}"),
                format!("No pude crear la carpeta de la descarga: {e}"),
                format!("Impossible de créer le dossier de téléchargement : {e}"),
                format!("无法创建下载文件夹：{e}"),
                format!("ダウンロード用のフォルダーを作成できませんでした：{e}")
            )
        })
    })
    .await?
}

async fn unpack(archive: Archive, package: &Path, files: &Path, ctl: &InstallCtl) -> Result<(), String> {
    let flag = Arc::new(AtomicBool::new(false));
    let extracting = {
        let (package, files, flag) = (package.to_owned(), files.to_owned(), flag.clone());
        tokio::task::spawn_blocking(move || extract(archive, &package, &files, &flag))
    };
    tokio::select! {
        r = extracting => r.map_err(|e| e.to_string())?,
        _ = ctl.cancelled() => {
            flag.store(true, Ordering::SeqCst);
            Err(CANCELLED.into())
        }
    }
}

struct Placed {
    dir_name: String,
    target: PathBuf,
    exe_rel: PathBuf,
    path_dirs: Vec<PathBuf>,
}

async fn place(base: &Path, files: &Path, artifact: &Artifact) -> Result<Placed, String> {
    let (base, files, version) = (base.to_owned(), files.to_owned(), artifact.version.clone());
    let (exe_names, path_names) = (artifact.exe_names, artifact.path_dirs);
    blocking(move || {
        let exe_rel = find_file(&files, exe_names).ok_or(tr!(
            "The downloaded package doesn't have the expected program. Use the install page.",
            "O pacote baixado não tem o programa esperado. Use a página de instalação.",
            "El paquete descargado no tiene el programa esperado. Usa la página de instalación.",
            "Le paquet téléchargé ne contient pas le programme attendu. Utilisez la page d'installation.",
            "下载的软件包中没有预期的程序。请使用安装页面。",
            "ダウンロードしたパッケージに目的のプログラムが入っていません。インストール ページを使ってください。"
        ))?;
        let path_dirs: Vec<PathBuf> = path_names.iter().filter_map(|name| find_dir(&files, name)).collect();
        let dir_name = free_name(&base, &version);
        let target = base.join(&dir_name);
        std::fs::rename(&files, &target).map_err(|e| {
            tr!(
                format!("Couldn't save the program: {e}"),
                format!("Não consegui guardar o programa: {e}"),
                format!("No pude guardar el programa: {e}"),
                format!("Impossible d'enregistrer le programme : {e}"),
                format!("无法保存程序：{e}"),
                format!("プログラムを保存できませんでした：{e}")
            )
        })?;
        Ok(Placed { dir_name, target, exe_rel, path_dirs })
    })
    .await?
}

async fn commit(base: &Path, manifest: &Manifest) -> Result<(), String> {
    let fail = |e: std::io::Error| {
        tr!(
            format!("Couldn't save the program: {e}"),
            format!("Não consegui guardar o programa: {e}"),
            format!("No pude guardar el programa: {e}"),
            format!("Impossible d'enregistrer le programme : {e}"),
            format!("无法保存程序：{e}"),
            format!("プログラムを保存できませんでした：{e}")
        )
    };
    let tmp = base.join(format!("{MANIFEST}.tmp"));
    tokio::fs::write(&tmp, serde_json::to_vec_pretty(manifest).map_err(|e| e.to_string())?).await.map_err(fail)?;
    tokio::fs::rename(&tmp, base.join(MANIFEST)).await.map_err(fail)
}

/// Melhor esforço: uma delas pode estar rodando.
async fn remove_old_versions(base: PathBuf, keep: String) {
    let _ = blocking(move || {
        if let Ok(entries) = std::fs::read_dir(&base) {
            for entry in entries.flatten() {
                if entry.path().is_dir() && entry.file_name() != keep.as_str() {
                    let _ = std::fs::remove_dir_all(entry.path());
                }
            }
        }
    })
    .await;
}

fn remove_leftovers(base: &Path) {
    if let Ok(entries) = std::fs::read_dir(base) {
        for entry in entries.flatten() {
            if entry.file_name().to_string_lossy().starts_with(STAGING_PREFIX) {
                let _ = std::fs::remove_dir_all(entry.path());
            }
        }
    }
}

fn check_space(base: &Path, size: Option<u64>, unpacked: Option<u64>) -> Result<(), String> {
    let download = size.or(unpacked.map(|u| u / 2)).unwrap_or(250 * 1024 * 1024);
    let unpacked = unpacked.unwrap_or(download.saturating_mul(3));
    let need = download.saturating_add(unpacked).saturating_add(SPACE_MARGIN);
    let Ok(disks) = sysinfo::Disks::new_with_refreshed_list() else { return Ok(()) };
    let free =
        (&disks).into_iter().filter(|d| base.starts_with(d.mount_point())).max_by_key(|d| d.mount_point().as_os_str().len()).map(|d| d.available_space());
    match free {
        Some(free) if free < need => {
            let mb = need / (1024 * 1024);
            Err(tr!(
                format!("Not enough disk space: the program needs about {mb} MB free."),
                format!("Falta espaço no disco: o programa precisa de uns {mb} MB livres."),
                format!("Falta espacio en el disco: el programa necesita unos {mb} MB libres."),
                format!("Pas assez d'espace disque : le programme a besoin d'environ {mb} Mo libres."),
                format!("磁盘空间不足：程序需要大约 {mb} MB 的可用空间。"),
                format!("ディスクの空き容量が足りません：プログラムには約 {mb} MB の空きが必要です。")
            ))
        }
        _ => Ok(()),
    }
}

async fn download(client: &reqwest::Client, artifact: &Artifact, file: &Path, ctl: &InstallCtl, emit: &impl Fn(InstallEvent)) -> Result<String, String> {
    let resp = tokio::select! {
        r = client.get(&artifact.url).send() => r.map_err(network_error)?,
        _ = ctl.cancelled() => return Err(CANCELLED.into()),
    };
    if !resp.status().is_success() {
        let code = resp.status().as_u16();
        return Err(tr!(
            format!("The download failed (the server answered {code}). Try again later."),
            format!("O download falhou (o servidor respondeu {code}). Tente de novo mais tarde."),
            format!("La descarga falló (el servidor respondió {code}). Inténtalo de nuevo más tarde."),
            format!("Le téléchargement a échoué (le serveur a répondu {code}). Réessayez plus tard."),
            format!("下载失败（服务器返回了 {code}）。请稍后再试。"),
            format!("ダウンロードに失敗しました（サーバーの応答：{code}）。しばらくしてからもう一度お試しください。")
        ));
    }
    let total = resp.content_length().or(artifact.size);
    if total.is_some_and(|t| t > MAX_DOWNLOAD) {
        return Err(too_big());
    }
    let mut out = tokio::io::BufWriter::new(tokio::fs::File::create(file).await.map_err(|e| {
        tr!(
            format!("Couldn't save the download: {e}"),
            format!("Não consegui gravar o download: {e}"),
            format!("No pude guardar la descarga: {e}"),
            format!("Impossible d'enregistrer le téléchargement : {e}"),
            format!("无法保存下载的文件：{e}"),
            format!("ダウンロードを保存できませんでした：{e}")
        )
    })?);
    let mut hasher = Hasher::new(artifact.expected.as_ref());
    let mut stream = resp.bytes_stream();
    let mut received = 0u64;
    let mut last = Instant::now();
    emit(InstallEvent::Downloading { version: artifact.version.clone(), received, total });
    loop {
        let chunk = tokio::select! {
            c = stream.next() => c,
            _ = ctl.cancelled() => return Err(CANCELLED.into()),
        };
        match chunk {
            Some(Ok(bytes)) => {
                // Sem tamanho anunciado (ou com um falso), o teto vale pelo que de fato chega.
                if received + bytes.len() as u64 > MAX_DOWNLOAD {
                    return Err(too_big());
                }
                hasher.update(&bytes);
                out.write_all(&bytes).await.map_err(|e| write_error(&e))?;
                received += bytes.len() as u64;
                if last.elapsed() >= Duration::from_millis(150) {
                    last = Instant::now();
                    emit(InstallEvent::Downloading { version: artifact.version.clone(), received, total });
                }
            }
            Some(Err(e)) => return Err(network_error(e)),
            None => break,
        }
    }
    out.flush().await.map_err(|e| write_error(&e))?;
    emit(InstallEvent::Downloading { version: artifact.version.clone(), received, total });
    if total.is_some_and(|t| t != received) {
        return Err(tr!(
            "The download is incomplete. Try again.",
            "O download veio incompleto. Tente de novo.",
            "La descarga llegó incompleta. Inténtalo de nuevo.",
            "Le téléchargement est incomplet. Réessayez.",
            "下载不完整。请再试一次。",
            "ダウンロードが不完全です。もう一度お試しください。"
        )
        .into());
    }

    emit(InstallEvent::Verifying);
    let (matches, digest) = hasher.finish(artifact.expected.as_ref());
    if !matches {
        return Err(tr!(
            "The downloaded file doesn't match what the maker published, so it wasn't installed. Try again later.",
            "O arquivo baixado não confere com o que o fabricante publicou, então não foi instalado. Tente de novo mais tarde.",
            "El archivo descargado no coincide con lo que publicó el fabricante, así que no se instaló. Inténtalo de nuevo más tarde.",
            "Le fichier téléchargé ne correspond pas à ce que l'éditeur a publié, il n'a donc pas été installé. Réessayez plus tard.",
            "下载的文件与开发商发布的不一致，所以没有安装。请稍后再试。",
            "ダウンロードしたファイルが開発元の公開内容と一致しないため、インストールしませんでした。しばらくしてからもう一度お試しください。"
        )
        .into());
    }
    Ok(digest)
}

fn write_error(e: &std::io::Error) -> String {
    if e.raw_os_error() == Some(112) {
        tr!(
            "The disk filled up during the download.",
            "O disco encheu durante o download.",
            "El disco se llenó durante la descarga.",
            "Le disque s'est rempli pendant le téléchargement.",
            "下载过程中磁盘满了。",
            "ダウンロード中にディスクがいっぱいになりました。"
        )
        .into()
    } else {
        tr!(
            format!("Couldn't save the download: {e}"),
            format!("Não consegui gravar o download: {e}"),
            format!("No pude guardar la descarga: {e}"),
            format!("Impossible d'enregistrer le téléchargement : {e}"),
            format!("无法保存下载的文件：{e}"),
            format!("ダウンロードを保存できませんでした：{e}")
        )
    }
}

enum Hasher {
    Sha512(Sha512),
    Sha256(Sha256),
}

impl Hasher {
    fn new(expected: Option<&Expected>) -> Self {
        match expected {
            Some(Expected::Sha512(_)) => Self::Sha512(Sha512::new()),
            _ => Self::Sha256(Sha256::new()),
        }
    }

    fn update(&mut self, bytes: &[u8]) {
        match self {
            Self::Sha512(h) => h.update(bytes),
            Self::Sha256(h) => h.update(bytes),
        }
    }

    fn finish(self, expected: Option<&Expected>) -> (bool, String) {
        match self {
            Self::Sha512(h) => {
                let got = h.finalize().to_vec();
                (matches!(expected, Some(Expected::Sha512(e)) if *e == got), format!("sha512-{}", base64::engine::general_purpose::STANDARD.encode(&got)))
            }
            Self::Sha256(h) => {
                let got = h.finalize().to_vec();
                let ok = match expected {
                    Some(Expected::Sha256(e)) => *e == got,
                    Some(Expected::Sha512(_)) => false,
                    None => true,
                };
                (ok, format!("sha256:{}", encode_hex(&got)))
            }
        }
    }
}

/// Só cria arquivos e pastas comuns, sempre dentro de `dest`.
fn extract(archive: Archive, file: &Path, dest: &Path, cancelled: &AtomicBool) -> Result<(), String> {
    extract_up_to(archive, file, dest, cancelled, MAX_UNPACKED)
}

fn write_limited(reader: impl std::io::Read, target: &Path, written: &mut u64, limit: u64) -> Result<(), String> {
    let mut out = File::create(target).map_err(|e| {
        tr!(
            format!("Couldn't open the downloaded package: {e}"),
            format!("Não consegui abrir o pacote baixado: {e}"),
            format!("No pude abrir el paquete descargado: {e}"),
            format!("Impossible d'ouvrir le paquet téléchargé : {e}"),
            format!("无法打开下载的软件包：{e}"),
            format!("ダウンロードしたパッケージを開けませんでした：{e}")
        )
    })?;
    let left = limit.saturating_sub(*written);
    let copied = std::io::copy(&mut reader.take(left.saturating_add(1)), &mut out).map_err(|e| {
        tr!(
            format!("Couldn't open the downloaded package: {e}"),
            format!("Não consegui abrir o pacote baixado: {e}"),
            format!("No pude abrir el paquete descargado: {e}"),
            format!("Impossible d'ouvrir le paquet téléchargé : {e}"),
            format!("无法打开下载的软件包：{e}"),
            format!("ダウンロードしたパッケージを開けませんでした：{e}")
        )
    })?;
    *written += copied;
    if *written > limit {
        let mb = limit / (1024 * 1024);
        return Err(tr!(
            format!("The downloaded package unpacks to more than {mb} MB, much more than expected, so I stopped."),
            format!("O pacote baixado abre em mais de {mb} MB, bem mais que o esperado, então parei."),
            format!("El paquete descargado se abre en más de {mb} MB, mucho más de lo esperado, así que me detuve."),
            format!("Le paquet téléchargé se décompresse en plus de {mb} Mo, bien plus que prévu, alors je l'ai arrêté."),
            format!("下载的软件包解压后超过 {mb} MB，远超预期，所以我停止了。"),
            format!("ダウンロードしたパッケージは展開すると {mb} MB を超え、想定よりずっと大きいため止めました。")
        ));
    }
    Ok(())
}

fn extract_up_to(archive: Archive, file: &Path, dest: &Path, cancelled: &AtomicBool, limit: u64) -> Result<(), String> {
    let fail = |e: &dyn std::fmt::Display| {
        tr!(
            format!("Couldn't open the downloaded package: {e}"),
            format!("Não consegui abrir o pacote baixado: {e}"),
            format!("No pude abrir el paquete descargado: {e}"),
            format!("Impossible d'ouvrir le paquet téléchargé : {e}"),
            format!("无法打开下载的软件包：{e}"),
            format!("ダウンロードしたパッケージを開けませんでした：{e}")
        )
    };
    std::fs::create_dir_all(dest).map_err(|e| fail(&e))?;
    let input = File::open(file).map_err(|e| fail(&e))?;
    let mut written = 0u64;
    match archive {
        Archive::NpmTgz => {
            let mut tar = tar::Archive::new(flate2::read::GzDecoder::new(std::io::BufReader::new(input)));
            for entry in tar.entries().map_err(|e| fail(&e))? {
                if cancelled.load(Ordering::SeqCst) {
                    return Err(CANCELLED.into());
                }
                let mut entry = entry.map_err(|e| fail(&e))?;
                let path = entry.path().map_err(|e| fail(&e))?.into_owned();
                let Some(rel) = inside(&path, 1) else { continue };
                let target = dest.join(rel);
                match entry.header().entry_type() {
                    tar::EntryType::Directory => std::fs::create_dir_all(&target).map_err(|e| fail(&e))?,
                    tar::EntryType::Regular | tar::EntryType::Continuous => {
                        if let Some(parent) = target.parent() {
                            std::fs::create_dir_all(parent).map_err(|e| fail(&e))?;
                        }
                        write_limited(&mut entry, &target, &mut written, limit)?;
                    }
                    _ => {}
                }
            }
        }
        Archive::Zip => {
            let mut zip = zip::ZipArchive::new(std::io::BufReader::new(input)).map_err(|e| fail(&e))?;
            for i in 0..zip.len() {
                if cancelled.load(Ordering::SeqCst) {
                    return Err(CANCELLED.into());
                }
                let mut item = zip.by_index(i).map_err(|e| fail(&e))?;
                let Some(rel) = item.enclosed_name().and_then(|p| inside(&p, 0)) else { continue };
                let target = dest.join(rel);
                if item.is_dir() {
                    std::fs::create_dir_all(&target).map_err(|e| fail(&e))?;
                } else if item.is_file() {
                    if let Some(parent) = target.parent() {
                        std::fs::create_dir_all(parent).map_err(|e| fail(&e))?;
                    }
                    write_limited(&mut item, &target, &mut written, limit)?;
                }
            }
        }
    }
    Ok(())
}

fn inside(path: &Path, skip: usize) -> Option<PathBuf> {
    let mut parts = Vec::new();
    for (i, component) in path.components().enumerate() {
        match component {
            Component::Normal(part) if i >= skip => parts.push(part),
            Component::Normal(_) | Component::CurDir => {}
            _ => return None,
        }
    }
    (!parts.is_empty()).then(|| parts.iter().collect())
}

fn find_file(dir: &Path, names: &[&str]) -> Option<PathBuf> {
    let all = walk(dir);
    names.iter().find_map(|name| all.iter().find(|(p, is_dir)| !is_dir && p.file_name().is_some_and(|f| f.eq_ignore_ascii_case(name))).map(|(p, _)| p.clone()))
}

fn find_dir(dir: &Path, name: &str) -> Option<PathBuf> {
    walk(dir).into_iter().find(|(p, is_dir)| *is_dir && p.file_name().is_some_and(|f| f.eq_ignore_ascii_case(name))).map(|(p, _)| p)
}

fn walk(dir: &Path) -> Vec<(PathBuf, bool)> {
    let mut out = Vec::new();
    let mut queue = std::collections::VecDeque::from([(PathBuf::new(), 0usize)]);
    while let Some((rel, depth)) = queue.pop_front() {
        let Ok(entries) = std::fs::read_dir(dir.join(&rel)) else { continue };
        for entry in entries.flatten() {
            let child = rel.join(entry.file_name());
            let is_dir = entry.file_type().is_ok_and(|t| t.is_dir());
            if is_dir && depth < 8 {
                queue.push_back((child.clone(), depth + 1));
            }
            out.push((child, is_dir));
        }
    }
    out
}

fn free_name(base: &Path, version: &str) -> String {
    let taken = |name: &str| base.join(name).exists() && std::fs::remove_dir_all(base.join(name)).is_err();
    if !taken(version) { version.to_owned() } else { format!("{version}-{}", millis()) }
}

fn to_slash(path: &Path) -> String {
    path.components().map(|c| c.as_os_str().to_string_lossy()).collect::<Vec<_>>().join("/")
}

fn millis() -> u128 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or_default()
}

struct RemoveOnDrop(PathBuf);

impl RemoveOnDrop {
    fn disarm(self) {
        std::mem::forget(self);
    }
}

impl Drop for RemoveOnDrop {
    /// Renomeia antes (rápido) e apaga numa thread; se o app fechar no meio, `remove_leftovers` termina.
    fn drop(&mut self) {
        let dir = std::mem::take(&mut self.0);
        let Ok(runtime) = tokio::runtime::Handle::try_current() else {
            let _ = std::fs::remove_dir_all(&dir);
            prune_program_dir(&program_roots(), &dir);
            return;
        };
        let trash = dir.with_file_name(format!("{STAGING_PREFIX}lixo-{}", millis()));
        let doomed = if std::fs::rename(&dir, &trash).is_ok() { trash } else { dir };
        drop(runtime.spawn_blocking(move || {
            let _ = std::fs::remove_dir_all(&doomed);
            prune_program_dir(&program_roots(), &doomed);
        }));
    }
}

fn program_roots() -> Vec<&'static Path> {
    [&ROOT, &RUNTIME].into_iter().filter_map(|root| root.get().map(PathBuf::as_path)).collect()
}

/// Uma instalação cancelada ou que falhou não deixa nem a pasta do programa, se ela ficou vazia.
/// Só a pasta de um programa logo abaixo de uma raiz: `remove_dir` recusa uma pasta com qualquer coisa dentro.
fn prune_program_dir(roots: &[&Path], removed: &Path) {
    if let Some(base) = removed.parent()
        && base.parent().is_some_and(|parent| roots.contains(&parent))
    {
        let _ = std::fs::remove_dir(base);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn digests() {
        let good = base64::engine::general_purpose::STANDARD.encode([7u8; 64]);
        assert_eq!(parse_integrity(&format!("sha1-abc sha512-{good}")), Ok(Expected::Sha512(vec![7; 64])));
        assert!(parse_integrity("sha1-abc").is_err());
        assert!(parse_integrity("sha512-curto").is_err());
        let hex = "320724849138e08ab7dbb4686f2c1a21eb0fe9607658eb668851e16e16c428b2";
        assert_eq!(parse_github_digest(&format!("sha256:{hex}")), Ok(Expected::Sha256(decode_hex(hex).unwrap())));
        assert!(parse_github_digest("md5:00").is_err());
        assert!(parse_github_digest("sha256:zz").is_err());
        assert_eq!(encode_hex(&decode_hex(hex).unwrap()), hex);
    }

    #[test]
    fn digest_from_release_page() {
        let hex = "de7196fff446bd7cc853f14b31f7cb6976fd67efec94a8fc9ee16d92f7581093";
        let other = "70267399fe65711c07d066fb6bd350ec9703d5b4226c06566bf08be32f8db4b0";
        let html = format!(
            r#"<clipboard-copy aria-label="Copy to clipboard digest for agy_cli_windows_arm64.zip" type="button" value="sha256:{other}"></clipboard-copy>
<clipboard-copy aria-label="Copy to clipboard digest for agy_cli_windows_x64.zip" type="button" value="sha256:{hex}" class="x"></clipboard-copy>"#
        );
        assert_eq!(page_digest(&html, "agy_cli_windows_x64.zip"), Some(format!("sha256:{hex}")));
        assert_eq!(page_digest(&html, "agy_cli_windows_arm64.zip"), Some(format!("sha256:{other}")));
        assert_eq!(page_digest(&html, "agy_cli_mac_x64.tar.gz"), None);
        assert_eq!(page_digest(r#"<b aria-label="digest for a.zip">x</b><i value="sha256:00">"#, "a.zip"), None);
    }

    #[test]
    fn hasher_checks() {
        let data = b"opendoo";
        let sha256 = Sha256::digest(data).to_vec();
        let sha512 = Sha512::digest(data).to_vec();
        for (expected, ok) in [
            (Some(Expected::Sha256(sha256.clone())), true),
            (Some(Expected::Sha256(vec![0; 32])), false),
            (Some(Expected::Sha512(sha512)), true),
            (Some(Expected::Sha512(vec![0; 64])), false),
            (None, true),
        ] {
            let mut h = Hasher::new(expected.as_ref());
            h.update(&data[..3]);
            h.update(&data[3..]);
            assert_eq!(h.finish(expected.as_ref()).0, ok, "{expected:?}");
        }
    }

    #[test]
    fn hosts_and_versions() {
        assert!(require_host("https://registry.npmjs.org/x/-/x-1.0.0.tgz", &["registry.npmjs.org"]).is_ok());
        assert!(require_host("http://registry.npmjs.org/x.tgz", &["registry.npmjs.org"]).is_err());
        assert!(require_host("https://registry.npmjs.org.evil.com/x.tgz", &["registry.npmjs.org"]).is_err());
        assert!(require_host("https://downloads.cursor.com/lab/a.zip", &["downloads.cursor.com"]).is_ok());
        assert!(valid_version("2.1.336") && valid_version("2026.12.02-5c6ebdc") && valid_version("1.0.0+build"));
        assert!(!valid_version("../x") && !valid_version("1/2") && !valid_version("") && !valid_version(".hidden"));
    }

    #[test]
    fn paths_stay_inside() {
        assert_eq!(inside(Path::new("package/bin/opencode.exe"), 1), Some(PathBuf::from("bin/opencode.exe")));
        assert_eq!(inside(Path::new("package"), 1), None);
        assert_eq!(inside(Path::new("package/../x"), 1), None);
        assert_eq!(inside(Path::new("/etc/passwd"), 0), None);
        assert_eq!(inside(Path::new("./dist-package/cursor-agent.cmd"), 0), Some(PathBuf::from("dist-package/cursor-agent.cmd")));
        assert!(is_relative_inside("2.1.0/claude.exe") && !is_relative_inside("../x") && !is_relative_inside(r"C:\x") && !is_relative_inside(""));
    }

    #[test]
    fn prunes_only_an_empty_program_dir() {
        let root = std::env::temp_dir().join(format!("opendoo-prune-{}", millis()));
        let _cleanup = RemoveOnDrop(root.clone());
        let (empty, kept, outside) = (root.join("copilot"), root.join("codex"), root.join("copilot").join("a").join(".staging-1"));
        std::fs::create_dir_all(&empty).unwrap();
        std::fs::create_dir_all(kept.join("1.0")).unwrap();

        prune_program_dir(&[&root], &outside);
        assert!(empty.is_dir(), "só a pasta do agente, nunca uma acima dela");
        prune_program_dir(&[], &empty.join(".staging-1"));
        assert!(empty.is_dir(), "sem a pasta do OpenDoo, nada é apagado");
        prune_program_dir(&[&root], &kept.join(".staging-1"));
        assert!(kept.join("1.0").is_dir(), "com uma versão dentro, fica");
        prune_program_dir(&[Path::new("C:/outra"), &root], &empty.join(".staging-1"));
        assert!(!empty.exists());
        assert!(root.is_dir());
    }

    #[test]
    fn extracts_npm_and_zip() {
        let dir = std::env::temp_dir().join(format!("opendoo-extract-{}", millis()));
        let _cleanup = RemoveOnDrop(dir.clone());
        std::fs::create_dir_all(&dir).unwrap();

        let tgz = dir.join("p.tgz");
        {
            let gz = flate2::write::GzEncoder::new(File::create(&tgz).unwrap(), flate2::Compression::fast());
            let mut builder = tar::Builder::new(gz);
            for (name, body) in [("package/bin/tool.exe", &b"exe"[..]), ("package/codex-path/rg.exe", b"rg")] {
                let mut header = tar::Header::new_gnu();
                header.set_size(body.len() as u64);
                header.set_mode(0o755);
                header.set_cksum();
                builder.append_data(&mut header, name, body).unwrap();
            }
            builder.into_inner().unwrap().finish().unwrap();
        }
        let out = dir.join("npm");
        extract(Archive::NpmTgz, &tgz, &out, &AtomicBool::new(false)).unwrap();
        assert_eq!(find_file(&out, &["missing.exe", "TOOL.exe"]), Some(PathBuf::from("bin").join("tool.exe")));
        assert_eq!(find_dir(&out, "codex-path"), Some(PathBuf::from("codex-path")));

        let zip_path = dir.join("p.zip");
        {
            let mut writer = zip::ZipWriter::new(File::create(&zip_path).unwrap());
            let options = zip::write::SimpleFileOptions::default();
            writer.start_file("dist-package/cursor-agent.cmd", options).unwrap();
            std::io::Write::write_all(&mut writer, b"@echo off").unwrap();
            writer.start_file("../escape.txt", options).unwrap();
            std::io::Write::write_all(&mut writer, b"no").unwrap();
            writer.finish().unwrap();
        }
        let out = dir.join("zip");
        extract(Archive::Zip, &zip_path, &out, &AtomicBool::new(false)).unwrap();
        assert_eq!(find_file(&out, &["cursor-agent.cmd"]), Some(PathBuf::from("dist-package").join("cursor-agent.cmd")));
        assert!(!dir.join("escape.txt").exists());
        assert!(extract(Archive::Zip, &zip_path, &dir.join("c"), &AtomicBool::new(true)).is_err());
        let err = extract_up_to(Archive::NpmTgz, &tgz, &dir.join("grande"), &AtomicBool::new(false), 4).unwrap_err();
        assert!(err.contains("more than"), "{err}");
    }

    #[test]
    fn redirects_stay_with_the_maker() {
        for ok in ["registry.npmjs.org", "github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com", "downloads.cursor.com"] {
            assert!(allowed_host(ok), "{ok}");
        }
        for bad in ["evil.com", "downloads.cursor.com.evil.com", "githubusercontent.com.evil.com", "npmjs.org"] {
            assert!(!allowed_host(bad), "{bad}");
        }
    }

    /// Rede real: `cargo test --lib agent_install::tests::github_pages_match_api -- --ignored`
    #[tokio::test]
    #[ignore]
    async fn github_pages_match_api() {
        crate::install_tls();
        let client = client().unwrap();
        let (repo, asset) = ("google-antigravity/antigravity-cli", "agy_cli_windows_x64.zip");
        let release = get_json(&client, &format!("https://api.github.com/repos/{repo}/releases/latest"), Some("application/vnd.github+json")).await.unwrap();
        let api = github_from_api(&release, repo, asset, &["agy.exe"]).unwrap();
        let pages = github_from_pages(&client, repo, asset, &["agy.exe"]).await.unwrap();
        assert_eq!((pages.version, pages.url, pages.expected), (api.version, api.url, api.expected));
    }

    /// Baixa de verdade; `OPENDOO_INSTALL=claude-code,codex` escolhe quais (padrão: opencode).
    #[tokio::test]
    #[ignore]
    async fn real_install() {
        crate::install_tls();
        let dir = std::env::temp_dir().join(format!("opendoo-install-{}", millis()));
        let _ = ROOT.set(dir.clone());
        let _cleanup = RemoveOnDrop(dir.clone());
        let wanted = std::env::var("OPENDOO_INSTALL").unwrap_or_else(|_| "opencode".into());
        for slug in wanted.split(',') {
            let id: AgentId = serde_json::from_value(Value::String(slug.trim().into())).expect("agente");
            let ctl = InstallCtl::default();
            let started = Instant::now();
            let last = std::sync::Mutex::new(String::new());
            let outcome = install(id, &ctl, &|e| {
                let line = match &e {
                    InstallEvent::Downloading { received, total, .. } => format!("download {}/{:?} MB", received / 1_048_576, total.map(|t| t / 1_048_576)),
                    other => serde_json::to_string(other).unwrap(),
                };
                let mut last = last.lock().unwrap();
                if !line.starts_with("download") || started.elapsed().as_secs().is_multiple_of(5) && *last != line {
                    println!("  {slug}: {line}");
                }
                *last = line;
            })
            .await;
            let outcome = outcome.unwrap_or_else(|e| panic!("{slug}: {e}"));
            println!("{slug}: {} em {:?} -> {}", outcome.version, started.elapsed(), outcome.path);
            let m = managed(id).expect("manifesto");
            assert_eq!(m.version, outcome.version);
            assert!(agents::probe_version(&m.exe, id, &m.path_dirs).await.is_some());
            let again = install(id, &InstallCtl::default(), &|_| {}).await.unwrap();
            assert!(!again.updated, "a mesma versão não baixa de novo");
        }
    }
}
