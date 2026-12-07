//! Cliente da IA local (LM Studio e Ollama).
//!
//! Quem fala com o runtime é o Rust, não o webview: não há problema de CORS e o webview não consegue usar
//! estes comandos para chamar endereços fora deste computador (só loopback é aceito).

use std::time::{Duration, Instant};

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{State, ipc::Channel};

use crate::runs::{CancelToken, Chats, CmdError, FailCause, Failure};

pub struct LocalAi {
    http: reqwest::Client,
}

impl LocalAi {
    pub fn new() -> Self {
        let http = reqwest::Client::builder().connect_timeout(Duration::from_secs(3)).no_proxy().build().expect("cliente HTTP");
        Self { http }
    }
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "lowercase")]
pub enum Runtime {
    Lmstudio,
    Ollama,
}

impl Runtime {
    fn label(self) -> &'static str {
        match self {
            Runtime::Lmstudio => "LM Studio",
            Runtime::Ollama => "Ollama",
        }
    }
}

/// Reduz o endereço digitado a `esquema://host:porta`, recusando qualquer host que não seja este computador.
pub fn loopback_root(base: &str) -> Result<String, String> {
    let url = url::Url::parse(base.trim())
        .map_err(|_| tr!(format!("Invalid address: {base}"), format!("Endereço inválido: {base}"), format!("Dirección no válida: {base}")))?;
    if url.scheme() != "http" && url.scheme() != "https" {
        return Err(tr!("The address must start with http://", "O endereço precisa começar com http://", "La dirección debe comenzar con http://").into());
    }
    let local = match url.host() {
        Some(url::Host::Domain(d)) => d.eq_ignore_ascii_case("localhost"),
        Some(url::Host::Ipv4(ip)) => ip.is_loopback(),
        Some(url::Host::Ipv6(ip)) => ip.is_loopback(),
        None => false,
    };
    if !local {
        return Err(tr!(
            "For safety, OpenDoo only talks to AI running on this computer (127.0.0.1 or localhost).",
            "Por segurança, o OpenDoo só fala com IA que roda neste computador (127.0.0.1 ou localhost).",
            "Por seguridad, OpenDoo solo se comunica con IA que se ejecuta en esta computadora (127.0.0.1 o localhost)."
        )
        .into());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err(tr!(
            "The address can't include a username or password.",
            "O endereço não pode ter usuário ou senha.",
            "La dirección no puede tener usuario ni contraseña."
        )
        .into());
    }
    let host = url.host_str().unwrap_or("127.0.0.1");
    let port = url.port_or_known_default().unwrap_or(80);
    Ok(format!("{}://{}:{}", url.scheme(), host, port))
}

fn unreachable(runtime: Runtime, root: &str, err: &reqwest::Error) -> String {
    let name = runtime.label();
    if err.is_connect() || err.is_timeout() {
        tr!(
            format!("Couldn't find {name} at {root}. Is it open, with the server turned on?"),
            format!("Não encontrei o {name} em {root}. Ele está aberto, com o servidor ligado?"),
            format!("No encontré {name} en {root}. ¿Está abierto, con el servidor encendido?")
        )
    } else {
        tr!(format!("Error talking to {name}: {err}"), format!("Erro ao falar com o {name}: {err}"), format!("Error al comunicarse con {name}: {err}"))
    }
}

/// Como `unreachable`, com a causa: o runtime fechado ou sem rede é `network`; o prazo, `timeout`.
fn unreachable_failure(runtime: Runtime, root: &str, err: &reqwest::Error) -> Failure {
    let cause = if err.is_timeout() {
        FailCause::Timeout
    } else if err.is_connect() {
        FailCause::Network
    } else {
        FailCause::Unknown
    };
    Failure::new(unreachable(runtime, root, err), cause)
}

async fn read_error(resp: reqwest::Response) -> String {
    read_failure(resp).await.message
}

async fn read_failure(resp: reqwest::Response) -> Failure {
    let status = resp.status().as_u16();
    let text = resp.text().await.unwrap_or_default();
    let detail = serde_json::from_str::<Value>(&text)
        .ok()
        .and_then(|v| v.get("error").and_then(|e| e.get("message").or(Some(e))).and_then(|m| m.as_str().map(str::to_owned)))
        .unwrap_or(text);
    let cause = local_cause(Some(status), &detail);
    Failure::new(format!("{} ({status})", detail.trim()), cause).reference(format!("http/{status}"))
}

