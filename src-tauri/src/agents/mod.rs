//! O OpenDoo nunca lê nem guarda credenciais dos agentes: o login é do próprio CLI.

mod acp;
pub mod blocklist;
mod claude;
mod codex;
#[cfg(test)]
mod fakes;
mod locate;
pub mod sign_in;
pub mod usage;

use std::{
    collections::{HashMap, HashSet},
    ffi::{OsStr, OsString},
    ops::Deref,
    path::{Path, PathBuf},
    process::Stdio,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
    time::{Duration, Instant, SystemTime},
};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, Manager, State, ipc::Channel};
use tokio::{
    io::{AsyncRead, AsyncWriteExt, BufReader},
    process::{ChildStdin, Command},
    sync::{mpsc, oneshot},
};

use crate::{
    jsonrpc::{Incoming, Rpc, RpcError},
    mcp::{self, McpSpec},
    opendoo_mcp::Group,
    process::{self, StderrTail, Tree},
    runs::{CancelToken, CmdError, FailCause, Failure, Registry},
};

pub use self::locate::probe_version;
use self::{
    acp::{Acp, initialize_params, run_acp},
    claude::{run_claude, valid_tool_name},
    codex::run_codex,
    locate::{Located, version_of},
    sign_in::{LineChild, model_config_option},
};

const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(600);
const STATUS_TIMEOUT: Duration = Duration::from_secs(60);
const VERSION_TIMEOUT: Duration = Duration::from_secs(30);
const RUN_TIMEOUT: Duration = Duration::from_secs(60 * 60);
const STALL_LIMIT: Duration = Duration::from_secs(5 * 60);
const STALL_LIMIT_TOOL: Duration = Duration::from_secs(15 * 60);
const REPEATED_FAILURES: u32 = 4;
const ACP_CANCEL_GRACE: Duration = Duration::from_secs(4);
/// Maior que `ACP_CANCEL_GRACE`, para o agente ACP poder parar sozinho.
const CANCEL_DEADLINE: Duration = Duration::from_secs(6);

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, Hash)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "kebab-case")]
pub enum AgentId {
    Antigravity,
    ClaudeCode,
    Codex,
    Copilot,
    Opencode,
    Cursor,
}

impl AgentId {
    pub fn slug(self) -> &'static str {
        match self {
            Self::Antigravity => "antigravity",
            Self::ClaudeCode => "claude-code",
            Self::Codex => "codex",
            Self::Copilot => "copilot",
            Self::Opencode => "opencode",
            Self::Cursor => "cursor",
        }
    }
}

const ALL: [AgentId; 6] = [AgentId::Antigravity, AgentId::ClaudeCode, AgentId::Codex, AgentId::Copilot, AgentId::Opencode, AgentId::Cursor];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Protocol {
    Acp { args: &'static [&'static str] },
    Claude,
    Codex,
}

impl Protocol {
    fn api_sign_in(self) -> Option<&'static [&'static str]> {
        match self {
            Self::Claude => Some(&["auth", "login", "--console"]),
            _ => None,
        }
    }
}

#[derive(Clone, Copy)]
enum SignIn {
    Command(&'static [&'static str]),
    Acp(&'static str),
    External,
}

struct Spec {
    protocol: Protocol,
    commands: &'static [&'static str],
    /// Sem atualização automática: o CLI não pode se trocar no meio de uma execução.
    env: &'static [(&'static str, &'static str)],
    fallbacks: &'static [&'static str],
    sign_in: SignIn,
}

