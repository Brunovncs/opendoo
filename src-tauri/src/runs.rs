use std::{
    collections::HashMap,
    hash::Hash,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
};

use serde::Serialize;
use tokio::sync::watch;

/// Um `watch`, e não um `Notify`: quem começa a esperar depois do cancelamento também vê.
#[derive(Clone)]
pub struct CancelToken(Arc<watch::Sender<bool>>);

impl Default for CancelToken {
    fn default() -> Self {
        Self(Arc::new(watch::Sender::new(false)))
    }
}

impl CancelToken {
    pub fn cancel(&self) {
        self.0.send_replace(true);
    }

    pub fn is_cancelled(&self) -> bool {
        *self.0.borrow()
    }

    pub async fn cancelled(&self) {
        let _ = self.0.subscribe().wait_for(|c| *c).await;
    }
}

/// Cada entrada tem um número: o fim de uma não tira da lista outra com a mesma chave.
pub struct Registry<K, V = CancelToken> {
    entries: Mutex<HashMap<K, Vec<(u64, V)>>>,
    next: AtomicU64,
}

impl<K, V> Default for Registry<K, V> {
    fn default() -> Self {
        Self { entries: Mutex::new(HashMap::new()), next: AtomicU64::new(1) }
    }
}

impl<K: Eq + Hash + Clone, V: Clone> Registry<K, V> {
    pub fn add(&self, key: K, value: V) -> Registered<'_, K, V> {
        self.insert(key, value, false).0
    }

    pub fn try_add(&self, key: K, value: V) -> Option<Registered<'_, K, V>> {
        let id = self.next.fetch_add(1, Ordering::SeqCst);
        let mut map = self.entries.lock().ok()?;
        if map.contains_key(&key) {
            return None;
        }
        map.insert(key.clone(), vec![(id, value)]);
        Some(Registered { registry: self, key, id })
    }

    pub fn replace(&self, key: K, value: V) -> (Registered<'_, K, V>, Vec<V>) {
        self.insert(key, value, true)
    }

    fn insert(&self, key: K, value: V, alone: bool) -> (Registered<'_, K, V>, Vec<V>) {
        let id = self.next.fetch_add(1, Ordering::SeqCst);
        let mut previous = Vec::new();
        if let Ok(mut map) = self.entries.lock() {
            let list = map.entry(key.clone()).or_default();
            if alone {
                previous = list.drain(..).map(|(_, v)| v).collect();
            }
            list.push((id, value));
        }
        (Registered { registry: self, key, id }, previous)
    }

    pub fn get(&self, key: &K) -> Vec<V> {
        self.entries.lock().ok().and_then(|m| m.get(key).map(|l| l.iter().map(|(_, v)| v.clone()).collect())).unwrap_or_default()
    }

    pub fn all(&self) -> Vec<V> {
        self.entries.lock().map(|m| m.values().flatten().map(|(_, v)| v.clone()).collect()).unwrap_or_default()
    }

    pub fn contains(&self, key: &K) -> bool {
        self.entries.lock().is_ok_and(|m| m.contains_key(key))
    }

    fn remove(&self, key: &K, id: u64) {
        if let Ok(mut map) = self.entries.lock()
            && let Some(list) = map.get_mut(key)
        {
            list.retain(|(n, _)| *n != id);
            if list.is_empty() {
                map.remove(key);
            }
        }
    }
}

impl<K: Eq + Hash + Clone> Registry<K, CancelToken> {
    pub fn start_alone(&self, key: K) -> (Registered<'_, K, CancelToken>, CancelToken) {
        let token = CancelToken::default();
        let (entry, previous) = self.replace(key, token.clone());
        previous.iter().for_each(CancelToken::cancel);
        (entry, token)
    }

    pub fn cancel(&self, key: &K) {
        self.get(key).iter().for_each(CancelToken::cancel);
    }

    pub fn cancel_all(&self) {
        self.all().iter().for_each(CancelToken::cancel);
    }
}

pub struct Registered<'a, K: Eq + Hash + Clone, V: Clone> {
    registry: &'a Registry<K, V>,
    key: K,
    id: u64,
}

impl<K: Eq + Hash + Clone, V: Clone> Drop for Registered<'_, K, V> {
    fn drop(&mut self) {
        self.registry.remove(&self.key, self.id);
    }
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum FailCause {
    Auth,
    Credits,
    RateLimit {
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        retry_after_s: Option<u64>,
    },
    /// `resets_at` em milissegundos desde 1970.
    UsageLimit {
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        resets_at: Option<i64>,
    },
    Down,
    Network,
    Timeout,
    Stalled {
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        step: Option<String>,
    },
    ContextTooLong,
    NoModel,
    NoTools,
    Moderation,
    CutOff,
    Interrupted,
    EmptyAnswer,
    NotInstalled,
    /// Uma versão do agente na lista de defeitos conhecidos (`agent-blocklist.json`).
    Blocked,
    NodeMissing,
    Storage,
    Permission,
    Unknown,
}

