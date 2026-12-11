//! As chaves ficam no cofre do sistema e só o Rust as lê: nenhuma volta ao webview (só os 4 últimos).

use std::{
    collections::{HashMap, HashSet},
    sync::{Arc, Mutex, OnceLock},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use base64::Engine;
use ring::rand::SecureRandom;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use tauri::{State, ipc::Channel};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
};

use crate::{
    local::{ChatEvent, ChatOutcome, ToolChoice, local_cause, s, stream_outcome},
    runs::{CancelToken, Chats, CmdError, FailCause, Failure, Registry},
};

/// O perfil de desenvolvimento tem outro identificador: as chaves dele não se misturam com as do app.
static KEYRING_SERVICE: OnceLock<String> = OnceLock::new();

pub fn init(identifier: &str) {
    let _ = KEYRING_SERVICE.set(identifier.to_owned());
}

fn keyring_service() -> &'static str {
    KEYRING_SERVICE.get().map(String::as_str).unwrap_or(crate::legacy::IDENTIFIER)
}

/// Só o app instalado adota as chaves do Doable, nunca o perfil de desenvolvimento.
fn adopts_legacy_keys() -> bool {
    keyring_service() == crate::legacy::IDENTIFIER
}
const APP_URL: &str = "https://github.com/Brunovncs/opendoo";
const APP_TITLE: &str = "OpenDoo";
const ANTHROPIC_VERSION: &str = "2023-06-01";
const GOOGLE_NATIVE: &str = "https://generativelanguage.googleapis.com/v1beta";
const OPENROUTER_API: &str = "https://openrouter.ai/api/v1";
/// Ocupada, qualquer outra serve: o OpenRouter aceita qualquer porta em localhost.
const CALLBACK_PORT: u16 = 47615;
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(600);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "lowercase")]
pub enum Provider {
    Openrouter,
    Openai,
    Anthropic,
    Google,
}

impl Provider {
    fn id(self) -> &'static str {
        match self {
            Provider::Openrouter => "openrouter",
            Provider::Openai => "openai",
            Provider::Anthropic => "anthropic",
            Provider::Google => "google",
        }
    }

    fn name(self) -> &'static str {
        match self {
            Provider::Openrouter => "OpenRouter",
            Provider::Openai => "OpenAI",
            Provider::Anthropic => "Anthropic",
            Provider::Google => "Google Gemini",
        }
    }

    fn feminine(self) -> bool {
        matches!(self, Provider::Openai | Provider::Anthropic)
    }

    fn with(self, masc: &str, fem: &str) -> String {
        format!("{} {}", if self.feminine() { fem } else { masc }, self.name())
    }

    fn chat_url(self) -> &'static str {
        match self {
            Provider::Openrouter => "https://openrouter.ai/api/v1/chat/completions",
            Provider::Openai => "https://api.openai.com/v1/chat/completions",
            Provider::Anthropic => "https://api.anthropic.com/v1/chat/completions",
            Provider::Google => "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        }
    }
}

pub struct CloudAi {
    /// Separado do cliente da IA local, que só fala com este computador e ignora proxy.
    http: reqwest::Client,
    keys: Mutex<HashMap<Provider, String>>,
    lenient: Mutex<HashSet<String>>,
    sign_in: Registry<()>,
    prices: Mutex<Option<(Instant, Arc<Vec<PublicPrice>>)>>,
}

impl CloudAi {
    pub fn new() -> Self {
        let http = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(15))
            .user_agent(concat!("OpenDoo/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("cliente HTTP");
        Self { http, keys: Mutex::new(HashMap::new()), lenient: Mutex::new(HashSet::new()), sign_in: Registry::default(), prices: Mutex::default() }
    }

    pub fn cancel_sign_in(&self) {
        self.sign_in.cancel(&());
    }

    fn cache(&self, provider: Provider, key: Option<&str>) {
        if let Some(key) = key {
            crate::redact::register_secret(key);
        }
        if let Ok(mut keys) = self.keys.lock() {
            match key {
                Some(k) => keys.insert(provider, k.to_owned()),
                None => keys.remove(&provider),
            };
        }
    }

    async fn key(&self, provider: Provider) -> Result<String, String> {
        if let Some(k) = self.keys.lock().ok().and_then(|m| m.get(&provider).cloned()) {
            return Ok(k);
        }
        let key = load_key(provider).await?.ok_or_else(|| no_key(provider))?;
        self.cache(provider, Some(&key));
        Ok(key)
    }
}

fn no_key(provider: Provider) -> String {
    if provider == Provider::Openrouter {
        tr!(
            "Sign in to your OpenRouter account first.",
            "Entre na sua conta do OpenRouter primeiro.",
            "Inicia sesión en tu cuenta de OpenRouter primero.",
            "Connectez-vous d'abord à votre compte OpenRouter.",
            "请先登录你的 OpenRouter 账号。",
            "先に OpenRouter のアカウントにサインインしてください。"
        )
        .into()
    } else {
        let name = provider.name();
        tr!(
            format!("Connect your {name} key first."),
            format!("Conecte a sua chave {} primeiro.", provider.with("do", "da")),
            format!("Conecta tu clave de {name} primero."),
            format!("Connectez d'abord votre clé {name}."),
            format!("请先连接你的 {name} 密钥。"),
            format!("先に {name} のキーを接続してください。")
        )
    }
}

/// O Gemini às vezes manda uma lista com um erro só.
fn error_detail(text: &str) -> String {
    let v = serde_json::from_str::<Value>(text).ok();
    let v = match v {
        Some(Value::Array(mut a)) if !a.is_empty() => Some(a.swap_remove(0)),
        other => other,
    };
    v.and_then(|v| {
        let e = v.get("error")?;
        e.get("message").and_then(Value::as_str).or_else(|| e.as_str()).map(str::to_owned)
    })
    .unwrap_or_else(|| text.chars().take(300).collect())
    .trim()
    .to_owned()
}

#[derive(Debug, PartialEq)]
pub enum ProviderError {
    Moderation(String),
    BadKey,
    NoCredits,
    RateLimited,
    Down,
    NoTools(String),
    NoModel(String),
    Refused(String),
    Other { detail: String, status: u16 },
}

impl ProviderError {
    pub fn classify(status: u16, body: &str, model: Option<&str>) -> Self {
        let detail = error_detail(body);
        let low = body.to_ascii_lowercase();
        if low.contains("flagged") || low.contains("moderation") {
            return Self::Moderation(detail);
        }
        // O Gemini responde 400 (e não 401) para chave inválida.
        if status == 401 || status == 403 || low.contains("api_key_invalid") || low.contains("api key not valid") || low.contains("api key expired") {
            return Self::BadKey;
        }
        // A OpenAI avisa a falta de saldo com 429 e a Anthropic com 400; o OpenRouter usa o 402.
        if status == 402 || low.contains("insufficient_quota") || low.contains("credit balance is too low") || low.contains("insufficient credits") {
            return Self::NoCredits;
        }
        if status == 429 {
            return Self::RateLimited;
        }
        if status >= 500 {
            return Self::Down;
        }
        if let Some(model) = model {
            if low.contains("no endpoints found") && low.contains("tool") {
                return Self::NoTools(model.to_owned());
            }
            let missing = ["not found", "does not exist", "not a valid model", "no endpoints found", "unknown model", "model_not_found"];
            if status == 404 || (low.contains("model") && missing.iter().any(|m| low.contains(m))) {
                return Self::NoModel(model.to_owned());
            }
        }
        if status == 400 || status == 422 {
            return Self::Refused(detail);
        }
        Self::Other { detail, status }
    }

