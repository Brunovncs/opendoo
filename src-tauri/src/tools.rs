//! Quem decide se uma mudança roda é quem chama o MCP; aqui ficam só as travas que valem sempre.

pub(crate) mod boleto;
pub(crate) mod calendar;
pub(crate) mod docs;
pub(crate) mod files;
pub(crate) mod link;
pub(crate) mod net;
pub(crate) mod organize;
pub(crate) mod paths;
pub(crate) mod printers;
mod totals;
pub(crate) mod weather;
pub(crate) mod web;

pub(crate) use crate::places::{Folder, home, known, tidy, tidy_str};
use paths::local_real;

use std::{
    collections::HashMap,
    net::{TcpStream, ToSocketAddrs},
    path::{Path, PathBuf},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use paths::{is_cloud_only, is_link, private_below, walk_tree};
use serde_json::{Value, json};
use sysinfo::{Disks, Networks, ProcessesToUpdate, System};

const GB: f64 = 1024.0 * 1024.0 * 1024.0;
const MB: f64 = 1024.0 * 1024.0;

fn gb(bytes: u64) -> f64 {
    (bytes as f64 / GB * 10.0).round() / 10.0
}

fn mb(bytes: u64) -> f64 {
    (bytes as f64 / MB * 10.0).round() / 10.0
}

#[tauri::command]
pub async fn file_show(path: String, open: bool) -> Result<(), String> {
    organize::show_file(&path, open)
}

fn user_path(raw: &str) -> PathBuf {
    let raw = raw.trim().trim_matches('"');
    if raw == "~" {
        return home();
    }
    match raw.strip_prefix("~\\").or_else(|| raw.strip_prefix("~/")) {
        Some(rest) => home().join(rest),
        None => PathBuf::from(raw),
    }
}

/// `canonicalize` sem o `\\?\` que o Windows põe na frente.
fn canonical(path: &Path) -> std::io::Result<PathBuf> {
    let full = std::fs::canonicalize(path)?;
    let text = full.to_string_lossy();
    Ok(match text.strip_prefix(r"\\?\") {
        Some(rest) if rest.as_bytes().get(1) == Some(&b':') => PathBuf::from(rest),
        Some(rest) if rest.starts_with("UNC\\") => PathBuf::from(format!(r"\\{}", &rest[4..])),
        _ => full,
    })
}

fn is_within(path: &Path, dir: &Path) -> bool {
    let norm = |p: &Path| p.to_string_lossy().replace('/', "\\").to_lowercase().trim_end_matches('\\').to_owned();
    let (p, d) = (norm(path), norm(dir));
    !d.is_empty() && (p == d || p.strip_prefix(&d).is_some_and(|rest| rest.starts_with('\\')))
}

/// Configurações e senhas dos programas (AppData, `.ssh`, `.aws`): fora do alcance das ferramentas.
fn is_private_config(path: &Path, home: &Path) -> bool {
    private_below(path, home)
}

fn network_refused() -> String {
    tr!(
        "For safety, I don't open network paths (\\\\server\\...) or shortcuts that lead to them: opening one hands your Windows identity to whoever controls the server.",
        "Por segurança, não abro caminhos de rede (\\\\servidor\\...) nem atalhos que levam a eles: abrir um deles entrega a identidade do Windows a quem controla o servidor.",
        "Por seguridad, no abro rutas de red (\\\\servidor\\...) ni accesos directos que lleven a ellas: abrir una entrega la identidad de Windows a quien controla el servidor.",
        "Par sécurité, je n'ouvre pas les chemins réseau (\\\\serveur\\...) ni les raccourcis qui y mènent : en ouvrir un donne votre identité Windows à celui qui contrôle le serveur.",
        "为了安全，我不会打开网络路径（\\\\服务器\\...）或指向它们的快捷方式：打开它们会把你的 Windows 身份交给控制该服务器的人。",
        "安全のため、ネットワーク パス（\\\\サーバー\\...）やそこを指すショートカットは開きません。開くと、サーバーを管理している人にあなたの Windows の資格情報が渡ってしまいます。"
    )
    .to_owned()
}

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
    let mp = if m > 2 { m - 3 } else { m + 9 } as i64;
    let doy = (153 * mp + 2) / 5 + d as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn ymd(time: SystemTime) -> String {
    let secs = time.duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    let (y, m, d) = civil_from_days(secs.div_euclid(86_400));
    format!("{y:04}-{m:02}-{d:02}")
}

fn clip_chars(text: &mut String, max: usize) -> bool {
    match text.char_indices().nth(max) {
        Some((cut, _)) => {
            text.truncate(cut);
            true
        }
        None => false,
    }
}

/// A NVIDIA chama de "560.94" o que o Windows guarda como "32.0.15.6094" (últimos cinco dígitos).
fn driver_version(gpu: &str, windows: &str) -> String {
    let digits: String = windows.split('.').skip(2).collect();
    if gpu.to_lowercase().contains("nvidia") && digits.len() >= 5 && digits.chars().all(|c| c.is_ascii_digit()) {
        let last = &digits[digits.len() - 5..];
        return format!("{}.{}", &last[..3], &last[3..]);
    }
    windows.to_owned()
}

pub fn pc_overview() -> Result<Value, String> {
    let mut sys = System::new().map_err(|e| e.to_string())?;
    sys.refresh_memory();
    sys.refresh_cpu_all();
    sys.refresh_processes(ProcessesToUpdate::All, true);

    let mut by_name: HashMap<String, (u64, usize)> = HashMap::new();
    for p in sys.processes().values() {
        let name = p.name().to_string_lossy().trim_end_matches(".exe").to_owned();
        let entry = by_name.entry(name).or_default();
        entry.0 += p.memory();
        entry.1 += 1;
    }
    let mut top: Vec<_> = by_name.into_iter().collect();
    top.sort_by_key(|p| std::cmp::Reverse(p.1.0));
    let top: Vec<Value> =
        top.into_iter().take(6).map(|(name, (mem, n))| json!({ "programa": name, "memoria_mb": mem / (1024 * 1024), "processos": n })).collect();

    let disk_list = Disks::new_with_refreshed_list().map_err(|e| e.to_string())?;
    let disks: Vec<Value> = disk_list
        .iter()
        .filter(|d| d.total_space() > 0)
        .map(|d| {
            let free_pct = (d.available_space() as f64 / d.total_space() as f64 * 100.0).round();
            json!({
                "unidade": d.mount_point().display().to_string(),
                "nome": d.name().to_string_lossy(),
                "tipo": d.kind().to_string(),
                "total_gb": gb(d.total_space()),
                "livre_gb": gb(d.available_space()),
                "livre_pct": free_pct,
            })
        })
        .collect();

    let total = sys.total_memory();
    let used = total.saturating_sub(sys.available_memory());
    let video: Vec<Value> = crate::hardware::gpus()
        .into_iter()
        .map(|g| {
            json!({
                "nome": g.name,
                "memoria_de_video_gb": gb(g.vram_bytes),
                "memoria_compartilhada_gb": gb(g.shared_bytes),
                "integrada": g.vram_bytes < 1024 * 1024 * 1024,
                "versao_do_driver": g.driver_version.as_deref().map(|v| driver_version(&g.name, v)),
            })
        })
        .collect();
    Ok(json!({
        "sistema": System::long_os_version().ok(),
        "processador": sys.cpus().first().map(|c| c.brand().trim().to_owned()),
        "nucleos_logicos": sys.cpus().len(),
        "memoria_total_gb": gb(total),
        "memoria_em_uso_gb": gb(used),
        "memoria_em_uso_pct": if total > 0 { (used as f64 / total as f64 * 100.0).round() } else { 0.0 },
        "ligado_ha_horas": System::uptime().unwrap_or(0) / 3600,
        "placas_de_video": video,
        "discos": disks,
        "programas_que_mais_usam_memoria": top,
    }))
}

#[cfg(windows)]
pub fn pc_startup() -> Result<Value, String> {
    use winreg::{RegKey, enums::*};

    let run = r"Software\Microsoft\Windows\CurrentVersion\Run";
    let (this_user, all_users) = (
        tr!("this user only", "só este usuário", "solo este usuario", "cet utilisateur uniquement", "仅当前用户", "このユーザーのみ"),
        tr!("all users", "todos os usuários", "todos los usuarios", "tous les utilisateurs", "所有用户", "すべてのユーザー"),
    );
    let sources = [
        (HKEY_CURRENT_USER, run, this_user, r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"),
        (HKEY_LOCAL_MACHINE, run, all_users, r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"),
        (
            HKEY_LOCAL_MACHINE,
            r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run",
            all_users,
            r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run32",
        ),
    ];
    let mut items = vec![];
    for (hive, path, scope, approved_path) in sources {
        let root = RegKey::predef(hive);
        let Ok(key) = root.open_subkey_with_flags(path, KEY_READ) else { continue };
        let approved = root.open_subkey_with_flags(approved_path, KEY_READ).ok();
        for (name, value) in key.enum_values().flatten() {
            // Em StartupApproved, o primeiro byte par (2, 6) é ativo e o ímpar (3, 7) é desativado.
            let enabled =
                approved.as_ref().and_then(|a| a.get_raw_value(&name).ok()).and_then(|v| v.bytes.first().copied()).map(|b| b % 2 == 0).unwrap_or(true);
            let mut command = tidy_str(&value.to_string().replace('"', ""));
            clip_chars(&mut command, 160);
            items.push(json!({ "programa": name, "comando": command, "para": scope, "ativo": enabled }));
        }
    }
    let mut folders = vec![];
    if let Ok(appdata) = std::env::var("APPDATA") {
        folders.push(PathBuf::from(appdata).join(r"Microsoft\Windows\Start Menu\Programs\Startup"));
    }
    if let Ok(data) = std::env::var("ProgramData") {
        folders.push(PathBuf::from(data).join(r"Microsoft\Windows\Start Menu\Programs\StartUp"));
    }
    for folder in folders {
        let Ok(entries) = std::fs::read_dir(&folder) else { continue };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.eq_ignore_ascii_case("desktop.ini") {
                continue;
            }
            items.push(json!({ "programa": name.trim_end_matches(".lnk"), "comando": tidy(&entry.path()), "para": tr!("Startup folder", "pasta Inicializar", "carpeta Inicio", "dossier Démarrage", "启动文件夹", "スタートアップ フォルダー"), "ativo": true }));
        }
    }
    let active = items.iter().filter(|i| i["ativo"] == json!(true)).count();
    Ok(json!({ "total": items.len(), "ativos": active, "programas": items }))
}

#[cfg(not(windows))]
pub fn pc_startup() -> Result<Value, String> {
    Err(windows_only())
}

#[cfg(windows)]
fn system_output(exe: &str, args: &[&str], timeout: Duration) -> Option<std::process::Output> {
    let mut cmd = std::process::Command::new(crate::shell::system32(exe));
    cmd.args(args);
    crate::process::output_blocking(cmd, timeout).ok().flatten()
}

#[cfg(windows)]
fn wevtutil(log: &str, query: &str, max: u32) -> Result<String, String> {
    let out = system_output("wevtutil.exe", &["qe", log, &format!("/q:{query}"), &format!("/c:{max}"), "/rd:true", "/f:xml"], Duration::from_secs(60))
        .ok_or_else(|| {
            tr!(
                "I couldn't read the event log.",
                "Não consegui ler o log de eventos.",
                "No pude leer el registro de eventos.",
                "Je n'ai pas pu lire le journal des événements.",
                "我没能读取事件日志。",
                "イベント ログを読み取れませんでした。"
            )
            .to_owned()
        })?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_owned());
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

pub fn parse_events(xml: &str) -> Vec<(u32, String, Option<String>)> {
    xml.split("<Event ")
        .skip(1)
        .filter_map(|ev| {
            let id_start = ev.find("<EventID")?;
            let rest = &ev[id_start..];
            let gt = rest.find('>')?;
            let lt = rest[gt..].find('<')?;
            let id: u32 = rest[gt + 1..gt + lt].trim().parse().ok()?;
            let when = ev.find("SystemTime='").map(|p| &ev[p + 12..]).and_then(|r| r.find('\'').map(|e| r[..e.min(10)].to_owned())).unwrap_or_default();
            let data = ev.find("<Data").and_then(|p| {
                let r = &ev[p..];
                let gt = r.find('>')?;
                if r[..gt].ends_with('/') {
                    return None;
                }
                let end = r[gt..].find('<')?;
                Some(r[gt + 1..gt + end].trim().to_owned()).filter(|s| !s.is_empty())
            });
            Some((id, when, data))
        })
        .collect()
}

#[cfg(windows)]
pub fn pc_stability() -> Result<Value, String> {
    // 90 dias em ms. 41/6008: desligou de mau jeito; 1001: tela azul; 1074: desligamento pedido.
    let system = wevtutil(
        "System",
        "*[System[(EventID=41 or EventID=6008 or EventID=1001 or EventID=1074) and TimeCreated[timediff(@SystemTime) <= 7776000000]]]",
        400,
    )?;
    let events = parse_events(&system);
    let count = |id: u32| events.iter().filter(|e| e.0 == id).count();
    let dates = |id: u32| events.iter().filter(|e| e.0 == id).take(60).map(|e| e.1.clone()).collect::<Vec<_>>();

    let apps =
        wevtutil("Application", "*[System[Provider[@Name='Application Error'] and (EventID=1000) and TimeCreated[timediff(@SystemTime) <= 2592000000]]]", 300)
            .unwrap_or_default();
    let mut crashes: HashMap<String, usize> = HashMap::new();
    for (_, _, name) in parse_events(&apps) {
        if let Some(name) = name {
            *crashes.entry(name).or_default() += 1;
        }
    }
    let mut crashes: Vec<_> = crashes.into_iter().collect();
    crashes.sort_by_key(|c| std::cmp::Reverse(c.1));

    Ok(json!({
        "periodo": tr!("last 90 days", "últimos 90 dias", "últimos 90 días", "90 derniers jours", "最近 90 天", "過去 90 日間"),
        "telas_azuis": count(1001),
        "datas_telas_azuis": dates(1001),
        "desligamentos_inesperados": count(41),
        "datas_desligamentos_inesperados": dates(41),
        "avisos_de_desligamento_anterior_inesperado": count(6008),
        "desligamentos_ou_reinicios_pedidos": count(1074),
        "explicacao": tr!(
            "desligamentos_inesperados: the PC came back without having shut down properly (it froze, the power went out or the button was held down). avisos_de_desligamento_anterior_inesperado: the record Windows makes when it starts after that, usually paired with the previous one (don't add the two). desligamentos_ou_reinicios_pedidos: requested by the person or by a program, like Windows Update; these are normal.",
            "desligamentos_inesperados: o PC voltou sem ter desligado direito (travou, faltou energia ou o botão foi segurado). avisos_de_desligamento_anterior_inesperado: o registro que o Windows faz ao ligar depois disso, normalmente em par com o anterior (não some os dois). desligamentos_ou_reinicios_pedidos: pedidos pela pessoa ou por um programa, como o Windows Update; são normais.",
            "desligamentos_inesperados: la PC volvió sin haberse apagado bien (se colgó, se fue la luz o se mantuvo presionado el botón). avisos_de_desligamento_anterior_inesperado: el registro que hace Windows al encenderse después de eso, normalmente en par con el anterior (no sumes los dos). desligamentos_ou_reinicios_pedidos: pedidos por la persona o por un programa, como Windows Update; son normales.",
            "desligamentos_inesperados : le PC a redémarré sans s'être éteint correctement (il a planté, le courant a été coupé ou le bouton a été maintenu enfoncé). avisos_de_desligamento_anterior_inesperado : l'enregistrement que Windows fait en démarrant après cela, en général en paire avec le précédent (n'additionnez pas les deux). desligamentos_ou_reinicios_pedidos : demandés par la personne ou par un programme, comme Windows Update ; ils sont normaux.",
            "desligamentos_inesperados：电脑没有正常关机就重新启动了（死机、停电或长按了电源键）。avisos_de_desligamento_anterior_inesperado：Windows 在这之后启动时留下的记录，通常和前一项成对出现（不要把两者相加）。desligamentos_ou_reinicios_pedidos：由用户或程序（如 Windows Update）请求的关机或重启，属于正常情况。",
            "desligamentos_inesperados：正しくシャットダウンされずに PC が再起動した回数です（フリーズ、停電、電源ボタンの長押し）。avisos_de_desligamento_anterior_inesperado：その後の起動時に Windows が残す記録で、通常は前の項目と対になります（2 つを足さないでください）。desligamentos_ou_reinicios_pedidos：本人や Windows Update などのプログラムが求めたシャットダウンや再起動で、正常なものです。"
        ),
        "programas_que_mais_fecharam_com_erro_30_dias": crashes.into_iter().take(5).map(|(p, n)| json!({ "programa": p, "vezes": n })).collect::<Vec<_>>(),
    }))
}

#[cfg(not(windows))]
pub fn pc_stability() -> Result<Value, String> {
    Err(windows_only())
}

#[cfg(not(windows))]
fn windows_only() -> String {
    tr!(
        "Only available on Windows in this version.",
        "Disponível só no Windows nesta versão.",
        "Disponible solo en Windows en esta versión.",
        "Disponible uniquement sous Windows dans cette version.",
        "此版本仅支持 Windows。",
        "このバージョンでは Windows でのみ利用できます。"
    )
    .into()
}

const SHOWN_INSTALLERS: usize = 25;

type FoundFile = (u64, PathBuf, Option<SystemTime>);

struct Walk {
    bytes: u64,
    files: u64,
    cloud_bytes: u64,
    partial: bool,
    largest: Vec<FoundFile>,
    old_installers: Vec<FoundFile>,
}

/// Peça de programa (`.venv`, `node_modules`): conta no tamanho, mas nunca vira bloco para a Lixeira.
fn is_program_part(path: &Path) -> bool {
    const PARTS: [&str; 7] = ["dll", "sys", "pyd", "so", "dylib", "pdb", "node"];
    const DIRS: [&str; 8] = ["site-packages", "dist-packages", "node_modules", ".venv", "venv", "__pycache__", ".git", ".conda"];
    let ext = path.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
    PARTS.contains(&ext.as_str())
        || path.components().any(|c| {
            let name = c.as_os_str().to_string_lossy().to_lowercase();
            DIRS.contains(&name.as_str())
        })
}

fn walk(root: &Path, budget: Duration, installers: bool) -> Walk {
    let mut w = Walk { bytes: 0, files: 0, cloud_bytes: 0, partial: false, largest: vec![], old_installers: vec![] };
    let old = SystemTime::now() - Duration::from_secs(90 * 86_400);
    let end = walk_tree(&[root.to_path_buf()], Some(Instant::now() + budget), |e| {
        if e.meta.is_dir() {
            return true;
        }
        let size = e.meta.len();
        if is_cloud_only(&e.meta) {
            w.cloud_bytes += size;
            return true;
        }
        w.bytes += size;
        w.files += 1;
        let modified = e.meta.modified().ok();
        if size > 50 * 1024 * 1024 && !is_program_part(&e.path) {
            w.largest.push((size, e.path.clone(), modified));
        }
        if installers && modified.is_some_and(|m| m < old) {
            let ext = e.path.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
            if matches!(ext.as_str(), "exe" | "msi" | "zip" | "rar" | "7z" | "iso") {
                w.old_installers.push((size, e.path.clone(), modified));
            }
        }
        true
    });
    w.partial = end.partial;
    w
}

pub fn files_scan() -> Value {
    let mut folders: Vec<(&str, PathBuf)> = [Folder::Downloads, Folder::Desktop, Folder::Documents, Folder::Pictures, Folder::Videos, Folder::Music]
        .into_iter()
        .map(|f| (f.name(), known(f)))
        .collect();
    if let Ok(temp) = std::env::var("TEMP") {
        folders.push((
            tr!("Temporary files (TEMP)", "Temporários (TEMP)", "Temporales (TEMP)", "Fichiers temporaires (TEMP)", "临时文件（TEMP）", "一時ファイル（TEMP）"),
            PathBuf::from(temp),
        ));
    }
    let mut out = vec![];
    let mut largest = vec![];
    let mut installers = vec![];
    for (name, path) in folders {
        if !path.exists() {
            continue;
        }
        let w = walk(&path, Duration::from_secs(4), name == "Downloads");
        if name == "Downloads" {
            installers = w.old_installers;
        }
        largest.extend(w.largest);
        out.push(json!({
            "pasta": name,
            "caminho": tidy(&path),
            "tamanho_gb": gb(w.bytes),
            "arquivos": w.files,
            "so_na_nuvem_gb": gb(w.cloud_bytes),
            "contagem_parcial": w.partial,
        }));
    }
    largest.sort_by_key(|f| std::cmp::Reverse(f.0));
    let now = SystemTime::now();
    let largest: Vec<Value> = largest
        .into_iter()
        .take(8)
        .map(|(size, path, modified)| {
            let days = modified.and_then(|m| now.duration_since(m).ok()).map(|d| d.as_secs() / 86_400);
            json!({ "arquivo": tidy(&path), "tamanho_gb": gb(size), "dias_sem_mudar": days })
        })
        .collect();
    installers.sort_by_key(|f| std::cmp::Reverse(f.0));
    let installer_bytes: u64 = installers.iter().map(|f| f.0).sum();
    let shown: Vec<Value> = installers
        .iter()
        .take(SHOWN_INSTALLERS)
        .map(|(size, path, modified)| json!({ "caminho": tidy(path), "tamanho_mb": mb(*size), "modificado": modified.map(ymd) }))
        .collect();
    json!({
        "pastas": out,
        "maiores_arquivos": largest,
        "instaladores_antigos_em_downloads": {
            "quantidade": installers.len(),
            "tamanho_gb": gb(installer_bytes),
            "criterio": tr!("exe, msi, zip, rar, 7z and iso older than 90 days", "exe, msi, zip, rar, 7z e iso com mais de 90 dias", "exe, msi, zip, rar, 7z e iso con más de 90 días", "exe, msi, zip, rar, 7z et iso de plus de 90 jours", "超过 90 天的 exe、msi、zip、rar、7z 和 iso", "90 日より古い exe、msi、zip、rar、7z、iso"),
            "arquivos": shown,
            "mostrando": shown.len(),
        },
        "observacao": tr!(
            "Read-only: nothing was deleted. The paths in \"arquivos\" are the real ones; use exactly those. Hidden folders, AppData and files that are only in the cloud are left out of the totals (what is only in the cloud shows up in so_na_nuvem_gb and doesn't take up disk space).",
            "Somente leitura: nada foi apagado. Os caminhos de \"arquivos\" são os de verdade; use exatamente esses. Pastas ocultas, AppData e arquivos que estão só na nuvem ficam fora das contas (o que está só na nuvem aparece em so_na_nuvem_gb e não ocupa o disco).",
            "Solo lectura: no se borró nada. Las rutas de \"arquivos\" son las reales; usa exactamente esas. Las carpetas ocultas, AppData y los archivos que están solo en la nube quedan fuera de las cuentas (lo que está solo en la nube aparece en so_na_nuvem_gb y no ocupa el disco).",
            "Lecture seule : rien n'a été supprimé. Les chemins dans \"arquivos\" sont les vrais ; utilise exactement ceux-là. Les dossiers cachés, AppData et les fichiers qui sont seulement dans le cloud ne sont pas comptés (ce qui est seulement dans le cloud apparaît dans so_na_nuvem_gb et n'occupe pas le disque).",
            "只读：没有删除任何东西。\"arquivos\" 里的路径是真实路径，请原样使用。隐藏文件夹、AppData 和只在云端的文件不计入统计（只在云端的内容显示在 so_na_nuvem_gb 中，不占用磁盘空间）。",
            "読み取り専用です。何も削除していません。\"arquivos\" のパスは実際のパスなので、そのまま使ってください。隠しフォルダー、AppData、クラウドにだけあるファイルは集計から除いています（クラウドにだけあるものは so_na_nuvem_gb に表示され、ディスクを使いません）。"
        ),
    })
}

pub fn net_adapters() -> Result<Value, String> {
    let Ok(networks) = Networks::new_with_refreshed_list() else {
        return Err(tr!(
            "I couldn't read the network adapters.",
            "Não consegui ler os adaptadores de rede.",
            "No pude leer los adaptadores de red.",
            "Je n'ai pas pu lire les cartes réseau.",
            "我没能读取网络适配器。",
            "ネットワーク アダプターを読み取れませんでした。"
        )
        .into());
    };
    let list: Vec<Value> = networks
        .iter()
        .filter(|(_, d)| d.total_received() > 0 || d.total_transmitted() > 0)
        .map(|(name, d)| {
            let ips: Vec<String> = d.ip_networks().iter().map(|ip| ip.addr.to_string()).filter(|ip| !ip.starts_with("fe80")).collect();
            json!({ "adaptador": name.to_string_lossy(), "enderecos": ips, "recebido_mb": d.total_received() / (1024 * 1024), "enviado_mb": d.total_transmitted() / (1024 * 1024) })
        })
        .collect();
    Ok(json!({ "adaptadores_em_uso": list }))
}

pub fn net_dns() -> Value {
    let hosts = ["google.com", "cloudflare.com", "gov.br", "microsoft.com"];
    let results: Vec<Value> = hosts
        .iter()
        .map(|host| {
            let t = Instant::now();
            match (*host, 443).to_socket_addrs() {
                Ok(mut addrs) => json!({ "site": host, "ok": addrs.next().is_some(), "ms": t.elapsed().as_millis() }),
                Err(e) => json!({ "site": host, "ok": false, "erro": e.to_string() }),
            }
        })
        .collect();
    json!({ "resolucao_de_nomes": results })
}

pub fn net_ping() -> Value {
    let targets = [("Cloudflare", "1.1.1.1:443"), ("Google", "8.8.8.8:443"), ("Quad9", "9.9.9.9:443")];
    let results: Vec<Value> = targets
        .iter()
        .map(|(name, addr)| {
            let addr = addr.parse().expect("endereço fixo");
            let mut times = vec![];
            let mut failures = 0;
            for _ in 0..4 {
                let t = Instant::now();
                match TcpStream::connect_timeout(&addr, Duration::from_secs(2)) {
                    Ok(_) => times.push(t.elapsed().as_millis() as u64),
                    Err(_) => failures += 1,
                }
            }
            let avg = if times.is_empty() { None } else { Some(times.iter().sum::<u64>() / times.len() as u64) };
            json!({ "destino": name, "media_ms": avg, "max_ms": times.iter().max(), "falhas": failures, "tentativas": 4 })
        })
        .collect();
    let router = gateway().map(|ip| {
        let ms = ping_once(&ip);
        json!({ "endereco": ip, "respondeu": ms.is_some(), "ms": ms })
    });
    let t = Instant::now();
    let names = ("google.com", 443).to_socket_addrs().map(|mut a| a.next().is_some()).unwrap_or(false);
    json!({
        "metodo": tr!(
            "time to open a connection (TCP 443), not an ICMP ping",
            "tempo para abrir uma conexão (TCP 443), não é ping ICMP",
            "tiempo para abrir una conexión (TCP 443), no es ping ICMP",
            "temps pour ouvrir une connexion (TCP 443), pas un ping ICMP",
            "建立连接所需的时间（TCP 443），不是 ICMP ping",
            "接続を開くまでの時間（TCP 443）で、ICMP の ping ではありません"
        ),
        "resultados": results,
        "roteador": router,
        "nomes_de_sites": { "site": "google.com", "ok": names, "ms": t.elapsed().as_millis() as u64 },
        "caminho": tr!(
            "roteador: this computer to the router (ICMP ping). resultados: to the internet. nomes_de_sites: turning a site name into an address (DNS). The first one that fails is where the problem is.",
            "roteador: deste computador até o roteador (ping ICMP). resultados: até a internet. nomes_de_sites: traduzir o nome de um site em endereço (DNS). O primeiro que falha é onde está o problema.",
            "roteador: de esta computadora al router (ping ICMP). resultados: hasta internet. nomes_de_sites: traducir el nombre de un sitio en dirección (DNS). El primero que falla es donde está el problema.",
            "roteador : de cet ordinateur jusqu'au routeur (ping ICMP). resultados : jusqu'à Internet. nomes_de_sites : traduire le nom d'un site en adresse (DNS). Le premier qui échoue indique où est le problème.",
            "roteador：从这台电脑到路由器（ICMP ping）。resultados：到互联网。nomes_de_sites：把网站名称转换成地址（DNS）。第一个失败的地方就是问题所在。",
            "roteador：このコンピューターからルーターまで（ICMP ping）。resultados：インターネットまで。nomes_de_sites：サイト名をアドレスに変換する処理（DNS）。最初に失敗した箇所が問題のある場所です。"
        ),
    })
}

#[cfg(windows)]
fn gateway() -> Option<String> {
    let out = system_output("route.exe", &["print", "-4", "0.0.0.0"], Duration::from_secs(10))?;
    parse_gateway(&String::from_utf8_lossy(&out.stdout))
}

#[cfg(not(windows))]
fn gateway() -> Option<String> {
    None
}

pub fn parse_gateway(text: &str) -> Option<String> {
    text.lines()
        .filter_map(|line| {
            let cols: Vec<&str> = line.split_whitespace().collect();
            if cols.len() < 5 || cols[0] != "0.0.0.0" || cols[1] != "0.0.0.0" {
                return None;
            }
            let ip: std::net::Ipv4Addr = cols[2].parse().ok()?;
            Some((cols[4].parse::<u32>().unwrap_or(u32::MAX), ip.to_string()))
        })
        .min()
        .map(|(_, ip)| ip)
}

/// ICMP de verdade: o roteador quase nunca aceita conexão na porta 443.
#[cfg(windows)]
fn ping_once(ip: &str) -> Option<u64> {
    let out = system_output("PING.EXE", &["-n", "2", "-w", "1000", ip], Duration::from_secs(10))?;
    parse_ping(&String::from_utf8_lossy(&out.stdout))
}

#[cfg(not(windows))]
fn ping_once(_: &str) -> Option<u64> {
    None
}

pub fn parse_ping(text: &str) -> Option<u64> {
    text.lines()
        .filter(|l| l.to_uppercase().contains("TTL="))
        .filter_map(|l| {
            l.split_whitespace().find_map(|tok| {
                let low = tok.to_lowercase();
                let value = low.strip_suffix("ms")?;
                let cut = value.rfind(['=', '<'])?;
                value[cut + 1..].trim().parse::<u64>().ok().map(|ms| ms.max(1))
            })
        })
        .min()
}

/// O rustls vem sem provedor; o `--mcp` e os testes não passam pelo `run`, que instala o ring.
fn http() -> reqwest::ClientBuilder {
    crate::install_tls();
    reqwest::Client::builder()
}

fn arg_str<'a>(args: &'a Value, key: &str) -> Result<&'a str, String> {
    args[key].as_str().map(str::trim).filter(|s| !s.is_empty()).ok_or_else(|| {
        tr!(
            format!("Missing argument \"{key}\"."),
            format!("Falta o argumento \"{key}\"."),
            format!("Falta el argumento \"{key}\"."),
            format!("Argument \"{key}\" manquant."),
            format!("缺少参数 \"{key}\"。"),
            format!("引数 \"{key}\" がありません。")
        )
    })
}

