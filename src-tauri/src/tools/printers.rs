use std::time::Duration;

use serde_json::{Value, json};

use super::{PrinterArgs, parse_args, required};

/// O nome entra por variável de ambiente, nunca colado no script: aspas ou `;` não viram comando.
#[cfg(windows)]
fn powershell(script: &str, printer: Option<&str>) -> Result<Value, String> {
    use base64::Engine;

    let full = format!("$ProgressPreference='SilentlyContinue'\n[Console]::OutputEncoding=[System.Text.Encoding]::UTF8\n{script}");
    let utf16: Vec<u8> = full.encode_utf16().flat_map(u16::to_le_bytes).collect();
    let mut cmd = std::process::Command::new(crate::shell::windows_exe(r"System32\WindowsPowerShell\v1.0\powershell.exe"));
    cmd.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand"]).arg(base64::engine::general_purpose::STANDARD.encode(utf16));
    match printer {
        Some(name) => cmd.env("OPENDOO_PRINTER", name),
        None => cmd.env_remove("OPENDOO_PRINTER"),
    };
    let out = crate::process::output_blocking(cmd, Duration::from_secs(45))
        .map_err(|e| {
            tr!(
                format!("Couldn't open PowerShell: {e}"),
                format!("Não consegui abrir o PowerShell: {e}"),
                format!("No pude abrir PowerShell: {e}"),
                format!("Impossible d'ouvrir PowerShell : {e}"),
                format!("无法打开 PowerShell：{e}"),
                format!("PowerShell を開けませんでした：{e}")
            )
        })?
        .ok_or(tr!(
            "Windows took too long to answer about the printers (the print service may be stuck).",
            "O Windows demorou demais para responder sobre as impressoras (o serviço de impressão pode estar travado).",
            "Windows tardó demasiado en responder sobre las impresoras (el servicio de impresión puede estar trabado).",
            "Windows a mis trop de temps à répondre au sujet des imprimantes (le service d'impression est peut-être bloqué).",
            "Windows 回应打印机信息的时间太长（打印服务可能卡住了）。",
            "プリンターについての Windows の応答に時間がかかりすぎました（印刷サービスが止まっているかもしれません）。"
        ))?;
    let (stdout, stderr) = (String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    let text = stdout.trim().trim_start_matches('\u{feff}');
    if text.is_empty() {
        let reason = stderr
            .lines()
            .map(str::trim)
            .find(|l| !l.is_empty())
            .unwrap_or(tr!("no answer", "sem resposta", "sin respuesta", "pas de réponse", "没有响应", "応答なし"))
            .to_owned();
        return Err(if out.status.success() {
            tr!(
                "PowerShell didn't answer anything.",
                "O PowerShell não respondeu nada.",
                "PowerShell no respondió nada.",
                "PowerShell n'a rien répondu.",
                "PowerShell 没有返回任何内容。",
                "PowerShell から何も返ってきませんでした。"
            )
            .into()
        } else {
            tr!(
                format!("Windows refused: {reason}"),
                format!("O Windows recusou: {reason}"),
                format!("Windows lo rechazó: {reason}"),
                format!("Windows a refusé : {reason}"),
                format!("Windows 拒绝了：{reason}"),
                format!("Windows に拒否されました：{reason}")
            )
        });
    }
    serde_json::from_str(text).map_err(|_| {
        let start: String = text.chars().take(200).collect();
        tr!(
            format!("Unexpected answer from PowerShell: {start}"),
            format!("Resposta inesperada do PowerShell: {start}"),
            format!("Respuesta inesperada de PowerShell: {start}"),
            format!("Réponse inattendue de PowerShell : {start}"),
            format!("PowerShell 返回了意外的结果：{start}"),
            format!("PowerShell から予期しない応答がありました：{start}")
        )
    })
}

#[cfg(not(windows))]
fn powershell(_: &str, _: Option<&str>) -> Result<Value, String> {
    Err(tr!(
        "Only available on Windows in this version.",
        "Disponível só no Windows nesta versão.",
        "Disponible solo en Windows en esta versión.",
        "Disponible uniquement sous Windows dans cette version.",
        "此版本仅支持 Windows。",
        "このバージョンでは Windows でのみ利用できます。"
    )
    .into())
}

const LIST: &str = r#"
$default = (Get-CimInstance -ClassName Win32_Printer -Filter 'Default=TRUE' -ErrorAction SilentlyContinue | Select-Object -First 1).Name
$list = @(foreach ($p in Get-Printer -ErrorAction Stop) {
  $jobs = @(Get-PrintJob -PrinterName $p.Name -ErrorAction SilentlyContinue).Count
  [pscustomobject]@{ nome = $p.Name; padrao = ($p.Name -eq $default); status = [string]$p.PrinterStatus; porta = $p.PortName; driver = $p.DriverName; compartilhada = [bool]$p.Shared; tipo = [string]$p.Type; trabalhos = $jobs }
})
ConvertTo-Json -InputObject $list -Depth 3 -Compress
"#;

/// `$n` fica com o nome exato (como `-ceq`), sem os curingas do `Get-Printer -Name`.
const ONE_PRINTER: &str = r#"
$all = @(Get-Printer -ErrorAction Stop | ForEach-Object { $_.Name })
$n = @($all | Where-Object { $_ -ceq $env:OPENDOO_PRINTER }) | Select-Object -First 1
if ($null -eq $n) { ConvertTo-Json -InputObject ([pscustomobject]@{ impressora_inexistente = $true; existentes = $all }) -Compress; exit }
"#;

const QUEUE: &str = r#"
$names = if ($null -ne $n) { @($n) } else { @(Get-Printer -ErrorAction Stop | ForEach-Object { $_.Name }) }
$jobs = @(foreach ($n in $names) { foreach ($j in @(Get-PrintJob -PrinterName $n -ErrorAction SilentlyContinue)) {
  [pscustomobject]@{ impressora = $n; id = $j.Id; documento = $j.DocumentName; dono = $j.UserName; status = [string]$j.JobStatus; paginas = $j.TotalPages; impressas = $j.PagesPrinted; tamanho_kb = [math]::Round($j.Size / 1KB); enviado = $(if ($j.SubmittedTime) { $j.SubmittedTime.ToString('yyyy-MM-dd HH:mm') } else { $null }) }
} })
ConvertTo-Json -InputObject $jobs -Depth 3 -Compress
"#;

const CLEAR: &str = r#"
$result = @(foreach ($j in @(Get-PrintJob -PrinterName $n -ErrorAction Stop)) {
  try { Remove-PrintJob -InputObject $j -ErrorAction Stop; [pscustomobject]@{ id = $j.Id; documento = $j.DocumentName; dono = $j.UserName; ok = $true; erro = $null } }
  catch { [pscustomobject]@{ id = $j.Id; documento = $j.DocumentName; dono = $j.UserName; ok = $false; erro = $_.Exception.Message } }
})
$remaining = @(Get-PrintJob -PrinterName $n -ErrorAction SilentlyContinue).Count
ConvertTo-Json -InputObject ([pscustomobject]@{ resultados = $result; restantes = $remaining }) -Depth 4 -Compress
"#;

fn printer_status(raw: &str) -> String {
    let words: Vec<&str> = raw
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| match s {
            "Normal" | "0" => tr!("ready", "pronta", "lista", "prête", "就绪", "準備完了"),
            "Paused" => tr!("paused", "pausada", "en pausa", "en pause", "已暂停", "一時停止中"),
            "Error" => tr!("error", "com erro", "con error", "en erreur", "出错", "エラー"),
            "PendingDeletion" => tr!("being removed", "sendo removida", "eliminándose", "en cours de suppression", "正在删除", "削除中"),
            "PaperJam" => tr!("paper jam", "papel atolado", "papel atascado", "bourrage papier", "卡纸", "紙詰まり"),
            "PaperOut" => tr!("out of paper", "sem papel", "sin papel", "plus de papier", "缺纸", "用紙切れ"),
            "ManualFeed" => tr!(
                "waiting for paper in manual feed",
                "esperando papel na alimentação manual",
                "esperando papel en la alimentación manual",
                "en attente de papier dans l'alimentation manuelle",
                "等待手动进纸",
                "手差しトレイへの給紙待ち"
            ),
            "PaperProblem" => tr!("paper problem", "problema com o papel", "problema con el papel", "problème de papier", "纸张问题", "用紙の問題"),
            "Offline" => tr!(
                "off or disconnected",
                "desligada ou desconectada",
                "apagada o desconectada",
                "éteinte ou déconnectée",
                "已关闭或已断开连接",
                "電源オフまたは未接続"
            ),
            "IOActive" | "Busy" | "Processing" => tr!("busy", "ocupada", "ocupada", "occupée", "忙碌", "使用中"),
            "Printing" => tr!("printing", "imprimindo", "imprimiendo", "impression en cours", "正在打印", "印刷中"),
            "OutputBinFull" => {
                tr!("output tray full", "bandeja de saída cheia", "bandeja de salida llena", "bac de sortie plein", "出纸盒已满", "排紙トレイがいっぱい")
            }
            "NotAvailable" => tr!("unavailable", "indisponível", "no disponible", "indisponible", "不可用", "利用できません"),
            "Waiting" => tr!("waiting", "esperando", "esperando", "en attente", "等待中", "待機中"),
            "Initializing" | "WarmingUp" => tr!("starting up", "iniciando", "iniciando", "en cours de démarrage", "正在启动", "起動中"),
            "TonerLow" => tr!(
                "toner or ink running low",
                "toner ou tinta acabando",
                "tóner o tinta por acabarse",
                "toner ou encre presque épuisé",
                "碳粉或墨水快用完了",
                "トナーまたはインクが残りわずか"
            ),
            "NoToner" => {
                tr!("out of toner or ink", "sem toner ou tinta", "sin tóner ni tinta", "plus de toner ou d'encre", "碳粉或墨水已用完", "トナーまたはインク切れ")
            }
            "PagePunt" => tr!(
                "couldn't print the page",
                "não conseguiu imprimir a página",
                "no pudo imprimir la página",
                "n'a pas pu imprimer la page",
                "无法打印该页",
                "ページを印刷できませんでした"
            ),
            "UserIntervention" => tr!(
                "needs someone at the printer",
                "precisa de alguém na impressora",
                "necesita a alguien en la impresora",
                "quelqu'un doit intervenir sur l'imprimante",
                "需要有人到打印机旁处理",
                "プリンターで人の操作が必要"
            ),
            "OutOfMemory" => tr!("out of memory", "sem memória", "sin memoria", "mémoire insuffisante", "内存不足", "メモリ不足"),
            "DoorOpen" => tr!("cover open", "tampa aberta", "tapa abierta", "capot ouvert", "盖板打开", "カバーが開いています"),
            "ServerUnknown" => tr!("unknown server", "servidor desconhecido", "servidor desconocido", "serveur inconnu", "未知服务器", "不明なサーバー"),
            "PowerSave" => tr!("power saving", "economia de energia", "ahorro de energía", "économie d'énergie", "节能模式", "省電力モード"),
            other => other,
        })
        .collect();
    if words.is_empty() { tr!("ready", "pronta", "lista", "prête", "就绪", "準備完了").into() } else { words.join(", ") }
}

