//! Impressoras do Windows: quais existem, o que está na fila e limpar uma fila travada. Tudo pelo PowerShell
//! (`Get-Printer`, `Get-PrintJob`, `Remove-PrintJob`), que é o que o próprio Windows usa.

use std::time::Duration;

use serde_json::{Value, json};

use super::{PrinterArgs, parse_args, required};

/// Roda um script do PowerShell sem janela e devolve o JSON que ele imprime. O nome da impressora entra por
/// variável de ambiente (`OPENDOO_PRINTER`), nunca colado no texto do script: um nome com aspas ou `;` não vira
/// comando.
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
    // Uma impressora de rede desligada pode deixar o spooler pensando por muito tempo.
    let out = crate::process::output_blocking(cmd, Duration::from_secs(45))
        .map_err(|e| tr!(format!("Couldn't open PowerShell: {e}"), format!("Não consegui abrir o PowerShell: {e}"), format!("No pude abrir PowerShell: {e}")))?
        .ok_or(tr!(
            "Windows took too long to answer about the printers (the print service may be stuck).",
            "O Windows demorou demais para responder sobre as impressoras (o serviço de impressão pode estar travado).",
            "Windows tardó demasiado en responder sobre las impresoras (el servicio de impresión puede estar trabado)."
        ))?;
    let (stdout, stderr) = (String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    let text = stdout.trim().trim_start_matches('\u{feff}');
    if text.is_empty() {
        let reason = stderr.lines().map(str::trim).find(|l| !l.is_empty()).unwrap_or(tr!("no answer", "sem resposta", "sin respuesta")).to_owned();
        return Err(if out.status.success() {
            tr!("PowerShell didn't answer anything.", "O PowerShell não respondeu nada.", "PowerShell no respondió nada.").into()
        } else {
            tr!(format!("Windows refused: {reason}"), format!("O Windows recusou: {reason}"), format!("Windows lo rechazó: {reason}"))
        });
    }
    serde_json::from_str(text).map_err(|_| {
        let start: String = text.chars().take(200).collect();
        tr!(
            format!("Unexpected answer from PowerShell: {start}"),
            format!("Resposta inesperada do PowerShell: {start}"),
            format!("Respuesta inesperada de PowerShell: {start}")
        )
    })
}

#[cfg(not(windows))]
fn powershell(_: &str, _: Option<&str>) -> Result<Value, String> {
    Err(tr!("Only available on Windows in this version.", "Disponível só no Windows nesta versão.", "Disponible solo en Windows en esta versión.").into())
}

const LIST: &str = r#"
$default = (Get-CimInstance -ClassName Win32_Printer -Filter 'Default=TRUE' -ErrorAction SilentlyContinue | Select-Object -First 1).Name
$list = @(foreach ($p in Get-Printer -ErrorAction Stop) {
  $jobs = @(Get-PrintJob -PrinterName $p.Name -ErrorAction SilentlyContinue).Count
  [pscustomobject]@{ nome = $p.Name; padrao = ($p.Name -eq $default); status = [string]$p.PrinterStatus; porta = $p.PortName; driver = $p.DriverName; compartilhada = [bool]$p.Shared; tipo = [string]$p.Type; trabalhos = $jobs }
})
ConvertTo-Json -InputObject $list -Depth 3 -Compress
"#;

/// Confere a impressora pedida dentro do mesmo PowerShell que vai usá-la: `$n` fica com o nome exato (como
/// `-ceq`, sem os curingas do `Get-Printer -Name`) ou o script responde só as que existem e sai.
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

/// O estado da impressora como o Windows chama (`PrinterStatus`), no idioma do app.
fn printer_status(raw: &str) -> String {
    let words: Vec<&str> = raw
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| match s {
            "Normal" | "0" => tr!("ready", "pronta", "lista"),
            "Paused" => tr!("paused", "pausada", "en pausa"),
            "Error" => tr!("error", "com erro", "con error"),
            "PendingDeletion" => tr!("being removed", "sendo removida", "eliminándose"),
            "PaperJam" => tr!("paper jam", "papel atolado", "papel atascado"),
            "PaperOut" => tr!("out of paper", "sem papel", "sin papel"),
            "ManualFeed" => tr!("waiting for paper in manual feed", "esperando papel na alimentação manual", "esperando papel en la alimentación manual"),
            "PaperProblem" => tr!("paper problem", "problema com o papel", "problema con el papel"),
            "Offline" => tr!("off or disconnected", "desligada ou desconectada", "apagada o desconectada"),
            "IOActive" | "Busy" | "Processing" => tr!("busy", "ocupada", "ocupada"),
            "Printing" => tr!("printing", "imprimindo", "imprimiendo"),
            "OutputBinFull" => tr!("output tray full", "bandeja de saída cheia", "bandeja de salida llena"),
            "NotAvailable" => tr!("unavailable", "indisponível", "no disponible"),
            "Waiting" => tr!("waiting", "esperando", "esperando"),
            "Initializing" | "WarmingUp" => tr!("starting up", "iniciando", "iniciando"),
            "TonerLow" => tr!("toner or ink running low", "toner ou tinta acabando", "tóner o tinta por acabarse"),
            "NoToner" => tr!("out of toner or ink", "sem toner ou tinta", "sin tóner ni tinta"),
            "PagePunt" => tr!("couldn't print the page", "não conseguiu imprimir a página", "no pudo imprimir la página"),
            "UserIntervention" => tr!("needs someone at the printer", "precisa de alguém na impressora", "necesita a alguien en la impresora"),
            "OutOfMemory" => tr!("out of memory", "sem memória", "sin memoria"),
            "DoorOpen" => tr!("cover open", "tampa aberta", "tapa abierta"),
            "ServerUnknown" => tr!("unknown server", "servidor desconhecido", "servidor desconocido"),
            "PowerSave" => tr!("power saving", "economia de energia", "ahorro de energía"),
            other => other,
        })
        .collect();
    if words.is_empty() { tr!("ready", "pronta", "lista").into() } else { words.join(", ") }
}