    pub fn message(&self, provider: Provider) -> String {
        let the = if provider.feminine() { "A" } else { "O" };
        let name = provider.name();
        match self {
            Self::Moderation(detail) => tr!(
                format!("{name} refused the request through content moderation: {detail}"),
                format!("{the} {name} recusou o pedido pela moderação de conteúdo: {detail}"),
                format!("{name} rechazó la solicitud por la moderación de contenido: {detail}"),
                format!("{name} a refusé la demande par modération de contenu : {detail}"),
                format!("{name} 因内容审核拒绝了请求：{detail}"),
                format!("{name} がコンテンツ モデレーションによりリクエストを拒否しました：{detail}")
            ),
            Self::BadKey => tr!(
                format!("The key was refused by {name}."),
                format!("A chave foi recusada {}.", provider.with("pelo", "pela")),
                format!("La clave fue rechazada por {name}."),
                format!("La clé a été refusée par {name}."),
                format!("{name} 拒绝了这个密钥。"),
                format!("{name} にキーが拒否されました。")
            ),
            Self::NoCredits => tr!(
                format!("No credits on {name}. Add credits to your account and try again."),
                format!("Sem créditos {}. Adicione créditos na conta e tente de novo.", provider.with("no", "na")),
                format!("Sin créditos en {name}. Agrega créditos a la cuenta e inténtalo de nuevo."),
                format!("Plus de crédits sur {name}. Ajoutez des crédits à votre compte et réessayez."),
                format!("{name} 上的额度用完了。请为账号充值后再试。"),
                format!("{name} のクレジットがありません。アカウントにクレジットを追加して、もう一度お試しください。")
            ),
            Self::RateLimited => tr!(
                format!("{name} usage limit reached; try again in a moment."),
                format!("Limite de uso {} atingido; tente em instantes.", provider.with("do", "da")),
                format!("Se alcanzó el límite de uso de {name}; inténtalo en unos instantes."),
                format!("Limite d'utilisation de {name} atteinte ; réessayez dans un instant."),
                format!("已达到 {name} 的使用限制；请稍后再试。"),
                format!("{name} の利用上限に達しました。少ししてからもう一度お試しください。")
            ),
            Self::Down => tr!(
                format!("{name} is down or overloaded right now. Try again in a moment."),
                format!("{the} {name} está fora do ar ou sobrecarregado agora. Tente de novo em instantes."),
                format!("{name} está caído o sobrecargado ahora. Inténtalo de nuevo en unos instantes."),
                format!("{name} est en panne ou surchargé en ce moment. Réessayez dans un instant."),
                format!("{name} 目前宕机或过载。请稍后再试。"),
                format!("{name} は今、停止しているか混み合っています。少ししてからもう一度お試しください。")
            ),
            Self::NoTools(model) => tr!(
                format!("The model {model} doesn't support tools on OpenRouter. Choose another model."),
                format!("O modelo {model} não aceita ferramentas no OpenRouter. Escolha outro modelo."),
                format!("El modelo {model} no admite herramientas en OpenRouter. Elige otro modelo."),
                format!("Le modèle {model} ne prend pas en charge les outils sur OpenRouter. Choisissez un autre modèle."),
                format!("模型 {model} 在 OpenRouter 上不支持工具。请选择其他模型。"),
                format!("モデル {model} は OpenRouter でツールに対応していません。別のモデルを選んでください。")
            ),
            Self::NoModel(model) => tr!(
                format!("The model {model} doesn't exist on {name}, or your account doesn't have access to it."),
                format!("O modelo {model} não existe {}, ou a sua conta não tem acesso a ele.", provider.with("no", "na")),
                format!("El modelo {model} no existe en {name}, o tu cuenta no tiene acceso a él."),
                format!("Le modèle {model} n'existe pas sur {name}, ou votre compte n'y a pas accès."),
                format!("模型 {model} 在 {name} 上不存在，或者你的账号无权使用。"),
                format!("モデル {model} は {name} に存在しないか、あなたのアカウントでは使えません。")
            ),
            Self::Refused(detail) => tr!(
                format!("{name} refused the request: {detail}"),
                format!("{the} {name} recusou o pedido: {detail}"),
                format!("{name} rechazó la solicitud: {detail}"),
                format!("{name} a refusé la demande : {detail}"),
                format!("{name} 拒绝了请求：{detail}"),
                format!("{name} がリクエストを拒否しました：{detail}")
            ),
            Self::Other { detail, status } => tr!(
                format!("{name} error: {detail} ({status})"),
                format!("Erro {}: {detail} ({status})", provider.with("do", "da")),
                format!("Error de {name}: {detail} ({status})"),
                format!("Erreur de {name} : {detail} ({status})"),
                format!("{name} 出错：{detail}（{status}）"),
                format!("{name} のエラー：{detail}（{status}）")
            ),
        }
    }
}

impl ProviderError {
    pub fn cause(&self, retry_after: Option<u64>) -> FailCause {
        match self {
            Self::Moderation(_) => FailCause::Moderation,
            Self::BadKey => FailCause::Auth,
            Self::NoCredits => FailCause::Credits,
            Self::RateLimited => FailCause::RateLimit { retry_after_s: retry_after },
            Self::Down => FailCause::Down,
            Self::NoTools(_) => FailCause::NoTools,
            Self::NoModel(_) => FailCause::NoModel,
            Self::Refused(detail) | Self::Other { detail, .. } => match local_cause(None, detail) {
                FailCause::ContextTooLong => FailCause::ContextTooLong,
                _ => FailCause::Unknown,
            },
        }
    }
}

pub fn http_error(provider: Provider, status: u16, body: &str, model: Option<&str>) -> String {
    ProviderError::classify(status, body, model).message(provider)
}

fn retry_after(headers: &reqwest::header::HeaderMap) -> Option<u64> {
    headers.get(reqwest::header::RETRY_AFTER)?.to_str().ok()?.trim().parse().ok()
}

fn net_failure(provider: Provider, err: &reqwest::Error) -> Failure {
    let cause = if err.is_timeout() { FailCause::Timeout } else { FailCause::Network };
    Failure::new(net_error(provider, err), cause)
}

fn net_error(provider: Provider, err: &reqwest::Error) -> String {
    let the = if provider.feminine() { "A" } else { "O" };
    let name = provider.name();
    if err.is_timeout() {
        tr!(
            format!("{name} took too long to respond. Try again."),
            format!("{the} {name} demorou demais para responder. Tente de novo."),
            format!("{name} tardó demasiado en responder. Inténtalo de nuevo."),
            format!("{name} a mis trop de temps à répondre. Réessayez."),
            format!("{name} 响应时间太长。请再试一次。"),
            format!("{name} の応答に時間がかかりすぎました。もう一度お試しください。")
        )
    } else if err.is_connect() {
        tr!(
            format!("Couldn't reach {name}. Check your internet connection."),
            format!("Não consegui falar com {} {name}. Confira a internet.", the.to_lowercase()),
            format!("No pude comunicarme con {name}. Revisa la conexión a internet."),
            format!("Impossible de joindre {name}. Vérifiez votre connexion Internet."),
            format!("无法连接到 {name}。请检查网络连接。"),
            format!("{name} に接続できませんでした。インターネット接続を確認してください。")
        )
    } else {
        tr!(
            format!("Error talking to {name}: {err}"),
            format!("Erro ao falar com {} {name}: {err}", the.to_lowercase()),
            format!("Error al comunicarse con {name}: {err}"),
            format!("Erreur en communiquant avec {name} : {err}"),
            format!("与 {name} 通信时出错：{err}"),
            format!("{name} との通信でエラーが発生しました：{err}")
        )
    }
}

fn openrouter_headers(rb: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
    rb.header("HTTP-Referer", APP_URL).header("X-OpenRouter-Title", APP_TITLE).header("X-Title", APP_TITLE)
}

fn bearer(rb: reqwest::RequestBuilder, provider: Provider, key: &str) -> reqwest::RequestBuilder {
    let rb = rb.bearer_auth(key);
    if provider == Provider::Openrouter { openrouter_headers(rb) } else { rb }
}

fn anthropic_native(rb: reqwest::RequestBuilder, key: &str) -> reqwest::RequestBuilder {
    rb.header("x-api-key", key).header("anthropic-version", ANTHROPIC_VERSION)
}

async fn get_json(provider: Provider, rb: reqwest::RequestBuilder) -> Result<Value, String> {
    let resp = rb.timeout(REQUEST_TIMEOUT).send().await.map_err(|e| net_error(provider, &e))?;
    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err(http_error(provider, status.as_u16(), &text, None));
    }
    resp.json().await.map_err(|e| {
        let name = provider.name();
        tr!(
            format!("Invalid response from {name}: {e}"),
            format!("Resposta inválida {}: {e}", provider.with("do", "da")),
            format!("Respuesta no válida de {name}: {e}"),
            format!("Réponse invalide de {name} : {e}"),
            format!("{name} 返回了无效的响应：{e}"),
            format!("{name} からの応答が無効です：{e}")
        )
    })
}

/// A lista de modelos do OpenRouter é pública: lá a chave se confere pelo `/key`.
fn validation_request(http: &reqwest::Client, provider: Provider, key: &str) -> reqwest::RequestBuilder {
    match provider {
        Provider::Openrouter => openrouter_headers(http.get(format!("{OPENROUTER_API}/key")).bearer_auth(key)),
        Provider::Openai => http.get("https://api.openai.com/v1/models").bearer_auth(key),
        Provider::Anthropic => anthropic_native(http.get("https://api.anthropic.com/v1/models?limit=1"), key),
        Provider::Google => http.get(format!("{GOOGLE_NATIVE}/models?pageSize=1")).header("x-goog-api-key", key),
    }
}

#[derive(Debug, Serialize, PartialEq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct KeyInfo {
    pub provider: Provider,
    pub last4: String,
}

fn key_info(provider: Provider, key: &str) -> KeyInfo {
    let chars: Vec<char> = key.chars().collect();
    KeyInfo { provider, last4: chars[chars.len().saturating_sub(4)..].iter().collect() }
}

