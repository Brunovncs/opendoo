//! `mcp_call` só roda uma ferramenta que não é de leitura com o bilhete emitido para aquela chamada exata: servidor,
//! ferramenta e argumentos. Faz uma lista errada ou um caminho que esqueceu de perguntar falhar fechado; não prova o
//! clique, porque quem pede o bilhete é o próprio webview ([decisão 40](../../docs/decisions.md)).

use std::{
    collections::HashMap,
    sync::Mutex,
    time::{Duration, Instant},
};

use ring::rand::SecureRandom;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

/// Entre o sim no cartão e a chamada não passa mais que isso; um bilhete esquecido não vale depois.
const TTL: Duration = Duration::from_secs(120);
const MAX_OPEN: usize = 64;

type Key = [u8; 32];

#[derive(Default)]
pub struct Grants(Mutex<HashMap<String, (Key, Instant)>>);

/// O mesmo texto JSON dos dois lados: `serde_json` ordena as chaves dos objetos.
pub fn key(server: &str, tool: &str, args: &Value) -> Key {
    let canonical = serde_json::to_string(&json!([server, tool, args])).unwrap_or_default();
    Sha256::digest(canonical.as_bytes()).into()
}

impl Grants {
    pub fn issue(&self, key: Key, now: Instant) -> Result<String, String> {
        let mut bytes = [0u8; 32];
        ring::rand::SystemRandom::new().fill(&mut bytes).map_err(|_| {
            tr!(
                "The system didn't provide random numbers.",
                "O sistema não forneceu números aleatórios.",
                "El sistema no proporcionó números aleatorios.",
                "Le système n'a pas fourni de nombres aléatoires.",
                "系统没有提供随机数。",
                "システムが乱数を提供しませんでした。"
            )
            .to_owned()
        })?;
        let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
        let mut open = self.0.lock().map_err(|_| "estado travado".to_owned())?;
        open.retain(|_, (_, at)| now.saturating_duration_since(*at) < TTL);
        if open.len() >= MAX_OPEN
            && let Some(oldest) = open.iter().min_by_key(|(_, (_, at))| *at).map(|(t, _)| t.clone())
        {
            open.remove(&oldest);
        }
        open.insert(token.clone(), (key, now));
        Ok(token)
    }

    /// Vale uma vez: conferido ou não, o bilhete sai.
    pub fn take(&self, token: &str, key: &Key, now: Instant) -> bool {
        let Ok(mut open) = self.0.lock() else { return false };
        open.remove(token).is_some_and(|(k, at)| &k == key && now.saturating_duration_since(at) < TTL)
    }
}

pub fn not_approved() -> String {
    tr!(
        "OpenDoo didn't run this: a change only runs after you allow it on a card.",
        "O OpenDoo não rodou isto: uma mudança só roda depois que você permite no cartão.",
        "OpenDoo no ejecutó esto: un cambio solo se ejecuta después de que lo permites en la tarjeta.",
        "OpenDoo ne l'a pas exécuté : une modification ne s'exécute qu'après votre autorisation sur la carte.",
        "OpenDoo 没有运行这个操作：更改只会在你在卡片上允许之后运行。",
        "OpenDoo はこれを実行しませんでした。変更は、カードで許可したあとにだけ実行されます。"
    )
    .into()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_grant_runs_only_its_own_call_once() {
        let grants = Grants::default();
        let now = Instant::now();
        let call = key("file-scout", "files_to_recycle_bin", &json!({ "arquivos": ["~/a.txt"] }));
        let token = grants.issue(call, now).unwrap();
        assert_eq!(token.len(), 64);
        let other = key("file-scout", "files_to_recycle_bin", &json!({ "arquivos": ["~/b.txt"] }));
        assert!(!grants.take(&token, &other, now), "outros argumentos");
        assert!(!grants.take(&token, &call, now), "o bilhete saiu na tentativa errada");

        let token = grants.issue(call, now).unwrap();
        assert!(grants.take(&token, &call, now));
        assert!(!grants.take(&token, &call, now), "só uma vez");
        assert!(!grants.take("", &call, now));
        assert!(!grants.take("inventado", &call, now));
    }

    #[test]
    fn a_grant_expires() {
        let grants = Grants::default();
        let now = Instant::now();
        let call = key("x", "y", &json!({}));
        let token = grants.issue(call, now).unwrap();
        assert!(!grants.take(&token, &call, now + TTL));
        let token = grants.issue(call, now).unwrap();
        assert!(grants.take(&token, &call, now + TTL - Duration::from_secs(1)));
    }

    #[test]
    fn the_key_binds_server_tool_and_args_but_not_key_order() {
        let a = key("s", "t", &json!({ "b": 1, "a": [1, 2] }));
        assert_eq!(a, key("s", "t", &serde_json::from_str::<Value>(r#"{"a":[1,2],"b":1}"#).unwrap()));
        assert_ne!(a, key("s2", "t", &json!({ "b": 1, "a": [1, 2] })));
        assert_ne!(a, key("s", "t2", &json!({ "b": 1, "a": [1, 2] })));
        assert_ne!(a, key("s", "t", &json!({ "b": 1, "a": [2, 1] })));
        assert_ne!(key("s", "t", &json!({ "n": 5 })), key("s", "t", &json!({ "n": "5" })));
    }

    #[test]
    fn open_grants_are_capped() {
        let grants = Grants::default();
        let now = Instant::now();
        let first = grants.issue(key("x", "0", &json!({})), now).unwrap();
        for i in 1..=MAX_OPEN {
            grants.issue(key("x", &i.to_string(), &json!({})), now + Duration::from_millis(i as u64)).unwrap();
        }
        assert!(grants.0.lock().unwrap().len() <= MAX_OPEN);
        assert!(!grants.take(&first, &key("x", "0", &json!({})), now + Duration::from_secs(1)), "o mais antigo saiu");
    }
}