fn spec(id: AgentId) -> Spec {
    match id {
        AgentId::Antigravity => Spec {
            protocol: Protocol::Acp { args: &["acp"] },
            commands: &["agy"],
            env: &[("AGY_CLI_DISABLE_AUTO_UPDATE", "true")],
            fallbacks: &[r"%LOCALAPPDATA%\agy\bin\agy.exe"],
            sign_in: SignIn::Acp("oauth-personal"),
        },
        AgentId::ClaudeCode => Spec {
            protocol: Protocol::Claude,
            commands: &["claude"],
            env: &[("DISABLE_AUTOUPDATER", "1")],
            fallbacks: &[r"~\.local\bin\claude.exe", r"%LOCALAPPDATA%\Microsoft\WinGet\Links\claude.exe", r"%APPDATA%\npm\claude.cmd"],
            sign_in: SignIn::Command(&["auth", "login", "--claudeai"]),
        },
        AgentId::Codex => Spec {
            protocol: Protocol::Codex,
            commands: &["codex"],
            env: &[],
            fallbacks: &[r"%LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex.exe", r"%APPDATA%\npm\codex.cmd"],
            sign_in: SignIn::Command(&["login"]),
        },
        AgentId::Copilot => Spec {
            protocol: Protocol::Acp { args: &["--acp", "--no-auto-update"] },
            commands: &["copilot"],
            env: &[("COPILOT_AUTO_UPDATE", "false")],
            fallbacks: &[r"%APPDATA%\npm\copilot.cmd"],
            sign_in: SignIn::Command(&["login"]),
        },
        AgentId::Opencode => Spec {
            protocol: Protocol::Acp { args: &["acp"] },
            commands: &["opencode"],
            // Por padrão o OpenCode faz tudo sem perguntar: aqui ele pede, e o pedido vira cartão.
            env: &[("OPENCODE_CONFIG_CONTENT", r#"{"permission":{"edit":"ask","bash":"ask","webfetch":"ask"}}"#), ("OPENCODE_DISABLE_AUTOUPDATE", "1")],
            fallbacks: &[r"~\.opencode\bin\opencode.exe", r"%LOCALAPPDATA%\Microsoft\WinGet\Links\opencode.exe", r"%APPDATA%\npm\opencode.cmd"],
            sign_in: SignIn::External,
        },
        AgentId::Cursor => Spec {
            protocol: Protocol::Acp { args: &["acp"] },
            commands: &["cursor-agent"],
            env: &[],
            fallbacks: &[r"%LOCALAPPDATA%\cursor-agent\cursor-agent.cmd"],
            sign_in: SignIn::Acp("cursor_login"),
        },
    }
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct Found {
    id: AgentId,
    path: Option<String>,
    version: Option<String>,
    managed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    blocked: Option<String>,
}

impl Found {
    /// Sem o caminho, que traz o nome da pessoa.
    pub fn summary(&self) -> String {
        let source = if self.managed {
            tr!("installed by OpenDoo", "instalado pelo OpenDoo", "instalado por OpenDoo", "installé par OpenDoo", "由 OpenDoo 安装", "OpenDoo がインストール")
        } else {
            "PATH"
        };
        match (&self.path, &self.version) {
            (None, _) => format!("- {}: {}", self.id.slug(), tr!("not found", "não encontrado", "no encontrado", "introuvable", "未找到", "見つかりません")),
            (Some(_), version) => {
                let blocked = self
                    .blocked
                    .as_deref()
                    .map(|r| format!(" [{}: {r}]", tr!("blocked", "bloqueado", "bloqueado", "bloqué", "已屏蔽", "ブロック済み")))
                    .unwrap_or_default();
                format!("- {}: {} ({source}){blocked}", self.id.slug(), version.as_deref().unwrap_or("?"))
            }
        }
    }
}

#[tauri::command]
pub async fn agents_scan(hub: State<'_, AgentHub>) -> Result<Vec<Found>, String> {
    Ok(scan(&hub).await)
}

pub(crate) async fn scan(hub: &AgentHub) -> Vec<Found> {
    let checks = ALL.map(|id| async move {
        let Some(agent) = Located::find(id).await else { return Found { id, path: None, version: None, managed: false, blocked: None } };
        let version = hub.version(&agent).await;
        let blocked = match &version {
            Some(v) => blocklist::reason(id, v).await,
            None => None,
        };
        Found { id, path: Some(agent.exe.display().to_string()), version, managed: agent.managed, blocked }
    });
    futures_util::future::join_all(checks).await
}

fn not_installed() -> Failure {
    Failure::new(
        tr!(
            "This AI isn't installed on this computer.",
            "Esta IA não está instalada neste computador.",
            "Esta IA no está instalada en esta computadora.",
            "Cette IA n'est pas installée sur cet ordinateur.",
            "这台电脑上没有安装这个 AI。",
            "この AI はこのコンピューターにインストールされていません。"
        ),
        FailCause::NotInstalled,
    )
}

fn blocked(version: &str, reason: &str) -> Failure {
    Failure::new(
        tr!(
            format!("Version {version} of this AI has a known problem ({reason}), so OpenDoo won't run it. Update it in Connect."),
            format!("A versão {version} desta IA tem um problema conhecido ({reason}), então o OpenDoo não a usa. Atualize em Conectar."),
            format!("La versión {version} de esta IA tiene un problema conocido ({reason}), así que OpenDoo no la usa. Actualízala en Conectar."),
            format!("La version {version} de cette IA a un problème connu ({reason}), donc OpenDoo ne l'utilise pas. Mettez-la à jour dans Votre IA."),
            format!("这个 AI 的 {version} 版本有已知问题（{reason}），所以 OpenDoo 不会使用它。请在“你的 AI”中更新。"),
            format!("この AI のバージョン {version} には既知の問題（{reason}）があるため、OpenDoo は使いません。「あなたの AI」で更新してください。")
        ),
        FailCause::Blocked,
    )
}

/// Vai como argumento e em `-c model="..."`: `--algo` viraria uma opção do CLI.
fn valid_model(model: &str) -> bool {
    model.len() <= 120
        && model.starts_with(|c: char| c.is_ascii_alphanumeric())
        && model.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':' | '/' | '[' | ']' | '@'))
}

/// Vai como argumento: uma "sessão" `--dangerously-skip-permissions` desligaria as confirmações.
fn valid_session(id: &str) -> bool {
    id.len() <= 128 && id.starts_with(|c: char| c.is_ascii_alphanumeric()) && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

#[derive(Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct RunRequest {
    run_id: String,
    agent: AgentId,
    prompt: String,
    #[cfg_attr(test, ts(optional = nullable))]
    session: Option<String>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable))]
    mcps: Vec<McpSpec>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable))]
    grant: Vec<String>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable))]
    elevated: bool,
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable))]
    model: Option<String>,
}

impl RunRequest {
    fn model(&self) -> Option<&str> {
        self.model.as_deref().filter(|m| valid_model(m))
    }
}

#[derive(Serialize, Clone)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase", rename_all_fields = "camelCase", tag = "type")]
pub enum AgentEvent {
    Session {
        id: String,
    },
    Text {
        text: String,
    },
    Thought {
        text: String,
    },
    Tool {
        id: String,
        title: String,
        kind: ToolKind,
        status: ToolStatus,
        detail: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        name: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        output: Option<String>,
    },
    Permission {
        request: u64,
        title: String,
        kind: ToolKind,
        detail: Option<String>,
    },
    Denied {
        tool: String,
        detail: String,
        /// O comando ou o arquivo exato que foi negado: é o único que pode ser liberado no turno aprovado.
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        target: Option<String>,
    },
    Limits {
        five_hour: Option<f64>,
        seven_day: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        five_hour_resets_at: Option<i64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(test, ts(optional))]
        seven_day_resets_at: Option<i64>,
    },
    Notice {
        text: String,
    },
}

impl AgentEvent {
    fn tool_started(id: String, title: String, kind: ToolKind) -> Self {
        Self::Tool { id, title, kind, status: ToolStatus::Running, detail: None, name: None, output: None }
    }

    fn tool_done(id: String, title: String, kind: ToolKind, name: Option<String>, output: Option<String>) -> Self {
        Self::Tool { id, title, kind, status: ToolStatus::Done, detail: None, name, output }
    }

    fn tool_failed(id: String, title: String, kind: ToolKind, detail: String) -> Self {
        Self::Tool { id, title, kind, status: ToolStatus::Failed, detail: Some(detail), name: None, output: None }
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum ToolKind {
    Read,
    Edit,
    Delete,
    Move,
    Search,
    Execute,
    Think,
    Fetch,
    SwitchMode,
    #[serde(other)]
    Other,
}

impl ToolKind {
    fn of(raw: &Value) -> Self {
        Self::deserialize(raw).unwrap_or(Self::Other)
    }
}

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "lowercase")]
pub enum ToolStatus {
    Running,
    Done,
    Failed,
}

struct PendingTool {
    title: String,
    kind: ToolKind,
    name: String,
    input: Value,
}

#[derive(Debug, PartialEq)]
enum RunError {
    SignInAgain,
    Failed(Failure),
}

impl From<String> for RunError {
    fn from(message: String) -> Self {
        Self::Failed(message.into())
    }
}

impl From<&str> for RunError {
    fn from(message: &str) -> Self {
        Self::Failed(message.into())
    }
}

impl From<Failure> for RunError {
    fn from(failure: Failure) -> Self {
        Self::Failed(failure)
    }
}

#[derive(Serialize, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct RunOutcome {
    session: Option<String>,
    text: String,
    error: Option<String>,
    sign_in_again: bool,
    cancelled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    cause: Option<FailCause>,
    session_lost: bool,
    input_tokens: Option<u64>,
    output_tokens: Option<u64>,
    cost_usd: Option<f64>,
    ms: u64,
}

impl RunOutcome {
    fn fail(&mut self, error: RunError) {
        match error {
            RunError::SignInAgain => self.sign_in_again = true,
            RunError::Failed(failure) => self.set_error(failure),
        }
    }