fn arg_list(args: &Value, key: &str) -> Vec<String> {
    text_list(&args[key])
}

fn text_list(value: &Value) -> Vec<String> {
    match value {
        Value::String(s) if !s.trim().is_empty() => vec![s.trim().to_owned()],
        Value::Array(list) => list.iter().filter_map(Value::as_str).map(str::trim).filter(|s| !s.is_empty()).map(str::to_owned).collect(),
        _ => vec![],
    }
}

fn parse_args<T: serde::de::DeserializeOwned>(args: &Value) -> Result<T, String> {
    T::deserialize(args).map_err(|e| {
        tr!(
            format!("Invalid arguments: {e}"),
            format!("Argumentos inválidos: {e}"),
            format!("Argumentos no válidos: {e}"),
            format!("Arguments non valides : {e}"),
            format!("参数无效：{e}"),
            format!("引数が正しくありません：{e}")
        )
    })
}

fn de_text<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    let value = <Value as serde::Deserialize>::deserialize(d)?;
    Ok(value.as_str().map(str::trim).filter(|s| !s.is_empty()).map(str::to_owned))
}

fn de_text_list<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Vec<String>, D::Error> {
    Ok(text_list(&<Value as serde::Deserialize>::deserialize(d)?))
}

fn required<'a>(value: &'a Option<String>, key: &str) -> Result<&'a str, String> {
    value.as_deref().ok_or_else(|| {
        tr!(
            format!("Missing argument \"{key}\"."),
            format!("Falta o argumento \"{key}\"."),
            format!("Falta el argumento \"{key}\"."),
            format!("Argument \"{key}\" manquant."),
            format!("缺少参数 \"{key}\"。"),
            format!("引数 \"{key}\" がありません。")
        )
    })
}

