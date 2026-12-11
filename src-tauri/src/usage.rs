//! The anonymous daily signal and "Report a problem" (docs/decisions.md, 32).
//!
//! Once a UTC day, unless the person turned it off in Settings, OpenDoo tells its site that this install was used:
//! a random id made on the first run, the version, the language, the Windows version and how many actions ran or
//! failed (by cause, never the message) since the last signal. Nothing else: no name, prompt, answer, file or key.
//! A report goes only when the person sends one, with their words and, if they leave it on, the diagnostics report
//! (already redacted). The site keeps no IP. Debug builds never send anything.

use std::collections::BTreeMap;
use std::hash::{BuildHasher, Hasher};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, Manager, Runtime, State};

use crate::agents::AgentHub;

const SITE: &str = "https://opendoo.brunovncs.workers.dev";
const FILE: &str = "usage.json";
/// While the app stays open, how often it checks whether a new day began.
const CHECK_EVERY: Duration = Duration::from_secs(3 * 60 * 60);
const MAX_MESSAGE: usize = 4_000;

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
#[serde(default)]
struct Usage {
    install: String,
    /// `true` only when the person turned the signal off.
    off: bool,
    /// Days since 1970 (UTC) of the last signal the site accepted.
    sent_day: i64,
    runs: u32,
    failures: BTreeMap<String, u32>,
}

#[derive(Default)]
pub struct UsageState(Mutex<Option<Usage>>);

fn path<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|d| d.join(FILE))
}

fn today() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64 / 86_400).unwrap_or(0)
}

/// 128 random bits as hex. `RandomState` is seeded by the OS; the time and process id only add to it.
fn new_install_id() -> String {
    let mut id = String::with_capacity(32);
    for salt in [0u64, 1] {
        let mut h = std::collections::hash_map::RandomState::new().build_hasher();
        h.write_u64(salt);
        h.write_u128(SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0));
        h.write_u32(std::process::id());
        id.push_str(&format!("{:016x}", h.finish()));
    }
    id
}

fn valid_id(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
}

/// Reads the file once, making the id on the first run. A broken file starts over with a new id.
fn with<R: Runtime, T>(app: &AppHandle<R>, state: &UsageState, change: impl FnOnce(&mut Usage) -> T) -> T {
    let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
    let usage = guard.get_or_insert_with(|| {
        let mut u: Usage = path(app).and_then(|p| std::fs::read(p).ok()).and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        if !valid_id(&u.install) {
            u.install = new_install_id();
        }
        u
    });
    let before = usage.clone();
    let out = change(usage);
    if *usage != before {
        save(app, usage);
    }
    out
}

fn save<R: Runtime>(app: &AppHandle<R>, usage: &Usage) {
    let Some(file) = path(app) else { return };
    if let Some(dir) = file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let tmp = file.with_extension("json.tmp");
    if let Ok(bytes) = serde_json::to_vec(usage)
        && std::fs::write(&tmp, bytes).is_ok()
    {
        let _ = std::fs::rename(&tmp, &file);
    }
}

fn client() -> Option<reqwest::Client> {
    reqwest::Client::builder()
        .user_agent(concat!("OpenDoo/", env!("CARGO_PKG_VERSION")))
        .https_only(true)
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(30))
        .build()
        .ok()
}

fn os() -> String {
    let name = sysinfo::System::long_os_version().unwrap_or_default();
    let build = sysinfo::System::kernel_version().unwrap_or_default();
    format!("{name} {build}").trim().chars().take(60).collect()
}

fn common<R: Runtime>(app: &AppHandle<R>) -> serde_json::Value {
    json!({
        "version": app.package_info().version.to_string(),
        "lang": crate::i18n::code(),
        "os": os(),
        "arch": std::env::consts::ARCH,
    })
}

async fn post(path: &str, body: &serde_json::Value) -> Result<(), String> {
    let client = client().ok_or_else(|| "client".to_owned())?;
    let response = client.post(format!("{SITE}{path}")).json(body).send().await.map_err(|e| e.to_string())?;
    if response.status().is_success() { Ok(()) } else { Err(response.status().to_string()) }
}

/// One signal, if today's hasn't gone yet. The counts are cleared only when the site took them.
async fn send_if_due<R: Runtime>(app: &AppHandle<R>) {
    let state = app.state::<UsageState>();
    let Some((body, runs, failures)) = with(app, &state, |u| {
        if u.off || u.sent_day >= today() {
            return None;
        }
        let mut body = common(app);
        body["install"] = json!(u.install);
        body["runs"] = json!(u.runs);
        body["failures"] = json!(u.failures);
        Some((body, u.runs, u.failures.clone()))
    }) else {
        return;
    };
    match post("/api/app/ping", &body).await {
        Ok(()) => with(app, &state, |u| {
            u.sent_day = today();
            u.runs = u.runs.saturating_sub(runs);
            for (cause, n) in failures {
                if let Some(left) = u.failures.get_mut(&cause) {
                    *left = left.saturating_sub(n);
                }
            }
            u.failures.retain(|_, n| *n > 0);
        }),
        Err(e) => log::info!("usage: signal not sent ({e})"),
    }
}