    fn set_error(&mut self, failure: Failure) {
        self.error = Some(failure.message);
        self.cause = Some(failure.cause);
    }
}

struct RunCtl {
    cancel: CancelToken,
    permissions: Mutex<HashMap<u64, oneshot::Sender<bool>>>,
    next_permission: AtomicU64,
    activity: Mutex<Activity>,
    /// `None` com `cancel` marcado: quem parou foi a pessoa.
    stopped_for: Mutex<Option<Failure>>,
    stall_limits: (Duration, Duration),
}

struct Activity {
    last: tokio::time::Instant,
    step: Option<String>,
    open_tools: HashSet<String>,
}

impl RunCtl {
    fn new() -> Self {
        Self {
            cancel: CancelToken::default(),
            permissions: Mutex::default(),
            next_permission: AtomicU64::new(1),
            activity: Mutex::new(Activity { last: tokio::time::Instant::now(), step: None, open_tools: HashSet::new() }),
            stopped_for: Mutex::default(),
            stall_limits: (STALL_LIMIT, STALL_LIMIT_TOOL),
        }
    }

    /// Prazos curtos: o relógio parado do tokio não anda enquanto o Windows lê um pipe.
    #[cfg(test)]
    fn with_stall_limits(quiet: Duration, tool: Duration) -> Self {
        Self { stall_limits: (quiet, tool), ..Self::new() }
    }

    fn is_cancelled(&self) -> bool {
        self.cancel.is_cancelled()
    }

    async fn cancelled(&self) {
        self.cancel.cancelled().await;
    }

    fn stop(&self) {
        self.cancel.cancel();
        if let Ok(mut pending) = self.permissions.lock() {
            for (_, tx) in pending.drain() {
                let _ = tx.send(false);
            }
        }
    }

    fn stop_for(&self, failure: Failure) {
        if let Ok(mut reason) = self.stopped_for.lock()
            && reason.is_none()
            && !self.is_cancelled()
        {
            *reason = Some(failure);
        }
        self.stop();
    }

    fn stopped_for(&self) -> Option<Failure> {
        self.stopped_for.lock().ok().and_then(|r| r.clone())
    }

    fn touch(&self) {
        if let Ok(mut a) = self.activity.lock() {
            a.last = tokio::time::Instant::now();
        }
    }

    fn observe(&self, event: &AgentEvent) {
        let AgentEvent::Tool { id, title, status, .. } = event else { return };
        if let Ok(mut a) = self.activity.lock() {
            a.last = tokio::time::Instant::now();
            a.step = Some(title.clone());
            match status {
                ToolStatus::Running => a.open_tools.insert(id.clone()),
                ToolStatus::Done | ToolStatus::Failed => a.open_tools.remove(id),
            };
        }
    }

    fn stall(&self, now: tokio::time::Instant) -> Option<(Option<String>, Duration)> {
        if self.permissions.lock().is_ok_and(|p| !p.is_empty()) {
            return None;
        }
        let a = self.activity.lock().ok()?;
        let limit = if a.open_tools.is_empty() { self.stall_limits.0 } else { self.stall_limits.1 };
        (now.saturating_duration_since(a.last) >= limit).then(|| (a.step.clone(), limit))
    }

    async fn watch(&self) {
        let tick = (self.stall_limits.0 / 4).min(Duration::from_secs(5));
        loop {
            tokio::time::sleep(tick).await;
            if !self.is_cancelled()
                && let Some((step, limit)) = self.stall(tokio::time::Instant::now())
            {
                self.stop_for(stalled(step, limit));
            }
        }
    }
}

fn stalled(step: Option<String>, limit: Duration) -> Failure {
    let minutes = limit.as_secs() / 60;
    let message = match &step {
        Some(s) => tr!(
            format!("The AI went {minutes} minutes without any progress on “{s}” and was stopped."),
            format!("A IA ficou {minutes} minutos sem progresso em “{s}” e foi parada."),
            format!("La IA pasó {minutes} minutos sin avanzar en “{s}” y se detuvo."),
            format!("L'IA est restée {minutes} minutes sans avancer sur « {s} » et a été arrêtée."),
            format!("AI 在“{s}”上已有 {minutes} 分钟没有任何进展，已被停止。"),
            format!("AI が「{s}」で {minutes} 分間まったく進まなかったため、停止しました。")
        ),
        None => tr!(
            format!("The AI went {minutes} minutes without any progress and was stopped."),
            format!("A IA ficou {minutes} minutos sem progresso e foi parada."),
            format!("La IA pasó {minutes} minutos sin avanzar y se detuvo."),
            format!("L'IA est restée {minutes} minutes sans avancer et a été arrêtée."),
            format!("AI 已有 {minutes} 分钟没有任何进展，已被停止。"),
            format!("AI が {minutes} 分間まったく進まなかったため、停止しました。")
        ),
    };
    Failure::new(message, FailCause::Stalled { step })
}

fn looping(step: String) -> Failure {
    let message = tr!(
        format!("The AI repeated the same step that kept failing (“{step}”) and was stopped."),
        format!("A IA repetiu o mesmo passo que falhava (“{step}”) e foi parada."),
        format!("La IA repitió el mismo paso que fallaba (“{step}”) y se detuvo."),
        format!("L'IA a répété la même étape qui échouait sans cesse (« {step} ») et a été arrêtée."),
        format!("AI 反复执行同一个一直失败的步骤（“{step}”），已被停止。"),
        format!("AI が失敗し続ける同じ手順（「{step}」）を繰り返したため、停止しました。")
    );
    Failure::new(message, FailCause::Stalled { step: Some(step) })
}

#[derive(Default)]
struct FailedSteps {
    counts: HashMap<String, u32>,
    looping: Option<String>,
}

impl FailedSteps {
    fn note(&mut self, name: &str, input: &Value, title: &str) {
        // O serde_json ordena as chaves: a mesma entrada em outra ordem dá o mesmo texto.
        let count = self.counts.entry(format!("{name}\u{0}{input}")).or_default();
        *count += 1;
        if *count == REPEATED_FAILURES {
            self.looping = Some(title.to_owned());
        }
    }

    fn take(&mut self) -> Option<String> {
        self.looping.take()
    }
}

#[derive(Default)]
pub struct AgentHub {
    runs: Registry<String, Arc<RunCtl>>,
    sign_ins: Registry<AgentId>,
    /// Pela data do arquivo: o `--version` de um CLI em Node leva segundos.
    versions: Mutex<HashMap<PathBuf, (SystemTime, String)>>,
}

impl AgentHub {
    pub fn stop_all(&self) {
        self.runs.all().iter().for_each(|run| run.stop());
        self.sign_ins.cancel_all();
    }