/// A causa de um erro do LM Studio ou do Ollama, pelo código HTTP (quando houver) e pelo texto, que eles mandam em
/// inglês.
pub fn local_cause(status: Option<u16>, text: &str) -> FailCause {
    let low = text.to_ascii_lowercase();
    let context = ["context length", "context_length", "context window", "n_ctx", "too many tokens", "exceeds the context", "maximum context"];
    if context.iter().any(|c| low.contains(c)) {
        return FailCause::ContextTooLong;
    }
    if low.contains("does not support tools") || low.contains("tool use is not supported") {
        return FailCause::NoTools;
    }
    if status == Some(404) || (low.contains("model") && (low.contains("not found") || low.contains("not loaded") || low.contains("unloaded"))) {
        return FailCause::NoModel;
    }
    match status {
        Some(s) if s >= 500 => FailCause::Down,
        _ => FailCause::Unknown,
    }
}

// ---------- Modelos ----------

#[derive(Debug, Serialize, Default, Clone)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct LocalModel {
    pub id: String,
    pub name: String,
    /// `llm`, `embedding` ou outro tipo informado pelo runtime.
    pub kind: String,
    pub publisher: Option<String>,
    pub arch: Option<String>,
    pub quantization: Option<String>,
    pub size_bytes: Option<u64>,
    pub params: Option<String>,
    pub max_context: Option<u64>,
    pub loaded: bool,
    pub instance_id: Option<String>,
    pub loaded_context: Option<u64>,
    pub tools: Option<bool>,
    pub vision: Option<bool>,
    pub reasoning: Option<bool>,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct Probe {
    pub root: String,
    pub models: Vec<LocalModel>,
}

/// O texto do campo `key`, se for texto.
pub(crate) fn s(v: &Value, key: &str) -> Option<String> {
    v.get(key).and_then(Value::as_str).map(str::to_owned)
}

pub fn parse_lmstudio_models(v: &Value) -> Vec<LocalModel> {
    let Some(list) = v.get("models").and_then(Value::as_array) else { return vec![] };
    list.iter()
        .map(|m| {
            let instance = m.get("loaded_instances").and_then(Value::as_array).and_then(|a| a.first());
            let caps = m.get("capabilities");
            let id = s(m, "key").unwrap_or_default();
            LocalModel {
                name: s(m, "display_name").unwrap_or_else(|| id.clone()),
                id,
                kind: s(m, "type").unwrap_or_else(|| "llm".into()),
                publisher: s(m, "publisher"),
                arch: s(m, "architecture"),
                quantization: m.get("quantization").and_then(|q| s(q, "name")),
                size_bytes: m.get("size_bytes").and_then(Value::as_u64),
                params: s(m, "params_string"),
                max_context: m.get("max_context_length").and_then(Value::as_u64),
                loaded: instance.is_some(),
                instance_id: instance.and_then(|i| s(i, "id")),
                loaded_context: instance.and_then(|i| i.pointer("/config/context_length")).and_then(Value::as_u64),
                tools: caps.and_then(|c| c.get("trained_for_tool_use")).and_then(Value::as_bool),
                vision: caps.and_then(|c| c.get("vision")).and_then(Value::as_bool),
                reasoning: caps.map(|c| c.get("reasoning").is_some()),
            }
        })
        .collect()
}

async fn probe_lmstudio(ai: &LocalAi, root: &str) -> Result<Vec<LocalModel>, String> {
    let resp =
        ai.http.get(format!("{root}/api/v1/models")).timeout(Duration::from_secs(5)).send().await.map_err(|e| unreachable(Runtime::Lmstudio, root, &e))?;
    if resp.status().is_success() {
        let v: Value = resp.json().await.map_err(|e| e.to_string())?;
        return Ok(parse_lmstudio_models(&v));
    }
    // Versões antigas do LM Studio só têm a API compatível com OpenAI.
    let v: Value = ai
        .http
        .get(format!("{root}/v1/models"))
        .timeout(Duration::from_secs(5))
        .send()
        .await
        .map_err(|e| unreachable(Runtime::Lmstudio, root, &e))?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    Ok(v.get("data")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(|m| s(m, "id"))
                .map(|id| LocalModel { name: id.clone(), kind: if id.contains("embed") { "embedding".into() } else { "llm".into() }, id, ..Default::default() })
                .collect()
        })
        .unwrap_or_default())
}

