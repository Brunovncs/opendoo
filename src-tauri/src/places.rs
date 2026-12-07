//! As pastas da pessoa num lugar só: a pasta do usuário, as pastas pessoais como o Windows as vê e o `~` dos caminhos
//! mostrados.

use std::path::{Path, PathBuf};

pub fn home() -> PathBuf {
    dirs::home_dir().or_else(|| std::env::var_os("USERPROFILE").map(PathBuf::from)).unwrap_or_default()
}

/// Uma pasta pessoal.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Folder {
    Downloads,
    Desktop,
    Documents,
    Pictures,
    Videos,
    Music,
}

impl Folder {
    /// O nome em inglês, como o Windows chama a pasta dentro de `home`.
    pub fn name(self) -> &'static str {
        match self {
            Folder::Downloads => "Downloads",
            Folder::Desktop => "Desktop",
            Folder::Documents => "Documents",
            Folder::Pictures => "Pictures",
            Folder::Videos => "Videos",
            Folder::Music => "Music",
        }
    }
}

/// A pasta pessoal como o Windows a vê: com o backup do OneDrive ligado, Documentos e Área de Trabalho ficam dentro
/// da pasta do OneDrive, e `home\Documents` fica vazia.
pub fn known(folder: Folder) -> PathBuf {
    let found = match folder {
        Folder::Downloads => dirs::download_dir(),
        Folder::Desktop => dirs::desktop_dir(),
        Folder::Documents => dirs::document_dir(),
        Folder::Pictures => dirs::picture_dir(),
        Folder::Videos => dirs::video_dir(),
        Folder::Music => dirs::audio_dir(),
    };
    found.unwrap_or_else(|| home().join(folder.name()))
}

/// O caminho como as ferramentas mostram: `~` no lugar da pasta do usuário.
pub fn tidy(path: &Path) -> String {
    tidy_str(&path.display().to_string())
}

pub fn tidy_str(text: &str) -> String {
    match std::env::var("USERPROFILE") {
        // `get` e não `[..]`: o começo pode não ser um limite de caractere (nome com acento em outra caixa).
        Ok(home) if !home.is_empty() && text.get(..home.len()).is_some_and(|start| start.to_lowercase() == home.to_lowercase()) => {
            format!("~{}", &text[home.len()..])
        }
        _ => text.to_owned(),
    }
}