    /// Um `.cmd` do npm não muda quando o pacote atualiza, então esse sempre pergunta.
    async fn version(&self, agent: &Located) -> Option<String> {
        let shim = agent.exe.extension().is_some_and(|e| e.eq_ignore_ascii_case("cmd") || e.eq_ignore_ascii_case("bat"));
        let modified = if shim { None } else { std::fs::metadata(&agent.exe).and_then(|m| m.modified()).ok() };
        if let Some(modified) = modified
            && let Some(known) = self.versions.lock().ok().and_then(|v| v.get(&agent.exe).filter(|(t, _)| *t == modified).map(|(_, v)| v.clone()))
        {
            return Some(known);
        }
        let mut cmd = agent.command();
        let version = version_of(&mut cmd).await;
        if let (Some(modified), Some(version)) = (modified, &version)
            && let Ok(mut known) = self.versions.lock()
        {
            known.insert(agent.exe.clone(), (modified, version.clone()));
        }
        version
    }
}

#[tauri::command]
pub async fn agent_run(app: AppHandle, hub: State<'_, AgentHub>, request: RunRequest, on_event: Channel<AgentEvent>) -> Result<RunOutcome, CmdError> {
    let started = Instant::now();
    let result = run(&app, &hub, &request, &on_event).await;
    let cause = match &result {
        Ok(outcome) => outcome.cause.as_ref(),
        Err(failure) => Some(&failure.cause),
    };
    crate::diagnostics::command("agent_run", started, cause);
    Ok(result?)
}

async fn run(app: &AppHandle, hub: &AgentHub, request: &RunRequest, on_event: &Channel<AgentEvent>) -> Result<RunOutcome, Failure> {
    // Registrada antes de qualquer espera: um `agent_cancel` nesse meio não se perde.
    let ctl = Arc::new(RunCtl::new());
    let (_registered, previous) = hub.runs.replace(request.run_id.clone(), ctl.clone());
    previous.iter().for_each(|p| p.stop());
    let agent = Located::find(request.agent).await.ok_or_else(not_installed)?;
    if let Some(version) = hub.version(&agent).await
        && let Some(reason) = blocklist::reason(request.agent, &version).await
    {
        return Err(blocked(&version, &reason));
    }
    let workspace = workspace(app).await?;
    let servers = mcp_servers(app, &request.mcps).await?;
    if ctl.is_cancelled() {
        return Ok(RunOutcome { session: request.session.clone(), cancelled: true, ..Default::default() });
    }
    let started = Instant::now();
    let batch = Batcher::new(|e: AgentEvent| {
        let _ = on_event.send(e);
    });
    let emit = |e: AgentEvent| {
        ctl.observe(&e);
        batch.push(e)
    };
    let work = async {
        let run = async {
            match spec(request.agent).protocol {
                Protocol::Acp { .. } => run_acp(&agent, request, &workspace, &servers, &ctl, &emit).await,
                Protocol::Claude => run_claude(&agent, request, &workspace, &servers, &ctl, &emit).await,
                Protocol::Codex => run_codex(&agent, request, &workspace, &servers, &ctl, &emit).await,
            }
        };
        tokio::select! {
            result = run => result,
            () = batch.ticker() => unreachable!("o relógio do lote não termina"),
            () = ctl.watch() => unreachable!("o vigia não termina"),
        }
    };
    let mut outcome = tokio::select! {
        result = tokio::time::timeout(RUN_TIMEOUT, work) => match result {
            Ok(Ok(o)) => o,
            Ok(Err(e)) => {
                let mut o = RunOutcome::default();
                o.fail(e);
                o
            }
            Err(_) => {
                let mut o = RunOutcome::default();
                o.set_error(Failure::new(
                    tr!(
                        "The AI ran for more than an hour without finishing and was stopped.",
                        "A IA passou de uma hora sem terminar e foi encerrada.",
                        "La IA pasó más de una hora sin terminar y se detuvo.",
                        "L'IA a tourné plus d'une heure sans terminer et a été arrêtée.",
                        "AI 运行了一个多小时仍未完成，已被停止。",
                        "AI が 1 時間以上たっても終わらなかったため、停止しました。"
                    ),
                    FailCause::Timeout,
                ));
                o
            }
        },
        _ = async { ctl.cancelled().await; tokio::time::sleep(CANCEL_DEADLINE).await } => {
            RunOutcome { session: request.session.clone(), ..Default::default() }
        }
    };
    batch.flush();
    finish_outcome(&mut outcome, &ctl);
    outcome.ms = started.elapsed().as_millis() as u64;
    Ok(outcome)
}

fn finish_outcome(outcome: &mut RunOutcome, ctl: &RunCtl) {
    outcome.cancelled = ctl.is_cancelled();
    if outcome.cancelled {
        outcome.error = None;
        outcome.cause = None;
        outcome.sign_in_again = false;
    }
    if let Some(failure) = ctl.stopped_for() {
        outcome.cancelled = false;
        outcome.set_error(failure);
    }
    // O login chega tipado (ACP, Claude Code); o texto só decide no erro cru do Codex.
    if outcome.sign_in_again || outcome.error.as_deref().is_some_and(needs_sign_in) {
        outcome.error = Some(sign_in_again_message().into());
        outcome.cause = Some(FailCause::Auth);
        outcome.sign_in_again = true;
    }
}

const BATCH: Duration = Duration::from_millis(60);

/// O Claude manda um pedaço por token, e cada mensagem do canal custa uma volta do React.
struct Batcher<F> {
    send: F,
    pending: Mutex<Option<(AgentEvent, Instant)>>,
}

impl<F: Fn(AgentEvent)> Batcher<F> {
    fn new(send: F) -> Self {
        Self { send, pending: Mutex::new(None) }
    }

    fn push(&self, event: AgentEvent) {
        let mut out = Vec::new();
        let Ok(mut pending) = self.pending.lock() else {
            return (self.send)(event);
        };
        let rest = match (pending.as_mut(), event) {
            (Some((AgentEvent::Text { text }, _)), AgentEvent::Text { text: more })
            | (Some((AgentEvent::Thought { text }, _)), AgentEvent::Thought { text: more }) => {
                text.push_str(&more);
                None
            }
            (_, event) => Some(event),
        };
        if let Some(event) = rest {
            out.extend(pending.take().map(|(e, _)| e));
            match event {
                AgentEvent::Text { .. } | AgentEvent::Thought { .. } => *pending = Some((event, Instant::now())),
                _ => out.push(event),
            }
        }
        if pending.as_ref().is_some_and(|(_, since)| since.elapsed() >= BATCH) {
            out.extend(pending.take().map(|(e, _)| e));
        }
        drop(pending);
        out.into_iter().for_each(&self.send);
    }

    fn flush(&self) {
        let pending = self.pending.lock().ok().and_then(|mut p| p.take());
        if let Some((event, _)) = pending {
            (self.send)(event);
        }
    }

