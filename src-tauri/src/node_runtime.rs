//! O Node.js dos MCPs do npm: uma versão fixa, baixada de nodejs.org e conferida pelo sha256 gravado aqui.
//! Fica na pasta do OpenDoo; um Node.js que a pessoa tenha instalado nunca é usado nem tocado.

use std::{
    ffi::OsString,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};

use futures_util::{
    FutureExt,
    future::{BoxFuture, Shared},
};
use tauri::{State, ipc::Channel};
use tokio::{process::Command, sync::watch};

use crate::{
    agent_install::{self, Arch, Artifact, InstallCtl, InstallEvent},
    process,
};

pub const VERSION: &str = "24.24.0";
pub const MAJOR: u32 = 24;
/// Estimativa para conferir o espaço livre antes de baixar; o zip de verdade abre em menos.
const UNPACKED: u64 = 140 * 1024 * 1024;

struct Pinned {
    arch: &'static str,
    sha256: &'static str,
    size: u64,
}

/// Do SHASUMS256.txt de https://nodejs.org/dist/v24.24.0/. Trocar de versão é trocar as três coisas juntas.
const PINNED: [Pinned; 2] = [
    Pinned { arch: "x64", sha256: "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc", size: 37_858_374 },
    Pinned { arch: "arm64", sha256: "e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f", size: 33_985_219 },
];

fn artifact(arch: Arch) -> Artifact {
    let name = match arch {
        Arch::X64 => "x64",
        Arch::Arm64 => "arm64",
    };
    let pinned = PINNED.iter().find(|p| p.arch == name).unwrap_or(&PINNED[0]);
    let url = format!("https://nodejs.org/dist/v{VERSION}/node-v{VERSION}-win-{name}.zip");
    Artifact::pinned_zip(VERSION, url, pinned.sha256, pinned.size, UNPACKED, &["node.exe"], "nodejs.org")
}

pub struct Node {
    pub exe: PathBuf,
    pub npx_cli: PathBuf,
}

impl Node {
    pub fn at(exe: PathBuf) -> Option<Self> {
        let npx_cli = exe.parent()?.join("node_modules").join("npm").join("bin").join("npx-cli.js");
        (exe.is_file() && npx_cli.is_file()).then_some(Self { exe, npx_cli })
    }

    pub fn dir(&self) -> &Path {
        self.exe.parent().unwrap_or(&self.exe)
    }

    /// O `.cmd` que o npm cria para cada pacote chama `node`: este vem antes de qualquer outro no PATH.
    pub fn path_env(&self) -> OsString {
        let mut dirs = vec![self.dir().to_owned()];
        dirs.extend(std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect::<Vec<_>>()).unwrap_or_default());
        std::env::join_paths(dirs).unwrap_or_else(|_| self.dir().as_os_str().to_owned())
    }
}

/// Só a versão fixada: com outra, o próximo `ensure` baixa esta e apaga a antiga.
pub fn ready() -> Option<Node> {
    ready_in(&agent_install::runtime_dir("node")?)
}

fn ready_in(base: &Path) -> Option<Node> {
    let managed = agent_install::managed_at(base)?;
    if managed.version != VERSION {
        return None;
    }
    Node::at(managed.exe)
}

/// O app instalado e o perfil de desenvolvimento (`tauri.conf.json` e `tauri.dev.conf.json`; um teste confere).
const IDENTIFIERS: [&str; 2] = ["app.opendoo.desktop", "app.opendoo.desktop.dev"];

/// O `--npx` roda sem o Tauri, a pedido de um agente: só aceita a pasta do Node.js que o próprio OpenDoo baixou e
/// conferiu, nunca uma pasta qualquer com um `node.exe` dentro.
pub fn verified_at(dir: &Path) -> Option<Node> {
    let local = dirs::data_local_dir()?;
    let bases = IDENTIFIERS.map(|id| local.join(id).join("runtime").join("node"));
    verified_among(dir, &bases)
}

fn verified_among(dir: &Path, bases: &[PathBuf]) -> Option<Node> {
    let asked = std::fs::canonicalize(dir).ok()?;
    bases.iter().filter_map(|base| ready_in(base)).find(|node| std::fs::canonicalize(node.dir()).is_ok_and(|real| real == asked))
}

type Job = Shared<BoxFuture<'static, Result<(), String>>>;

/// Um download só, seja quem for que pediu primeiro: quem chega depois acompanha o mesmo andamento.
#[derive(Default)]
pub struct NodeRuntime(Arc<Inner>);

#[derive(Default)]
struct Inner {
    job: Mutex<Option<Job>>,
    progress: watch::Sender<Option<InstallEvent>>,
}