#[derive(serde::Deserialize)]
#[cfg_attr(test, serde(deny_unknown_fields))]
pub(crate) struct FilesArgs {
    #[serde(default, deserialize_with = "de_text_list")]
    pub arquivos: Vec<String>,
}

#[derive(serde::Deserialize)]
#[cfg_attr(test, serde(deny_unknown_fields))]
pub(crate) struct CopyArgs {
    #[serde(default, deserialize_with = "de_text_list")]
    pub arquivos: Vec<String>,
    #[serde(default, deserialize_with = "de_text")]
    pub destino: Option<String>,
}

#[derive(serde::Deserialize)]
#[cfg_attr(test, serde(deny_unknown_fields))]
pub(crate) struct PrinterArgs {
    #[serde(default, deserialize_with = "de_text")]
    pub impressora: Option<String>,
}

#[derive(serde::Deserialize)]
#[cfg_attr(test, serde(deny_unknown_fields))]
pub(crate) struct UrlArgs {
    #[serde(default, deserialize_with = "de_text")]
    pub url: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tools::paths::{forbidden_place, readable};

    fn run_with(name: &str, args: &Value) -> Result<Value, String> {
        let tool = crate::opendoo_mcp::catalog().into_iter().find(|t| t.name == name).expect("ferramenta do catálogo");
        tool.call(args)
    }