fn job_status(raw: &str) -> String {
    let words: Vec<&str> = raw
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "Normal")
        .map(|s| match s {
            "Paused" => tr!("paused", "pausado", "en pausa", "en pause", "已暂停", "一時停止中"),
            "Error" => tr!("error", "com erro", "con error", "en erreur", "出错", "エラー"),
            "Deleting" => tr!("being canceled", "sendo cancelado", "cancelándose", "en cours d'annulation", "正在取消", "キャンセル中"),
            "Spooling" => tr!("preparing", "preparando", "preparando", "en préparation", "正在准备", "準備中"),
            "Printing" => tr!("printing", "imprimindo", "imprimiendo", "impression en cours", "正在打印", "印刷中"),
            "Offline" => tr!(
                "printer disconnected",
                "impressora desconectada",
                "impresora desconectada",
                "imprimante déconnectée",
                "打印机已断开连接",
                "プリンターが未接続"
            ),
            "PaperOut" => tr!("out of paper", "sem papel", "sin papel", "plus de papier", "缺纸", "用紙切れ"),
            "Printed" | "Complete" => tr!("printed", "impresso", "impreso", "imprimé", "已打印", "印刷済み"),
            "Deleted" => tr!("canceled", "cancelado", "cancelado", "annulé", "已取消", "キャンセル済み"),
            "Blocked" => tr!("blocked", "bloqueado", "bloqueado", "bloqué", "已阻止", "ブロック中"),
            "UserIntervention" => tr!(
                "needs someone at the printer",
                "precisa de alguém na impressora",
                "necesita a alguien en la impresora",
                "quelqu'un doit intervenir sur l'imprimante",
                "需要有人到打印机旁处理",
                "プリンターで人の操作が必要"
            ),
            "Restarted" => tr!("restarted", "reiniciado", "reiniciado", "redémarré", "已重新开始", "再開済み"),
            "Retained" => tr!("kept", "guardado", "guardado", "conservé", "已保留", "保持中"),
            "RenderingLocally" => tr!(
                "preparing on the computer",
                "preparando no computador",
                "preparando en la computadora",
                "en préparation sur l'ordinateur",
                "正在电脑上准备",
                "コンピューターで準備中"
            ),
            other => other,
        })
        .collect();
    if words.is_empty() {
        tr!("in the queue", "na fila", "en la cola", "dans la file d'attente", "在队列中", "キューで待機中").into()
    } else {
        words.join(", ")
    }
}