    async fn ticker(&self) {
        loop {
            tokio::time::sleep(BATCH).await;
            self.flush();
        }
    }
}

#[tauri::command]
pub async fn agent_permission(hub: State<'_, AgentHub>, run_id: String, request: u64, allow: bool) -> Result<(), String> {
    let ctl = hub.runs.get(&run_id).pop().ok_or(tr!(
        "This run has already finished.",
        "Esta execução já terminou.",
        "Esta ejecución ya terminó.",
        "Cette exécution est déjà terminée.",
        "这次运行已经结束了。",
        "この実行はすでに終わっています。"
    ))?;
    let sender = ctl.permissions.lock().ok().and_then(|mut p| p.remove(&request)).ok_or(tr!(
        "This request has already been answered.",
        "Este pedido já foi respondido.",
        "Esta solicitud ya fue respondida.",
        "Cette demande a déjà reçu une réponse.",
        "这个请求已经回复过了。",
        "この依頼にはすでに回答済みです。"
    ))?;
    let _ = sender.send(allow);
    Ok(())
}

#[tauri::command]
pub async fn agent_cancel(hub: State<'_, AgentHub>, run_id: String) -> Result<(), String> {
    hub.runs.get(&run_id).iter().for_each(|c| c.stop());
    Ok(())
}

async fn workspace(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("agent").join("workspace");
    tokio::fs::create_dir_all(&dir).await.map_err(|e| {
        let dir = dir.display();
        tr!(
            format!("Couldn't create {dir}: {e}"),
            format!("Não consegui criar {dir}: {e}"),
            format!("No pude crear {dir}: {e}"),
            format!("Impossible de créer {dir} : {e}"),
            format!("无法创建 {dir}：{e}"),
            format!("{dir} を作成できませんでした：{e}")
        )
    })?;
    Ok(dir)
}

/// No Windows, `--npx` e não `cmd /c npx`, que interpretaria `&` e `%` dos caminhos.
struct McpLaunch {
    id: String,
    command: String,
    args: Vec<String>,
    env: Vec<(String, String)>,
    builtin: Option<Group>,
    /// Do npm: as leituras do pacote na lista do Rust, o único que vale antes de a pessoa aprovar.
    npm_reads: &'static [&'static str],
}

async fn mcp_servers(app: &AppHandle, specs: &[McpSpec]) -> Result<Vec<McpLaunch>, String> {
    let mut servers = Vec::new();
    for spec in specs {
        let (package, node) = match spec.launch().map_err(|e| format!("{e} (MCP {})", spec.id))? {
            mcp::Launch::Package { package, node } => (package, mcp::package_node(app, node).await?),
            mcp::Launch::Builtin { group } => {
                let (exe, args) = mcp::builtin_command(group, &spec.args)?;
                let env = spec.env.iter().map(|(k, v)| (k.clone(), v.clone())).collect();
                servers.push(McpLaunch { id: spec.id.clone(), command: exe.display().to_string(), args, env, builtin: Some(group), npm_reads: &[] });
                continue;
            }
        };
        let (cache, data, _) = mcp::dirs(app, &spec.id).await?;
        let folders = mcp::Folders::of(data);
        let (command, args) = mcp::npx_command(&node, package, spec.args.iter().map(|a| mcp::expand(a, &folders)))?;
        let mut env: Vec<(String, String)> = spec.env.iter().map(|(k, v)| (k.clone(), mcp::expand(v, &folders))).collect();
        env.extend(mcp::npm_env(&cache).map(|(k, v)| (k.to_owned(), v)));
        let npm_reads = mcp::npm_package(package).map(|p| p.read_only).unwrap_or_default();
        servers.push(McpLaunch { id: spec.id.clone(), command, args, env, builtin: None, npm_reads });
    }
    Ok(servers)
}

trait LineStream {
    fn handle(&mut self, v: &Value, emit: &impl Fn(AgentEvent));
    fn looping(&mut self) -> Option<String>;
    fn into_outcome(self) -> (RunOutcome, bool);
}

/// A tarefa vai em paralelo: um agente que escreve antes de ler o stdin travaria com o stdout cheio.
async fn run_lines(
    cmd: &mut Command,
    name: &str,
    prompt: &str,
    mut stream: impl LineStream,
    ctl: &RunCtl,
    emit: &impl Fn(AgentEvent),
) -> Result<RunOutcome, RunError> {
    let mut child = Tree::spawn(cmd).map_err(|e| {
        let message = tr!(
            format!("Couldn't open {name}: {e}"),
            format!("Não consegui abrir o {name}: {e}"),
            format!("No pude abrir {name}: {e}"),
            format!("Impossible d'ouvrir {name} : {e}"),
            format!("无法打开 {name}：{e}"),
            format!("{name} を開けませんでした：{e}")
        );
        let cause = match e.kind() {
            std::io::ErrorKind::NotFound => FailCause::NotInstalled,
            std::io::ErrorKind::PermissionDenied => FailCause::Permission,
            _ => FailCause::Unknown,
        };
        Failure::new(message, cause).reference(crate::runs::io_reference(&e))
    })?;
    let stderr = StderrTail::collect(&mut child);
    write_prompt(&mut child, prompt);
    let mut stdout = BufReader::new(child.stdout.take().ok_or("sem stdout")?);
    let mut buf = Vec::new();
    loop {
        let line = tokio::select! {
            line = process::read_line_lossy(&mut stdout, &mut buf) => line,
            _ = ctl.cancelled() => break,
        };
        let Some(line) = line else { break };
        ctl.touch();
        if let Ok(v) = serde_json::from_str::<Value>(&line) {
            stream.handle(&v, emit);
            if let Some(step) = stream.looping() {
                ctl.stop_for(looping(step));
            }
        }
    }
    let (mut outcome, answered) = stream.into_outcome();
    let status = finish(&mut child, ctl).await;
    let exited_ok = status.is_some_and(|s| s.success());
    if !answered && outcome.error.is_none() && !outcome.sign_in_again && !ctl.is_cancelled() && !exited_ok {
        let message = tail_summary(&stderr).unwrap_or_else(|| {
            tr!(
                format!("{name} closed without responding."),
                format!("O {name} fechou sem responder."),
                format!("{name} se cerró sin responder."),
                format!("{name} s'est fermé sans répondre."),
                format!("{name} 没有响应就关闭了。"),
                format!("{name} が応答せずに終了しました。")
            )
        });
        let cause = text_cause(&message).unwrap_or(FailCause::EmptyAnswer);
        let mut failure = Failure::new(message, cause);
        if let Some(code) = status.and_then(|s| s.code()) {
            failure = failure.reference(format!("exit/{code}"));
        }
        outcome.set_error(failure);
    }
    Ok(outcome)
}