/// Started once at launch: a signal now if the day's is due, then a check every few hours.
pub fn start<R: Runtime>(app: &AppHandle<R>) {
    if cfg!(debug_assertions) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(20)).await;
        loop {
            send_if_due(&app).await;
            tokio::time::sleep(CHECK_EVERY).await;
        }
    });
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct UsageSettings {
    pub on: bool,
}

#[tauri::command]
pub fn usage_settings(app: AppHandle, state: State<'_, UsageState>) -> UsageSettings {
    UsageSettings { on: with(&app, &state, |u| !u.off) }
}

#[tauri::command]
pub fn usage_set(app: AppHandle, state: State<'_, UsageState>, on: bool) {
    with(&app, &state, |u| {
        u.off = !on;
        if !on {
            u.runs = 0;
            u.failures.clear();
        }
    });
}

/// Called when an action ends: `cause` is the failure's kind (`FailCause` name), never its text.
#[tauri::command]
pub fn usage_note_run(app: AppHandle, state: State<'_, UsageState>, cause: Option<String>) {
    let cause = cause.filter(|c| !c.is_empty() && c.len() <= 40 && c.bytes().all(|b| b.is_ascii_alphanumeric()));
    with(&app, &state, |u| {
        if u.off {
            return;
        }
        u.runs = u.runs.saturating_add(1);
        if let Some(cause) = cause {
            *u.failures.entry(cause).or_default() += 1;
        }
    });
}

#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct ProblemReport {
    pub message: String,
    #[cfg_attr(test, ts(optional))]
    pub email: Option<String>,
    /// The action or screen it came from, e.g. an action id.
    #[cfg_attr(test, ts(optional))]
    pub context: Option<String>,
    pub diagnostics: bool,
}

#[tauri::command]
pub async fn usage_report(app: AppHandle, hub: State<'_, AgentHub>, state: State<'_, UsageState>, report: ProblemReport) -> Result<(), String> {
    let message: String = report.message.trim().chars().take(MAX_MESSAGE).collect();
    if message.is_empty() {
        return Err(tr!(
            "Write what happened.",
            "Escreva o que aconteceu.",
            "Escribe qué pasó.",
            "Décrivez ce qui s'est passé.",
            "请写下发生了什么。",
            "何が起きたか書いてください。"
        )
        .to_owned());
    }
    let mut body = common(&app);
    body["message"] = json!(crate::redact::redact(&message));
    if let Some(email) = report.email.map(|e| e.trim().to_owned()).filter(|e| !e.is_empty()) {
        body["email"] = json!(email.chars().take(254).collect::<String>());
    }
    if let Some(context) = report.context.filter(|c| !c.is_empty()) {
        body["context"] = json!(context.chars().take(200).collect::<String>());
    }
    let install = with(&app, &state, |u| (!u.off).then(|| u.install.clone()));
    if let Some(install) = install {
        body["install"] = json!(install);
    }
    if report.diagnostics {
        body["diagnostics"] = json!(crate::diagnostics::report(&app, &hub).await);
    }
    post("/api/app/report", &body).await.map_err(|e| {
        log::warn!("usage: report not sent ({e})");
        tr!(
            "Couldn't send it. Check the internet and try again.",
            "Não deu para enviar. Confira a internet e tente de novo.",
            "No se pudo enviar. Revisa internet e inténtalo de nuevo.",
            "Impossible de l'envoyer. Vérifiez la connexion Internet et réessayez.",
            "发送失败。请检查网络后重试。",
            "送信できませんでした。インターネット接続を確認して、もう一度お試しください。"
        )
        .to_owned()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn install_ids_are_random_hex() {
        let a = new_install_id();
        let b = new_install_id();
        assert!(valid_id(&a), "{a}");
        assert_ne!(a, b);
        assert!(!valid_id("abc"));
        assert!(!valid_id(&"G".repeat(32)));
    }

    #[test]
    fn the_signal_carries_no_content() {
        let u = Usage { install: new_install_id(), runs: 3, failures: BTreeMap::from([("network".to_owned(), 1)]), ..Default::default() };
        let text = serde_json::to_string(&u).unwrap();
        for key in ["install", "off", "sent_day", "runs", "failures"] {
            assert!(text.contains(key), "{key}");
        }
        assert_eq!(serde_json::from_str::<serde_json::Value>(&text).unwrap().as_object().unwrap().len(), 5);
    }
}