fn keyring_error(e: keyring::v1::Error) -> String {
    tr!(
        format!("Couldn't use the system's password store: {e}"),
        format!("Não consegui usar o cofre de senhas do sistema: {e}"),
        format!("No pude usar el almacén de contraseñas del sistema: {e}"),
        format!("Impossible d'utiliser le coffre de mots de passe du système : {e}"),
        format!("无法使用系统的密码存储：{e}"),
        format!("システムのパスワード保管庫を使えませんでした：{e}")
    )
}

/// O cofre é síncrono (Gerenciador de Credenciais): roda fora das threads do runtime.
async fn with_entry<T: Send + 'static>(
    provider: Provider,
    f: impl FnOnce(keyring::v1::Entry) -> Result<T, keyring::v1::Error> + Send + 'static,
) -> Result<T, keyring::v1::Error> {
    tauri::async_runtime::spawn_blocking(move || f(keyring::v1::Entry::new(keyring_service(), provider.id())?))
        .await
        .map_err(|e| keyring::v1::Error::PlatformFailure(Box::new(e)))?
}

async fn load_key(provider: Provider) -> Result<Option<String>, String> {
    match with_entry(provider, |e| e.get_password()).await {
        Ok(k) => Ok(Some(k)),
        Err(keyring::v1::Error::NoEntry) if adopts_legacy_keys() => adopt_legacy_key(provider).await.map_err(keyring_error),
        Err(keyring::v1::Error::NoEntry) => Ok(None),
        Err(e) => Err(keyring_error(e)),
    }
}

async fn adopt_legacy_key(provider: Provider) -> Result<Option<String>, keyring::v1::Error> {
    tauri::async_runtime::spawn_blocking(move || {
        let old = keyring::v1::Entry::new(crate::legacy::OLD_IDENTIFIER, provider.id())?;
        let key = match old.get_password() {
            Ok(k) => k,
            Err(keyring::v1::Error::NoEntry) => return Ok(None),
            Err(e) => return Err(e),
        };
        keyring::v1::Entry::new(keyring_service(), provider.id())?.set_password(&key)?;
        let _ = old.delete_credential();
        Ok(Some(key))
    })
    .await
    .map_err(|e| keyring::v1::Error::PlatformFailure(Box::new(e)))?
}

async fn store_key(cloud: &CloudAi, provider: Provider, key: &str) -> Result<KeyInfo, String> {
    let owned = key.to_owned();
    with_entry(provider, move |e| e.set_password(&owned)).await.map_err(keyring_error)?;
    cloud.cache(provider, Some(key));
    Ok(key_info(provider, key))
}

fn clean_key(key: &str) -> Result<&str, String> {
    let key = key.trim();
    if key.is_empty() {
        return Err(tr!(
            "Paste the API key.",
            "Cole a chave de API.",
            "Pega la clave de API.",
            "Collez la clé API.",
            "请粘贴 API 密钥。",
            "API キーを貼り付けてください。"
        )
        .into());
    }
    // Vai num cabeçalho HTTP: só ASCII visível, sem espaços no meio.
    if !key.chars().all(|c| c.is_ascii_graphic()) {
        return Err(tr!(
            "The key has characters that aren't part of an API key. Copy it again.",
            "A chave tem caracteres que não fazem parte de uma chave de API. Copie de novo.",
            "La clave tiene caracteres que no forman parte de una clave de API. Cópiala de nuevo.",
            "La clé contient des caractères qui ne font pas partie d'une clé API. Copiez-la à nouveau.",
            "密钥中有不属于 API 密钥的字符。请重新复制。",
            "キーに API キーではない文字が含まれています。もう一度コピーしてください。"
        )
        .into());
    }
    Ok(key)
}

#[tauri::command]
pub async fn cloud_key_save(cloud: State<'_, CloudAi>, provider: Provider, key: String) -> Result<KeyInfo, String> {
    let key = clean_key(&key)?;
    get_json(provider, validation_request(&cloud.http, provider, key)).await?;
    store_key(&cloud, provider, key).await
}

#[derive(Debug, Serialize, PartialEq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct SavedKey {
    pub saved: bool,
    pub last4: Option<String>,
}

#[tauri::command]
pub async fn cloud_key_info(cloud: State<'_, CloudAi>, provider: Provider) -> Result<SavedKey, String> {
    let key = load_key(provider).await?;
    cloud.cache(provider, key.as_deref());
    Ok(SavedKey { saved: key.is_some(), last4: key.map(|k| key_info(provider, &k).last4) })
}

#[tauri::command]
pub async fn cloud_key_delete(cloud: State<'_, CloudAi>, provider: Provider) -> Result<(), String> {
    cloud.cache(provider, None);
    // Uma chave do Doable que nunca foi lida voltaria na próxima leitura.
    if adopts_legacy_keys() {
        let _ = tauri::async_runtime::spawn_blocking(move || {
            keyring::v1::Entry::new(crate::legacy::OLD_IDENTIFIER, provider.id()).and_then(|e| e.delete_credential())
        })
        .await;
    }
    match with_entry(provider, |e| e.delete_credential()).await {
        Ok(()) | Err(keyring::v1::Error::NoEntry) => Ok(()),
        Err(e) => Err(keyring_error(e)),
    }
}

fn b64url(bytes: &[u8]) -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes)
}

pub fn pkce_challenge(verifier: &str) -> String {
    b64url(&Sha256::digest(verifier.as_bytes()))
}

fn random_token(len: usize) -> Result<String, String> {
    let mut bytes = vec![0u8; len];
    ring::rand::SystemRandom::new().fill(&mut bytes).map_err(|_| {
        tr!(
            "The system didn't provide random numbers.",
            "O sistema não forneceu números aleatórios.",
            "El sistema no proporcionó números aleatorios.",
            "Le système n'a pas fourni de nombres aléatoires.",
            "系统没有提供随机数。",
            "システムが乱数を返しませんでした。"
        )
        .to_owned()
    })?;
    Ok(b64url(&bytes))
}

fn authorize_url(callback: &str, challenge: &str, state: &str) -> String {
    let mut url = url::Url::parse("https://openrouter.ai/auth").expect("endereço fixo");
    url.query_pairs_mut()
        .append_pair("callback_url", callback)
        .append_pair("code_challenge", challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", state);
    url.into()
}

#[derive(Debug, PartialEq)]
enum Callback {
    Code(String),
    Denied,
    Invalid,
    NotFound,
}

fn parse_callback(target: &str, expected_state: &str) -> Callback {
    let Ok(url) = url::Url::parse(&format!("http://localhost{target}")) else { return Callback::Invalid };
    if url.path() != "/callback" {
        return Callback::NotFound;
    }
    let pairs: HashMap<String, String> = url.query_pairs().into_owned().collect();
    match (pairs.get("code").filter(|c| !c.is_empty()), pairs.get("state")) {
        (Some(code), Some(state)) if state == expected_state => Callback::Code(code.clone()),
        (Some(_), _) => Callback::Invalid,
        // A recusa também precisa do `state`: sem ele, qualquer página aberta encerraria o login.
        (None, Some(state)) if state == expected_state && pairs.contains_key("error") => Callback::Denied,
        (None, _) => Callback::Invalid,
    }
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

fn page(title: &str, text: &str) -> String {
    format!(
        "<!doctype html><html lang=\"{}\"><head><meta charset=\"utf-8\"><title>OpenDoo</title>\
         <style>body{{font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#f6f6f4;color:#1d1d1b}}\
         main{{text-align:center;max-width:28rem;padding:2rem}}h1{{font-size:1.4rem}}p{{color:#555}}</style></head>\
         <body><main><h1>{}</h1><p>{}</p></main></body></html>",
        crate::i18n::code(),
        escape_html(title),
        escape_html(text)
    )
}

async fn respond(stream: &mut TcpStream, status: &str, body: &str) {
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes()).await;
    let _ = stream.write_all(body.as_bytes()).await;
    let _ = stream.shutdown().await;
}

async fn read_target(stream: &mut TcpStream) -> Option<String> {
    let mut buf = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    let read = async {
        while !buf.windows(4).any(|w| w == b"\r\n\r\n") && buf.len() < 16 * 1024 {
            let n = stream.read(&mut chunk).await.ok()?;
            if n == 0 {
                break;
            }
            buf.extend_from_slice(&chunk[..n]);
        }
        Some(())
    };
    tokio::time::timeout(Duration::from_secs(5), read).await.ok()??;
    let head = String::from_utf8_lossy(&buf);
    let mut parts = head.lines().next()?.split_whitespace();
    (parts.next()? == "GET").then_some(())?;
    parts.next().map(str::to_owned)
}

async fn accept(v4: &TcpListener, v6: Option<&TcpListener>) -> std::io::Result<TcpStream> {
    match v6 {
        Some(v6) => tokio::select! {
            r = v4.accept() => r.map(|(s, _)| s),
            r = v6.accept() => r.map(|(s, _)| s),
        },
        None => v4.accept().await.map(|(s, _)| s),
    }
}

async fn exchange_code(cloud: &CloudAi, code: &str, verifier: &str) -> Result<String, String> {
    let resp = openrouter_headers(cloud.http.post(format!("{OPENROUTER_API}/auth/keys")))
        .json(&json!({ "code": code, "code_verifier": verifier, "code_challenge_method": "S256" }))
        .timeout(REQUEST_TIMEOUT)
        .send()
        .await
        .map_err(|e| net_error(Provider::Openrouter, &e))?;
    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err(match status.as_u16() {
            403 => tr!(
                "OpenRouter didn't accept the authorization. Try signing in again.",
                "O OpenRouter não aceitou a autorização. Tente entrar de novo.",
                "OpenRouter no aceptó la autorización. Intenta iniciar sesión de nuevo.",
                "OpenRouter n'a pas accepté l'autorisation. Essayez de vous reconnecter.",
                "OpenRouter 没有接受授权。请尝试重新登录。",
                "OpenRouter が承認を受け付けませんでした。もう一度サインインしてみてください。"
            )
            .into(),
            s => http_error(Provider::Openrouter, s, &text, None),
        });
    }
    let v: Value = resp.json().await.map_err(|e| {
        tr!(
            format!("Invalid response from OpenRouter: {e}"),
            format!("Resposta inválida do OpenRouter: {e}"),
            format!("Respuesta no válida de OpenRouter: {e}"),
            format!("Réponse invalide d'OpenRouter : {e}"),
            format!("OpenRouter 返回了无效的响应：{e}"),
            format!("OpenRouter からの応答が無効です：{e}")
        )
    })?;
    v.get("key").and_then(Value::as_str).map(str::to_owned).ok_or_else(|| {
        tr!(
            "OpenRouter didn't return the key.",
            "O OpenRouter não devolveu a chave.",
            "OpenRouter no devolvió la clave.",
            "OpenRouter n'a pas renvoyé la clé.",
            "OpenRouter 没有返回密钥。",
            "OpenRouter がキーを返しませんでした。"
        )
        .into()
    })
}