impl FailCause {
    pub fn transient(&self) -> bool {
        matches!(self, Self::RateLimit { .. } | Self::Down | Self::Network | Self::Timeout)
    }

    /// Para o log: nunca a mensagem, que pode trazer texto do provedor.
    pub fn name(&self) -> String {
        serde_json::to_value(self).ok().and_then(|v| v["kind"].as_str().map(str::to_owned)).unwrap_or_default()
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Failure {
    pub message: String,
    pub cause: FailCause,
    pub reference: Option<String>,
}

impl Failure {
    pub fn new(message: impl Into<String>, cause: FailCause) -> Self {
        Self { message: message.into(), cause, reference: None }
    }

    pub fn reference(mut self, reference: impl Into<String>) -> Self {
        self.reference = Some(reference.into());
        self
    }
}

impl From<String> for Failure {
    fn from(message: String) -> Self {
        Self::new(message, FailCause::Unknown)
    }
}

impl From<&str> for Failure {
    fn from(message: &str) -> Self {
        Self::new(message, FailCause::Unknown)
    }
}

pub fn io_reference(e: &std::io::Error) -> String {
    e.raw_os_error().map(|c| format!("os/{c}")).unwrap_or_else(|| format!("io/{:?}", e.kind()).to_lowercase())
}

#[derive(Serialize, Debug, PartialEq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum CmdError {
    Cancelled,
    Failed {
        message: String,
        cause: FailCause,
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        reference: Option<String>,
    },
}

impl From<String> for CmdError {
    fn from(message: String) -> Self {
        Failure::from(message).into()
    }
}

impl From<&str> for CmdError {
    fn from(message: &str) -> Self {
        Failure::from(message).into()
    }
}

impl From<Failure> for CmdError {
    fn from(f: Failure) -> Self {
        Self::Failed { message: f.message, cause: f.cause, reference: f.reference }
    }
}

impl CmdError {
    pub fn or_cancelled(error: impl Into<Failure>, token: &CancelToken) -> Self {
        if token.is_cancelled() { Self::Cancelled } else { error.into().into() }
    }
}

#[derive(Default)]
pub struct Chats(pub Registry<String>);

#[tauri::command]
pub fn chat_cancel(chats: tauri::State<'_, Chats>, run_id: String) {
    chats.0.cancel(&run_id);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn cancel_and_registry() {
        let registry: Registry<&str> = Registry::default();
        let first = CancelToken::default();
        let second = CancelToken::default();
        let a = registry.add("run", first.clone());
        let _b = registry.add("run", second.clone());
        registry.cancel(&"run");
        first.cancelled().await;
        assert!(second.is_cancelled());
        drop(a);
        assert_eq!(registry.get(&"run").len(), 1);

        let (_old, old) = registry.start_alone("login");
        let (new_entry, new) = registry.start_alone("login");
        assert!(old.is_cancelled() && !new.is_cancelled());
        assert_eq!(registry.get(&"login").len(), 1);
        drop(_old);
        assert!(registry.contains(&"login"));
        drop(new_entry);
        assert!(!registry.contains(&"login"));
    }

    #[test]
    fn command_errors_are_tagged() {
        assert_eq!(serde_json::to_value(CmdError::Cancelled).unwrap(), serde_json::json!({ "kind": "cancelled" }));
        let failed = CmdError::from("x");
        assert_eq!(serde_json::to_value(failed).unwrap(), serde_json::json!({ "kind": "failed", "message": "x", "cause": { "kind": "unknown" } }));
        let limited = CmdError::from(Failure::new("y", FailCause::RateLimit { retry_after_s: Some(40) }).reference("http/429"));
        assert_eq!(
            serde_json::to_value(limited).unwrap(),
            serde_json::json!({ "kind": "failed", "message": "y", "cause": { "kind": "rateLimit", "retryAfterS": 40 }, "reference": "http/429" })
        );
        assert_eq!(serde_json::to_value(FailCause::Stalled { step: None }).unwrap(), serde_json::json!({ "kind": "stalled" }));
        assert_eq!(FailCause::ContextTooLong.name(), "contextTooLong");
        let token = CancelToken::default();
        assert_eq!(CmdError::or_cancelled("falhou".to_owned(), &token), CmdError::from("falhou"));
        token.cancel();
        assert_eq!(CmdError::or_cancelled("falhou".to_owned(), &token), CmdError::Cancelled);
    }
}
