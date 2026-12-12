//! Roda como administrador um script que o agenticdisk gerou, pelo pedido de elevação do próprio Windows
//! ([decision 36](../../docs/decisions.md)). Só um `.ps1` da pasta de scripts dele, e só com o conteúdo que a pessoa viu.

use std::path::{Path, PathBuf};

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};

use crate::runs::CmdError;

const MAX_SCRIPT: u64 = 512 * 1024;

#[derive(Serialize, Debug)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct AdminScript {
    pub text: String,
    pub sha256: String,
}

fn scripts_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("mcp").join("data").join("agenticdisk").join("scripts"))
}

fn not_allowed() -> String {
    tr!(
        "OpenDoo only runs the scripts that agenticdisk made in this conversation.",
        "O OpenDoo só roda os scripts que o agenticdisk criou nesta conversa.",
        "OpenDoo solo ejecuta los scripts que agenticdisk creó en esta conversación.",
        "OpenDoo ne lance que les scripts créés par agenticdisk dans cette conversation.",
        "OpenDoo 只运行 agenticdisk 在这次对话中生成的脚本。",
        "OpenDooが実行するのは、この会話でagenticdiskが作ったスクリプトだけです。"
    )
    .to_owned()
}

fn valid_name(name: &str) -> bool {
    name.len() <= 120
        && name.strip_suffix(".ps1").is_some_and(|stem| !stem.is_empty() && stem.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_'))
}

/// O caminho tem de cair direto na pasta de scripts, sem `..`, link ou outra pasta no meio.
fn script_in(dir: &Path, path: &str) -> Result<PathBuf, String> {
    let given = Path::new(path);
    let name = given.file_name().and_then(|n| n.to_str()).filter(|n| valid_name(n)).ok_or_else(not_allowed)?;
    let dir = dir.canonicalize().map_err(|_| not_allowed())?;
    let real = given.canonicalize().map_err(|_| not_allowed())?;
    if real.parent() != Some(dir.as_path()) || real.file_name().and_then(|n| n.to_str()) != Some(name) {
        return Err(not_allowed());
    }
    let meta = std::fs::metadata(&real).map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() > MAX_SCRIPT {
        return Err(not_allowed());
    }
    Ok(real)
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

fn read_script(dir: &Path, path: &str) -> Result<(PathBuf, Vec<u8>), String> {
    let real = script_in(dir, path)?;
    let bytes = std::fs::read(&real).map_err(|e| e.to_string())?;
    Ok((real, bytes))
}

#[tauri::command]
pub async fn admin_script_read(app: AppHandle, path: String) -> Result<AdminScript, String> {
    let (_, bytes) = read_script(&scripts_dir(&app)?, &path)?;
    let text = String::from_utf8_lossy(&bytes).trim_start_matches('\u{feff}').to_owned();
    Ok(AdminScript { text, sha256: sha256_hex(&bytes) })
}

/// Roda a cópia exata que a pessoa viu (`sha256`), numa janela visível: o script pergunta passo a passo.
#[tauri::command]
pub async fn admin_script_run(app: AppHandle, path: String, sha256: String) -> Result<(), CmdError> {
    let (real, bytes) = read_script(&scripts_dir(&app)?, &path)?;
    if sha256_hex(&bytes) != sha256.to_ascii_lowercase() {
        return Err(tr!(
            "The script changed after you saw it. Open it again before running.",
            "O script mudou depois que você o viu. Abra de novo antes de rodar.",
            "El script cambió después de que lo viste. Ábrelo de nuevo antes de ejecutarlo.",
            "Le script a changé après que vous l'avez vu. Rouvrez-le avant de le lancer.",
            "你查看之后脚本被改动了。运行前请重新打开查看。",
            "確認したあとにスクリプトが変わりました。実行する前にもう一度開いてください。"
        )
        .into());
    }
    let copy_dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("elevated");
    std::fs::create_dir_all(&copy_dir).map_err(|e| e.to_string())?;
    let copy = copy_dir.join(real.file_name().ok_or_else(not_allowed)?);
    std::fs::write(&copy, &bytes).map_err(|e| e.to_string())?;
    run_as_admin(&copy)
}

/// `-Command` para segurar a janela no fim: o resultado de cada passo fica na tela até a pessoa fechar.
fn powershell_args(script: &Path) -> String {
    let quoted = script.display().to_string().replace('\'', "''");
    let close = tr!(
        "Press Enter to close",
        "Aperte Enter para fechar",
        "Pulsa Enter para cerrar",
        "Appuyez sur Entrée pour fermer",
        "按 Enter 关闭",
        "Enterキーで閉じます"
    )
    .replace('\'', "''");
    format!("-NoProfile -ExecutionPolicy Bypass -Command \"& '{quoted}'; Read-Host '{close}' | Out-Null\"")
}

#[cfg(windows)]
fn run_as_admin(script: &Path) -> Result<(), CmdError> {
    use std::os::windows::ffi::OsStrExt;

    use windows::{
        Win32::{
            Foundation::ERROR_CANCELLED,
            UI::Shell::{SEE_MASK_NOASYNC, SHELLEXECUTEINFOW, ShellExecuteExW},
        },
        core::{HRESULT, PCWSTR, w},
    };

    let wide = |s: &std::ffi::OsStr| s.encode_wide().chain(Some(0)).collect::<Vec<u16>>();
    let exe = wide(crate::shell::system32(r"WindowsPowerShell\v1.0\powershell.exe").as_os_str());
    let params = wide(std::ffi::OsStr::new(&powershell_args(script)));
    let mut info = SHELLEXECUTEINFOW {
        cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOASYNC,
        lpVerb: w!("runas"),
        lpFile: PCWSTR(exe.as_ptr()),
        lpParameters: PCWSTR(params.as_ptr()),
        nShow: 1,
        ..Default::default()
    };
    match unsafe { ShellExecuteExW(&mut info) } {
        Ok(()) => Ok(()),
        Err(e) if e.code() == HRESULT::from_win32(ERROR_CANCELLED.0) => Err(CmdError::Cancelled),
        Err(e) => Err(e.message().into()),
    }
}

#[cfg(not(windows))]
fn run_as_admin(_script: &Path) -> Result<(), CmdError> {
    Err(tr!("Only on Windows.", "Só no Windows.", "Solo en Windows.", "Seulement sous Windows.", "仅限 Windows。", "Windowsのみです。").into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("opendoo-elevate-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("scripts")).unwrap();
        dir
    }

    #[test]
    fn only_a_script_straight_in_the_folder() {
        let base = temp("folder");
        let scripts = base.join("scripts");
        std::fs::write(scripts.join("space-5cab53b9-1796922404.ps1"), "Write-Host ok").unwrap();
        std::fs::write(base.join("outside.ps1"), "Write-Host no").unwrap();
        std::fs::create_dir_all(scripts.join("sub")).unwrap();
        std::fs::write(scripts.join("sub").join("inner.ps1"), "Write-Host no").unwrap();
        std::fs::write(scripts.join("notes.txt"), "no").unwrap();

        let good = scripts.join("space-5cab53b9-1796922404.ps1");
        assert!(script_in(&scripts, &good.display().to_string()).is_ok());
        for bad in [
            base.join("outside.ps1"),
            scripts.join("..").join("outside.ps1"),
            scripts.join("sub").join("inner.ps1"),
            scripts.join("notes.txt"),
            scripts.join("missing.ps1"),
            scripts.join("a b.ps1"),
        ] {
            assert!(script_in(&scripts, &bad.display().to_string()).is_err(), "{}", bad.display());
        }
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn the_hash_is_of_the_bytes_shown() {
        let base = temp("hash");
        let scripts = base.join("scripts");
        let file = scripts.join("plan-1.ps1");
        std::fs::write(&file, "\u{feff}Write-Host ok").unwrap();
        let (_, bytes) = read_script(&scripts, &file.display().to_string()).unwrap();
        let first = sha256_hex(&bytes);
        std::fs::write(&file, "\u{feff}Remove-Item C:\\ -Recurse").unwrap();
        let (_, changed) = read_script(&scripts, &file.display().to_string()).unwrap();
        assert_ne!(first, sha256_hex(&changed));
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn quotes_in_the_path_stay_inside_the_string() {
        let args = powershell_args(Path::new(r"C:\Users\O'Brien\AppData\Local\app\elevated\plan-1.ps1"));
        assert!(args.contains(r"& 'C:\Users\O''Brien\AppData\Local\app\elevated\plan-1.ps1'"), "{args}");
        assert!(args.starts_with("-NoProfile -ExecutionPolicy Bypass -Command \""));
    }
}