    #[test]
    fn program_parts_are_not_the_persons_files() {
        for path in [
            r"C:\Users\Ana\Documents\tcc\.venv\Lib\site-packages\torch\lib\torch_cuda.dll",
            r"C:\Users\Ana\Documents\app\node_modules\esbuild\esbuild.exe",
            r"C:\Users\Ana\Documents\conda\envs\ml\lib\cudnn.dll",
        ] {
            assert!(is_program_part(Path::new(path)), "{path}");
        }
        for path in [r"C:\Users\Ana\Videos\viagem.mp4", r"C:\Users\Ana\Documents\tcc\checkpoint-497\model.safetensors", r"C:\Users\Ana\Downloads\setup.exe"] {
            assert!(!is_program_part(Path::new(path)), "{path}");
        }
    }

    #[test]
    fn parses_wevtutil_events() {
        let xml = "<Event xmlns='x'><System><EventID>41</EventID><TimeCreated SystemTime='2026-10-01T10:00:00.000Z'/></System></Event>\
                   <Event xmlns='x'><System><EventID Qualifiers='32768'>6008</EventID><TimeCreated SystemTime='2026-09-02T08:00:00Z'/></System>\
                   <EventData><Data>chrome.exe</Data></EventData></Event>";
        let ev = parse_events(xml);
        assert_eq!(ev.len(), 2);
        assert_eq!(ev[0], (41, "2026-10-01".to_string(), None));
        assert_eq!(ev[1], (6008, "2026-09-02".to_string(), Some("chrome.exe".to_string())));
    }

