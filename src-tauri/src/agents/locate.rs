//! Encontrar o programa do agente: PATH (com o do registro), pastas comuns e a cópia do OpenDoo.

use super::*;

// ---------- Encontrar o programa ----------

/// Troca `%VAR%` pelo valor da variável. Uma variável que não existe fica como está.
fn expand_env(value: &str) -> String {
    let mut out = String::new();
    let mut rest = value;
    while let Some(start) = rest.find('%') {
        out.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        match after.find('%') {
            Some(end) => {
                let name = &after[..end];
                match std::env::var(name) {
                    Ok(v) if !name.is_empty() => out.push_str(&v),
                    _ => {
                        out.push('%');
                        out.push_str(name);
                        out.push('%');
                    }
                }
                rest = &after[end + 1..];
            }
            None => {
                out.push('%');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

fn expand_home(value: &str) -> PathBuf {
    let value = expand_env(value);
    match value.strip_prefix('~') {
        Some(rest) => crate::places::home().join(rest.trim_start_matches(['\\', '/'])),
        None => PathBuf::from(value),
    }
}

/// As pastas do PATH. No Windows inclui o PATH gravado no registro: um CLI instalado com o OpenDoo aberto aparece sem
/// precisar reiniciar o app.
fn search_dirs() -> Vec<PathBuf> {
    let mut entries: Vec<String> = std::env::var("PATH").map(|p| std::env::split_paths(&p).map(|d| d.display().to_string()).collect()).unwrap_or_default();
    #[cfg(windows)]
    {
        use winreg::{RegKey, enums::*};
        let keys = [
            (RegKey::predef(HKEY_CURRENT_USER), "Environment"),
            (RegKey::predef(HKEY_LOCAL_MACHINE), r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
        ];
        for (root, path) in keys {
            if let Ok(value) = root.open_subkey(path).and_then(|k| k.get_value::<String, _>("Path")) {
                entries.extend(value.split(';').map(expand_env));
            }
        }
    }
    let mut seen = std::collections::HashSet::new();
    entries.into_iter().map(|e| e.trim().trim_matches('"').to_owned()).filter(|e| !e.is_empty() && seen.insert(e.to_lowercase())).map(PathBuf::from).collect()
}

/// Um agente encontrado neste computador. Procurado uma vez por comando e fora da thread do async: a busca lê o
/// registro, o disco e o current.json da cópia do OpenDoo.
#[derive(Clone, Debug)]
pub(super) struct Located {
    pub(super) id: AgentId,
    pub(super) exe: PathBuf,
    /// A cópia que o OpenDoo instalou (pode atualizar e remover).
    pub(super) managed: bool,
    /// O PATH dos processos do agente (`child_path`).
    pub(super) path: Option<OsString>,
}

impl Located {
    pub(super) async fn find(id: AgentId) -> Option<Self> {
        tokio::task::spawn_blocking(move || Self::find_now(id)).await.ok().flatten()
    }

    /// Primeiro a instalação da própria pessoa (PATH e pastas comuns); se não houver, a cópia que o OpenDoo instalou.
    pub(super) fn find_now(id: AgentId) -> Option<Self> {
        let dirs = search_dirs();
        let copy = crate::agent_install::managed(id);
        let exe = find_installed(id, &dirs).or_else(|| copy.as_ref().map(|m| m.exe.clone()))?;
        let extra = copy.filter(|m| m.exe == exe).map(|m| m.path_dirs);
        let path = child_path(extra.as_deref().unwrap_or_default(), &dirs);
        Some(Self { id, exe, managed: extra.is_some(), path })
    }

    pub(super) fn command(&self) -> Command {
        command_with_path(&self.exe, self.id, self.path.as_deref())
    }
}

/// O PATH de um processo do agente: `extra` na frente (pastas que vêm com a cópia do OpenDoo) e depois as do PATH e do
/// registro. As do registro fazem valer, sem reiniciar o app, um programa instalado com o OpenDoo aberto (o Node que
/// um `claude.cmd` chama).
fn child_path(extra: &[PathBuf], dirs: &[PathBuf]) -> Option<OsString> {
    std::env::join_paths(extra.iter().chain(dirs)).ok()
}

/// Procura só nas pastas locais do PATH: olhar uma pasta de rede pode travar a busca e entrega a identidade do Windows
/// ao servidor.
fn find_installed(id: AgentId, dirs: &[PathBuf]) -> Option<PathBuf> {
    let spec = spec(id);
    let exts: &[&str] = if cfg!(windows) { &[".exe", ".cmd", ".bat"] } else { &[""] };
    for dir in dirs.iter().filter(|d| !crate::tools::paths::is_network(d)) {
        for name in spec.commands {
            for ext in exts {
                let candidate = dir.join(format!("{name}{ext}"));
                if candidate.is_file() && !is_impostor(&candidate) {
                    return Some(candidate);
                }
            }
        }
    }
    spec.fallbacks.iter().map(|f| expand_home(f)).find(|p| p.is_file())
}

/// Programas com o mesmo nome que não são o CLI: o VS Code põe um `copilot.exe` no PATH que só abre o editor.
fn is_impostor(path: &Path) -> bool {
    path.components().any(|c| c.as_os_str().eq_ignore_ascii_case("copilot-shim"))
}

/// `path`, quando houver, substitui o PATH herdado.
fn command_with_path(exe: &Path, id: AgentId, path: Option<&OsStr>) -> Command {
    let mut cmd = Command::new(exe);
    for (k, v) in spec(id).env {
        cmd.env(k, v);
    }
    if let Some(path) = path {
        cmd.env("PATH", path);
    }
    process::hidden(&mut cmd);
    cmd
}

/// O primeiro "X.Y.Z" do texto.
pub fn parse_version(text: &str) -> Option<String> {
    text.split(|c: char| !(c.is_ascii_digit() || c == '.'))
        .find(|part| part.split('.').filter(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit())).count() >= 3 && !part.starts_with('.'))
        .map(|v| v.trim_end_matches('.').to_owned())
}

/// A versão de um programa recém-baixado, antes de ele virar a cópia do OpenDoo. `extra_path` vai na frente do PATH.
pub async fn probe_version(exe: &Path, id: AgentId, extra_path: &[PathBuf]) -> Option<String> {
    let current = std::env::var_os("PATH").unwrap_or_default();
    let path = std::env::join_paths(extra_path.iter().cloned().chain(std::env::split_paths(&current))).ok();
    version_of(&mut command_with_path(exe, id, path.as_deref())).await
}

pub(super) async fn version_of(cmd: &mut Command) -> Option<String> {
    cmd.arg("--version");
    let out = process::output(cmd, VERSION_TIMEOUT).await?;
    parse_version(&String::from_utf8_lossy(&out.stdout)).or_else(|| parse_version(&String::from_utf8_lossy(&out.stderr)))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// As pastas da cópia do OpenDoo vão na frente do PATH do agente, seguidas das do PATH e do registro.
    #[test]
    fn child_path_puts_the_copy_first() {
        let dirs = [r"C:\copia\node", r"C:\Windows", r"C:\nova"].map(PathBuf::from);
        let path = child_path(&dirs[..1], &dirs[1..]).unwrap();
        assert_eq!(std::env::split_paths(&path).collect::<Vec<_>>(), dirs);
    }

    #[test]
    fn versions() {
        assert_eq!(parse_version("2.1.336 (Claude Code)").as_deref(), Some("2.1.336"));
        assert_eq!(parse_version("codex-cli 0.153.4").as_deref(), Some("0.153.4"));
        assert_eq!(parse_version("1.5.18\n").as_deref(), Some("1.5.18"));
        assert_eq!(parse_version("Copilot CLI v1.2.3").as_deref(), Some("1.2.3"));
        assert_eq!(parse_version("sem versão"), None);
    }

    #[test]
    fn env_expansion() {
        // SAFETY: o teste roda sozinho nesta variável, que nenhum outro teste lê.
        unsafe { std::env::set_var("OPENDOO_TEST_DIR", r"C:\x") };
        assert_eq!(expand_env(r"%OPENDOO_TEST_DIR%\bin"), r"C:\x\bin");
        assert_eq!(expand_env(r"%NAO_EXISTE_OPENDOO%\bin"), r"%NAO_EXISTE_OPENDOO%\bin");
        assert_eq!(expand_env("100%"), "100%");
    }
}
