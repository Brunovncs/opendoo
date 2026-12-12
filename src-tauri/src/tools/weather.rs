//! Previsão do tempo pelo Open-Meteo: três endereços fixos, só GET, sem chave nem cadastro. Os parâmetros passam por
//! uma lista fechada e só levam letras, números e poucos sinais, então nada além de uma consulta de tempo sai daqui.

use std::time::Duration;

use serde_json::{Map, Value};
use url::Url;

const GEOCODING: &str = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST: &str = "https://api.open-meteo.com/v1/forecast";
const AIR: &str = "https://air-quality-api.open-meteo.com/v1/air-quality";
const BODY_CAP: usize = 2 * 1024 * 1024;
const VALUE_CAP: usize = 2_000;

type Pairs = Vec<(String, String)>;
type Check = fn(&[(String, String)]) -> Result<(), String>;

const GEOCODING_KEYS: &[&str] = &["name", "count", "language", "countryCode"];
const FORECAST_KEYS: &[&str] = &[
    "latitude",
    "longitude",
    "current",
    "hourly",
    "daily",
    "minutely_15",
    "timezone",
    "forecast_days",
    "forecast_hours",
    "past_days",
    "start_date",
    "end_date",
    "temperature_unit",
    "wind_speed_unit",
    "precipitation_unit",
    "models",
    "cell_selection",
];
const AIR_KEYS: &[&str] = &[
    "latitude",
    "longitude",
    "current",
    "hourly",
    "domains",
    "timezone",
    "forecast_days",
    "forecast_hours",
    "past_days",
    "start_date",
    "end_date",
    "cell_selection",
];

/// Um valor vira texto de consulta: listas juntam com vírgula, como o Open-Meteo espera.
fn text_of(value: &Value) -> Option<String> {
    match value {
        Value::String(s) => Some(s.trim().to_owned()),
        Value::Number(n) => Some(n.to_string()),
        Value::Bool(b) => Some(b.to_string()),
        Value::Array(list) => {
            let parts: Option<Vec<String>> = list.iter().map(|v| text_of(v).filter(|s| !s.is_empty())).collect();
            parts.map(|p| p.join(","))
        }
        _ => None,
    }
}

fn safe(text: &str) -> bool {
    !text.is_empty() && text.len() <= VALUE_CAP && text.chars().all(|c| c.is_alphanumeric() || " _,.:/+-".contains(c))
}

fn bad_value(key: &str) -> String {
    tr!(
        format!("The value of \"{key}\" isn't valid: use letters, numbers and commas."),
        format!("O valor de \"{key}\" não é válido: use letras, números e vírgulas."),
        format!("El valor de \"{key}\" no es válido: usa letras, números y comas."),
        format!("La valeur de « {key} » n'est pas valide : utilise des lettres, des chiffres et des virgules."),
        format!("“{key}”的值无效：请使用字母、数字和逗号。"),
        format!("「{key}」の値が正しくありません。文字、数字、カンマを使ってください。")
    )
}

/// Os parâmetros aceitos; os outros ficam de fora e voltam listados.
fn query(args: &Value, allowed: &[&str]) -> Result<(Pairs, Vec<String>), String> {
    let empty = Map::new();
    let object = args.as_object().unwrap_or(&empty);
    let mut pairs = Vec::new();
    let mut ignored = Vec::new();
    for (key, value) in object {
        if !allowed.contains(&key.as_str()) {
            ignored.push(key.clone());
            continue;
        }
        if value.is_null() {
            continue;
        }
        let text = text_of(value).filter(|t| safe(t)).ok_or_else(|| bad_value(key))?;
        pairs.push((key.clone(), text));
    }
    Ok((pairs, ignored))
}