fn write_prompt(child: &mut Tree, prompt: &str) {
    if let Some(mut stdin) = child.stdin.take() {
        let prompt = prompt.to_owned();
        tokio::spawn(async move {
            let _ = stdin.write_all(prompt.as_bytes()).await;
        });
    }
}

async fn finish(child: &mut Tree, ctl: &RunCtl) -> Option<std::process::ExitStatus> {
    if ctl.is_cancelled() {
        child.kill();
    }
    tokio::time::timeout(Duration::from_secs(5), child.wait()).await.ok()?.ok()
}

fn text_cause(text: &str) -> Option<FailCause> {
    let low = text.to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| low.contains(w));
    Some(if has(&["usage limit", "hit your limit", "limit reached", "upgrade to pro", "quota exceeded", "resource_exhausted", "resource exhausted"]) {
        FailCause::UsageLimit { resets_at: None }
    } else if has(&["rate limit", "rate_limit", "too many requests", "429"]) {
        FailCause::RateLimit { retry_after_s: None }
    } else if has(&["context window", "context_length", "context length", "prompt is too long", "maximum context", "too many tokens"]) {
        FailCause::ContextTooLong
    } else if has(&["insufficient_quota", "credit balance", "billing", "insufficient credits", "payment required"]) {
        FailCause::Credits
    } else if has(&["overloaded", "server error", "internal server error", "503", "502", "service unavailable"]) {
        FailCause::Down
    } else if has(&["stream disconnected", "error sending request", "connection refused", "connection reset", "network", "dns error", "timed out"]) {
        FailCause::Network
    } else if has(&["model is not supported", "model not found", "unknown model", "invalid model", "does not exist"]) {
        FailCause::NoModel
    } else if needs_sign_in(text) {
        FailCause::Auth
    } else {
        return None;
    })
}

/// O `codex login status` diz "Logged in" com um token já recusado: só a execução descobre.
fn needs_sign_in(error: &str) -> bool {
    let low = error.to_lowercase();
    [
        "refresh token",
        "refresh_token",
        "token_expired",
        "token expired",
        "token has expired",
        "invalid_grant",
        "401 unauthorized",
        "401: unauthorized",
        "status 401",
        "log in again",
        "login again",
        "sign in again",
        "not logged in",
        "authentication required",
        "authentication_failed",
    ]
    .iter()
    .any(|p| low.contains(p))
}

fn sign_in_again_message() -> &'static str {
    tr!(
        "Your sign-in to this AI has expired. Sign in again to keep using it.",
        "O login desta IA venceu. Entre de novo na sua conta para continuar.",
        "El inicio de sesión de esta IA venció. Vuelve a iniciar sesión para seguir usándola.",
        "Votre connexion à cette IA a expiré. Reconnectez-vous pour continuer à l'utiliser.",
        "你在这个 AI 上的登录已过期。请重新登录以继续使用。",
        "この AI のサインインの有効期限が切れました。続けて使うには、もう一度サインインしてください。"
    )
}

struct TempFile(PathBuf);

impl Drop for TempFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

fn tail_summary(stderr: &StderrTail) -> Option<String> {
    let lines = stderr.reason(3);
    (!lines.is_empty()).then(|| clip(&lines.join(" "), 400))
}

fn text_of(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Array(items) => items.iter().map(|i| i["text"].as_str().map(str::to_owned).unwrap_or_else(|| text_of(i))).collect::<Vec<_>>().join("\n"),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

fn tool_word() -> &'static str {
    tr!("Tool", "Ferramenta", "Herramienta", "Outil", "工具", "ツール")
}

fn reading_word() -> &'static str {
    tr!("Reading", "Lendo", "Leyendo", "Lecture de", "正在读取", "読み取り中")
}

fn editing_word() -> &'static str {
    tr!("Editing", "Alterando", "Modificando", "Modification de", "正在修改", "編集中")
}

fn searching_web_word() -> &'static str {
    tr!("Searching", "Pesquisando", "Buscando", "Recherche de", "正在搜索", "検索中")
}

fn mcp_output(text: String) -> Option<String> {
    let text = text.trim();
    (!text.is_empty() && text.len() <= crate::limits::MAX_MCP_OUTPUT).then(|| text.to_owned())
}

fn acp_output(u: &Value) -> String {
    let raw = text_of(&u["rawOutput"]);
    if !raw.trim().is_empty() {
        return raw;
    }
    u["content"].as_array().into_iter().flatten().filter_map(|c| c.pointer("/content/text").and_then(Value::as_str)).collect::<Vec<_>>().join("\n")
}

fn codex_output(item: &Value) -> String {
    let content = &item["result"]["content"];
    if content.is_array() { text_of(content) } else { text_of(&item["result"]) }
}

fn clip(text: &str, max: usize) -> String {
    let text = text.trim();
    if text.chars().count() <= max {
        return text.to_owned();
    }
    let cut: String = text.chars().take(max).collect();
    format!("{}…", cut.trim_end())
}

