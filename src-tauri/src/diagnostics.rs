use std::{
    path::Path,
    time::{Instant, SystemTime, UNIX_EPOCH},
};

use tauri::{AppHandle, Manager, Runtime, State};

use crate::{agents::AgentHub, redact::redact, runs::FailCause};

pub const LOG_FILE: &str = "opendoo";
pub const MAX_LOG_BYTES: u128 = 2 * 1024 * 1024;
pub const KEEP_LOGS: usize = 3;
const REPORT_LINES: usize = 200;

pub fn log_plugin<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    use tauri_plugin_log::{RotationStrategy, Target, TargetKind};
    let mut targets = vec![Target::new(TargetKind::LogDir { file_name: Some(LOG_FILE.into()) })];
    if cfg!(debug_assertions) {
        targets.push(Target::new(TargetKind::Stdout));
    }
    tauri_plugin_log::Builder::new()
        .clear_targets()
        .targets(targets)
        .level(log::LevelFilter::Info)
        .level_for("tao", log::LevelFilter::Warn)
        .level_for("wry", log::LevelFilter::Warn)
        .level_for("reqwest", log::LevelFilter::Warn)
        .level_for("hyper_util", log::LevelFilter::Warn)
        .max_file_size(MAX_LOG_BYTES)
        .rotation_strategy(RotationStrategy::KeepSome(KEEP_LOGS))
        .format(|out, message, record| out.finish(format_args!("{}", log_line(SystemTime::now(), record.level(), record.target(), &message.to_string()))))
        .build()
}

pub fn log_line(at: SystemTime, level: log::Level, target: &str, message: &str) -> String {
    format!("{} {level:<5} {target}: {}", utc_stamp(at), redact(message).replace(['\r', '\n'], " "))
}

pub fn log_panics() {
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        log::error!("pânico: {}", redact(&info.to_string()));
        previous(info);
    }));
}

/// Só nome, duração e causa: nunca argumentos, prompts, respostas ou resultados (SECURITY.md).
pub fn command(name: &str, started: Instant, cause: Option<&FailCause>) {
    let ms = started.elapsed().as_millis();
    match cause {
        None => log::info!("{name}: {ms} ms"),
        Some(cause) => log::warn!("{name}: falhou em {ms} ms ({})", cause.name()),
    }
}

pub fn utc_stamp(at: SystemTime) -> String {
    let secs = at.duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    let (days, rest) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
    let (y, m, d) = civil_from_days(days);
    format!("{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}Z", rest / 3600, rest % 3600 / 60, rest % 60)
}

/// Algoritmo de Howard Hinnant.
fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (yoe + era * 400 + i64::from(m <= 2), m, d)
}

fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y.rem_euclid(400);
    let mp = i64::from((m + 9) % 12);
    let doy = (153 * mp + 2) / 5 + i64::from(d) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

pub fn parse_utc(text: &str) -> Option<i64> {
    let text = text.trim().strip_suffix('Z').or_else(|| text.trim().strip_suffix("+00:00"))?;
    let (date, time) = text.split_once('T')?;
    let mut date = date.splitn(3, '-').map(str::parse::<i64>);
    let (y, m, d) = (date.next()?.ok()?, date.next()?.ok()?, date.next()?.ok()?);
    let time = time.split('.').next()?;
    let mut time = time.splitn(3, ':').map(str::parse::<i64>);
    let (h, min, s) = (time.next()?.ok()?, time.next()?.ok()?, time.next()?.ok()?);
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) || h > 23 || min > 59 || s > 60 {
        return None;
    }
    Some(days_from_civil(y, m as u32, d as u32) * 86_400 + h * 3600 + min * 60 + s)
}

fn last_lines(path: &Path, n: usize) -> Vec<String> {
    let Ok(bytes) = std::fs::read(path) else { return vec![] };
    let text = String::from_utf8_lossy(&bytes);
    let lines: Vec<&str> = text.lines().collect();
    lines[lines.len().saturating_sub(n)..].iter().map(|l| (*l).to_owned()).collect()
}

#[tauri::command]
pub async fn diagnostics_report(app: AppHandle, hub: State<'_, AgentHub>) -> Result<String, String> {
    Ok(report(&app, &hub).await)
}