async fn probe_ollama(ai: &LocalAi, root: &str) -> Result<Vec<LocalModel>, String> {
    let get = |path: &str| ai.http.get(format!("{root}{path}")).timeout(Duration::from_secs(5)).send();
    let tags: Value = get("/api/tags").await.map_err(|e| unreachable(Runtime::Ollama, root, &e))?.json().await.map_err(|e| e.to_string())?;
    let running: Value = match get("/api/ps").await {
        Ok(r) => r.json().await.unwrap_or(Value::Null),
        Err(_) => Value::Null,
    };
    let running = running.get("models").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default();
    let models = tags.get("models").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default();

    // Os detalhes de cada modelo, alguns pedidos de cada vez (um por modelo, em sequência, demorava com muitos).
    let pending: Vec<_> = models.iter().map(|m| ollama_show(ai, root, m)).collect();
    let shows: Vec<Value> = futures_util::stream::iter(pending).buffered(4).collect().await;

    let mut out = vec![];
    for (m, show) in models.iter().zip(shows) {
        let Some(id) = s(m, "name") else { continue };
        let caps: Vec<String> =
            show.get("capabilities").and_then(Value::as_array).map(|a| a.iter().filter_map(|c| c.as_str().map(str::to_owned)).collect()).unwrap_or_default();
        let max_context = show
            .get("model_info")
            .and_then(Value::as_object)
            .and_then(|o| o.iter().find(|(k, _)| k.ends_with(".context_length")).and_then(|(_, v)| v.as_u64()));
        let live = running.iter().find(|r| s(r, "name").as_deref() == Some(id.as_str()));
        let details = m.get("details");
        out.push(LocalModel {
            name: id.clone(),
            kind: if caps.iter().any(|c| c == "embedding") { "embedding".into() } else { "llm".into() },
            publisher: None,
            arch: details.and_then(|d| s(d, "family")),
            quantization: details.and_then(|d| s(d, "quantization_level")),
            size_bytes: m.get("size").and_then(Value::as_u64),
            params: details.and_then(|d| s(d, "parameter_size")),
            max_context,
            loaded: live.is_some(),
            instance_id: live.map(|_| id.clone()),
            loaded_context: live.and_then(|l| l.get("context_length")).and_then(Value::as_u64),
            tools: (!caps.is_empty()).then(|| caps.iter().any(|c| c == "tools")),
            vision: (!caps.is_empty()).then(|| caps.iter().any(|c| c == "vision")),
            reasoning: (!caps.is_empty()).then(|| caps.iter().any(|c| c == "thinking")),
            id,
        });
    }
    Ok(out)
}

/// `/api/show` de um modelo do `/api/tags`. `Null` se não deu para perguntar.
async fn ollama_show(ai: &LocalAi, root: &str, model: &Value) -> Value {
    let Some(id) = model.get("name").and_then(Value::as_str) else { return Value::Null };
    match ai.http.post(format!("{root}/api/show")).json(&json!({ "model": id })).timeout(Duration::from_secs(5)).send().await {
        Ok(r) => r.json().await.unwrap_or(Value::Null),
        Err(_) => Value::Null,
    }
}

