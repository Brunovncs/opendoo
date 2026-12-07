//! O uso do plano, como cada agente informa.

use super::*;

/// Uma janela de cota do plano, como o próprio agente informa.
#[derive(Serialize, Default, Debug, PartialEq)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct UsageWindow {
    /// Os modelos que dividem esta cota, quando o plano separa (Antigravity; a semana por modelo do Claude).
    group: Option<String>,
    /// Duração da janela em minutos (300 = 5 horas, 10080 = semana). `None`: o agente não disse.
    minutes: Option<u64>,
    /// Quanto já foi usado, de 0 a 1.
    used: f64,
    /// Quando a janela zera, em segundos desde 1970 (Codex, Antigravity).
    resets_at: Option<i64>,
    /// Quando a janela zera, no texto do agente: ISO no Antigravity, "Dec 5, 12:29am" no fuso do computador no Claude Code.
    resets_text: Option<String>,
}

#[derive(Serialize, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
pub struct Usage {
    /// `false`: este agente não informa o uso do plano.
    supported: bool,
    windows: Vec<UsageWindow>,
}

/// O uso do plano, perguntado ao próprio agente sem gastar nada: `/usage` do Claude Code (respondido sem chamar o
/// modelo), `account/rateLimits/read` do Codex e `agy usage --json` do Antigravity. Os outros não informam.
#[tauri::command]
pub async fn agent_usage(app: AppHandle, id: AgentId) -> Result<Usage, String> {
    let agent = Located::find(id).await.ok_or_else(|| not_installed().message)?;
    let windows = match id {
        AgentId::ClaudeCode => claude_usage(&agent, &workspace(&app).await?).await,
        AgentId::Codex => codex_usage(&agent, &workspace(&app).await?).await,
        AgentId::Antigravity => agy_usage(&agent).await,
        _ => return Ok(Usage::default()),
    };
    windows
        .map(|windows| Usage { supported: true, windows })
        .ok_or_else(|| tr!("The AI didn't report its usage.", "A IA não respondeu sobre o uso.", "La IA no informó su uso.").into())
}

async fn claude_usage(agent: &Located, workspace: &Path) -> Option<Vec<UsageWindow>> {
    let ask = async {
        let (mut child, _) = LineChild::open_claude(agent, workspace, "opendoo-usage").await?;
        child.send(&json!({ "type": "user", "message": { "role": "user", "content": "/usage" } })).await?;
        child.until(|v| (v["type"] == "result").then(|| v["result"].as_str().unwrap_or_default().to_owned())).await
    };
    let text = tokio::time::timeout(STATUS_TIMEOUT, ask).await.ok()??;
    Some(claude_usage_lines(&text))
}

/// "Current session: 5% used · resets Dec 5, 12:29am (America/Sao_Paulo)" vira uma janela; o resto do texto fica de fora.
fn claude_usage_lines(text: &str) -> Vec<UsageWindow> {
    text.lines()
        .filter_map(|line| {
            let (label, rest) = line.trim().split_once(": ")?;
            let (percent, rest) = rest.split_once("% used")?;
            let used = percent.trim().parse::<f64>().ok()? / 100.0;
            let resets_text = rest.split_once("resets ").map(|(_, r)| r.split(" (").next().unwrap_or(r).trim().to_owned());
            let (minutes, group) = match label {
                "Current session" => (Some(300), None),
                week if week.starts_with("Current week") => {
                    (Some(10080), week.split_once('(').map(|(_, g)| g.trim_end_matches(')').to_owned()).filter(|g| g != "all models"))
                }
                other => (None, Some(other.to_owned())),
            };
            Some(UsageWindow { group, minutes, used, resets_at: None, resets_text })
        })
        .collect()
}

async fn codex_usage(agent: &Located, workspace: &Path) -> Option<Vec<UsageWindow>> {
    let ask = async {
        let mut child = LineChild::open_codex(agent, workspace).await?;
        child.send(&json!({ "id": 2, "method": "account/rateLimits/read" })).await?;
        child.until(|v| (v["id"] == 2).then(|| v["result"].clone())).await
    };
    let result = tokio::time::timeout(STATUS_TIMEOUT, ask).await.ok()??;
    Some(codex_windows(&result))
}

fn codex_windows(result: &Value) -> Vec<UsageWindow> {
    ["primary", "secondary"]
        .iter()
        .filter_map(|key| {
            let window = &result["rateLimits"][*key];
            let used = window["usedPercent"].as_f64()? / 100.0;
            Some(UsageWindow { group: None, minutes: window["windowDurationMins"].as_u64(), used, resets_at: window["resetsAt"].as_i64(), resets_text: None })
        })
        .collect()
}

