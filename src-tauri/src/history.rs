//! Cada conversa num arquivo em `%LOCALAPPDATA%\<identificador>\history\runs\<id>.json`: o `localStorage` cabia
//! ~5 MB e, cheio, obrigava a cortar o histórico ([decisão 41](../../docs/decisions.md)). O webview decide o que
//! gravar; aqui só valem o nome do arquivo, o tamanho e a troca atômica.

use std::{
    collections::HashMap,
    io::Write,
    path::{Path, PathBuf},
};

use tauri::{AppHandle, Manager};

/// Uma conversa passa de 1 MB só com resultados muito grandes; o teto existe para um pedido torto não encher o disco.
const MAX_RUN_BYTES: usize = 64 * 1024 * 1024;

fn runs_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("history").join("runs"))
}

/// O id vem do `uid` do app (`run-…`); nada que forme um caminho.
fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 100 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn bad_id(id: &str) -> String {
    tr!(
        format!("Invalid conversation name: {id}"),
        format!("Nome de conversa inválido: {id}"),
        format!("Nombre de conversación no válido: {id}"),
        format!("Nom de conversation invalide : {id}"),
        format!("无效的对话名称：{id}"),
        format!("会話の名前が無効です：{id}")
    )
}

fn load_dir(dir: &Path) -> Result<HashMap<String, String>, String> {
    let mut runs = HashMap::new();
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(runs),
        Err(e) => return Err(e.to_string()),
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
        // Sobra de uma gravação que o app não terminou: o arquivo de antes continua inteiro.
        if name.ends_with(".json.tmp") {
            let _ = std::fs::remove_file(&path);
            continue;
        }
        let Some(id) = name.strip_suffix(".json").filter(|id| valid_id(id)) else { continue };
        // Travado por outro programa: fica de fora desta vez e continua no disco; nada o apaga sem ter sido lido.
        let Ok(bytes) = std::fs::read(&path) else { continue };
        // Texto torto vai assim mesmo: a leitura do app manda uma conversa ilegível para a cópia de segurança.
        runs.insert(id.to_owned(), String::from_utf8_lossy(&bytes).into_owned());
    }
    Ok(runs)
}

/// Grava num arquivo ao lado e troca: um app fechado no meio deixa a versão anterior, nunca meia conversa.
fn write_dir(dir: &Path, put: &HashMap<String, String>, remove: &[String]) -> Result<(), String> {
    if let Some(id) = put.keys().chain(remove.iter()).find(|id| !valid_id(id)) {
        return Err(bad_id(id));
    }
    if let Some((id, _)) = put.iter().find(|(_, text)| text.len() > MAX_RUN_BYTES) {
        return Err(tr!(
            format!("The conversation {id} is too big to save."),
            format!("A conversa {id} é grande demais para guardar."),
            format!("La conversación {id} es demasiado grande para guardarla."),
            format!("La conversation {id} est trop grande pour être enregistrée."),
            format!("对话 {id} 太大，无法保存。"),
            format!("会話 {id} は大きすぎて保存できません。")
        ));
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    for (id, text) in put {
        let path = dir.join(format!("{id}.json"));
        let tmp = dir.join(format!("{id}.json.tmp"));
        let mut file = std::fs::File::create(&tmp).map_err(|e| e.to_string())?;
        file.write_all(text.as_bytes()).and_then(|()| file.sync_all()).map_err(|e| e.to_string())?;
        drop(file);
        std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    }
    for id in remove {
        match std::fs::remove_file(dir.join(format!("{id}.json"))) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e.to_string()),
            _ => {}
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn history_load(app: AppHandle) -> Result<HashMap<String, String>, String> {
    let dir = runs_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || load_dir(&dir)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn history_write(app: AppHandle, put: HashMap<String, String>, remove: Vec<String>) -> Result<(), String> {
    let dir = runs_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || write_dir(&dir, &put, &remove)).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("opendoo-history-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn writes_reads_and_removes() {
        let dir = temp("roundtrip");
        assert!(load_dir(&dir).unwrap().is_empty(), "sem pasta ainda: histórico vazio, não erro");
        let put = HashMap::from([("run-a1".to_owned(), r#"{"id":"run-a1","title":"Ação"}"#.to_owned()), ("run_b".to_owned(), "{}".to_owned())]);
        write_dir(&dir, &put, &[]).unwrap();
        assert_eq!(load_dir(&dir).unwrap(), put);

        let changed = HashMap::from([("run-a1".to_owned(), r#"{"id":"run-a1","title":"Outra"}"#.to_owned())]);
        write_dir(&dir, &changed, &["run_b".to_owned(), "run-que-nao-existe".to_owned()]).unwrap();
        assert_eq!(load_dir(&dir).unwrap(), changed);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn refuses_names_that_form_a_path() {
        let dir = temp("names");
        for bad in ["", "../x", r"..\x", "a/b", "C:x", "a.json", "a b", &"x".repeat(101)] {
            let put = HashMap::from([(bad.to_owned(), "{}".to_owned())]);
            assert!(write_dir(&dir, &put, &[]).is_err(), "{bad}");
            assert!(write_dir(&dir, &HashMap::new(), &[bad.to_owned()]).is_err(), "{bad}");
        }
        assert!(!dir.exists(), "nada gravado");
    }

    #[test]
    fn a_half_written_file_never_replaces_the_saved_one() {
        let dir = temp("tmp");
        write_dir(&dir, &HashMap::from([("run-1".to_owned(), "inteiro".to_owned())]), &[]).unwrap();
        std::fs::write(dir.join("run-1.json.tmp"), "meio").unwrap();
        std::fs::write(dir.join("notas.txt"), "x").unwrap();
        let loaded = load_dir(&dir).unwrap();
        assert_eq!(loaded, HashMap::from([("run-1".to_owned(), "inteiro".to_owned())]));
        assert!(!dir.join("run-1.json.tmp").exists(), "a sobra sai");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn refuses_a_run_too_big() {
        let dir = temp("big");
        let put = HashMap::from([("run-1".to_owned(), "x".repeat(MAX_RUN_BYTES + 1))]);
        assert!(write_dir(&dir, &put, &[]).is_err());
        assert!(!dir.exists());
    }
}