#[tauri::command]
pub async fn local_probe(ai: State<'_, LocalAi>, runtime: Runtime, base_url: String) -> Result<Probe, String> {
    let root = loopback_root(&base_url)?;
    let models = match runtime {
        Runtime::Lmstudio => probe_lmstudio(&ai, &root).await?,
        Runtime::Ollama => probe_ollama(&ai, &root).await?,
    };
    Ok(Probe { root, models })
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct LoadResult {
    pub instance_id: String,
    pub load_time_seconds: Option<f64>,
    pub context_length: Option<u64>,
}

#[tauri::command]
pub async fn local_load(ai: State<'_, LocalAi>, runtime: Runtime, base_url: String, model: String, context_length: u64) -> Result<LoadResult, String> {
    let root = loopback_root(&base_url)?;
    let started = Instant::now();
    match runtime {
        Runtime::Lmstudio => {
            let resp = ai
                .http
                .post(format!("{root}/api/v1/models/load"))
                .json(&json!({ "model": model, "context_length": context_length, "flash_attention": true, "echo_load_config": true }))
                .timeout(Duration::from_secs(600))
                .send()
                .await
                .map_err(|e| unreachable(runtime, &root, &e))?;
            if !resp.status().is_success() {
                return Err(read_error(resp).await);
            }
            let v: Value = resp.json().await.map_err(|e| e.to_string())?;
            Ok(LoadResult {
                instance_id: s(&v, "instance_id").unwrap_or(model),
                load_time_seconds: v.get("load_time_seconds").and_then(Value::as_f64),
                context_length: v.pointer("/load_config/context_length").and_then(Value::as_u64),
            })
        }
        Runtime::Ollama => {
            // Um pedido sem prompt só carrega o modelo na memória.
            let resp = ai
                .http
                .post(format!("{root}/api/generate"))
                .json(&json!({ "model": model, "keep_alive": "30m", "options": { "num_ctx": context_length } }))
                .timeout(Duration::from_secs(600))
                .send()
                .await
                .map_err(|e| unreachable(runtime, &root, &e))?;
            if !resp.status().is_success() {
                return Err(read_error(resp).await);
            }
            Ok(LoadResult { instance_id: model, load_time_seconds: Some(started.elapsed().as_secs_f64()), context_length: Some(context_length) })
        }
    }
}

#[tauri::command]
pub async fn local_unload(ai: State<'_, LocalAi>, runtime: Runtime, base_url: String, instance_id: String) -> Result<(), String> {
    let root = loopback_root(&base_url)?;
    let (url, body) = match runtime {
        Runtime::Lmstudio => (format!("{root}/api/v1/models/unload"), json!({ "instance_id": instance_id })),
        Runtime::Ollama => (format!("{root}/api/generate"), json!({ "model": instance_id, "keep_alive": 0 })),
    };
    let resp = ai.http.post(url).json(&body).timeout(Duration::from_secs(60)).send().await.map_err(|e| unreachable(runtime, &root, &e))?;
    if resp.status().is_success() { Ok(()) } else { Err(read_error(resp).await) }
}

#[tauri::command]
pub async fn local_download(ai: State<'_, LocalAi>, base_url: String, model: String, quantization: Option<String>) -> Result<Value, String> {
    let root = loopback_root(&base_url)?;
    let mut body = json!({ "model": model });
    if let Some(q) = quantization {
        body["quantization"] = json!(q);
    }
    let resp = ai
        .http
        .post(format!("{root}/api/v1/models/download"))
        .json(&body)
        .timeout(Duration::from_secs(60))
        .send()
        .await
        .map_err(|e| unreachable(Runtime::Lmstudio, &root, &e))?;
    if !resp.status().is_success() {
        return Err(read_error(resp).await);
    }
    resp.json().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn local_download_status(ai: State<'_, LocalAi>, base_url: String, job_id: String) -> Result<Value, String> {
    let root = loopback_root(&base_url)?;
    if job_id.is_empty() || !job_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') {
        return Err(tr!("Invalid download ID.", "Identificador de download inválido.", "Identificador de descarga no válido.").into());
    }
    let resp = ai
        .http
        .get(format!("{root}/api/v1/models/download/status/{job_id}"))
        .timeout(Duration::from_secs(10))
        .send()
        .await
        .map_err(|e| unreachable(Runtime::Lmstudio, &root, &e))?;
    if !resp.status().is_success() {
        return Err(read_error(resp).await);
    }
    resp.json().await.map_err(|e| e.to_string())
}

// ---------- Chat com streaming ----------

#[derive(Debug, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct ChatRequest {
    pub run_id: String,
    pub runtime: Runtime,
    pub base_url: String,
    pub model: String,
    pub messages: Vec<Value>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable))]
    pub tools: Vec<Value>,
    #[cfg_attr(test, ts(optional))]
    pub temperature: Option<f64>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable))]
    pub reasoning: bool,
    #[cfg_attr(test, ts(optional))]
    pub max_tokens: Option<u32>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub tool_choice: Option<ToolChoice>,
}

/// Se o modelo pode, deve ou não pode chamar ferramentas. `none` obriga a responder em texto.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "lowercase")]
pub enum ToolChoice {
    None,
    Auto,
    Required,
}

#[derive(Debug, Serialize, Clone)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum ChatEvent {
    Reasoning {
        text: String,
    },
    Content {
        text: String,
    },
    Tool {
        index: usize,
        name: String,
    },
    /// O provedor recusou por um motivo passageiro antes de começar a responder: nova tentativa (`attempt` de `max`)
    /// daqui a `wait_s` segundos.
    Retrying {
        attempt: u32,
        max: u32,
        cause: FailCause,
        wait_s: u64,
    },
}

#[derive(Debug, Serialize, Default, Clone, PartialEq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct ToolCall {
    pub id: String,
    pub name: String,
    pub arguments: String,
    /// `extra_content` da chamada, como veio. O Gemini 3 põe ali a assinatura do raciocínio e recusa a volta
    /// seguinte se a mensagem do assistente não a devolver.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub extra_content: Option<Value>,
}

#[derive(Debug, Serialize, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct ChatOutcome {
    pub content: String,
    pub reasoning: String,
    pub tool_calls: Vec<ToolCall>,
    pub finish_reason: Option<String>,
    pub prompt_tokens: Option<u64>,
    pub completion_tokens: Option<u64>,
    pub reasoning_tokens: Option<u64>,
    /// Tempo até o primeiro token, em milissegundos.
    pub ttft_ms: Option<u64>,
    pub elapsed_ms: u64,
    pub cancelled: bool,
    /// Custo do pedido em dólares, quando o provedor informa (o OpenRouter manda em `usage.cost`).
    pub cost_usd: Option<f64>,
    /// A resposta não chegou inteira: cortada no limite de tokens (`cutOff`), barrada pela moderação (`moderation`)
    /// ou com a conexão fechada no meio (`interrupted`).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub cause: Option<FailCause>,
}