#[derive(Debug, Serialize, Clone)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
#[cfg_attr(test, ts(rename = "OpenRouterSignInEvent"))]
pub enum SignInEvent {
    Url { url: String },
    Exchanging,
}

#[tauri::command]
pub async fn openrouter_sign_in(cloud: State<'_, CloudAi>, on_event: Channel<SignInEvent>) -> Result<KeyInfo, CmdError> {
    let key = {
        let (_running, cancel) = cloud.sign_in.start_alone(());
        sign_in_flow(&cloud, &on_event, &cancel).await.map_err(|e| CmdError::or_cancelled(e, &cancel))?
    };
    Ok(store_key(&cloud, Provider::Openrouter, &key).await?)
}

async fn sign_in_flow(cloud: &CloudAi, on_event: &Channel<SignInEvent>, cancel: &CancelToken) -> Result<String, String> {
    let emit = |e: SignInEvent| {
        let _ = on_event.send(e);
    };
    let v4 = match TcpListener::bind(("127.0.0.1", CALLBACK_PORT)).await {
        Ok(l) => l,
        Err(_) => TcpListener::bind(("127.0.0.1", 0)).await.map_err(|e| {
            tr!(
                format!("Couldn't wait for the sign-in to come back: {e}"),
                format!("Não consegui esperar a volta do login: {e}"),
                format!("No pude esperar la respuesta del inicio de sesión: {e}"),
                format!("Impossible d'attendre le retour de la connexion : {e}"),
                format!("无法等待登录结果返回：{e}"),
                format!("サインインの結果を待てませんでした：{e}")
            )
        })?,
    };
    let port = v4.local_addr().map_err(|e| e.to_string())?.port();
    // O navegador pode resolver `localhost` para o IPv6 primeiro.
    let v6 = TcpListener::bind(("::1", port)).await.ok();

    let verifier = random_token(32)?;
    let state = random_token(16)?;
    let url = authorize_url(&format!("http://localhost:{port}/callback"), &pkce_challenge(&verifier), &state);
    emit(SignInEvent::Url { url: url.clone() });
    crate::shell::open_https(&url)?;

    let wait = async {
        loop {
            let mut stream = accept(&v4, v6.as_ref()).await.map_err(|e| {
                tr!(
                    format!("The sign-in response failed: {e}"),
                    format!("A volta do login falhou: {e}"),
                    format!("La respuesta del inicio de sesión falló: {e}"),
                    format!("La réponse de connexion a échoué : {e}"),
                    format!("登录响应失败：{e}"),
                    format!("サインインの応答に失敗しました：{e}")
                )
            })?;
            let Some(target) = read_target(&mut stream).await else { continue };
            match parse_callback(&target, &state) {
                Callback::Code(code) => {
                    emit(SignInEvent::Exchanging);
                    let key = exchange_code(cloud, &code, &verifier).await;
                    let body = match &key {
                        Ok(_) => page(
                            tr!(
                                "Done, you can go back to OpenDoo.",
                                "Pronto, pode voltar ao OpenDoo.",
                                "Listo, puedes volver a OpenDoo.",
                                "C'est fait, vous pouvez revenir à OpenDoo.",
                                "完成了，你可以回到 OpenDoo 了。",
                                "完了しました。OpenDoo に戻ってください。"
                            ),
                            tr!(
                                "Your OpenRouter account is connected. You can close this tab now.",
                                "A sua conta do OpenRouter está conectada. Esta aba já pode ser fechada.",
                                "Tu cuenta de OpenRouter está conectada. Ya puedes cerrar esta pestaña.",
                                "Votre compte OpenRouter est connecté. Vous pouvez fermer cet onglet.",
                                "你的 OpenRouter 账号已连接。现在可以关闭这个标签页了。",
                                "OpenRouter のアカウントが接続されました。このタブは閉じてかまいません。"
                            ),
                        ),
                        Err(e) => {
                            page(tr!("That didn't work.", "Não deu certo.", "No funcionó.", "Ça n'a pas marché.", "没有成功。", "うまくいきませんでした。"), e)
                        }
                    };
                    respond(&mut stream, "200 OK", &body).await;
                    return key;
                }
                Callback::Denied => {
                    let body = page(
                        tr!(
                            "Sign-in canceled.",
                            "Login cancelado.",
                            "Inicio de sesión cancelado.",
                            "Connexion annulée.",
                            "登录已取消。",
                            "サインインがキャンセルされました。"
                        ),
                        tr!(
                            "Go back to OpenDoo to try again.",
                            "Volte ao OpenDoo para tentar de novo.",
                            "Vuelve a OpenDoo para intentarlo de nuevo.",
                            "Revenez à OpenDoo pour réessayer.",
                            "回到 OpenDoo 再试一次。",
                            "もう一度試すには OpenDoo に戻ってください。"
                        ),
                    );
                    respond(&mut stream, "200 OK", &body).await;
                    return Err(tr!(
                        "Access wasn't authorized on OpenRouter.",
                        "O acesso não foi autorizado no OpenRouter.",
                        "El acceso no fue autorizado en OpenRouter.",
                        "L'accès n'a pas été autorisé sur OpenRouter.",
                        "OpenRouter 上未授权访问。",
                        "OpenRouter でアクセスが許可されませんでした。"
                    )
                    .into());
                }
                Callback::Invalid => {
                    let body = page(
                        tr!(
                            "Incomplete address.",
                            "Endereço incompleto.",
                            "Dirección incompleta.",
                            "Adresse incomplète.",
                            "地址不完整。",
                            "アドレスが不完全です。"
                        ),
                        tr!(
                            "Go back to OpenDoo and use \"Open again\".",
                            "Volte ao OpenDoo e use \"Abrir de novo\".",
                            "Vuelve a OpenDoo y usa \"Abrir de nuevo\".",
                            "Revenez à OpenDoo et utilisez \"Rouvrir\".",
                            "回到 OpenDoo，点击\"重新打开\"。",
                            "OpenDoo に戻って \"もう一度開く\" を使ってください。"
                        ),
                    );
                    respond(&mut stream, "400 Bad Request", &body).await
                }
                Callback::NotFound => {
                    respond(
                        &mut stream,
                        "404 Not Found",
                        &page(tr!("Nothing here.", "Nada aqui.", "Nada aquí.", "Rien ici.", "这里什么都没有。", "ここには何もありません。"), ""),
                    )
                    .await
                }
            }
        }
    };
    tokio::select! {
        r = tokio::time::timeout(SIGN_IN_TIMEOUT, wait) => r.unwrap_or_else(|_| {
            Err(tr!(
                "Sign-in took longer than 10 minutes and was canceled.",
                "O login passou de 10 minutos e foi cancelado.",
                "El inicio de sesión pasó de 10 minutos y se canceló.",
                "La connexion a pris plus de 10 minutes et a été annulée.",
                "登录超过了 10 分钟，已被取消。",
                "サインインに 10 分以上かかったため、キャンセルされました。"
            )
            .into())
        }),
        _ = cancel.cancelled() => Err("cancelado".into()),
    }
}