    #[test]
    fn parses_router_and_ping() {
        let routes = "IPv4 Route Table\n===\nActive Routes:\nNetwork Destination        Netmask          Gateway       Interface  Metric\n          0.0.0.0          0.0.0.0      192.168.0.1    192.168.0.10     35\n          0.0.0.0          0.0.0.0         10.0.0.1       10.0.0.5     55\n        127.0.0.0        255.0.0.0         On-link         127.0.0.1    331\n";
        assert_eq!(parse_gateway(routes).as_deref(), Some("192.168.0.1"));
        assert_eq!(parse_gateway("nada aqui"), None);
        let pt = "Disparando 192.168.0.1 com 32 bytes de dados:\nResposta de 192.168.0.1: bytes=32 tempo=3ms TTL=64\nResposta de 192.168.0.1: bytes=32 tempo<1ms TTL=64\n";
        assert_eq!(parse_ping(pt), Some(1));
        assert_eq!(parse_ping("Reply from 10.0.0.1: bytes=32 time=12ms TTL=255"), Some(12));
        assert_eq!(parse_ping("Esgotado o tempo limite do pedido.\nHost de destino inacessível."), None);
    }

    /// De verdade: `cargo test --lib print_new_read_tools -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn print_new_read_tools() {
        for (name, args) in [
            ("files_find", json!({ "nome": "orcamento", "extensoes": ["xlsx", "csv", "ods"] })),
            ("files_organize", json!({})),
            ("files_backup_plan", json!({ "destino": "D:\\" })),
            ("net_ping", json!({})),
            ("pc_stability", json!({})),
        ] {
            let t = Instant::now();
            let out = run_with(name, &args);
            let text = serde_json::to_string_pretty(&out).unwrap();
            println!("=== {name} ({} ms)\n{}", t.elapsed().as_millis(), &text[..text.len().min(2500)]);
            assert!(out.is_ok(), "{name}: {out:?}");
        }
    }

    /// Roda as ferramentas de verdade neste computador: `cargo test -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn print_real_tools() {
        println!("{:#?}", crate::hardware::read());
        for name in ["pc_overview", "pc_startup", "pc_stability", "files_scan", "net_adapters", "net_dns", "net_ping", "net_wifi"] {
            let t = Instant::now();
            let out = run_with(name, &json!({}));
            println!("=== {name} ({} ms)\n{}", t.elapsed().as_millis(), serde_json::to_string_pretty(&out).unwrap());
        }
    }

    /// Rede inclusa: `cargo test --lib print_real_builtin_tools -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn print_real_builtin_tools() {
        let docs = known(Folder::Documents);
        let calls = [
            ("files_duplicates", json!({})),
            ("net_speedtest", json!({})),
            ("net_wifi", json!({})),
            ("doc_list", json!({})),
            ("printer_list", json!({})),
            ("printer_queue", json!({})),
            ("link_inspect", json!({ "url": "gov.br" })),
            ("link_inspect", json!({ "url": "http://xn--80ak6aa92e.com" })),
        ];
        for (name, args) in calls {
            let t = Instant::now();
            let out = run_with(name, &args);
            println!("=== {name} {args} ({} ms)\n{}", t.elapsed().as_millis(), serde_json::to_string_pretty(&out).unwrap());
            assert!(out.is_ok(), "{name}: {out:?}");
        }
        let list = run_with("doc_list", &json!({})).unwrap();
        let mut seen = std::collections::HashSet::new();
        for doc in list["documentos"].as_array().unwrap() {
            let kind = doc["tipo"].as_str().unwrap().to_owned();
            if !seen.insert(kind.clone()) {
                continue;
            }
            let out = run_with("doc_read", &json!({ "arquivo": doc["caminho"], "max_linhas": 5 }));
            let shown = out.as_ref().map(|v| {
                let mut v = v.clone();
                let mut text = v["texto"].as_str().unwrap_or_default().to_owned();
                clip_chars(&mut text, 300);
                v["texto"] = json!(text);
                v
            });
            println!("=== doc_read {kind} {}\n{}", doc["caminho"], serde_json::to_string_pretty(&shown).unwrap());
        }
        println!("Documentos: {}", tidy(&docs));
    }

    #[test]
    fn dates() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(days_from_civil(2024, 2, 29)), (2024, 2, 29));
        assert_eq!(days_from_civil(2026, 12, 4) - days_from_civil(2026, 1, 1), 337);
        assert_eq!(ymd(UNIX_EPOCH + Duration::from_secs(86_400 * 365)), "1971-01-01");
    }

    #[test]
    fn paths() {
        assert!(is_within(Path::new(r"C:\Users\Ana\Docs\a.txt"), Path::new(r"c:\users\ana")));
        assert!(is_within(Path::new(r"C:\Users\Ana"), Path::new(r"C:\Users\Ana\")));
        assert!(!is_within(Path::new(r"C:\Users\Anabela\a.txt"), Path::new(r"C:\Users\Ana")));
        let home = Path::new(r"C:\Users\Ana");
        assert!(is_private_config(Path::new(r"C:\Users\Ana\AppData\Roaming\x.json"), home));
        assert!(is_private_config(Path::new(r"C:\Users\Ana\.ssh\id_rsa"), home));
        assert!(!is_private_config(Path::new(r"C:\Users\Ana\Documents\nota.txt"), home));
        assert_eq!(user_path("~\\Downloads\\a.pdf"), home_join(&["Downloads", "a.pdf"]));
        assert!(readable(r"C:\Windows\win.ini").is_err());
        assert!(readable(r"\\servidor\pasta\a.txt").unwrap_err().contains("network"));
        assert!(readable("//servidor/pasta/a.txt").unwrap_err().contains("network"));
        assert!(readable(r"\\?\UNC\servidor\pasta\a.txt").unwrap_err().contains("network"));
        assert!(readable("relativo.txt").is_err());
        assert!(readable("~/.ssh/id_rsa").is_err());
        if std::env::var("SystemDrive").is_ok_and(|d| d.eq_ignore_ascii_case("C:")) {
            assert!(forbidden_place(Path::new(r"D:\$RECYCLE.BIN\S-1-5\a.txt")).is_some());
            assert!(forbidden_place(Path::new(r"E:\Backup\.ssh\id_rsa")).is_some());
            assert!(forbidden_place(Path::new(r"E:\System Volume Information\x")).is_some());
            assert!(forbidden_place(Path::new(r"E:\Fotos\2024\a.jpg")).is_none());
            assert!(forbidden_place(Path::new(r"C:\Temp\a.txt")).is_some());
        }
    }

    #[test]
    fn driver_versions() {
        assert_eq!(driver_version("NVIDIA GeForce RTX 4060", "32.0.15.6094"), "560.94");
        assert_eq!(driver_version("AMD Radeon RX 7600", "31.0.24027.1012"), "31.0.24027.1012");
        assert_eq!(driver_version("NVIDIA GeForce GT 710", "lixo"), "lixo");
    }

    fn home_join(parts: &[&str]) -> PathBuf {
        parts.iter().fold(home(), |p, part| p.join(part))
    }
}