/// Separa as linhas `data:` de um fluxo SSE que chega em pedaços arbitrários.
#[derive(Default)]
pub struct SseParser {
    buf: Vec<u8>,
}

impl SseParser {
    /// Lê as linhas completas direto do buffer e descarta de uma vez o que já foi lido, sem copiar cada linha.
    pub fn push(&mut self, chunk: &[u8]) -> Vec<String> {
        self.buf.extend_from_slice(chunk);
        let mut out = vec![];
        let mut start = 0;
        while let Some(len) = self.buf[start..].iter().position(|&b| b == b'\n') {
            let mut line = &self.buf[start..start + len];
            start += len + 1;
            while let Some(rest) = line.strip_suffix(b"\r") {
                line = rest;
            }
            if let Some(data) = line.strip_prefix(b"data:") {
                out.push(String::from_utf8_lossy(data.trim_ascii_start()).into_owned());
            }
        }
        self.buf.drain(..start);
        out
    }
}

/// Chamadas de ferramenta numa resposta, no máximo. As além disso são ignoradas.
const MAX_TOOL_CALLS: usize = 128;

/// Acumula os pedaços de uma resposta em streaming no formato da API compatível com OpenAI.
#[derive(Default)]
pub struct Accumulator {
    pub out: ChatOutcome,
    /// Veio o `[DONE]` do fim do fluxo.
    pub done: bool,
    pending_reasoning: String,
    pending_content: String,
    named: Vec<bool>,
}

impl Accumulator {
    /// Processa um `data:`. Devolve `Ok(true)` quando o fluxo terminou.
    pub fn feed(&mut self, payload: &str, events: &mut Vec<ChatEvent>) -> Result<bool, String> {
        if payload == "[DONE]" {
            self.done = true;
            return Ok(true);
        }
        let v: Value = serde_json::from_str(payload).map_err(|e| {
            tr!(format!("Invalid response from the model: {e}"), format!("Resposta inválida do modelo: {e}"), format!("Respuesta no válida del modelo: {e}"))
        })?;
        if let Some(err) = v.get("error") {
            let msg = err.get("message").and_then(Value::as_str).map(str::to_owned).unwrap_or_else(|| err.to_string());
            return Err(msg);
        }
        if let Some(u) = v.get("usage").filter(|u| !u.is_null()) {
            self.out.prompt_tokens = u.get("prompt_tokens").and_then(Value::as_u64);
            self.out.completion_tokens = u.get("completion_tokens").and_then(Value::as_u64);
            self.out.reasoning_tokens = u.pointer("/completion_tokens_details/reasoning_tokens").and_then(Value::as_u64);
            self.out.cost_usd = u.get("cost").and_then(Value::as_f64);
        }
        let Some(choice) = v.get("choices").and_then(Value::as_array).and_then(|c| c.first()) else { return Ok(false) };
        if let Some(reason) = choice.get("finish_reason").and_then(Value::as_str) {
            self.out.finish_reason = Some(reason.to_owned());
        }
        let Some(delta) = choice.get("delta") else { return Ok(false) };
        // LM Studio usa `reasoning_content`; o Ollama, `reasoning`.
        for key in ["reasoning_content", "reasoning"] {
            if let Some(t) = delta.get(key).and_then(Value::as_str).filter(|t| !t.is_empty()) {
                self.out.reasoning.push_str(t);
                self.pending_reasoning.push_str(t);
            }
        }
        if let Some(t) = delta.get("content").and_then(Value::as_str).filter(|t| !t.is_empty()) {
            self.out.content.push_str(t);
            self.pending_content.push_str(t);
        }
        if let Some(calls) = delta.get("tool_calls").and_then(Value::as_array) {
            for (pos, call) in calls.iter().enumerate() {
                let id = call.get("id").and_then(Value::as_str).filter(|id| !id.is_empty());
                let index = match (call.get("index").and_then(Value::as_u64), id) {
                    (Some(i), _) => i as usize,
                    // Sem `index` (o Gemini já mandou assim), cada chamada nova chega com o seu id num pedaço próprio:
                    // pela posição, todas cairiam na primeira.
                    (None, Some(id)) => self.out.tool_calls.iter().position(|c| c.id == id).unwrap_or(self.out.tool_calls.len().max(pos)),
                    // A continuação dos argumentos, sem id nem `index`, é da última chamada aberta.
                    (None, None) if calls.len() == 1 => self.out.tool_calls.len().saturating_sub(1),
                    (None, None) => pos,
                };
                // O índice vem do servidor: um `index` de 1e12 faria o app reservar memória até cair. Nenhum modelo pede
                // tantas ferramentas de uma vez, nem pula muito à frente das que já abriu.
                if index >= MAX_TOOL_CALLS || index > self.out.tool_calls.len() + calls.len() {
                    continue;
                }
                while self.out.tool_calls.len() <= index {
                    self.out.tool_calls.push(ToolCall::default());
                    self.named.push(false);
                }
                let slot = &mut self.out.tool_calls[index];
                if let Some(id) = id {
                    slot.id = id.to_owned();
                }
                if let Some(extra) = call.get("extra_content").filter(|e| !e.is_null()) {
                    slot.extra_content = Some(extra.clone());
                }
                if let Some(f) = call.get("function") {
                    if let Some(name) = f.get("name").and_then(Value::as_str).filter(|n| !n.is_empty()) {
                        slot.name.push_str(name);
                    }
                    if let Some(args) = f.get("arguments").and_then(Value::as_str) {
                        slot.arguments.push_str(args);
                    }
                }
                if !self.named[index] && !slot.name.is_empty() {
                    self.named[index] = true;
                    events.push(ChatEvent::Tool { index, name: slot.name.clone() });
                }
            }
        }
        Ok(false)
    }