/// What "Copy diagnostics" copies and a problem report may carry (`usage.rs`): already redacted.
pub async fn report(app: &AppHandle, hub: &AgentHub) -> String {
    let mut out = vec![
        format!("OpenDoo {} ({})", app.package_info().version, app.config().identifier),
        format!("{}: {}", tr!("Generated", "Gerado", "Generado", "Généré", "生成时间", "作成日時"), utc_stamp(SystemTime::now())),
        format!(
            "Windows: {} ({} {})",
            sysinfo::System::long_os_version().unwrap_or_default(),
            tr!("build", "build", "compilación", "build", "内部版本", "ビルド"),
            sysinfo::System::kernel_version().unwrap_or_default()
        ),
        format!("{}: {}", tr!("Language", "Idioma", "Idioma", "Langue", "语言", "言語"), crate::i18n::code()),
        String::new(),
        tr!(
            "AIs on this computer:",
            "IAs neste computador:",
            "IA en esta computadora:",
            "IA sur cet ordinateur :",
            "这台电脑上的 AI：",
            "このコンピューターの AI："
        )
        .to_owned(),
    ];
    for found in crate::agents::scan(hub).await {
        out.push(found.summary());
    }
    out.push(String::new());
    let log = app.path().app_log_dir().map(|d| d.join(format!("{LOG_FILE}.log")));
    let lines = log.map(|p| last_lines(&p, REPORT_LINES)).unwrap_or_default();
    out.push(tr!(
        format!("Last {} log lines:", lines.len()),
        format!("Últimas {} linhas do log:", lines.len()),
        format!("Últimas {} líneas del log:", lines.len()),
        format!("{} dernières lignes du journal :", lines.len()),
        format!("日志的最后 {} 行：", lines.len()),
        format!("ログの最後の {} 行：", lines.len())
    ));
    out.extend(lines);
    redact(&out.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn secrets_never_reach_the_log() {
        crate::redact::register_secret("Wq9-plain-provider-value-77");
        let line =
            log_line(UNIX_EPOCH, log::Level::Warn, "app_lib::cloud", "pedido com Wq9-plain-provider-value-77 e sk-or-v1-0123456789abcdef0123\nsegunda linha");
        assert!(!line.contains("Wq9-plain-provider-value-77"), "{line}");
        assert!(!line.contains("sk-or-v1"), "{line}");
        assert!(!line.contains('\n'));
        assert!(line.starts_with("1970-01-01 00:00:00Z WARN  app_lib::cloud: pedido com "), "{line}");
    }

    #[test]
    fn dates_round_trip() {
        assert_eq!(utc_stamp(UNIX_EPOCH + std::time::Duration::from_secs(1_799_003_993)), "2027-01-03 19:19:53Z");
        assert_eq!(parse_utc("2027-01-03T19:19:53Z"), Some(1_799_003_993));
        assert_eq!(parse_utc("2026-12-11T18:08:15.123Z"), Some(parse_utc("2026-12-11T18:08:15Z").unwrap()));
        assert_eq!(parse_utc("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(
            parse_utc("2024-02-29T00:00:00Z").map(|s| utc_stamp(UNIX_EPOCH + std::time::Duration::from_secs(s as u64))).as_deref(),
            Some("2024-02-29 00:00:00Z")
        );
        assert_eq!(parse_utc("Dec 5, 12:29am"), None);
        assert_eq!(parse_utc("2026-13-01T00:00:00Z"), None);
    }

    #[test]
    fn report_reads_only_the_end_of_the_log() {
        let file = std::env::temp_dir().join(format!("opendoo-log-{}.log", std::process::id()));
        std::fs::write(&file, (1..=300).map(|i| format!("linha {i}")).collect::<Vec<_>>().join("\n")).unwrap();
        let lines = last_lines(&file, REPORT_LINES);
        assert_eq!((lines.len(), lines[0].as_str(), lines[199].as_str()), (200, "linha 101", "linha 300"));
        std::fs::remove_file(&file).unwrap();
        assert!(last_lines(&file, 5).is_empty());
    }
}