#[tauri::command]
pub fn openrouter_sign_in_cancel(cloud: State<'_, CloudAi>) {
    cloud.sign_in.cancel(&());
}

#[derive(Debug, Serialize, PartialEq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct Credits {
    pub total: Option<f64>,
    pub used: f64,
    pub remaining: Option<f64>,
    pub scope: CreditScope,
}

#[derive(Debug, Serialize, PartialEq, Clone, Copy)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "lowercase")]
pub enum CreditScope {
    Account,
    Key,
}

fn parse_account_credits(v: &Value) -> Option<Credits> {
    let d = v.get("data")?;
    let total = d.get("total_credits")?.as_f64()?;
    let used = d.get("total_usage")?.as_f64()?;
    Some(Credits { total: Some(total), used, remaining: Some(total - used), scope: CreditScope::Account })
}

fn parse_key_credits(v: &Value) -> Option<Credits> {
    let d = v.get("data")?;
    Some(Credits {
        total: d.get("limit").and_then(Value::as_f64),
        used: d.get("usage")?.as_f64()?,
        remaining: d.get("limit_remaining").and_then(Value::as_f64),
        scope: CreditScope::Key,
    })
}

#[tauri::command]
pub async fn openrouter_credits(cloud: State<'_, CloudAi>) -> Result<Credits, String> {
    let p = Provider::Openrouter;
    let key = cloud.key(p).await?;
    let resp = openrouter_headers(cloud.http.get(format!("{OPENROUTER_API}/credits")).bearer_auth(&key))
        .timeout(REQUEST_TIMEOUT)
        .send()
        .await
        .map_err(|e| net_error(p, &e))?;
    match resp.status().as_u16() {
        200 => {
            let v: Value = resp.json().await.map_err(|e| e.to_string())?;
            parse_account_credits(&v).ok_or_else(no_credits_info)
        }
        // O saldo da conta pode exigir uma chave de gestão: aí fica o gasto e o limite desta chave.
        403 => {
            let v = get_json(p, openrouter_headers(cloud.http.get(format!("{OPENROUTER_API}/key")).bearer_auth(&key))).await?;
            parse_key_credits(&v).ok_or_else(no_credits_info)
        }
        s => Err(http_error(p, s, &resp.text().await.unwrap_or_default(), None)),
    }
}

fn no_credits_info() -> String {
    tr!(
        "OpenRouter didn't report the credits.",
        "O OpenRouter não informou os créditos.",
        "OpenRouter no informó los créditos.",
        "OpenRouter n'a pas indiqué les crédits.",
        "OpenRouter 没有提供额度信息。",
        "OpenRouter がクレジットを返しませんでした。"
    )
    .into()
}

#[derive(Debug, Serialize, Clone, PartialEq, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct CloudModel {
    pub id: String,
    pub name: String,
    pub context_length: Option<u64>,
    pub tools: bool,
    pub price_in: Option<f64>,
    pub price_out: Option<f64>,
}

/// Em dólares por milhão; negativo quer dizer "varia" (roteadores).
pub fn per_million(v: Option<&Value>) -> Option<f64> {
    let per_token = match v? {
        Value::String(t) => t.trim().parse::<f64>().ok()?,
        Value::Number(n) => n.as_f64()?,
        _ => return None,
    };
    (per_token >= 0.0).then(|| (per_token * 1e12).round() / 1e6)
}

pub fn parse_openrouter_models(v: &Value) -> Vec<CloudModel> {
    let Some(list) = v.get("data").and_then(Value::as_array) else { return vec![] };
    list.iter()
        .filter(|m| m.pointer("/architecture/output_modalities").and_then(Value::as_array).is_none_or(|o| o.iter().any(|x| x == "text")))
        .filter_map(|m| {
            let id = s(m, "id")?;
            Some(CloudModel {
                name: s(m, "name").unwrap_or_else(|| id.clone()),
                context_length: m.get("context_length").and_then(Value::as_u64),
                tools: m.get("supported_parameters").and_then(Value::as_array).is_some_and(|p| p.iter().any(|x| x == "tools")),
                price_in: per_million(m.pointer("/pricing/prompt")),
                price_out: per_million(m.pointer("/pricing/completion")),
                id,
            })
        })
        .collect()
}

pub fn openai_chat_model(id: &str) -> bool {
    let chat = id.starts_with("gpt-") || id.starts_with("chatgpt-") || (id.starts_with('o') && id[1..].starts_with(|c: char| c.is_ascii_digit()));
    // Os `-pro`, os `codex` e o `computer-use` só existem na API Responses.
    let other = [
        "embedding",
        "audio",
        "realtime",
        "tts",
        "whisper",
        "dall-e",
        "moderation",
        "transcribe",
        "image",
        "search",
        "instruct",
        "codex",
        "-pro",
        "computer-use",
        "deep-research",
        "sora",
    ];
    chat && !other.iter().any(|o| id.contains(o))
}

pub fn parse_openai_models(v: &Value) -> Vec<CloudModel> {
    let mut list: Vec<(i64, CloudModel)> = v
        .get("data")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(|m| {
                    let id = s(m, "id").filter(|id| openai_chat_model(id))?;
                    let created = m.get("created").and_then(Value::as_i64).unwrap_or(0);
                    Some((created, CloudModel { name: id.clone(), id, tools: true, ..Default::default() }))
                })
                .collect()
        })
        .unwrap_or_default();
    list.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.id.cmp(&b.1.id)));
    list.into_iter().map(|(_, m)| m).collect()
}