    pub fn has_output(&self) -> bool {
        !self.out.reasoning.is_empty() || !self.out.content.is_empty() || !self.out.tool_calls.is_empty()
    }

    pub fn flush(&mut self, events: &mut Vec<ChatEvent>) {
        if !self.pending_reasoning.is_empty() {
            events.push(ChatEvent::Reasoning { text: std::mem::take(&mut self.pending_reasoning) });
        }
        if !self.pending_content.is_empty() {
            events.push(ChatEvent::Content { text: std::mem::take(&mut self.pending_content) });
        }
    }

    /// Por que a resposta não chegou inteira. Runtimes locais antigos não mandam `finish_reason`: sem ele, só conta
    /// como interrompida se também faltou o `[DONE]`.
    pub fn end_cause(&self) -> Option<FailCause> {
        match self.out.finish_reason.as_deref() {
            Some("length") => Some(FailCause::CutOff),
            Some("content_filter") => Some(FailCause::Moderation),
            Some(_) => None,
            None if !self.done => Some(FailCause::Interrupted),
            None => None,
        }
    }

    pub fn finish(mut self) -> ChatOutcome {
        for (i, call) in self.out.tool_calls.iter_mut().enumerate() {
            if call.id.is_empty() {
                call.id = format!("call_{i}");
            }
            if call.arguments.trim().is_empty() {
                call.arguments = "{}".into();
            }
        }
        self.out.tool_calls.retain(|c| !c.name.is_empty());
        self.out
    }
}

fn chat_body(req: &ChatRequest, with_reasoning_flag: bool) -> Value {
    let mut body = json!({
        "model": req.model,
        "messages": req.messages,
        "stream": true,
        "stream_options": { "include_usage": true },
    });
    if !req.tools.is_empty() {
        body["tools"] = json!(req.tools);
        if let Some(choice) = req.tool_choice {
            body["tool_choice"] = json!(choice);
        }
    }
    if let Some(t) = req.temperature {
        body["temperature"] = json!(t);
    }
    if let Some(m) = req.max_tokens {
        body["max_tokens"] = json!(m);
    }
    if with_reasoning_flag && !req.reasoning {
        // Desliga o raciocínio nos modelos que permitem (testado com o Qwen3.6 no LM Studio).
        body["reasoning_effort"] = json!("none");
    }
    body
}

/// Um pedido de chat tem duas fases, cada uma com a sua função: abrir a conexão (`open_stream`) e transmitir a
/// resposta (`pump`). As duas podem ser cortadas pelo cancelamento da execução; o que não é erro nem cancelamento
/// termina em `StreamEnd::Finished`.
#[derive(Debug, PartialEq, Eq)]
enum StreamEnd {
    Finished,
    Cancelled,
}

/// Abre a conexão com o modelo. `None` quer dizer que a execução foi cancelada antes de a resposta começar.
async fn open_stream(ai: &LocalAi, request: &ChatRequest, root: &str, cancel: &CancelToken) -> Result<Option<reqwest::Response>, Failure> {
    let url = format!("{root}/v1/chat/completions");
    // Primeiro com o campo que desliga o raciocínio; se o runtime recusar o campo (400), de novo sem ele.
    for with_flag in [true, false] {
        let send = ai.http.post(&url).json(&chat_body(request, with_flag)).send();
        let resp = tokio::select! {
            _ = cancel.cancelled() => return Ok(None),
            resp = send => resp.map_err(|e| unreachable_failure(request.runtime, root, &e))?,
        };
        if resp.status() == reqwest::StatusCode::BAD_REQUEST && with_flag && !request.reasoning {
            continue;
        }
        if !resp.status().is_success() {
            return Err(read_failure(resp).await);
        }
        return Ok(Some(resp));
    }
    Err(tr!("The model refused the request.", "O modelo recusou o pedido.", "El modelo rechazó la solicitud.").into())
}