async fn agy_usage(agent: &Located) -> Option<Vec<UsageWindow>> {
    let mut cmd = agent.command();
    cmd.args(["usage", "--json"]);
    let out = process::output(&mut cmd, STATUS_TIMEOUT).await?;
    Some(agy_windows(&serde_json::from_slice(&out.stdout).ok()?))
}

fn agy_windows(value: &Value) -> Vec<UsageWindow> {
    let never = |b: &Value| b["reset_time"].as_str().is_none_or(|t| t.starts_with("1970"));
    let mut windows = Vec::new();
    for group in value.pointer("/command/data/groups").and_then(Value::as_array).into_iter().flatten() {
        let buckets = group["buckets"].as_array().map(Vec::as_slice).unwrap_or_default();
        // Um grupo cheio que nunca zerou (o relógio em 1970) não entra no plano ou nunca foi usado: fica de fora.
        if buckets.iter().all(|b| never(b) && b["remaining_fraction"].as_f64() == Some(1.0)) {
            continue;
        }
        for bucket in buckets {
            let Some(remaining) = bucket["remaining_fraction"].as_f64() else { continue };
            let minutes = match bucket["window"].as_str() {
                Some("5h") => Some(300),
                Some("weekly") => Some(10080),
                _ => None,
            };
            let resets_text = (!never(bucket)).then(|| bucket["reset_time"].as_str().map(str::to_owned)).flatten();
            windows.push(UsageWindow {
                group: group["name"].as_str().map(str::to_owned),
                minutes,
                used: (1.0 - remaining).clamp(0.0, 1.0),
                resets_at: resets_text.as_deref().and_then(crate::diagnostics::parse_utc),
                resets_text,
            });
        }
    }
    windows
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn usage_from_claude_text() {
        let text = "You are currently using your subscription to power your Claude Code usage\n\nCurrent session: 5% used · resets Dec 5, 12:29am (America/Sao_Paulo)\nCurrent week (all models): 43% used · resets Dec 6, 7:59am (America/Sao_Paulo)\nCurrent week (Fable): 9.5% used · resets Dec 6, 7:59am (America/Sao_Paulo)\n\nLast 24h · 1458 requests · 13 sessions\n  71%  Start fresh";
        let windows = claude_usage_lines(text);
        assert_eq!(windows.len(), 3);
        assert_eq!(windows[0], UsageWindow { group: None, minutes: Some(300), used: 0.05, resets_at: None, resets_text: Some("Dec 5, 12:29am".into()) });
        assert_eq!((windows[1].group.as_deref(), windows[1].minutes), (None, Some(10080)));
        assert_eq!((windows[2].group.as_deref(), windows[2].used), (Some("Fable"), 0.095));
    }

    #[test]
    fn usage_from_codex_and_agy() {
        let codex = json!({ "rateLimits": { "primary": { "usedPercent": 1, "windowDurationMins": 43200, "resetsAt": 1799003993 }, "secondary": null } });
        assert_eq!(codex_windows(&codex), vec![UsageWindow { group: None, minutes: Some(43200), used: 0.01, resets_at: Some(1799003993), resets_text: None }]);
        let agy = json!({ "command": { "data": { "groups": [
            { "name": "Gemini Models", "buckets": [
                { "window": "weekly", "remaining_fraction": 0.75, "reset_time": "2026-12-11T18:08:15Z" },
                { "window": "5h", "remaining_fraction": 1, "reset_time": "2026-12-05T04:08:15Z" } ] },
            { "name": "Claude and GPT models", "buckets": [
                { "window": "weekly", "remaining_fraction": 1, "reset_time": "1970-01-01T00:00:00Z" } ] } ] } } });
        let windows = agy_windows(&agy);
        assert_eq!(windows.len(), 2);
        assert_eq!((windows[0].group.as_deref(), windows[0].minutes, windows[0].used), (Some("Gemini Models"), Some(10080), 0.25));
        assert_eq!(windows[1].resets_text.as_deref(), Some("2026-12-05T04:08:15Z"));
        assert_eq!(windows[1].resets_at, Some(1_796_443_695));
    }

    /// O uso do plano que cada agente instalado informa. `cargo test --lib agents::tests::real_usage -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn real_usage() {
        let workspace = std::env::temp_dir().join("opendoo-usage-test");
        std::fs::create_dir_all(&workspace).unwrap();
        for id in [AgentId::ClaudeCode, AgentId::Codex, AgentId::Antigravity] {
            let Some(agent) = Located::find_now(id) else { continue };
            let windows = match id {
                AgentId::ClaudeCode => claude_usage(&agent, &workspace).await,
                AgentId::Codex => codex_usage(&agent, &workspace).await,
                _ => agy_usage(&agent).await,
            };
            println!("{id:?}: {windows:?}");
            assert!(windows.is_some_and(|w| !w.is_empty()), "{id:?} não informou o uso");
        }
    }
}