fn is_virtual(p: &Value) -> bool {
    let text = format!("{} {} {}", p["nome"].as_str().unwrap_or(""), p["driver"].as_str().unwrap_or(""), p["porta"].as_str().unwrap_or("")).to_lowercase();
    ["print to pdf", "xps", "onenote", "fax", "portprompt:", "nul:"].iter().any(|k| text.contains(k))
}

fn as_list(v: Value) -> Vec<Value> {
    match v {
        Value::Array(list) => list,
        Value::Null => vec![],
        other => vec![other],
    }
}

fn printers() -> Result<Vec<Value>, String> {
    Ok(as_list(powershell(LIST, None)?)
        .into_iter()
        .map(|mut p| {
            p["status"] = json!(printer_status(p["status"].as_str().unwrap_or("")));
            p["virtual"] = json!(is_virtual(&p));
            p
        })
        .collect())
}

fn on_printer(script: &str, name: &str) -> Result<Value, String> {
    let answer = powershell(&format!("{ONE_PRINTER}{script}"), Some(name))?;
    if answer["impressora_inexistente"] == json!(true) {
        return Err(no_printer(name, &answer["existentes"]));
    }
    Ok(answer)
}

fn no_printer(name: &str, existing: &Value) -> String {
    let names = as_list(existing.clone()).iter().filter_map(Value::as_str).collect::<Vec<_>>().join(", ");
    tr!(
        format!("There's no printer called \"{name}\". The ones that exist: {names}."),
        format!("Não existe impressora chamada \"{name}\". As que existem: {names}."),
        format!("No existe ninguna impresora llamada \"{name}\". Las que existen: {names}."),
        format!("Il n'y a pas d'imprimante appelée \"{name}\". Celles qui existent : {names}."),
        format!("没有名为 \"{name}\" 的打印机。现有的打印机：{names}。"),
        format!("\"{name}\" という名前のプリンターはありません。存在するプリンター：{names}。")
    )
}