fn sanitize(id: &str) -> String {
    id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(60).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    pub(super) fn servers() -> Vec<McpLaunch> {
        vec![
            McpLaunch {
                id: "arquivos".into(),
                command: r#"C:\Program Files\OpenDoo\opendoo.exe"#.into(),
                args: vec!["--mcp".into(), "files".into()],
                env: vec![],
                builtin: Some(Group::Files),
                npm_reads: &[],
            },
            McpLaunch {
                id: "agenticdisk".into(),
                command: r#"C:\Program Files\OpenDoo\opendoo.exe"#.into(),
                args: vec!["--npx".into(), "--node".into(), "C:/node".into(), "-y".into(), "agenticdisk".into()],
                env: vec![("AGENTICDISK_HOME".into(), r"C:\Users\Ana\data".into())],
                builtin: None,
                npm_reads: &["pc_plan", "pc_overview"],
            },
            McpLaunch { id: "busca".into(), command: "npx".into(), args: vec![], env: vec![], builtin: None, npm_reads: &[] },
        ]
    }

    pub(super) fn finished(events: &std::sync::Mutex<Vec<AgentEvent>>) -> Vec<Value> {
        events.lock().unwrap().iter().map(|e| serde_json::to_value(e).unwrap()).filter(|e| e["type"] == "tool" && e["status"] != "running").collect()
    }

    #[test]
    fn text_is_batched_in_order() {
        let sent = std::sync::Mutex::new(Vec::new());
        let batch = Batcher::new(|e: AgentEvent| sent.lock().unwrap().push(serde_json::to_value(e).unwrap()));
        for e in [
            AgentEvent::Text { text: "a".into() },
            AgentEvent::Text { text: "b".into() },
            AgentEvent::Thought { text: "c".into() },
            AgentEvent::tool_started("1".into(), "t".into(), ToolKind::Read),
            AgentEvent::Text { text: "d".into() },
        ] {
            batch.push(e);
        }
        assert_eq!(sent.lock().unwrap().len(), 3);
        batch.flush();
        let sent = sent.into_inner().unwrap();
        let kinds: Vec<_> = sent.iter().map(|e| (e["type"].as_str().unwrap(), e["text"].as_str().unwrap_or_default())).collect();
        assert_eq!(kinds, [("text", "ab"), ("thought", "c"), ("tool", ""), ("text", "d")]);
        assert_eq!(sent[2]["status"], "running");
        assert_eq!(sent[2]["kind"], "read");
    }

    #[test]
    fn sign_in_matches_protocol() {
        for id in ALL {
            let spec = spec(id);
            if matches!(spec.sign_in, SignIn::Acp(_)) {
                assert!(matches!(spec.protocol, Protocol::Acp { .. }), "{}", id.slug());
            }
            assert_eq!(spec.protocol.api_sign_in().is_some(), id == AgentId::ClaudeCode);
        }
    }

    #[test]
    fn tool_kinds() {
        assert_eq!(ToolKind::of(&json!("switch_mode")), ToolKind::SwitchMode);
        assert_eq!(ToolKind::of(&json!("novidade")), ToolKind::Other);
        assert_eq!(ToolKind::of(&Value::Null), ToolKind::Other);
        assert_eq!(serde_json::to_value(ToolKind::SwitchMode).unwrap(), "switch_mode");
    }

    #[test]
    fn event_fields_are_camel_case() {
        let limits =
            serde_json::to_value(AgentEvent::Limits { five_hour: Some(0.5), seven_day: None, five_hour_resets_at: None, seven_day_resets_at: None }).unwrap();
        assert_eq!(limits, json!({ "type": "limits", "fiveHour": 0.5, "sevenDay": null }));
        let download = serde_json::to_value(crate::agent_install::InstallEvent::Downloading { version: "1".into(), received: 2, total: None }).unwrap();
        assert_eq!(download, json!({ "phase": "downloading", "version": "1", "received": 2, "total": null }));
        assert_eq!(
            serde_json::to_value(crate::local::ChatEvent::Tool { index: 1, name: "x".into() }).unwrap(),
            json!({ "type": "tool", "index": 1, "name": "x" })
        );
    }

    #[test]
    fn expired_sign_in() {
        for text in [
            "failed to refresh token: 401 Unauthorized",
            r#"{"error":{"message":"Your refresh token has already been used to generate a new access token."}}"#,
            "unexpected status 401 Unauthorized: token_expired",
            "Please log in again.",
        ] {
            assert!(needs_sign_in(text), "{text}");
        }
        for text in ["You've reached your usage limit.", "The 'x' model is not supported", "Codex closed without responding."] {
            assert!(!needs_sign_in(text), "{text}");
        }
    }

    /// Gasta a cota do plano: `cargo test --lib real_agent_runs -- --ignored --nocapture`.
    #[tokio::test]
    #[ignore]
    async fn real_agent_runs() {
        let workspace = std::env::temp_dir().join("opendoo-agent-test");
        std::fs::create_dir_all(&workspace).unwrap();
        let only = std::env::var("OPENDOO_AGENTS").unwrap_or_else(|_| "antigravity,claude-code,opencode,codex".into());
        for id in ALL {
            let name = serde_json::to_value(id).unwrap().as_str().unwrap().to_owned();
            if !only.split(',').any(|x| x == name) {
                continue;
            }
            let Some(agent) = Located::find_now(id) else { continue };
            let ctl = Arc::new(RunCtl::new());
            let request = RunRequest {
                run_id: "teste".into(),
                agent: id,
                prompt:
                    "Rode o comando 'Get-Date' no PowerShell e depois crie o arquivo opendoo-teste.txt com o texto oi. Responda em uma frase o que conseguiu."
                        .into(),
                session: None,
                mcps: vec![],
                grant: vec![],
                elevated: false,
                model: std::env::var("OPENDOO_MODEL").ok(),
            };
            let denier = ctl.clone();
            let streamed = Arc::new(Mutex::new(String::new()));
            let shown = streamed.clone();
            let emit = move |e: AgentEvent| {
                let line = serde_json::to_string(&e).unwrap();
                match &e {
                    AgentEvent::Text { text } => shown.lock().unwrap().push_str(text),
                    AgentEvent::Thought { .. } => {}
                    _ => println!("  {}", clip(&line, 220)),
                }
                if let AgentEvent::Permission { request, .. } = e
                    && let Some(tx) = denier.permissions.lock().unwrap().remove(&request)
                {
                    let _ = tx.send(false);
                }
            };
            println!("== {name}");
            let outcome = match spec(id).protocol {
                Protocol::Acp { .. } => run_acp(&agent, &request, &workspace, &[], &ctl, &emit).await,
                Protocol::Claude => run_claude(&agent, &request, &workspace, &[], &ctl, &emit).await,
                Protocol::Codex => run_codex(&agent, &request, &workspace, &[], &ctl, &emit).await,
            };
            match outcome {
                Ok(o) => {
                    let text = streamed.lock().unwrap().clone();
                    println!(
                        "  -> session={:?} error={:?} tokens={:?}/{:?} text={}",
                        o.session,
                        o.error,
                        o.input_tokens,
                        o.output_tokens,
                        clip(if text.is_empty() { &o.text } else { &text }, 200)
                    );
                }
                Err(e) => println!("  -> falhou: {e:?}"),
            }
            println!("  arquivo criado: {}", workspace.join("opendoo-teste.txt").exists());
            let _ = std::fs::remove_file(workspace.join("opendoo-teste.txt"));
        }
    }

    /// Agentes reais: `cargo test --lib real_agent_cancel -- --ignored --nocapture`.
    #[tokio::test]
    #[ignore]
    async fn real_agent_cancel() {
        use sysinfo::{ProcessesToUpdate, System};
        let pids = || {
            let mut sys = System::new().unwrap();
            sys.refresh_processes(ProcessesToUpdate::All, true);
            sys.processes().iter().map(|(pid, p)| (pid.as_u32(), p.name().to_string_lossy().into_owned())).collect::<HashMap<_, _>>()
        };
        let workspace = std::env::temp_dir().join("opendoo-agent-test");
        std::fs::create_dir_all(&workspace).unwrap();
        let only = std::env::var("OPENDOO_AGENTS").unwrap_or_else(|_| "antigravity,claude-code,opencode,codex".into());
        let mut failures = vec![];
        for id in ALL {
            let name = serde_json::to_value(id).unwrap().as_str().unwrap().to_owned();
            if !only.split(',').any(|x| x == name) {
                continue;
            }
            let Some(agent) = Located::find_now(id) else { continue };
            let before = pids();
            let ctl = Arc::new(RunCtl::new());
            let request = RunRequest {
                run_id: "cancelar".into(),
                agent: id,
                prompt: "Escreva os números de 1 a 2000 por extenso, um por linha, sem pular nenhum.".into(),
                session: None,
                mcps: vec![],
                grant: vec![],
                elevated: false,
                model: std::env::var("OPENDOO_MODEL").ok(),
            };
            let (first_tx, first_rx) = oneshot::channel::<()>();
            let first = Mutex::new(Some(first_tx));
            let emit = move |e: AgentEvent| {
                if matches!(e, AgentEvent::Text { .. } | AgentEvent::Thought { .. })
                    && let Some(tx) = first.lock().unwrap().take()
                {
                    let _ = tx.send(());
                }
            };
            let canceller = ctl.clone();
            let stopped_at = Arc::new(Mutex::new(None::<std::time::Instant>));
            let stamp = stopped_at.clone();
            tokio::spawn(async move {
                let _ = tokio::time::timeout(Duration::from_secs(90), first_rx).await;
                tokio::time::sleep(Duration::from_secs(2)).await;
                *stamp.lock().unwrap() = Some(std::time::Instant::now());
                canceller.stop();
            });
            println!("== {name}");
            let outcome = match spec(id).protocol {
                Protocol::Acp { .. } => run_acp(&agent, &request, &workspace, &[], &ctl, &emit).await,
                Protocol::Claude => run_claude(&agent, &request, &workspace, &[], &ctl, &emit).await,
                Protocol::Codex => run_codex(&agent, &request, &workspace, &[], &ctl, &emit).await,
            };
            let took = stopped_at.lock().unwrap().map(|at| at.elapsed());
            match &outcome {
                Ok(o) => println!("  -> parou em {took:?}; error={:?} texto={} chars", o.error, o.text.chars().count()),
                Err(e) => println!("  -> parou em {took:?}; erro: {e:?}"),
            }
            tokio::time::sleep(Duration::from_secs(2)).await;
            let leftover: Vec<_> = pids().into_iter().filter(|(pid, _)| !before.contains_key(pid)).collect();
            println!("  processos novos ainda vivos: {leftover:?}");
            match took {
                None => failures.push(format!("{name}: terminou antes do cancelamento")),
                Some(t) if t > Duration::from_secs(10) => failures.push(format!("{name}: levou {t:?} para parar")),
                _ => {}
            }
        }
        assert!(failures.is_empty(), "{failures:?}");
    }

    /// Agentes reais: `cargo test --lib real_agents -- --ignored --nocapture`.
    #[tokio::test]
    #[ignore]
    async fn real_agents() {
        for found in scan(&AgentHub::default()).await {
            println!("{:?}: {:?} {:?}", found.id, found.path, found.version);
        }
    }

    #[test]
    fn model_ids() {
        for ok in ["sonnet", "gpt-5.6-luna", "gemini-4-hydrogen-high", "claude-opus-5-5[1m]", "openrouter/x:free"] {
            assert!(valid_model(ok), "{ok}");
        }
        for bad in ["", "a b", "x\"y", "a;b", "$(x)", "--dangerously-skip-permissions", "-x"] {
            assert!(!valid_model(bad), "{bad}");
        }
    }

    #[test]
    fn arguments_cannot_become_options() {
        assert!(valid_session("0199a3f2-7c1e-7d40-9a51-3b2f6c8e1d00"));
        for bad in ["", "--dangerously-skip-permissions", "--dangerously-bypass-approvals-and-sandbox", "-", "a b", "a;b"] {
            assert!(!valid_session(bad), "{bad}");
        }
        assert!(!claude::valid_tool_rule("--dangerously-skip-permissions") && !claude::valid_tool_rule("-x"));
    }

    fn tool(id: &str, title: &str, status: ToolStatus) -> AgentEvent {
        AgentEvent::Tool { id: id.into(), title: title.into(), kind: ToolKind::Other, status, detail: None, name: None, output: None }
    }

    #[tokio::test(start_paused = true)]
    async fn silence_stops_the_run() {
        let ctl = RunCtl::new();
        let at = |d: Duration| tokio::time::Instant::now() + d;
        assert_eq!(ctl.stall(at(STALL_LIMIT - Duration::from_secs(1))), None);
        assert_eq!(ctl.stall(at(STALL_LIMIT)), Some((None, STALL_LIMIT)));

        ctl.observe(&tool("1", "Lendo a.txt", ToolStatus::Running));
        assert_eq!(ctl.stall(at(STALL_LIMIT)), None);
        assert_eq!(ctl.stall(at(STALL_LIMIT_TOOL)), Some((Some("Lendo a.txt".into()), STALL_LIMIT_TOOL)));
        ctl.observe(&tool("1", "Lendo a.txt", ToolStatus::Done));
        assert_eq!(ctl.stall(at(STALL_LIMIT)).map(|(_, limit)| limit), Some(STALL_LIMIT));

        let (tx, _rx) = oneshot::channel();
        ctl.permissions.lock().unwrap().insert(1, tx);
        assert_eq!(ctl.stall(at(Duration::from_secs(24 * 3600))), None);
        ctl.permissions.lock().unwrap().clear();

        tokio::select! {
            () = ctl.watch() => unreachable!(),
            () = ctl.cancelled() => {}
        }
        let failure = ctl.stopped_for().unwrap();
        assert_eq!(failure.cause, FailCause::Stalled { step: Some("Lendo a.txt".into()) });
        let mut outcome = RunOutcome::default();
        finish_outcome(&mut outcome, &ctl);
        assert!(!outcome.cancelled && outcome.error.is_some());
        assert_eq!(outcome.cause, failure.cause.into());
    }

    #[test]
    fn cancelled_runs_have_no_error() {
        let ctl = RunCtl::new();
        ctl.stop();
        let mut outcome = RunOutcome::default();
        outcome.set_error(Failure::new("parou", FailCause::Interrupted));
        finish_outcome(&mut outcome, &ctl);
        assert!(outcome.cancelled && outcome.error.is_none() && outcome.cause.is_none());
        ctl.stop_for(looping("x".into()));
        assert!(ctl.stopped_for().is_none());
    }

    #[test]
    fn agent_errors_have_causes() {
        assert_eq!(text_cause("Error: 429 Too Many Requests"), Some(FailCause::RateLimit { retry_after_s: None }));
        assert_eq!(text_cause("You've hit your usage limit"), Some(FailCause::UsageLimit { resets_at: None }));
        assert_eq!(text_cause("prompt is too long: 250000 tokens > 200000 maximum"), Some(FailCause::ContextTooLong));
        assert_eq!(text_cause("API Error: 529 Overloaded"), Some(FailCause::Down));
        assert_eq!(text_cause("deu ruim"), None);
    }
}