fn coordinates(pairs: &[(String, String)]) -> Result<(), String> {
    for (key, limit) in [("latitude", 90.0), ("longitude", 180.0)] {
        let values: Vec<&str> = pairs.iter().filter(|(k, _)| k == key).flat_map(|(_, v)| v.split(',')).collect();
        if values.is_empty() {
            return Err(tr!(
                format!("Missing argument \"{key}\"."),
                format!("Falta o argumento \"{key}\"."),
                format!("Falta el argumento \"{key}\"."),
                format!("Argument \"{key}\" manquant."),
                format!("缺少参数 \"{key}\"。"),
                format!("引数 \"{key}\" がありません。")
            ));
        }
        if !values.iter().all(|v| v.trim().parse::<f64>().is_ok_and(|n| n.abs() <= limit)) {
            return Err(bad_value(key));
        }
    }
    Ok(())
}

fn url_of(base: &str, pairs: &[(String, String)]) -> Result<Url, String> {
    Url::parse_with_params(base, pairs).map_err(|e| e.to_string())
}

async fn get(url: Url) -> Result<Value, String> {
    let failed = |reason: String| {
        tr!(
            format!("I couldn't reach Open-Meteo: {reason}"),
            format!("Não consegui falar com o Open-Meteo: {reason}"),
            format!("No pude conectar con Open-Meteo: {reason}"),
            format!("Je n'ai pas pu joindre Open-Meteo : {reason}"),
            format!("无法连接 Open-Meteo：{reason}"),
            format!("Open-Meteo に接続できませんでした：{reason}")
        )
    };
    let client = super::http()
        .timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent(concat!("OpenDoo/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| e.to_string())?;
    let response = client.get(url).send().await.map_err(|e| failed(e.to_string()))?;
    let status = response.status();
    let body = response.bytes().await.map_err(|e| failed(e.to_string()))?;
    if body.len() > BODY_CAP {
        return Err(tr!(
            "The forecast came too big: ask for fewer days or fewer variables.",
            "A previsão veio grande demais: peça menos dias ou menos variáveis.",
            "El pronóstico llegó demasiado grande: pide menos días o menos variables.",
            "La prévision est trop volumineuse : demande moins de jours ou moins de variables.",
            "预报数据太大了：请减少天数或变量。",
            "予報が大きすぎます。日数か変数を減らしてください。"
        )
        .into());
    }
    let parsed: Value = serde_json::from_slice(&body).map_err(|e| failed(e.to_string()))?;
    if !status.is_success() {
        let reason = parsed["reason"].as_str().map_or_else(|| status.to_string(), str::to_owned);
        return Err(tr!(
            format!("Open-Meteo refused the query: {reason}"),
            format!("O Open-Meteo recusou a consulta: {reason}"),
            format!("Open-Meteo rechazó la consulta: {reason}"),
            format!("Open-Meteo a refusé la requête : {reason}"),
            format!("Open-Meteo 拒绝了这次查询：{reason}"),
            format!("Open-Meteo がクエリを拒否しました：{reason}")
        ));
    }
    Ok(parsed)
}

fn with_ignored(mut result: Value, ignored: Vec<String>) -> Value {
    if !ignored.is_empty()
        && let Some(o) = result.as_object_mut()
    {
        o.insert("parametros_ignorados".into(), ignored.into());
    }
    result
}

fn run(base: &str, args: &Value, allowed: &[&str], check: Check) -> Result<Value, String> {
    let (pairs, ignored) = query(args, allowed)?;
    check(&pairs)?;
    let url = url_of(base, &pairs)?;
    let result = tauri::async_runtime::block_on(get(url))?;
    Ok(with_ignored(result, ignored))
}

fn place_name(pairs: &[(String, String)]) -> Result<(), String> {
    if pairs.iter().any(|(k, _)| k == "name") {
        Ok(())
    } else {
        Err(tr!(
            "Missing argument \"name\".",
            "Falta o argumento \"name\".",
            "Falta el argumento \"name\".",
            "Argument \"name\" manquant.",
            "缺少参数 \"name\"。",
            "引数 \"name\" がありません。"
        )
        .into())
    }
}

pub fn geocoding(args: &Value) -> Result<Value, String> {
    run(GEOCODING, args, GEOCODING_KEYS, place_name)
}

pub fn forecast(args: &Value) -> Result<Value, String> {
    run(FORECAST, args, FORECAST_KEYS, coordinates)
}

pub fn air_quality(args: &Value) -> Result<Value, String> {
    run(AIR, args, AIR_KEYS, coordinates)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn lists_join_with_commas_and_unknown_keys_are_reported() {
        let (pairs, ignored) =
            query(&json!({ "latitude": -22.9, "longitude": "-47.06", "daily": ["temperature_2m_max", "weather_code"], "format": "csv" }), FORECAST_KEYS)
                .unwrap();
        assert_eq!(
            pairs,
            vec![
                ("daily".to_owned(), "temperature_2m_max,weather_code".to_owned()),
                ("latitude".to_owned(), "-22.9".to_owned()),
                ("longitude".to_owned(), "-47.06".to_owned())
            ]
        );
        assert_eq!(ignored, vec!["format".to_owned()]);
    }

    #[test]
    fn only_plain_values_go_out() {
        for bad in [json!("a&b=c"), json!("x\ny"), json!("<script>"), json!({ "a": 1 }), json!(["ok", { "a": 1 }]), json!(""), json!("a".repeat(VALUE_CAP + 1))]
        {
            assert!(query(&json!({ "latitude": 1, "longitude": 1, "timezone": bad }), FORECAST_KEYS).is_err(), "{bad}");
        }
        assert!(query(&json!({ "timezone": "America/Sao_Paulo" }), FORECAST_KEYS).is_ok());
        assert!(query(&json!({ "name": "São Paulo" }), GEOCODING_KEYS).is_ok());
    }

    #[test]
    fn coordinates_are_required_and_in_range() {
        let pairs = |v: Value| query(&v, FORECAST_KEYS).unwrap().0;
        assert!(coordinates(&pairs(json!({ "latitude": -22.9, "longitude": -47.06 }))).is_ok());
        assert!(coordinates(&pairs(json!({ "latitude": "52.5,48.8", "longitude": "13.4,2.3" }))).is_ok());
        assert!(coordinates(&pairs(json!({ "latitude": -22.9 }))).is_err());
        assert!(coordinates(&pairs(json!({ "latitude": 91, "longitude": 0 }))).is_err());
        assert!(coordinates(&pairs(json!({ "latitude": "abc", "longitude": 0 }))).is_err());
        assert!(place_name(&query(&json!({ "count": 3 }), GEOCODING_KEYS).unwrap().0).is_err());
    }

    #[test]
    fn queries_go_only_to_open_meteo() {
        let pairs = vec![("latitude".to_owned(), "1".to_owned()), ("longitude".to_owned(), "2".to_owned())];
        for base in [GEOCODING, FORECAST, AIR] {
            let url = url_of(base, &pairs).unwrap();
            assert_eq!(url.scheme(), "https");
            assert!(url.host_str().is_some_and(|h| h.ends_with(".open-meteo.com")), "{url}");
        }
        assert_eq!(url_of(FORECAST, &pairs).unwrap().query(), Some("latitude=1&longitude=2"));
    }

    #[test]
    fn ignored_keys_are_told_back() {
        let out = with_ignored(json!({ "daily": {} }), vec!["format".into()]);
        assert_eq!(out["parametros_ignorados"], json!(["format"]));
        assert_eq!(with_ignored(json!({ "a": 1 }), vec![]), json!({ "a": 1 }));
    }

    #[test]
    #[ignore = "fala com o Open-Meteo de verdade"]
    fn real_forecast() {
        let place = geocoding(&json!({ "name": "Campinas", "count": 1, "language": "pt", "countryCode": "BR" })).unwrap();
        assert_eq!(place["results"][0]["admin1"], "São Paulo");
        let out = forecast(
            &json!({ "latitude": -22.9, "longitude": -47.06, "timezone": "auto", "daily": ["temperature_2m_max", "weather_code"], "forecast_days": 3 }),
        )
        .unwrap();
        assert_eq!(out["daily"]["time"].as_array().map(Vec::len), Some(3));
        let air = air_quality(&json!({ "latitude": -22.9, "longitude": -47.06, "hourly": "uv_index", "forecast_days": 1 })).unwrap();
        assert!(air["hourly"]["uv_index"].is_array());
    }
}
