//! O OpenDoo se chamava Doable até a 0.3.0: os dados no nome antigo mudam de nome aqui.

use std::path::Path;

pub const IDENTIFIER: &str = "app.opendoo.desktop";
pub const OLD_IDENTIFIER: &str = "app.doable.desktop";

/// Só quando a pasta nova não existe: nada que o OpenDoo já gravou é trocado.
pub fn move_data_dirs() {
    for var in ["LOCALAPPDATA", "APPDATA"] {
        if let Some(base) = std::env::var_os(var) {
            move_dir(&Path::new(&base).join(OLD_IDENTIFIER), &Path::new(&base).join(IDENTIFIER));
        }
    }
}

fn move_dir(old: &Path, new: &Path) {
    if old.is_dir() && !new.exists() {
        let _ = std::fs::rename(old, new);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identifier_matches_tauri_conf() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(conf["identifier"], IDENTIFIER);
    }

    #[test]
    fn dev_profile_is_separate() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let dev: serde_json::Value = serde_json::from_str(include_str!("../tauri.dev.conf.json")).unwrap();
        assert!(dev["identifier"].as_str().is_some_and(|id| id != IDENTIFIER && id != OLD_IDENTIFIER));
        let mut window = dev["app"]["windows"][0].clone();
        window["title"] = conf["app"]["windows"][0]["title"].clone();
        assert_eq!(window, conf["app"]["windows"][0]);
    }

    #[test]
    fn moves_only_when_the_new_folder_is_missing() {
        let base = std::env::temp_dir().join(format!("opendoo-legacy-{}", std::process::id()));
        let (old, new) = (base.join("old"), base.join("new"));
        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(old.join("a.txt"), "doable").unwrap();

        move_dir(&old, &new);
        assert!(!old.exists());
        assert_eq!(std::fs::read_to_string(new.join("a.txt")).unwrap(), "doable");

        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(old.join("a.txt"), "outro").unwrap();
        move_dir(&old, &new);
        assert!(old.exists(), "a pasta nova já existe: a antiga fica");
        assert_eq!(std::fs::read_to_string(new.join("a.txt")).unwrap(), "doable");

        std::fs::remove_dir_all(&base).unwrap();
    }
}