impl NodeRuntime {
    /// Pronto, devolve logo, sem avisar nada; senão, avisa o andamento até terminar. Falhou: o próximo pedido tenta de novo.
    pub async fn ensure(&self, emit: &impl Fn(InstallEvent)) -> Result<Node, String> {
        if let Some(node) = ready() {
            return Ok(node);
        }
        let job = self.job();
        let mut progress = self.0.progress.subscribe();
        if let Some(event) = progress.borrow_and_update().clone() {
            emit(event);
        }
        let mut job = std::pin::pin!(job);
        loop {
            tokio::select! {
                result = &mut job => {
                    result?;
                    return ready().ok_or_else(not_ready);
                }
                Ok(()) = progress.changed() => {
                    if let Some(event) = progress.borrow_and_update().clone() {
                        emit(event);
                    }
                }
            }
        }
    }

    fn job(&self) -> Job {
        let mut job = self.0.job.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(running) = job.as_ref() {
            return running.clone();
        }
        let inner = self.0.clone();
        // Numa tarefa própria: quem pediu pode desistir (a conversa parou) sem interromper o download.
        let handle = tauri::async_runtime::spawn(async move {
            inner.progress.send_replace(None);
            let result = download(&|event| {
                inner.progress.send_replace(Some(event));
            })
            .await;
            inner.progress.send_replace(None);
            *inner.job.lock().unwrap_or_else(|e| e.into_inner()) = None;
            if let Err(e) = &result {
                log::warn!("node_runtime: o download falhou: {e}");
            }
            result
        });
        let shared = async move { handle.await.map_err(|e| e.to_string())? }.boxed().shared();
        *job = Some(shared.clone());
        shared
    }
}

async fn download(emit: &impl Fn(InstallEvent)) -> Result<(), String> {
    // Outro pedido pode ter acabado de terminar entre o `ready` de quem chamou e este download.
    if ready().is_some() {
        return Ok(());
    }
    let artifact = artifact(Arch::current()?);
    let base = agent_install::runtime_dir("node").ok_or_else(not_ready)?;
    let client = agent_install::client()?;
    let started = std::time::Instant::now();
    agent_install::install_artifact(&client, &base, &artifact, &InstallCtl::default(), emit, |exe, _| async move { works(&exe).await }).await?;
    log::info!("node_runtime: Node.js {VERSION} pronto em {:?}", started.elapsed());
    Ok(())
}

/// Abre de verdade e é a versão fixada: um antivírus pode ter barrado o `node.exe` depois de baixado.
async fn works(exe: &Path) -> bool {
    let mut cmd = Command::new(exe);
    cmd.arg("--version");
    let Some(out) = process::output(&mut cmd, Duration::from_secs(30)).await else { return false };
    out.status.success() && String::from_utf8_lossy(&out.stdout).trim().trim_start_matches('v') == VERSION && Node::at(exe.to_owned()).is_some()
}

fn not_ready() -> String {
    tr!(
        "The tools' engine isn't ready on this computer.",
        "O motor das ferramentas não ficou pronto neste computador.",
        "El motor de las herramientas no quedó listo en esta computadora.",
        "Le moteur des outils n'est pas prêt sur cet ordinateur.",
        "工具引擎在这台电脑上还没有准备好。",
        "このコンピューターではツールのエンジンの準備ができていません。"
    )
    .to_owned()
}

/// O que um pacote pede e esta cópia não cobre: só acontece se o catálogo passar na frente do OpenDoo.
pub fn unsupported(required: u32) -> Option<String> {
    (required > MAJOR).then(|| {
        tr!(
            "This tool needs a newer version of OpenDoo. Update OpenDoo and try again.",
            "Esta ferramenta precisa de uma versão mais nova do OpenDoo. Atualize o OpenDoo e tente de novo.",
            "Esta herramienta necesita una versión más reciente de OpenDoo. Actualiza OpenDoo e inténtalo de nuevo.",
            "Cet outil nécessite une version plus récente d'OpenDoo. Mettez OpenDoo à jour et réessayez.",
            "这个工具需要更新版本的 OpenDoo。请更新 OpenDoo 后再试。",
            "このツールには新しいバージョンの OpenDoo が必要です。OpenDoo を更新して、もう一度お試しください。"
        )
        .to_owned()
    })
}