/// Lê a resposta até o fim, mandando os pedaços para a tela no máximo a cada 60 ms. Devolve como terminou e o tempo
/// até o primeiro token.
async fn pump(
    resp: reqwest::Response,
    cancel: &CancelToken,
    on_event: &Channel<ChatEvent>,
    acc: &mut Accumulator,
    started: Instant,
) -> Result<(StreamEnd, Option<u64>), Failure> {
    let mut stream = resp.bytes_stream();
    let mut parser = SseParser::default();
    let mut events = vec![];
    let mut last_flush = Instant::now();
    let mut ttft = None;
    let mut end = StreamEnd::Finished;

    'outer: loop {
        let next = tokio::select! {
            _ = cancel.cancelled() => { end = StreamEnd::Cancelled; break; }
            next = tokio::time::timeout(Duration::from_secs(180), stream.next()) => next,
        };
        let chunk = match next {
            Err(_) => {
                return Err(Failure::new(
                    tr!(
                        "The model stopped responding for 3 minutes.",
                        "O modelo parou de responder por 3 minutos.",
                        "El modelo dejó de responder durante 3 minutos."
                    ),
                    FailCause::Timeout,
                ));
            }
            Ok(None) => break,
            Ok(Some(Err(e))) => {
                return Err(Failure::new(
                    tr!(
                        format!("The connection to the model dropped: {e}"),
                        format!("A conexão com o modelo caiu: {e}"),
                        format!("Se cayó la conexión con el modelo: {e}")
                    ),
                    FailCause::Interrupted,
                ));
            }
            Ok(Some(Ok(bytes))) => bytes,
        };
        for payload in parser.push(&chunk) {
            let done = acc.feed(&payload, &mut events).map_err(|e| {
                let cause = local_cause(None, &e);
                Failure::new(e, cause)
            })?;
            if ttft.is_none() && acc.has_output() {
                ttft = Some(started.elapsed().as_millis() as u64);
            }
            if done {
                break 'outer;
            }
        }
        if last_flush.elapsed() >= Duration::from_millis(60) {
            acc.flush(&mut events);
            last_flush = Instant::now();
        }
        for e in events.drain(..) {
            let _ = on_event.send(e);
        }
    }
    acc.flush(&mut events);
    for e in events.drain(..) {
        let _ = on_event.send(e);
    }
    Ok((end, ttft))
}

#[tauri::command]
pub async fn local_chat(ai: State<'_, LocalAi>, chats: State<'_, Chats>, request: ChatRequest, on_event: Channel<ChatEvent>) -> Result<ChatOutcome, CmdError> {
    let root = loopback_root(&request.base_url)?;
    let cancel = CancelToken::default();
    let _running = chats.0.add(request.run_id.clone(), cancel.clone());
    let started = Instant::now();
    let result = async { stream_outcome(open_stream(&ai, &request, &root, &cancel).await?, &cancel, &on_event, started).await }.await;
    crate::diagnostics::command("local_chat", started, result.as_ref().err().map(|f| &f.cause));
    Ok(result?)
}