fn job_status(raw: &str) -> String {
    let words: Vec<&str> = raw
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "Normal")
        .map(|s| match s {
            "Paused" => tr!("paused", "pausado", "en pausa"),
            "Error" => tr!("error", "com erro", "con error"),
            "Deleting" => tr!("being canceled", "sendo cancelado", "cancelándose"),
            "Spooling" => tr!("preparing", "preparando", "preparando"),
            "Printing" => tr!("printing", "imprimindo", "imprimiendo"),
            "Offline" => tr!("printer disconnected", "impressora desconectada", "impresora desconectada"),
            "PaperOut" => tr!("out of paper", "sem papel", "sin papel"),
            "Printed" | "Complete" => tr!("printed", "impresso", "impreso"),
            "Deleted" => tr!("canceled", "cancelado", "cancelado"),
            "Blocked" => tr!("blocked", "bloqueado", "bloqueado"),
            "UserIntervention" => tr!("needs someone at the printer", "precisa de alguém na impressora", "necesita a alguien en la impresora"),
            "Restarted" => tr!("restarted", "reiniciado", "reiniciado"),
            "Retained" => tr!("kept", "guardado", "guardado"),
            "RenderingLocally" => tr!("preparing on the computer", "preparando no computador", "preparando en la computadora"),
            other => other,
        })
        .collect();
    if words.is_empty() { tr!("in the queue", "na fila", "en la cola").into() } else { words.join(", ") }
}

/// Impressoras que só existem no computador (PDF, OneNote, fax): não têm papel nem fila travada de verdade.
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

/// Roda `script` sobre uma impressora que existe (`$n` no script), ou devolve um erro com as que existem.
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
        format!("No existe ninguna impresora llamada \"{name}\". Las que existen: {names}.")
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
            "\"virtual\" marca las impresoras que solo existen en la computadora (Microsoft Print to PDF, OneNote, fax)."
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
        tr!("The queue was already empty.", "A fila já estava vazia.", "La cola ya estaba vacía.")
    } else if denied {
        tr!(
            "Some jobs weren't removed for lack of permission: they belong to another user or need Windows as administrator. Restarting the computer (or the Print Spooler service, as administrator) clears what's left.",
            "Alguns trabalhos não saíram por falta de permissão: são de outro usuário ou precisam do Windows como administrador. Reiniciar o computador (ou o serviço Spooler de Impressão, como administrador) limpa o que sobrou.",
            "Algunos trabajos no se quitaron por falta de permiso: son de otro usuario o necesitan Windows como administrador. Reiniciar la computadora (o el servicio Cola de impresión, como administrador) limpia lo que quedó."
        )
    } else if remaining > 0 {
        tr!(
            "There are still jobs in the queue: Windows may take a few seconds to remove the ones that were printing. If they stay, turn the printer off and on again.",
            "Ainda há trabalhos na fila: o Windows pode levar alguns segundos para tirar os que estavam imprimindo. Se continuarem, desligue e ligue a impressora.",
            "Todavía hay trabajos en la cola: Windows puede tardar unos segundos en quitar los que se estaban imprimiendo. Si siguen, apaga y enciende la impresora."
        )
    } else {
        tr!("The queue is now empty.", "A fila ficou vazia.", "La cola quedó vacía.")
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

    /// Abre o PowerShell de verdade: um nome com curinga não pega outra impressora.
    /// `cargo test --lib wildcard_names -- --ignored`.
    #[test]
    #[cfg(windows)]
    #[ignore]
    fn wildcard_names_are_not_printers() {
        let err = queue(&json!({ "impressora": "*" })).unwrap_err();
        assert!(err.starts_with("There's no printer called \"*\""), "{err}");
    }
}
