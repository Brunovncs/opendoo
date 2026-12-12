//! Versões de agentes com defeito conhecido: não instalam e não rodam (docs/decisions.md, 24 e 33).
//! Sem rede, vale a última lista baixada; sempre vale também a que veio com o app.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use serde::Deserialize;

use super::AgentId;

const URL: &str = "https://raw.githubusercontent.com/Brunovncs/opendoo/main/agent-blocklist.json";
const FETCH_TIMEOUT: Duration = Duration::from_secs(4);
const KEEP_FOR: Duration = Duration::from_secs(6 * 60 * 60);
const KEEP_FAILURE_FOR: Duration = Duration::from_secs(10 * 60);
const MAX_SIZE: usize = 256 * 1024;
const BUNDLED: &str = include_str!("../../../agent-blocklist.json");
const SAVED: &str = "agent-blocklist.json";

fn saved() -> Option<Blocklist> {
    let text = std::fs::read_to_string(crate::agent_install::runtime_dir(SAVED)?).ok()?;
    Blocklist::parse(&text)
}

fn save(text: &str) {
    let Some(file) = crate::agent_install::runtime_dir(SAVED) else { return };
    if let Some(dir) = file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let tmp = file.with_extension("json.tmp");
    if std::fs::write(&tmp, text).is_ok() {
        let _ = std::fs::rename(&tmp, &file);
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct File {
    schema_version: u32,
    #[serde(default)]
    agents: HashMap<String, Vec<Entry>>,
}

#[derive(Deserialize)]
struct Entry {
    version: String,
    reason: String,
}

#[derive(Default, Debug)]
pub struct Blocklist(HashMap<String, Vec<(String, String)>>);

impl Blocklist {
    fn parse(text: &str) -> Option<Self> {
        let file: File = serde_json::from_str(text).ok()?;
        if file.schema_version != 1 {
            return None;
        }
        let agents = file
            .agents
            .into_iter()
            .map(|(id, entries)| {
                let entries = entries.into_iter().map(|e| (plain(&e.version).to_owned(), crate::redact::redact(&clip(&e.reason, 300)))).collect();
                (id, entries)
            })
            .collect();
        Some(Self(agents))
    }

    fn merge(mut self, other: Blocklist) -> Self {
        for (id, entries) in other.0 {
            let mine = self.0.entry(id).or_default();
            for entry in entries {
                if !mine.iter().any(|(v, _)| *v == entry.0) {
                    mine.push(entry);
                }
            }
        }
        self
    }

    pub fn reason(&self, id: AgentId, version: &str) -> Option<String> {
        let version = plain(version);
        self.0.get(id.slug())?.iter().find(|(v, _)| v == version).map(|(_, reason)| reason.clone())
    }

    pub fn newest_allowed<'a>(&self, id: AgentId, versions: impl IntoIterator<Item = &'a str>) -> Option<&'a str> {
        versions
            .into_iter()
            .filter_map(|v| numbers(v).map(|n| (n, v)))
            .filter(|(_, v)| self.reason(id, v).is_none())
            .max_by(|a, b| a.0.cmp(&b.0))
            .map(|(_, v)| v)
    }
}

fn plain(version: &str) -> &str {
    let v = version.trim();
    v.strip_prefix('v').unwrap_or(v)
}

fn numbers(version: &str) -> Option<Vec<u64>> {
    let v = plain(version);
    if v.is_empty() {
        return None;
    }
    v.split('.').map(|part| part.parse().ok()).collect()
}

fn clip(text: &str, max: usize) -> String {
    text.chars().take(max).collect()
}

static CACHE: Mutex<Option<(Instant, Duration, Arc<Blocklist>)>> = Mutex::new(None);

pub async fn current() -> Arc<Blocklist> {
    if let Ok(cache) = CACHE.lock()
        && let Some((at, keep, list)) = cache.as_ref()
        && at.elapsed() < *keep
    {
        return list.clone();
    }
    let bundled = Blocklist::parse(BUNDLED).unwrap_or_default();
    let (list, keep) = match fetch().await {
        Some(list) => (Arc::new(list.merge(bundled)), KEEP_FOR),
        None => (Arc::new(saved().unwrap_or_default().merge(bundled)), KEEP_FAILURE_FOR),
    };
    if let Ok(mut cache) = CACHE.lock() {
        *cache = Some((Instant::now(), keep, list.clone()));
    }
    list
}

async fn fetch() -> Option<Blocklist> {
    let client = reqwest::Client::builder().timeout(FETCH_TIMEOUT).redirect(reqwest::redirect::Policy::none()).https_only(true).build().ok()?;
    let response = client.get(URL).send().await.ok()?.error_for_status().ok()?;
    if response.content_length().is_some_and(|n| n > MAX_SIZE as u64) {
        return None;
    }
    let bytes = response.bytes().await.ok()?;
    if bytes.len() > MAX_SIZE {
        return None;
    }
    let text = String::from_utf8_lossy(&bytes);
    let list = Blocklist::parse(&text)?;
    save(&text);
    Some(list)
}

pub async fn reason(id: AgentId, version: &str) -> Option<String> {
    current().await.reason(id, version)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"{ "schemaVersion": 1, "agents": {
        "claude-code": [{ "version": "2.1.40", "reason": "Fecha sozinho ao abrir." }, { "version": "v2.1.41", "reason": "Idem." }],
        "outro": [{ "version": "1.0.0", "reason": "x" }]
    } }"#;

    #[test]
    fn reads_the_list() {
        let list = Blocklist::parse(SAMPLE).unwrap();
        assert_eq!(list.reason(AgentId::ClaudeCode, "2.1.40").as_deref(), Some("Fecha sozinho ao abrir."));
        assert_eq!(list.reason(AgentId::ClaudeCode, "v2.1.41").as_deref(), Some("Idem."));
        assert_eq!(list.reason(AgentId::ClaudeCode, "2.1.4"), None);
        assert_eq!(list.reason(AgentId::Codex, "2.1.40"), None);
        assert!(Blocklist::parse(r#"{ "schemaVersion": 2, "agents": {} }"#).is_none());
        assert!(Blocklist::parse("<html>").is_none());
    }

    #[test]
    fn the_bundled_list_reads_and_merges() {
        assert!(Blocklist::parse(BUNDLED).is_some(), "agent-blocklist.json do repositório");
        let fetched = Blocklist::parse(r#"{ "schemaVersion": 1, "agents": { "codex": [{ "version": "1.0.0", "reason": "a" }] } }"#).unwrap();
        let merged = Blocklist::parse(SAMPLE).unwrap().merge(fetched);
        assert_eq!(merged.reason(AgentId::Codex, "1.0.0").as_deref(), Some("a"));
        assert!(merged.reason(AgentId::ClaudeCode, "2.1.40").is_some());
    }

    #[test]
    fn picks_the_newest_allowed_version() {
        let list = Blocklist::parse(SAMPLE).unwrap();
        let versions = ["2.1.9", "2.1.40", "2.1.41", "2.1.39", "2.2.0-beta.1", "nightly"];
        assert_eq!(list.newest_allowed(AgentId::ClaudeCode, versions), Some("2.1.39"));
        assert_eq!(list.newest_allowed(AgentId::Codex, versions), Some("2.1.41"));
        assert_eq!(list.newest_allowed(AgentId::ClaudeCode, ["2.1.40"]), None);
    }
}
