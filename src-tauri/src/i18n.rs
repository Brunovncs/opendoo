use std::sync::atomic::{AtomicU8, Ordering};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Lang {
    En,
    Pt,
    Es,
    Fr,
    Zh,
    Ja,
}

static LANG: AtomicU8 = AtomicU8::new(0);

pub fn lang() -> Lang {
    match LANG.load(Ordering::Relaxed) {
        1 => Lang::Pt,
        2 => Lang::Es,
        3 => Lang::Fr,
        4 => Lang::Zh,
        5 => Lang::Ja,
        _ => Lang::En,
    }
}

pub fn set(code: &str) {
    LANG.store(parse(code), Ordering::Relaxed);
}

fn parse(code: &str) -> u8 {
    match code {
        "pt-BR" | "pt" => 1,
        "es" => 2,
        "fr" => 3,
        "zh-CN" | "zh" => 4,
        "ja" => 5,
        _ => 0,
    }
}

pub fn code() -> &'static str {
    match lang() {
        Lang::En => "en",
        Lang::Pt => "pt-BR",
        Lang::Es => "es",
        Lang::Fr => "fr",
        Lang::Zh => "zh-CN",
        Lang::Ja => "ja",
    }
}

/// Na ordem inglês, português, espanhol, francês, chinês simplificado e japonês. Os seis braços têm de ser do mesmo
/// tipo: `&str` com `&str`, `String` com `String`.
#[macro_export]
macro_rules! tr {
    ($en:expr, $pt:expr, $es:expr, $fr:expr, $zh:expr, $ja:expr $(,)?) => {
        match $crate::i18n::lang() {
            $crate::i18n::Lang::En => $en,
            $crate::i18n::Lang::Pt => $pt,
            $crate::i18n::Lang::Es => $es,
            $crate::i18n::Lang::Fr => $fr,
            $crate::i18n::Lang::Zh => $zh,
            $crate::i18n::Lang::Ja => $ja,
        }
    };
}

#[tauri::command]
pub fn set_language(lang: String) {
    set(&lang);
}

#[tauri::command]
pub fn installer_language() -> Option<String> {
    #[cfg(windows)]
    {
        use winreg::RegKey;
        use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
        for root in [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER] {
            let value: Option<String> = RegKey::predef(root).open_subkey(r"Software\OpenDoo\OpenDoo").ok().and_then(|k| k.get_value("Language").ok());
            if let Some(value) = value.filter(|v| matches!(v.as_str(), "en" | "pt-BR" | "es" | "fr" | "zh-CN" | "ja")) {
                return Some(value);
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    // Sem mexer no idioma global: os testes rodam em paralelo, e outros conferem textos.
    #[test]
    fn parses_app_codes() {
        assert_eq!(parse("pt-BR"), 1);
        assert_eq!(parse("es"), 2);
        assert_eq!(parse("fr"), 3);
        assert_eq!(parse("zh-CN"), 4);
        assert_eq!(parse("ja"), 5);
        assert_eq!(parse("en"), 0);
        assert_eq!(parse("xx"), 0);
    }
}