pub fn parse_anthropic_models(v: &Value) -> Vec<CloudModel> {
    v.get("data")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(|m| {
                    let id = s(m, "id")?;
                    Some(CloudModel {
                        name: s(m, "display_name").unwrap_or_else(|| id.clone()),
                        context_length: m.get("max_input_tokens").and_then(Value::as_u64),
                        tools: true,
                        id,
                        ..Default::default()
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

/// O id vai sem o prefixo `models/`, como a API compatível com OpenAI espera.
pub fn parse_google_models(v: &Value) -> Vec<CloudModel> {
    let skip = ["embedding", "image", "tts", "audio", "live", "robotics", "computer-use", "aqa", "veo", "imagen"];
    v.get("models")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter(|m| m.get("supportedGenerationMethods").and_then(Value::as_array).is_some_and(|g| g.iter().any(|x| x == "generateContent")))
                .filter_map(|m| {
                    let id = s(m, "name")?.trim_start_matches("models/").to_owned();
                    (id.starts_with("gemini") && !skip.iter().any(|k| id.contains(k))).then(|| CloudModel {
                        name: s(m, "displayName").unwrap_or_else(|| id.clone()),
                        context_length: m.get("inputTokenLimit").and_then(Value::as_u64),
                        tools: true,
                        id,
                        ..Default::default()
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

#[tauri::command]
pub async fn cloud_models(cloud: State<'_, CloudAi>, provider: Provider) -> Result<Vec<CloudModel>, String> {
    let http = &cloud.http;
    match provider {
        Provider::Openrouter => {
            let v = get_json(provider, openrouter_headers(http.get(format!("{OPENROUTER_API}/models")))).await?;
            cloud.keep_prices(parse_public_prices(&v));
            Ok(parse_openrouter_models(&v))
        }
        Provider::Openai => {
            let key = cloud.key(provider).await?;
            Ok(parse_openai_models(&get_json(provider, http.get("https://api.openai.com/v1/models").bearer_auth(&key)).await?))
        }
        Provider::Anthropic => {
            let key = cloud.key(provider).await?;
            Ok(parse_anthropic_models(&get_json(provider, anthropic_native(http.get("https://api.anthropic.com/v1/models?limit=1000"), &key)).await?))
        }
        Provider::Google => {
            let key = cloud.key(provider).await?;
            let mut out = vec![];
            let mut page_token: Option<String> = None;
            for _ in 0..10 {
                let mut url = url::Url::parse(&format!("{GOOGLE_NATIVE}/models")).expect("endereço fixo");
                url.query_pairs_mut().append_pair("pageSize", "1000");
                if let Some(t) = &page_token {
                    url.query_pairs_mut().append_pair("pageToken", t);
                }
                let v = get_json(provider, http.get(url).header("x-goog-api-key", &key)).await?;
                out.extend(parse_google_models(&v));
                page_token = s(&v, "nextPageToken").filter(|t| !t.is_empty());
                if page_token.is_none() {
                    break;
                }
            }
            Ok(out)
        }
    }
}

#[derive(Debug, Serialize, Clone, PartialEq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct PublicPrice {
    pub id: String,
    pub price_in: f64,
    pub price_out: f64,
}

const PRICES_FOR: Duration = Duration::from_secs(24 * 60 * 60);

pub fn parse_public_prices(v: &Value) -> Vec<PublicPrice> {
    let per_token = |p: Option<&Value>| match p? {
        Value::String(t) => t.trim().parse::<f64>().ok().filter(|n| n.is_finite() && *n >= 0.0),
        Value::Number(n) => n.as_f64().filter(|n| *n >= 0.0),
        _ => None,
    };
    let Some(list) = v.get("data").and_then(Value::as_array) else { return vec![] };
    list.iter()
        .filter_map(|m| {
            Some(PublicPrice { id: s(m, "id")?, price_in: per_token(m.pointer("/pricing/prompt"))?, price_out: per_token(m.pointer("/pricing/completion"))? })
        })
        .collect()
}

impl CloudAi {
    fn keep_prices(&self, prices: Vec<PublicPrice>) {
        if !prices.is_empty()
            && let Ok(mut kept) = self.prices.lock()
        {
            *kept = Some((Instant::now(), Arc::new(prices)));
        }
    }
}

#[tauri::command]
pub async fn public_prices(cloud: State<'_, CloudAi>) -> Result<Vec<PublicPrice>, String> {
    if let Some(prices) = cloud.prices.lock().ok().and_then(|p| p.as_ref().filter(|(at, _)| at.elapsed() < PRICES_FOR).map(|(_, l)| l.clone())) {
        return Ok(prices.as_ref().clone());
    }
    let read = get_json(Provider::Openrouter, openrouter_headers(cloud.http.get(format!("{OPENROUTER_API}/models")))).await;
    let prices = read.map(|v| parse_public_prices(&v)).unwrap_or_default();
    cloud.keep_prices(prices.clone());
    Ok(prices)
}

#[derive(Debug, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct CloudChatRequest {
    pub run_id: String,
    pub provider: Provider,
    pub model: String,
    pub messages: Vec<Value>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional = nullable))]
    pub tools: Vec<Value>,
    #[cfg_attr(test, ts(optional))]
    pub temperature: Option<f64>,
    #[cfg_attr(test, ts(optional))]
    pub max_tokens: Option<u32>,
    #[serde(default)]
    #[cfg_attr(test, ts(optional))]
    pub tool_choice: Option<ToolChoice>,
}

/// `lenient`: a segunda tentativa depois de um 400, sem o que os provedores costumam recusar.
pub fn chat_body(req: &CloudChatRequest, lenient: bool) -> Value {
    let p = req.provider;
    let mut body = json!({ "model": req.model, "messages": req.messages, "stream": true });
    match p {
        Provider::Openrouter => body["usage"] = json!({ "include": true }),
        _ if !lenient => body["stream_options"] = json!({ "include_usage": true }),
        _ => {}
    }
    if !req.tools.is_empty() {
        body["tools"] = json!(req.tools);
        if let Some(choice) = req.tool_choice {
            body["tool_choice"] = json!(if lenient && choice == ToolChoice::Required { ToolChoice::Auto } else { choice });
        }
    }
    // Os Claude a partir do 4.7 recusam temperatura abaixo de 1 pela API compatível; o padrão deles já serve.
    if let Some(t) = req.temperature.filter(|_| !lenient && p != Provider::Anthropic) {
        body["temperature"] = json!(t);
    }
    if let Some(m) = req.max_tokens {
        // Os modelos de raciocínio da OpenAI só aceitam `max_completion_tokens`; os outros aceitam os dois.
        body[if p == Provider::Openai { "max_completion_tokens" } else { "max_tokens" }] = json!(m);
    }
    body
}

const CHAT_ATTEMPTS: u32 = 3;
const RETRY_WAITS: [Duration; 2] = [Duration::from_secs(2), Duration::from_secs(6)];
const MAX_RETRY_AFTER: u64 = 30;

fn retry_wait(cause: &FailCause, attempt: u32, jitter: f64) -> Option<Duration> {
    if !cause.transient() || attempt >= CHAT_ATTEMPTS {
        return None;
    }
    if let FailCause::RateLimit { retry_after_s: Some(s) } = cause {
        return (*s <= MAX_RETRY_AFTER).then(|| Duration::from_secs(*s));
    }
    RETRY_WAITS.get(attempt as usize - 1).map(|base| base.mul_f64(1.0 + 0.25 * jitter.clamp(0.0, 1.0)))
}

fn jitter() -> f64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.subsec_nanos() % 1000).unwrap_or(0) as f64 / 1000.0
}

async fn with_retries<T, Fut>(cancel: &CancelToken, on_retry: impl Fn(u32, &FailCause, u64), mut attempt: impl FnMut() -> Fut) -> Result<Option<T>, Failure>
where
    Fut: std::future::Future<Output = Result<Option<T>, Failure>>,
{
    let mut tried = 1;
    loop {
        let failure = match attempt().await {
            Err(failure) => failure,
            done => return done,
        };
        let Some(wait) = retry_wait(&failure.cause, tried, jitter()) else { return Err(failure) };
        tried += 1;
        on_retry(tried, &failure.cause, wait.as_millis().div_ceil(1000) as u64);
        tokio::select! {
            _ = cancel.cancelled() => return Ok(None),
            _ = tokio::time::sleep(wait) => {}
        }
    }
}

async fn open_stream(
    cloud: &CloudAi,
    req: &CloudChatRequest,
    key: &str,
    cancel: &CancelToken,
    on_event: &Channel<ChatEvent>,
) -> Result<Option<reqwest::Response>, Failure> {
    let on_retry = |attempt, cause: &FailCause, wait_s| {
        let _ = on_event.send(ChatEvent::Retrying { attempt, max: CHAT_ATTEMPTS, cause: cause.clone(), wait_s });
    };
    with_retries(cancel, on_retry, || open_once(cloud, req, key, cancel)).await
}

async fn open_once(cloud: &CloudAi, req: &CloudChatRequest, key: &str, cancel: &CancelToken) -> Result<Option<reqwest::Response>, Failure> {
    let p = req.provider;
    let remembered = format!("{}/{}", p.id(), req.model);
    let known = cloud.lenient.lock().is_ok_and(|s| s.contains(&remembered));
    let attempts: &[bool] = if known { &[true] } else { &[false, true] };
    let mut last_error = Failure::from("");
    for &lenient in attempts {
        let send = bearer(cloud.http.post(p.chat_url()), p, key).json(&chat_body(req, lenient)).send();
        let resp = tokio::select! {
            _ = cancel.cancelled() => return Ok(None),
            resp = send => resp.map_err(|e| net_failure(p, &e))?,
        };
        let status = resp.status();
        if status.is_success() {
            if lenient
                && !known
                && let Ok(mut s) = cloud.lenient.lock()
            {
                s.insert(remembered);
            }
            return Ok(Some(resp));
        }
        let wait = retry_after(resp.headers());
        let text = resp.text().await.unwrap_or_default();
        let error = ProviderError::classify(status.as_u16(), &text, Some(&req.model));
        last_error = Failure::new(error.message(p), error.cause(wait)).reference(format!("http/{}", status.as_u16()));
        if status != reqwest::StatusCode::BAD_REQUEST || !matches!(error, ProviderError::Refused(_)) {
            break;
        }
    }
    Err(last_error)
}

#[tauri::command]
pub async fn cloud_chat(
    chats: State<'_, Chats>,
    cloud: State<'_, CloudAi>,
    request: CloudChatRequest,
    on_event: Channel<ChatEvent>,
) -> Result<ChatOutcome, CmdError> {
    if request.model.trim().is_empty() {
        return Err(Failure::new(
            tr!("Choose a model.", "Escolha um modelo.", "Elige un modelo.", "Choisissez un modèle.", "请选择一个模型。", "モデルを選んでください。"),
            FailCause::NoModel,
        )
        .into());
    }
    let cancel = CancelToken::default();
    let _running = chats.0.add(request.run_id.clone(), cancel.clone());
    let started = Instant::now();
    let result = async {
        let key = cloud.key(request.provider).await.map_err(|message| {
            // Sem chave guardada é como uma chave recusada: a tela leva a conectar de novo.
            let cause = if message == no_key(request.provider) { FailCause::Auth } else { FailCause::Storage };
            Failure::new(message, cause)
        })?;
        let resp = open_stream(&cloud, &request, &key, &cancel, &on_event).await?;
        stream_outcome(resp, &cancel, &on_event, started).await
    }
    .await;
    crate::diagnostics::command("cloud_chat", started, result.as_ref().err().map(|f| &f.cause));
    Ok(result?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn req(provider: Provider) -> CloudChatRequest {
        CloudChatRequest {
            run_id: "r".into(),
            provider,
            model: "m".into(),
            messages: vec![json!({ "role": "user", "content": "oi" })],
            tools: vec![json!({ "type": "function", "function": { "name": "f", "parameters": {} } })],
            temperature: Some(0.3),
            max_tokens: Some(1000),
            tool_choice: Some(ToolChoice::Required),
        }
    }

    #[test]
    fn body_per_provider() {
        let openai = chat_body(&req(Provider::Openai), false);
        assert_eq!(openai["stream_options"], json!({ "include_usage": true }));
        assert_eq!(openai["max_completion_tokens"], json!(1000));
        assert!(openai.get("max_tokens").is_none());
        assert_eq!(openai["temperature"], json!(0.3));
        assert_eq!(openai["tool_choice"], json!("required"));
        assert!(openai.get("reasoning_effort").is_none());

        let anthropic = chat_body(&req(Provider::Anthropic), false);
        assert!(anthropic.get("temperature").is_none());
        assert_eq!(anthropic["max_tokens"], json!(1000));

        let router = chat_body(&req(Provider::Openrouter), false);
        assert_eq!(router["usage"], json!({ "include": true }));
        assert!(router.get("stream_options").is_none());

        let google = chat_body(&req(Provider::Google), false);
        assert_eq!(google["stream_options"], json!({ "include_usage": true }));
        assert_eq!(google["max_tokens"], json!(1000));
    }

    #[test]
    fn lenient_body_drops_what_providers_refuse() {
        let b = chat_body(&req(Provider::Google), true);
        assert!(b.get("stream_options").is_none());
        assert!(b.get("temperature").is_none());
        assert_eq!(b["tool_choice"], json!("auto"));
        let mut r = req(Provider::Openai);
        r.tool_choice = Some(ToolChoice::None);
        assert_eq!(chat_body(&r, true)["tool_choice"], json!("none"));
        r.tools.clear();
        assert!(chat_body(&r, false).get("tool_choice").is_none());
    }

    #[test]
    fn pkce_matches_rfc_7636() {
        assert_eq!(pkce_challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
        let v = random_token(32).unwrap();
        assert_eq!(v.len(), 43);
        assert_ne!(v, random_token(32).unwrap());
    }

    #[test]
    fn authorize_url_carries_pkce() {
        let u = url::Url::parse(&authorize_url("http://localhost:47615/callback", "abc", "st")).unwrap();
        let q: HashMap<_, _> = u.query_pairs().into_owned().collect();
        assert_eq!(u.as_str().split('?').next(), Some("https://openrouter.ai/auth"));
        assert_eq!(q["callback_url"], "http://localhost:47615/callback");
        assert_eq!(q["code_challenge"], "abc");
        assert_eq!(q["code_challenge_method"], "S256");
        assert_eq!(q["state"], "st");
    }

    #[test]
    fn callback_requires_code_and_state() {
        assert_eq!(parse_callback("/callback?code=xyz&state=s1", "s1"), Callback::Code("xyz".into()));
        assert_eq!(parse_callback("/callback?code=xyz&state=other", "s1"), Callback::Invalid);
        assert_eq!(parse_callback("/callback?code=xyz", "s1"), Callback::Invalid);
        assert_eq!(parse_callback("/callback?code=&state=s1", "s1"), Callback::Invalid);
        assert_eq!(parse_callback("/callback", "s1"), Callback::Invalid);
        assert_eq!(parse_callback("/callback?error=access_denied&state=s1", "s1"), Callback::Denied);
        assert_eq!(parse_callback("/callback?error=access_denied", "s1"), Callback::Invalid);
        assert_eq!(parse_callback("/callback?error=access_denied&state=other", "s1"), Callback::Invalid);
        assert_eq!(parse_callback("/favicon.ico", "s1"), Callback::NotFound);
    }

    #[test]
    fn error_mapping() {
        let e = |p, s, b: &str| http_error(p, s, b, Some("x/y"));
        assert_eq!(e(Provider::Openrouter, 401, r#"{"error":{"message":"No auth"}}"#), "The key was refused by OpenRouter.");
        assert_eq!(e(Provider::Openai, 401, "{}"), "The key was refused by OpenAI.");
        assert_eq!(
            e(Provider::Google, 400, r#"[{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}]"#),
            "The key was refused by Google Gemini."
        );
        assert!(e(Provider::Openrouter, 402, "{}").starts_with("No credits on OpenRouter"));
        assert!(e(Provider::Openai, 429, r#"{"error":{"code":"insufficient_quota"}}"#).starts_with("No credits on OpenAI"));
        assert!(e(Provider::Anthropic, 400, r#"{"error":{"message":"Your credit balance is too low"}}"#).starts_with("No credits on Anthropic"));
        assert_eq!(e(Provider::Anthropic, 429, "{}"), "Anthropic usage limit reached; try again in a moment.");
        assert!(e(Provider::Anthropic, 529, "{}").contains("is down"));
        assert!(e(Provider::Openai, 404, r#"{"error":{"message":"The model `x` does not exist"}}"#).starts_with("The model x/y doesn't exist on OpenAI"));
        assert!(
            e(Provider::Openrouter, 400, r#"{"error":{"message":"x/y is not a valid model ID"}}"#).starts_with("The model x/y doesn't exist on OpenRouter")
        );
        assert!(e(Provider::Openrouter, 404, r#"{"error":{"message":"No endpoints found that support tool use."}}"#).contains("doesn't support tools"));
        assert!(e(Provider::Openrouter, 403, r#"{"error":{"message":"Input was flagged"}}"#).contains("content moderation"));
        assert_eq!(
            e(Provider::Openai, 400, r#"{"error":{"message":"Unsupported parameter: 'temperature'"}}"#),
            "OpenAI refused the request: Unsupported parameter: 'temperature'"
        );
    }

    #[test]
    fn causes_from_provider_errors() {
        let cause = |s, b: &str| ProviderError::classify(s, b, Some("x/y")).cause(None);
        assert_eq!(cause(401, "{}"), FailCause::Auth);
        assert_eq!(cause(402, "{}"), FailCause::Credits);
        assert_eq!(cause(429, r#"{"error":{"code":"insufficient_quota"}}"#), FailCause::Credits);
        assert_eq!(ProviderError::classify(429, "{}", None).cause(Some(12)), FailCause::RateLimit { retry_after_s: Some(12) });
        assert_eq!(cause(503, "{}"), FailCause::Down);
        assert_eq!(cause(404, "{}"), FailCause::NoModel);
        assert_eq!(cause(400, r#"{"error":{"message":"This model's maximum context length is 8192 tokens"}}"#), FailCause::ContextTooLong);
        assert_eq!(cause(400, r#"{"error":{"message":"Unsupported parameter"}}"#), FailCause::Unknown);
    }

    #[test]
    fn retry_waits() {
        let rate = |s| FailCause::RateLimit { retry_after_s: s };
        assert_eq!(retry_wait(&FailCause::Down, 1, 0.0), Some(Duration::from_secs(2)));
        assert_eq!(retry_wait(&FailCause::Network, 2, 1.0), Some(Duration::from_millis(7500)));
        assert_eq!(retry_wait(&FailCause::Timeout, 3, 0.0), None);
        assert_eq!(retry_wait(&rate(Some(10)), 1, 0.5), Some(Duration::from_secs(10)));
        assert_eq!(retry_wait(&rate(Some(31)), 1, 0.0), None);
        assert_eq!(retry_wait(&rate(None), 1, 0.0), Some(Duration::from_secs(2)));
        for never in [FailCause::Credits, FailCause::Auth, FailCause::NoModel, FailCause::Moderation, FailCause::Unknown] {
            assert_eq!(retry_wait(&never, 1, 0.0), None, "{never:?}");
        }
    }

    #[tokio::test(start_paused = true)]
    async fn retries_wait_and_stop() {
        let cancel = CancelToken::default();
        let tries = std::cell::Cell::new(0);
        let seen = std::sync::Mutex::new(Vec::new());
        let on_retry = |attempt, cause: &FailCause, wait_s| seen.lock().unwrap().push((attempt, cause.clone(), wait_s));
        let started = tokio::time::Instant::now();
        let result = with_retries(&cancel, on_retry, || {
            tries.set(tries.get() + 1);
            let n = tries.get();
            async move { if n < 3 { Err(Failure::new("caiu", FailCause::Down)) } else { Ok(Some(n)) } }
        })
        .await;
        assert_eq!(result, Ok(Some(3)));
        let seen = seen.into_inner().unwrap();
        assert_eq!(seen.iter().map(|(a, c, _)| (*a, c.clone())).collect::<Vec<_>>(), [(2, FailCause::Down), (3, FailCause::Down)]);
        assert!(started.elapsed() >= Duration::from_secs(8) && started.elapsed() <= Duration::from_secs(10));

        let tries = std::cell::Cell::new(0);
        let result: Result<Option<()>, _> = with_retries(
            &cancel,
            |_, _, _| {},
            || {
                tries.set(tries.get() + 1);
                async { Err(Failure::new("sem saldo", FailCause::Credits)) }
            },
        )
        .await;
        assert_eq!((result.unwrap_err().cause, tries.get()), (FailCause::Credits, 1));

        let canceller = cancel.clone();
        let result: Result<Option<()>, _> =
            with_retries(&cancel, move |_, _, _| canceller.cancel(), || async { Err(Failure::new("x", FailCause::Network)) }).await;
        assert_eq!(result, Ok(None));
    }

    #[test]
    fn public_prices_per_token() {
        let v = json!({ "data": [
            { "id": "a/b", "pricing": { "prompt": "0.000003", "completion": "0.000015" } },
            { "id": "openrouter/auto", "pricing": { "prompt": "-1", "completion": "-1" } },
            { "id": "sem/preco" }
        ]});
        assert_eq!(parse_public_prices(&v), vec![PublicPrice { id: "a/b".into(), price_in: 0.000003, price_out: 0.000015 }]);
    }

    #[test]
    fn prices_per_million() {
        assert_eq!(per_million(Some(&json!("0.000003"))), Some(3.0));
        assert_eq!(per_million(Some(&json!("0.00000015"))), Some(0.15));
        assert_eq!(per_million(Some(&json!("0"))), Some(0.0));
        assert_eq!(per_million(Some(&json!("-1"))), None);
        assert_eq!(per_million(Some(&json!("abc"))), None);
        assert_eq!(per_million(None), None);
    }

    #[test]
    fn parses_openrouter_models() {
        let v = json!({ "data": [
            { "id": "anthropic/claude-x", "name": "Claude X", "context_length": 200000,
              "pricing": { "prompt": "0.000003", "completion": "0.000015" },
              "supported_parameters": ["tools", "temperature"], "architecture": { "output_modalities": ["text"] } },
            { "id": "img/gen", "name": "Img", "architecture": { "output_modalities": ["image"] } },
            { "id": "openrouter/auto", "pricing": { "prompt": "-1", "completion": "-1" } }
        ]});
        let m = parse_openrouter_models(&v);
        assert_eq!(m.len(), 2);
        assert_eq!(
            m[0],
            CloudModel {
                id: "anthropic/claude-x".into(),
                name: "Claude X".into(),
                context_length: Some(200000),
                tools: true,
                price_in: Some(3.0),
                price_out: Some(15.0)
            }
        );
        assert_eq!((m[1].name.as_str(), m[1].tools, m[1].price_in), ("openrouter/auto", false, None));
    }

    #[test]
    fn filters_provider_model_lists() {
        for id in ["gpt-4.1", "gpt-5-mini", "o3", "o4-mini", "chatgpt-4o-latest"] {
            assert!(openai_chat_model(id), "{id}");
        }
        for id in [
            "text-embedding-3-large",
            "gpt-4o-audio-preview",
            "gpt-image-1",
            "whisper-1",
            "dall-e-3",
            "tts-1",
            "omni-moderation-latest",
            "o1-pro",
            "gpt-5-codex",
            "gpt-4o-realtime-preview",
            "gpt-4o-mini-transcribe",
            "davinci-002",
        ] {
            assert!(!openai_chat_model(id), "{id}");
        }
        let g = json!({ "models": [
            { "name": "models/gemini-2.5-flash", "displayName": "Gemini 2.5 Flash", "inputTokenLimit": 1048576, "supportedGenerationMethods": ["generateContent", "countTokens"] },
            { "name": "models/gemini-embedding-001", "supportedGenerationMethods": ["embedContent"] },
            { "name": "models/gemini-2.5-flash-image", "supportedGenerationMethods": ["generateContent"] }
        ]});
        let m = parse_google_models(&g);
        assert_eq!(m.len(), 1);
        assert_eq!((m[0].id.as_str(), m[0].context_length), ("gemini-2.5-flash", Some(1048576)));
        let a = parse_anthropic_models(&json!({ "data": [{ "id": "claude-x", "display_name": "Claude X", "type": "model" }] }));
        assert_eq!((a[0].name.as_str(), a[0].tools), ("Claude X", true));
    }

    #[test]
    fn credits_from_account_or_key() {
        let acc = parse_account_credits(&json!({ "data": { "total_credits": 10.0, "total_usage": 2.5 } })).unwrap();
        assert_eq!(acc, Credits { total: Some(10.0), used: 2.5, remaining: Some(7.5), scope: CreditScope::Account });
        let key = parse_key_credits(&json!({ "data": { "limit": null, "usage": 1.25, "limit_remaining": null } })).unwrap();
        assert_eq!(key, Credits { total: None, used: 1.25, remaining: None, scope: CreditScope::Key });
    }

    #[test]
    fn accumulator_reads_cost_and_gemini_signatures() {
        let mut acc = crate::local::Accumulator::default();
        let mut ev = vec![];
        let chunks = [
            r#"{"choices":[{"index":0,"delta":{"tool_calls":[{"id":"a","type":"function","function":{"name":"f","arguments":"{}"},"extra_content":{"google":{"thought_signature":"sig"}}}]}}]}"#,
            r#"{"choices":[{"index":0,"delta":{"tool_calls":[{"id":"b","type":"function","function":{"name":"g","arguments":"{\"x\":1}"}}]},"finish_reason":"tool_calls"}]}"#,
            r#"{"choices":[],"usage":{"prompt_tokens":194,"completion_tokens":2,"cost":0.00095}}"#,
        ];
        for c in chunks {
            acc.feed(c, &mut ev).unwrap();
        }
        let out = acc.finish();
        assert_eq!(out.cost_usd, Some(0.00095));
        assert_eq!(out.tool_calls.len(), 2);
        assert_eq!(out.tool_calls[0].extra_content, Some(json!({ "google": { "thought_signature": "sig" } })));
        assert_eq!((out.tool_calls[1].id.as_str(), out.tool_calls[1].arguments.as_str()), ("b", "{\"x\":1}"));
        let wire = serde_json::to_value(&out).unwrap();
        assert_eq!(wire["costUsd"], json!(0.00095));
        assert_eq!(wire["toolCalls"][0]["extraContent"]["google"]["thought_signature"], json!("sig"));
        assert!(wire["toolCalls"][1].get("extraContent").is_none());
    }

    #[test]
    fn key_cleanup_and_last4() {
        assert_eq!(clean_key("  sk-abc123  \n").unwrap(), "sk-abc123");
        assert!(clean_key("   ").is_err());
        assert!(clean_key("sk abc").is_err());
        assert_eq!(key_info(Provider::Openai, "sk-abc123").last4, "c123");
        assert_eq!(key_info(Provider::Openai, "ab").last4, "ab");
        assert_eq!(serde_json::to_value(key_info(Provider::Google, "AIzaXYZ1")).unwrap(), json!({ "provider": "google", "last4": "XYZ1" }));
    }

    /// Usa o cofre real do sistema.
    #[test]
    #[ignore]
    fn keyring_roundtrip() {
        let entry = keyring::v1::Entry::new(keyring_service(), "opendoo-test").unwrap();
        entry.set_password("segredo-de-teste").unwrap();
        assert_eq!(entry.get_password().unwrap(), "segredo-de-teste");
        entry.delete_credential().unwrap();
        assert!(matches!(entry.get_password(), Err(keyring::v1::Error::NoEntry)));
    }

    /// Rede real, com uma chave obviamente inválida.
    #[tokio::test]
    #[ignore]
    async fn invalid_keys_are_refused() {
        crate::install_tls();
        let cloud = CloudAi::new();
        for p in [Provider::Openrouter, Provider::Openai, Provider::Anthropic, Provider::Google] {
            let err = get_json(p, validation_request(&cloud.http, p, "sk-invalid")).await.unwrap_err();
            assert!(err.starts_with("The key was refused"), "{p:?}: {err}");
        }
    }

    /// Só com uma chave em `OPENDOO_TEST_<PROVEDOR>_KEY` (e o modelo em `..._MODEL`).
    #[tokio::test]
    #[ignore]
    async fn real_chat_with_env_key() {
        crate::install_tls();
        let cloud = CloudAi::new();
        let defaults = [
            (Provider::Openrouter, "openai/gpt-4o-mini"),
            (Provider::Openai, "gpt-4o-mini"),
            (Provider::Anthropic, "claude-haiku-4-5"),
            (Provider::Google, "gemini-2.5-flash"),
        ];
        for (p, default_model) in defaults {
            let var = format!("OPENDOO_TEST_{}_KEY", p.id().to_uppercase());
            let Ok(key) = std::env::var(&var) else { continue };
            let model = std::env::var(format!("OPENDOO_TEST_{}_MODEL", p.id().to_uppercase())).unwrap_or_else(|_| default_model.into());
            let mut r = req(p);
            r.model = model;
            r.tool_choice = None;
            r.messages = vec![json!({ "role": "user", "content": "Responda só: ok" })];
            let cancel = CancelToken::default();
            let resp = open_once(&cloud, &r, &key, &cancel).await.unwrap().unwrap();
            let mut acc = crate::local::Accumulator::default();
            let mut ev = vec![];
            let mut parser = crate::local::SseParser::default();
            let bytes = resp.bytes().await.unwrap();
            for payload in parser.push(&bytes) {
                if acc.feed(&payload, &mut ev).unwrap() {
                    break;
                }
            }
            let out = acc.finish();
            assert!(!out.content.is_empty(), "{p:?}");
            println!("{p:?}: {:?} tokens={:?}/{:?} cost={:?}", out.content, out.prompt_tokens, out.completion_tokens, out.cost_usd);
        }
    }
}