pub fn list() -> Result<Value, String> {
    let all = printers()?;
    let default = all.iter().find(|p| p["padrao"] == json!(true)).and_then(|p| p["nome"].as_str()).map(str::to_owned);
    Ok(json!({
        "impressoras": all,
        "quantidade": all.len(),
        "padrao": default,
        "observacao": tr!(
            "\"virtual\" marks printers that only exist on the computer (Microsoft Print to PDF, OneNote, fax).",
            "\"virtual\" marca impressoras que só existem no computador (Microsoft Print to PDF, OneNote, fax).",
            "\"virtual\" marca las impresoras que solo existen en la computadora (Microsoft Print to PDF, OneNote, fax).",
            "\"virtual\" signale les imprimantes qui n'existent que sur l'ordinateur (Microsoft Print to PDF, OneNote, fax).",
            "\"virtual\" 表示只存在于电脑上的打印机（Microsoft Print to PDF、OneNote、传真）。",
            "\"virtual\" は、コンピューター上にだけ存在するプリンター（Microsoft Print to PDF、OneNote、FAX）を示します。"
        ),
    }))
}

pub fn queue(args: &Value) -> Result<Value, String> {
    let only = args["impressora"].as_str().map(str::trim).filter(|s| !s.is_empty());
    let answer = match only {
        Some(name) => on_printer(QUEUE, name)?,
        None => powershell(QUEUE, None)?,
    };
    let mut stuck = 0;
    let jobs: Vec<Value> = as_list(answer)
        .into_iter()
        .map(|mut j| {
            let raw = j["status"].as_str().unwrap_or("").to_owned();
            if raw.split(',').map(str::trim).any(|s| matches!(s, "Error" | "Blocked" | "UserIntervention")) {
                stuck += 1;
            }
            j["status"] = json!(job_status(&raw));
            j
        })
        .collect();
    Ok(json!({
        "impressora": only,
        "trabalhos": jobs,
        "quantidade": jobs.len(),
        "com_problema": stuck,
    }))
}