#[tauri::command]
pub async fn node_prepare(runtime: State<'_, NodeRuntime>, on_event: Channel<InstallEvent>) -> Result<(), String> {
    runtime
        .ensure(&|event| {
            let _ = on_event.send(event);
        })
        .await
        .map(|_| ())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn pins_every_arch() {
        for arch in [Arch::X64, Arch::Arm64] {
            let a = artifact(arch);
            let debug = format!("{a:?}");
            assert!(debug.contains(&format!("https://nodejs.org/dist/v{VERSION}/node-v{VERSION}-win-")), "{debug}");
            assert!(debug.contains("Sha256"), "o hash precisa decodificar: {debug}");
        }
        assert_eq!(PINNED.iter().map(|p| p.arch).collect::<Vec<_>>(), ["x64", "arm64"]);
        assert!(PINNED.iter().all(|p| p.sha256.len() == 64 && p.size > 10 * 1024 * 1024));
        assert_eq!(VERSION.split('.').next().and_then(|m| m.parse().ok()), Some(MAJOR));
    }

    /// O catálogo pede, por MCP do npm, o Node mínimo (`node: N`); a cópia fixada precisa cobrir todos.
    #[test]
    fn covers_the_catalog() {
        let catalog = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../src/data/catalog.ts")).unwrap();
        let wanted: Vec<u32> = catalog
            .split("kind: \"npm\"")
            .skip(1)
            .filter_map(|entry| entry.split_once("node: ")?.1.split(|c: char| !c.is_ascii_digit()).next()?.parse().ok())
            .collect();
        assert_eq!(wanted.len(), crate::mcp::NPM_PACKAGES.len(), "{wanted:?}");
        assert!(wanted.iter().all(|&n| unsupported(n).is_none()), "{wanted:?} > {MAJOR}");
        assert!(unsupported(MAJOR + 1).is_some());
    }

    #[test]
    fn finds_only_a_whole_copy() {
        let dir = std::env::temp_dir().join(format!("opendoo-node-{}", std::process::id()));
        let exe = dir.join("node.exe");
        std::fs::create_dir_all(dir.join("node_modules/npm/bin")).unwrap();
        std::fs::write(&exe, b"").unwrap();
        assert!(Node::at(exe.clone()).is_none(), "sem o npx não serve");
        std::fs::write(dir.join("node_modules/npm/bin/npx-cli.js"), b"").unwrap();
        let node = Node::at(exe).expect("cópia inteira");
        assert_eq!(node.dir(), dir);
        let path = node.path_env();
        assert_eq!(std::env::split_paths(&path).next(), Some(dir.clone()));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn npx_takes_only_the_verified_copy() {
        let root = std::env::temp_dir().join(format!("opendoo-node-verified-{}", std::process::id()));
        let base = root.join("runtime").join("node");
        let copy = base.join("v");
        std::fs::create_dir_all(copy.join("node_modules/npm/bin")).unwrap();
        std::fs::write(copy.join("node.exe"), b"").unwrap();
        std::fs::write(copy.join("node_modules/npm/bin/npx-cli.js"), b"").unwrap();
        let manifest = |version: &str| json!({ "version": version, "dir": "v", "executable": "node.exe", "source": "t", "digest": "t" }).to_string();
        std::fs::write(base.join("current.json"), manifest(VERSION)).unwrap();
        let bases = [base.clone()];
        assert!(verified_among(&copy, &bases).is_some());

        let stray = root.join("outro");
        std::fs::create_dir_all(stray.join("node_modules/npm/bin")).unwrap();
        std::fs::write(stray.join("node.exe"), b"").unwrap();
        std::fs::write(stray.join("node_modules/npm/bin/npx-cli.js"), b"").unwrap();
        assert!(Node::at(stray.join("node.exe")).is_some() && verified_among(&stray, &bases).is_none(), "uma pasta qualquer com node.exe");
        assert!(verified_among(&root.join("nada"), &bases).is_none());

        std::fs::write(base.join("current.json"), manifest("1.0.0")).unwrap();
        assert!(verified_among(&copy, &bases).is_none(), "outra versão");
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn identifiers_match_the_configs() {
        for (file, id) in [(include_str!("../tauri.conf.json"), IDENTIFIERS[0]), (include_str!("../tauri.dev.conf.json"), IDENTIFIERS[1])] {
            let conf: serde_json::Value = serde_json::from_str(file).unwrap();
            assert_eq!(conf["identifier"], id);
        }
    }

    /// Baixa de verdade (uns 36 MB): `cargo test --lib node_runtime::tests::real_download -- --ignored --nocapture`.
    #[tokio::test]
    #[ignore]
    async fn real_download() {
        crate::install_tls();
        let dir = std::env::temp_dir().join(format!("opendoo-node-real-{}", std::process::id()));
        let artifact = artifact(Arch::current().unwrap());
        let client = agent_install::client().unwrap();
        let probe = |exe: PathBuf, _| async move { works(&exe).await };
        let exe = agent_install::install_artifact(&client, &dir, &artifact, &InstallCtl::default(), &|e| println!("{e:?}"), probe).await.unwrap();
        let managed = agent_install::managed_at(&dir).expect("manifesto");
        assert_eq!((managed.version.as_str(), managed.exe), (VERSION, exe));
        let _ = std::fs::remove_dir_all(dir);
    }
}
