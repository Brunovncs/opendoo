//! Abrir coisas fora do OpenDoo: programas do Windows pelo caminho completo, endereços no navegador padrão e arquivos
//! no Explorador. Nada passa pelo shell.

use std::path::{Path, PathBuf};

use crate::process;

/// Um programa do Windows pelo caminho completo (%SystemRoot%), e não pelo PATH: o Windows pode estar em outro
/// disco, e um homônimo na pasta atual ou no PATH não deve rodar no lugar.
#[cfg(windows)]
pub fn windows_exe(relative: &str) -> PathBuf {
    std::env::var_os("SystemRoot").map(PathBuf::from).unwrap_or_else(|| PathBuf::from(r"C:\Windows")).join(relative)
}

#[cfg(windows)]
pub fn system32(exe: &str) -> PathBuf {
    windows_exe(&format!(r"System32\{exe}"))
}

/// Abre um endereço `https` no navegador padrão.
pub fn open_https(url: &str) -> Result<(), String> {
    let parsed = url::Url::parse(url).map_err(|_| tr!("Invalid address.", "Endereço inválido.", "Dirección no válida.").to_owned())?;
    if parsed.scheme() != "https" || parsed.host_str().is_none() {
        return Err(tr!("I only open https addresses.", "Só abro endereços https.", "Solo abro direcciones https.").into());
    }
    #[cfg(windows)]
    let mut cmd = {
        let mut cmd = std::process::Command::new(system32("rundll32.exe"));
        cmd.args(["url.dll,FileProtocolHandler", parsed.as_str()]);
        cmd
    };
    #[cfg(not(windows))]
    let mut cmd = {
        let mut cmd = std::process::Command::new(if cfg!(target_os = "macos") { "open" } else { "xdg-open" });
        cmd.arg(parsed.as_str());
        cmd
    };
    process::std_hidden(&mut cmd).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Abre um endereço no navegador padrão: a página de instalação de um agente, ou o login que o CLI mostrou.
#[tauri::command]
pub async fn open_link(url: String) -> Result<(), String> {
    open_https(&url)
}

/// Abre o arquivo no programa padrão ou, com `select`, mostra a pasta dele com o arquivo selecionado.
#[cfg(windows)]
pub fn explorer(path: &Path, select: bool) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    // Caminho do Windows não tem aspas: entre aspas, ele chega inteiro ao Explorador.
    let full = path.display().to_string();
    let shown = full.strip_prefix(r"\\?\").unwrap_or(&full);
    let arg = if select { format!("/select,\"{shown}\"") } else { format!("\"{shown}\"") };
    let mut cmd = std::process::Command::new(windows_exe("explorer.exe"));
    cmd.raw_arg(arg);
    process::std_hidden(&mut cmd).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(not(windows))]
pub fn explorer(path: &Path, select: bool) -> Result<(), String> {
    let target = if select { path.parent().unwrap_or(path) } else { path };
    std::process::Command::new(if cfg!(target_os = "macos") { "open" } else { "xdg-open" }).arg(target).spawn().map(|_| ()).map_err(|e| e.to_string())
}