pub fn clear_queue(args: &Value) -> Result<Value, String> {
    let args = parse_args::<PrinterArgs>(args)?;
    let name = required(&args.impressora, "impressora")?;
    let mut answer = on_printer(CLEAR, name)?;
    let results = as_list(answer["resultados"].take());
    let removed: Vec<&Value> = results.iter().filter(|r| r["ok"] == json!(true)).collect();
    let failed: Vec<Value> =
        results.iter().filter(|r| r["ok"] != json!(true)).map(|r| json!({ "documento": r["documento"], "dono": r["dono"], "erro": r["erro"] })).collect();
    let denied = failed.iter().any(|f| {
        let e = f["erro"].as_str().unwrap_or("").to_lowercase();
        ["access", "acesso", "denied", "negado", "0x80070005", "permiss"].iter().any(|k| e.contains(k))
    });
    let remaining = answer["restantes"].as_u64().unwrap_or(0);
    let note = if results.is_empty() {
        tr!(
            "The queue was already empty.",
            "A fila já estava vazia.",
            "La cola ya estaba vacía.",
            "La file d'attente était déjà vide.",
            "队列本来就是空的。",
            "キューはもともと空でした。"
        )
    } else if denied {
        tr!(
            "Some jobs weren't removed for lack of permission: they belong to another user or need Windows as administrator. Restarting the computer (or the Print Spooler service, as administrator) clears what's left.",
            "Alguns trabalhos não saíram por falta de permissão: são de outro usuário ou precisam do Windows como administrador. Reiniciar o computador (ou o serviço Spooler de Impressão, como administrador) limpa o que sobrou.",
            "Algunos trabajos no se quitaron por falta de permiso: son de otro usuario o necesitan Windows como administrador. Reiniciar la computadora (o el servicio Cola de impresión, como administrador) limpia lo que quedó.",
            "Certaines tâches n'ont pas été supprimées faute d'autorisation : elles appartiennent à un autre utilisateur ou demandent Windows en mode administrateur. Redémarrer l'ordinateur (ou le service Spouleur d'impression, en tant qu'administrateur) efface ce qui reste.",
            "有些任务因为没有权限而没有被删除：它们属于其他用户，或者需要以管理员身份运行 Windows。重启电脑（或以管理员身份重启 Print Spooler 服务）可以清除剩下的任务。",
            "アクセス許可がないため、一部のジョブは削除できませんでした。ほかのユーザーのジョブか、管理者として Windows を使う必要があります。コンピューター（または管理者として Print Spooler サービス）を再起動すると、残りが消えます。"
        )
    } else if remaining > 0 {
        tr!(
            "There are still jobs in the queue: Windows may take a few seconds to remove the ones that were printing. If they stay, turn the printer off and on again.",
            "Ainda há trabalhos na fila: o Windows pode levar alguns segundos para tirar os que estavam imprimindo. Se continuarem, desligue e ligue a impressora.",
            "Todavía hay trabajos en la cola: Windows puede tardar unos segundos en quitar los que se estaban imprimiendo. Si siguen, apaga y enciende la impresora.",
            "Il reste des tâches dans la file d'attente : Windows peut mettre quelques secondes à retirer celles qui étaient en cours d'impression. Si elles restent, éteignez puis rallumez l'imprimante.",
            "队列中还有任务：Windows 可能需要几秒钟来移除正在打印的任务。如果它们一直在，请关闭打印机再重新打开。",
            "キューにまだジョブがあります。印刷中だったジョブを Windows が取り除くまで数秒かかることがあります。残ったままなら、プリンターの電源を入れ直してください。"
        )
    } else {
        tr!(
            "The queue is now empty.",
            "A fila ficou vazia.",
            "La cola quedó vacía.",
            "La file d'attente est maintenant vide.",
            "队列现在已清空。",
            "キューは空になりました。"
        )
    };
    Ok(json!({
        "impressora": name,
        "removidos": removed.len(),
        "documentos_removidos": removed.iter().map(|r| r["documento"].clone()).collect::<Vec<_>>(),
        "falhas": failed,
        "restantes_na_fila": remaining,
        "observacao": note,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn statuses_in_plain_words() {
        assert_eq!(printer_status("Normal"), "ready");
        assert_eq!(printer_status("Offline, Error"), "off or disconnected, error");
        assert_eq!(printer_status(""), "ready");
        assert_eq!(job_status("Normal"), "in the queue");
        assert_eq!(job_status("Error, Printing"), "error, printing");
        assert!(is_virtual(&json!({ "nome": "Microsoft Print to PDF", "driver": "x", "porta": "PORTPROMPT:" })));
        assert!(!is_virtual(&json!({ "nome": "HP DeskJet", "driver": "HP", "porta": "WSD-123" })));
    }

    #[test]
    fn missing_printer_lists_the_others() {
        assert_eq!(no_printer("X", &json!(["A", "B"])), "There's no printer called \"X\". The ones that exist: A, B.");
        assert_eq!(no_printer("X", &json!("A")), "There's no printer called \"X\". The ones that exist: A.");
    }

    /// PowerShell de verdade: `cargo test --lib wildcard_names -- --ignored`.
    #[test]
    #[cfg(windows)]
    #[ignore]
    fn wildcard_names_are_not_printers() {
        let err = queue(&json!({ "impressora": "*" })).unwrap_err();
        assert!(err.starts_with("There's no printer called \"*\""), "{err}");
    }
}