/// O resto de um chat (IA local ou na nuvem) depois de aberta a conexão: a resposta inteira e os tempos. `None`: a
/// execução foi cancelada antes de a resposta começar.
pub(crate) async fn stream_outcome(
    resp: Option<reqwest::Response>,
    cancel: &CancelToken,
    on_event: &Channel<ChatEvent>,
    started: Instant,
) -> Result<ChatOutcome, Failure> {
    let elapsed_ms = || started.elapsed().as_millis() as u64;
    let Some(resp) = resp else {
        return Ok(ChatOutcome { cancelled: true, elapsed_ms: elapsed_ms(), ..Default::default() });
    };
    let mut acc = Accumulator::default();
    let (end, ttft) = pump(resp, cancel, on_event, &mut acc, started).await?;
    let cause = acc.end_cause();
    let mut out = acc.finish();
    out.ttft_ms = ttft;
    out.cancelled = end == StreamEnd::Cancelled;
    if !out.cancelled {
        out.cause = cause;
    }
    out.elapsed_ms = elapsed_ms();
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loopback_only() {
        assert_eq!(loopback_root("http://127.0.0.1:1234/v1").unwrap(), "http://127.0.0.1:1234");
        assert_eq!(loopback_root("http://localhost:11434").unwrap(), "http://localhost:11434");
        assert_eq!(loopback_root("http://[::1]:8080/").unwrap(), "http://[::1]:8080");
        assert!(loopback_root("http://192.168.0.10:1234").is_err());
        assert!(loopback_root("http://evil.com/v1").is_err());
        assert!(loopback_root("http://127.0.0.1.evil.com").is_err());
        assert!(loopback_root("http://user:pw@127.0.0.1:1234").is_err());
        assert!(loopback_root("file:///etc/passwd").is_err());
    }

    #[test]
    fn sse_lines_split_across_chunks() {
        let mut p = SseParser::default();
        assert!(p.push(b"data: {\"a\"").is_empty());
        assert_eq!(p.push(b":1}\r\n\r\ndata: [DONE]\n"), vec!["{\"a\":1}".to_string(), "[DONE]".to_string()]);
    }

    #[test]
    fn accumulates_reasoning_content_and_tool_calls() {
        let mut acc = Accumulator::default();
        let mut ev = vec![];
        let chunks = [
            r#"{"choices":[{"index":0,"delta":{"role":"assistant","reasoning_content":"Pensando"}}]}"#,
            r#"{"choices":[{"index":0,"delta":{"content":"Vou ver."}}]}"#,
            r#"{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"abc","type":"function","function":{"name":"disk_usage","arguments":""}}]}}]}"#,
            r#"{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\"drive\":"}}]}}]}"#,
            r#"{"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\"C\"}"}}]}}]}"#,
            r#"{"choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}"#,
            r#"{"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":5,"completion_tokens_details":{"reasoning_tokens":2}}}"#,
        ];
        for c in chunks {
            assert!(!acc.feed(c, &mut ev).unwrap());
        }
        assert!(acc.feed("[DONE]", &mut ev).unwrap());
        acc.flush(&mut ev);
        let out = acc.finish();
        assert_eq!(out.reasoning, "Pensando");
        assert_eq!(out.content, "Vou ver.");
        assert_eq!(out.tool_calls, vec![ToolCall { id: "abc".into(), name: "disk_usage".into(), arguments: "{\"drive\":\"C\"}".into(), ..Default::default() }]);
        assert_eq!(out.finish_reason.as_deref(), Some("tool_calls"));
        assert_eq!((out.prompt_tokens, out.completion_tokens, out.reasoning_tokens), (Some(10), Some(5), Some(2)));
        assert!(matches!(&ev[0], ChatEvent::Tool { name, .. } if name == "disk_usage"));
    }

    /// Um `index` absurdo vindo do servidor é ignorado, sem reservar memória para ele.
    #[test]
    fn huge_tool_call_index_is_ignored() {
        let mut acc = Accumulator::default();
        let mut ev = vec![];
        acc.feed(r#"{"choices":[{"delta":{"tool_calls":[{"index":1000000000000,"id":"x","function":{"name":"a","arguments":"{}"}}]}}]}"#, &mut ev).unwrap();
        acc.feed(r#"{"choices":[{"delta":{"tool_calls":[{"index":500,"id":"y","function":{"name":"b"}}]}}]}"#, &mut ev).unwrap();
        assert!(acc.out.tool_calls.is_empty() && ev.is_empty());
        acc.feed(r#"{"choices":[{"delta":{"tool_calls":[{"index":0,"id":"z","function":{"name":"c"}}]}}]}"#, &mut ev).unwrap();
        assert_eq!(acc.out.tool_calls.len(), 1);
    }

    #[test]
    fn stream_error_is_reported() {
        let mut acc = Accumulator::default();
        let err = acc.feed(r#"{"error":{"message":"Model unloaded"}}"#, &mut vec![]).unwrap_err();
        assert_eq!(err, "Model unloaded");
    }

    #[test]
    fn parses_lmstudio_model_list() {
        let v: Value = serde_json::from_str(
            r#"{"models":[{"type":"llm","publisher":"unsloth","key":"qwen3.6-35b-a3b","display_name":"Qwen3.6 35B A3B UD","architecture":"qwen35moe",
            "quantization":{"name":"IQ4_XS","bits_per_weight":4},"size_bytes":19516815040,"params_string":"35B-A3B",
            "loaded_instances":[{"id":"qwen3.6-35b-a3b","config":{"context_length":32768}}],"max_context_length":262144,
            "capabilities":{"vision":true,"trained_for_tool_use":true,"reasoning":{"allowed_options":["off","on"],"default":"on"}}},
            {"type":"embedding","key":"nomic","display_name":"Nomic","loaded_instances":[]}]}"#,
        )
        .unwrap();
        let m = parse_lmstudio_models(&v);
        assert_eq!(m.len(), 2);
        assert_eq!(m[0].quantization.as_deref(), Some("IQ4_XS"));
        assert_eq!(m[0].loaded_context, Some(32768));
        assert_eq!((m[0].tools, m[0].vision, m[0].reasoning), (Some(true), Some(true), Some(true)));
        assert!(!m[1].loaded);
        assert_eq!(m[1].kind, "embedding");
    }
}
