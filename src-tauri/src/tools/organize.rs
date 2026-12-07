//! Achar um arquivo perdido, arrumar a pasta Downloads por tipo (com desfazer), planejar o backup antes de formatar e
//! mostrar passos para a pessoa marcar.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use serde_json::{Value, json};
use sysinfo::Disks;

use super::{
    Folder, arg_list, arg_str, civil_from_days, days_from_civil, files, gb, home, is_link, known, local_real, mb,
    paths::{self, Access, check},
    tidy, user_path, walk, walk_tree,
};

const FIND_BUDGET: Duration = Duration::from_secs(20);
const SHOWN_FOUND: usize = 25;
/// Pastas de programa e de código: ninguém perde uma planilha dentro delas, e elas têm milhares de arquivos.
const SKIP_DIRS: [&str; 8] = ["node_modules", "site-packages", "dist-packages", "__pycache__", "venv", "target", "bower_components", "vendor"];

/// Minúsculas e sem acento, para "Orçamento" achar "orcamento".
fn fold(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            'ñ' => 'n',
            other => other,
        })
        .collect()
}

/// "2026-12-02" no começo do dia (UTC).
fn parse_ymd(text: &str) -> Option<SystemTime> {
    let mut parts = text.trim().get(..10)?.split('-');
    let (y, m, d) = (parts.next()?.parse().ok()?, parts.next()?.parse().ok()?, parts.next()?.parse().ok()?);
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let days = days_from_civil(y, m, d);
    Some(UNIX_EPOCH + Duration::from_secs(u64::try_from(days).ok()? * 86_400))
}

/// A hora em ISO 8601 (UTC). A tela mostra no fuso da pessoa.
fn iso(time: SystemTime) -> String {
    let secs = time.duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    let (y, m, d) = civil_from_days(secs.div_euclid(86_400));
    let rest = secs.rem_euclid(86_400);
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", rest / 3600, rest % 3600 / 60, rest % 60)
}

fn words_of(text: &str) -> Vec<String> {
    fold(text).split(|c: char| !c.is_alphanumeric()).filter(|w| w.chars().count() >= 2).map(str::to_owned).collect()
}

struct Found {
    path: PathBuf,
    name: String,
    size: u64,
    modified: Option<SystemTime>,
    hits: usize,
    /// Na Lixeira: o caminho de antes e quando foi apagado.
    recycled: Option<(PathBuf, Option<SystemTime>)>,
}

struct Criteria {
    words: Vec<String>,
    exts: Vec<String>,
    since: Option<SystemTime>,
    until: Option<SystemTime>,
}

impl Criteria {
    /// Quantas palavras do nome o arquivo tem, ou `None` se ele não serve.
    fn hits(&self, name: &str, modified: Option<SystemTime>) -> Option<usize> {
        let lower = fold(name);
        if !self.exts.is_empty() {
            let ext = Path::new(&lower).extension().map(|e| e.to_string_lossy().into_owned()).unwrap_or_default();
            if !self.exts.contains(&ext) {
                return None;
            }
        }
        if self.since.is_some() || self.until.is_some() {
            let when = modified?;
            if self.since.is_some_and(|s| when < s) || self.until.is_some_and(|u| when >= u) {
                return None;
            }
        }
        let hits = self.words.iter().filter(|w| lower.contains(w.as_str())).count();
        (self.words.is_empty() || hits > 0).then_some(hits)
    }
}

/// Um `$I` da Lixeira: versão, tamanho, hora em que foi apagado (FILETIME) e o caminho original em UTF-16.
pub fn parse_recycle_info(bytes: &[u8]) -> Option<(PathBuf, u64, Option<SystemTime>)> {
    let u64_at = |at: usize| bytes.get(at..at + 8).map(|b| u64::from_le_bytes(b.try_into().unwrap()));
    let version = u64_at(0)?;
    let size = u64_at(8)?;
    let filetime = u64_at(16)?;
    let units: Vec<u16> = match version {
        1 => bytes.get(24..24 + 520)?.as_chunks::<2>().0.iter().map(|c| u16::from_le_bytes(*c)).collect(),
        2 => {
            let len = u32::from_le_bytes(bytes.get(24..28)?.try_into().ok()?) as usize;
            bytes.get(28..28 + len * 2)?.as_chunks::<2>().0.iter().map(|c| u16::from_le_bytes(*c)).collect()
        }
        _ => return None,
    };
    let text = String::from_utf16_lossy(&units);
    let path = text.trim_end_matches('\0').to_owned();
    if path.is_empty() {
        return None;
    }
    // FILETIME conta intervalos de 100 ns desde 1601.
    let deleted = filetime.checked_sub(116_444_736_000_000_000).map(|t| UNIX_EPOCH + Duration::from_nanos(t.saturating_mul(100)));
    Some((PathBuf::from(path), size, deleted))
}

/// O que está na Lixeira deste usuário (as pastas dos outros usuários não abrem sem administrador).
fn recycle_bin(criteria: &Criteria, out: &mut Vec<Found>) {
    let Ok(disks) = Disks::new_with_refreshed_list() else { return };
    for disk in disks.iter() {
        let root = disk.mount_point().join("$Recycle.Bin");
        let Ok(users) = std::fs::read_dir(&root) else { continue };
        for user in users.flatten() {
            let Ok(entries) = std::fs::read_dir(user.path()) else { continue };
            for entry in entries.flatten() {
                let file = entry.file_name().to_string_lossy().into_owned();
                let Some(suffix) = file.strip_prefix("$I") else { continue };
                let Ok(bytes) = std::fs::read(entry.path()) else { continue };
                let Some((original, size, deleted)) = parse_recycle_info(&bytes) else { continue };
                let data = user.path().join(format!("$R{suffix}"));
                let Ok(meta) = std::fs::symlink_metadata(&data) else { continue };
                if meta.is_dir() {
                    continue;
                }
                let name = original.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
                let modified = meta.modified().ok();
                if let Some(hits) = criteria.hits(&name, modified) {
                    out.push(Found { path: data, name, size, modified, hits, recycled: Some((original, deleted)) });
                }
            }
        }
    }
}

pub fn find(args: &Value) -> Result<Value, String> {
    let name = args["nome"].as_str().unwrap_or_default().trim().to_owned();
    let criteria = Criteria {
        words: words_of(&name),
        exts: arg_list(args, "extensoes").into_iter().map(|e| fold(e.trim_start_matches('.'))).filter(|e| !e.is_empty()).collect(),
        since: args["desde"].as_str().and_then(parse_ymd),
        until: args["ate"].as_str().and_then(parse_ymd).map(|t| t + Duration::from_secs(86_400)),
    };
    if criteria.words.is_empty() && criteria.exts.is_empty() && criteria.since.is_none() && criteria.until.is_none() {
        return Err(tr!(
            "Missing argument \"nome\": say what to look for (part of the name, \"extensoes\" or \"desde\"/\"ate\").",
            "Falta o argumento \"nome\": diga o que procurar (parte do nome, \"extensoes\" ou \"desde\"/\"ate\").",
            "Falta el argumento \"nome\": di qué buscar (parte del nombre, \"extensoes\" o \"desde\"/\"ate\")."
        )
        .into());
    }

    // As pastas de sempre primeiro; depois o resto da pasta do usuário, sem passar de novo por elas.
    let asked = arg_list(args, "pastas");
    let mut roots: Vec<PathBuf> = vec![];
    let mut refused = vec![];
    if asked.is_empty() {
        roots.extend(
            [Folder::Desktop, Folder::Documents, Folder::Downloads, Folder::Pictures, Folder::Videos, Folder::Music]
                .into_iter()
                .map(known)
                .filter(|p| p.is_dir()),
        );
        roots.push(home());
    } else {
        for raw in &asked {
            match check(raw, Access::Read) {
                Ok(real) if real.is_dir() => roots.push(real),
                Ok(real) => refused.push(json!({ "pasta": tidy(&real), "motivo": tr!("not a folder", "não é uma pasta", "no es una carpeta") })),
                Err(reason) => refused.push(json!({ "pasta": tidy(&user_path(raw)), "motivo": reason })),
            }
        }
    }

    let deadline = Instant::now() + FIND_BUDGET;
    let mut found: Vec<Found> = vec![];
    let mut partial = false;
    for (i, root) in roots.iter().enumerate() {
        let done = &roots[..i];
        let end = walk_tree(std::slice::from_ref(root), Some(deadline), |e| {
            let name = e.path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            if e.meta.is_dir() {
                let lower = name.to_lowercase();
                return !SKIP_DIRS.contains(&lower.as_str()) && !done.iter().any(|d| d == &e.path);
            }
            let modified = e.meta.modified().ok();
            if let Some(hits) = criteria.hits(&name, modified) {
                found.push(Found { path: e.path.clone(), name, size: e.meta.len(), modified, hits, recycled: None });
            }
            true
        });
        partial |= end.partial;
        if end.partial {
            break;
        }
    }
    recycle_bin(&criteria, &mut found);

    let total = found.len();
    // Mais palavras do nome primeiro; empatou, o mais recente.
    found.sort_by(|a, b| b.hits.cmp(&a.hits).then(b.modified.cmp(&a.modified)));
    let shown: Vec<Value> = found
        .iter()
        .take(SHOWN_FOUND)
        .map(|f| {
            let mut item = json!({
                "arquivo": tidy(&f.path),
                "nome": f.name,
                "pasta": f.path.parent().map(tidy).unwrap_or_default(),
                "modificado": f.modified.map(iso),
                "tamanho_kb": (f.size as f64 / 1024.0).ceil() as u64,
                "palavras_no_nome": f.hits,
                "na_lixeira": f.recycled.is_some(),
            });
            if let Some((original, deleted)) = &f.recycled {
                item["pasta"] = json!(original.parent().map(tidy).unwrap_or_default());
                item["caminho_original"] = json!(tidy(original));
                item["apagado_em"] = json!(deleted.map(iso));
            }
            item
        })
        .collect();
    Ok(json!({
        "criterios": {
            "nome": (!name.is_empty()).then_some(name),
            "palavras": criteria.words,
            "extensoes": criteria.exts,
            "desde": args["desde"].as_str(),
            "ate": args["ate"].as_str(),
        },
        "resultados": shown,
        "total_encontrado": total,
        "mostrando": shown.len(),
        "parcial": partial,
        "pastas_procuradas": roots.iter().map(|r| tidy(r)).collect::<Vec<_>>(),
        "pastas_recusadas": refused,
        "observacao": tr!(
            "Read-only: nothing was opened or changed. Sorted by how many words of the name match, then the most recent. Files in the Recycle Bin come with their original path. Hidden folders, AppData and program folders (node_modules...) are left out. The list appears on screen; say in one sentence which one is most likely and why.",
            "Somente leitura: nada foi aberto nem mudado. Em ordem de quantas palavras do nome batem, depois do mais recente. Os que estão na Lixeira vêm com o caminho de antes. Pastas ocultas, AppData e pastas de programa (node_modules...) ficam de fora. A lista aparece na tela; diga em uma frase qual é o mais provável e por quê.",
            "Solo lectura: no se abrió ni cambió nada. En orden de cuántas palabras del nombre coinciden, y luego del más reciente. Los que están en la Papelera vienen con su ruta anterior. Las carpetas ocultas, AppData y las carpetas de programas (node_modules...) quedan fuera. La lista aparece en pantalla; di en una frase cuál es el más probable y por qué."
        ),
    }))
}

/// Um arquivo solto em Downloads: o caminho, o tamanho e se tem mais de 90 dias.
type Loose = (PathBuf, u64, bool);

/// Os tipos de arquivo de Downloads e a pasta de cada um, dentro da própria Downloads.
const KINDS: [(&str, &[&str]); 6] = [
    ("documentos", &["pdf", "doc", "docx", "odt", "rtf", "txt", "md", "xls", "xlsx", "ods", "csv", "ppt", "pptx", "odp", "epub", "ofx", "xml", "json"]),
    ("imagens", &["jpg", "jpeg", "png", "gif", "webp", "heic", "bmp", "tif", "tiff", "svg", "avif"]),
    ("videos", &["mp4", "mkv", "mov", "avi", "wmv", "webm", "m4v"]),
    ("musicas", &["mp3", "wav", "flac", "m4a", "aac", "ogg", "wma", "opus"]),
    ("compactados", &["zip", "rar", "7z", "tar", "gz", "bz2", "xz"]),
    ("instaladores", &["exe", "msi", "msix", "appx", "msixbundle", "iso", "img"]),
];

fn kind_folder(kind: &str) -> &'static str {
    match kind {
        "documentos" => tr!("Documents", "Documentos", "Documentos"),
        "imagens" => tr!("Images", "Imagens", "Imágenes"),
        "videos" => tr!("Videos", "Vídeos", "Videos"),
        "musicas" => tr!("Music", "Músicas", "Música"),
        "compactados" => tr!("Archives", "Compactados", "Comprimidos"),
        _ => tr!("Installers", "Instaladores", "Instaladores"),
    }
}

/// Downloads arrumada por tipo: só os arquivos soltos nela, nunca o que já está em subpastas. Downloads em andamento
/// e arquivos mexidos nos últimos 10 minutos ficam onde estão.
pub fn organize() -> Value {
    let downloads = known(Folder::Downloads);
    let recent = SystemTime::now() - Duration::from_secs(600);
    let old = SystemTime::now() - Duration::from_secs(90 * 86_400);
    let mut groups: Vec<(&str, Vec<Loose>)> = KINDS.iter().map(|(k, _)| (*k, vec![])).collect();
    let (mut loose, mut loose_bytes, mut folders, mut left) = (0u64, 0u64, 0u64, 0u64);
    if let Ok(entries) = std::fs::read_dir(&downloads) {
        for entry in entries.flatten() {
            let Ok(meta) = entry.metadata() else { continue };
            let name = entry.file_name().to_string_lossy().into_owned();
            if is_link(&meta) || paths::is_private_name(&name) || paths::is_hidden(&meta) {
                continue;
            }
            if meta.is_dir() {
                folders += 1;
                continue;
            }
            loose += 1;
            loose_bytes += meta.len();
            let ext = Path::new(&name.to_lowercase()).extension().map(|e| e.to_string_lossy().into_owned()).unwrap_or_default();
            let busy = matches!(ext.as_str(), "crdownload" | "part" | "partial" | "tmp" | "download") || meta.modified().is_ok_and(|m| m > recent);
            let Some(i) = (!busy).then(|| KINDS.iter().position(|(_, exts)| exts.contains(&ext.as_str()))).flatten() else {
                left += 1;
                continue;
            };
            let is_old = meta.modified().is_ok_and(|m| m < old);
            groups[i].1.push((entry.path(), meta.len(), is_old));
        }
    }
    let shown: Vec<Value> = groups
        .into_iter()
        .filter(|(_, files)| !files.is_empty())
        .map(|(kind, mut files)| {
            files.sort_by_key(|f| std::cmp::Reverse(f.1));
            let bytes: u64 = files.iter().map(|f| f.1).sum();
            let mut exts: Vec<String> = files.iter().filter_map(|f| f.0.extension().map(|e| e.to_string_lossy().to_lowercase())).collect();
            exts.sort();
            exts.dedup();
            let mut group = json!({
                "tipo": kind,
                "nome": kind_folder(kind),
                "destino": tidy(&downloads.join(kind_folder(kind))),
                "quantidade": files.len(),
                "tamanho_mb": mb(bytes),
                "extensoes": exts,
                "arquivos": files.iter().take(400).map(|f| tidy(&f.0)).collect::<Vec<_>>(),
            });
            if kind == "instaladores" {
                group["com_mais_de_90_dias"] = json!(files.iter().filter(|f| f.2).count());
            }
            group
        })
        .collect();
    json!({
        "pasta": tidy(&downloads),
        "arquivos_soltos": loose,
        "tamanho_gb": gb(loose_bytes),
        "subpastas_que_ficam": folders,
        "grupos": shown,
        "ficam_onde_estao": left,
        "observacao": tr!(
            "Read-only: nothing was moved. Only loose files in Downloads are grouped, each type into a folder inside Downloads; subfolders, downloads in progress and files touched in the last 10 minutes stay put. To move, use files_move with the paths in \"arquivos\" and the folder in \"destino\". Nothing is deleted, and it can be undone by moving back.",
            "Somente leitura: nada foi movido. Só os arquivos soltos em Downloads entram, cada tipo numa pasta dentro de Downloads; subpastas, downloads em andamento e arquivos mexidos nos últimos 10 minutos ficam onde estão. Para mover, use files_move com os caminhos de \"arquivos\" e a pasta de \"destino\". Nada é apagado, e dá para desfazer movendo de volta.",
            "Solo lectura: no se movió nada. Solo entran los archivos sueltos en Descargas, cada tipo en una carpeta dentro de Descargas; las subcarpetas, las descargas en curso y los archivos tocados en los últimos 10 minutos se quedan donde están. Para mover, usa files_move con las rutas de \"arquivos\" y la carpeta de \"destino\". No se borra nada, y se puede deshacer moviendo de vuelta."
        ),
    })
}

/// Move arquivos da pessoa para outra pasta dela. Nunca sobrescreve: um nome repetido ganha " (2)".
pub fn move_files(args: &Value) -> Result<Value, String> {
    let list = args["movimentos"].as_array().filter(|l| !l.is_empty()).ok_or_else(|| {
        tr!(
            "Missing argument \"movimentos\": the list of { arquivo, pasta }.",
            "Falta o argumento \"movimentos\": a lista de { arquivo, pasta }.",
            "Falta el argumento \"movimentos\": la lista de { arquivo, pasta }."
        )
        .to_owned()
    })?;
    if list.len() > 1000 {
        return Err(tr!(
            "That's too many files at once: send at most 1000 per call.",
            "São muitos arquivos de uma vez: mande no máximo 1000 por chamada.",
            "Son demasiados archivos a la vez: envía como máximo 1000 por llamada."
        )
        .into());
    }
    Ok(move_all(list, paths::real_home()))
}

/// Os movimentos, com `home` como a pasta do usuário (nos testes, uma pasta temporária).
fn move_all(list: &[Value], home: &Path) -> Value {
    let mut moved = vec![];
    let mut already = 0u64;
    let mut failed = vec![];
    // Centenas de arquivos costumam ir para meia dúzia de pastas: cada uma é conferida (e criada) uma vez só.
    let mut targets: HashMap<&str, Result<PathBuf, String>> = HashMap::new();
    for item in list {
        let raw = item["arquivo"].as_str().unwrap_or_default();
        let folder = item["pasta"].as_str().unwrap_or_default();
        let result = paths::check_in(raw, Access::HomeFile, home).and_then(|src| {
            let dest = targets.entry(folder).or_insert_with(|| paths::check_in(folder, Access::MoveDest, home)).clone()?;
            if src.parent().is_some_and(|p| p == dest) {
                return Ok(None);
            }
            let name = src.file_name().ok_or_else(|| tr!("no file name", "sem nome de arquivo", "sin nombre de archivo").to_owned())?;
            let mut target = dest.join(name);
            if std::fs::symlink_metadata(&target).is_ok() {
                target = files::free_name(&target).ok_or_else(|| tr!("no free name", "sem nome livre", "sin nombre libre").to_owned())?;
            }
            std::fs::rename(&src, &target).map_err(|e| {
                if e.raw_os_error() == Some(32) {
                    tr!("the file is open in another program", "o arquivo está aberto em outro programa", "el archivo está abierto en otro programa").to_owned()
                } else {
                    e.to_string()
                }
            })?;
            Ok(Some((src, target)))
        });
        match result {
            Ok(Some((from, to))) => moved.push(json!({ "de": tidy(&from), "para": tidy(&to) })),
            Ok(None) => already += 1,
            Err(reason) => failed.push(json!({ "arquivo": tidy(&user_path(raw)), "motivo": reason })),
        }
    }
    json!({
        "movidos": moved,
        "quantidade_movida": moved.len(),
        "ja_estavam_la": already,
        "falhas": failed,
        "observacao": tr!(
            "Nothing was deleted or overwritten (a repeated name got \" (2)\"). To undo, call files_move moving each \"para\" back to the folder of its \"de\".",
            "Nada foi apagado nem sobrescrito (um nome repetido ganhou \" (2)\"). Para desfazer, chame files_move levando cada \"para\" de volta à pasta do seu \"de\".",
            "No se borró ni sobrescribió nada (un nombre repetido recibió \" (2)\"). Para deshacer, llama a files_move llevando cada \"para\" de vuelta a la carpeta de su \"de\"."
        ),
    })
}

/// Um item de "o que não está nessas pastas" no backup.
fn outside_item(id: &str, item: &str, detail: String, found: bool) -> Value {
    json!({ "id": id, "item": item, "detalhe": detail, "encontrado": found })
}

fn env_dir(var: &str, rest: &str) -> Option<PathBuf> {
    std::env::var_os(var).map(|v| PathBuf::from(v).join(rest))
}

/// O que copiar antes de formatar: as pastas pessoais com o tamanho, os discos que podem receber a cópia, o destino
/// pedido (cabe?) e o que mora fora dessas pastas.
pub fn backup_plan(args: &Value) -> Result<Value, String> {
    let system = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".into()).to_uppercase();
    let folders: Vec<Value> = [Folder::Documents, Folder::Pictures, Folder::Videos, Folder::Desktop, Folder::Music, Folder::Downloads]
        .into_iter()
        .filter_map(|folder| {
            let (name, path) = (folder.name(), known(folder));
            if !path.is_dir() {
                return None;
            }
            let w = walk(&path, Duration::from_secs(4), false);
            Some(json!({
                "pasta": name,
                "caminho": tidy(&path),
                "tamanho_gb": gb(w.bytes),
                "arquivos": w.files,
                "so_na_nuvem_gb": gb(w.cloud_bytes),
                "no_onedrive": path.to_string_lossy().to_lowercase().contains("\\onedrive"),
                "contagem_parcial": w.partial,
                "sugerida": name != "Downloads",
            }))
        })
        .collect();

    let disks = Disks::new_with_refreshed_list().map_err(|e| e.to_string())?;
    let drive_of = |p: &Path| p.to_string_lossy().get(..2).map(str::to_uppercase).unwrap_or_default();
    let drives: Vec<Value> = disks
        .iter()
        .filter(|d| d.total_space() > 0)
        .map(|d| {
            let mount = d.mount_point().to_string_lossy().into_owned();
            json!({
                "unidade": mount,
                "nome": d.name().to_string_lossy(),
                "livre_gb": gb(d.available_space()),
                "total_gb": gb(d.total_space()),
                "removivel": d.is_removable(),
                "do_windows": mount.to_uppercase().starts_with(&system),
            })
        })
        .collect();

    let target = args["destino"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(|raw| match local_real(raw) {
        Ok(real) => {
            let drive = drive_of(&real);
            let disk = disks.iter().find(|d| d.mount_point().to_string_lossy().to_uppercase().starts_with(&drive));
            json!({
                "caminho": tidy(&real),
                "existe": real.is_dir(),
                "unidade": drive,
                "livre_gb": disk.map(|d| gb(d.available_space())),
                "total_gb": disk.map(|d| gb(d.total_space())),
                "mesmo_disco_do_windows": drive == system,
            })
        }
        Err(reason) => json!({ "caminho": tidy(&user_path(raw)), "existe": false, "motivo": reason }),
    });

    let exists = |p: &Option<PathBuf>| p.as_ref().is_some_and(|p| p.exists());
    let browsers: Vec<&str> = [
        ("Chrome", env_dir("LOCALAPPDATA", r"Google\Chrome\User Data")),
        ("Edge", env_dir("LOCALAPPDATA", r"Microsoft\Edge\User Data")),
        ("Firefox", env_dir("APPDATA", r"Mozilla\Firefox\Profiles")),
        ("Brave", env_dir("LOCALAPPDATA", r"BraveSoftware\Brave-Browser\User Data")),
        ("Opera", env_dir("APPDATA", "Opera Software")),
    ]
    .into_iter()
    .filter(|(_, p)| exists(p))
    .map(|(n, _)| n)
    .collect();
    let whatsapp = exists(&env_dir("LOCALAPPDATA", "WhatsApp"))
        || env_dir("LOCALAPPDATA", "Packages")
            .and_then(|p| std::fs::read_dir(p).ok())
            .is_some_and(|mut entries| entries.any(|e| e.is_ok_and(|e| e.file_name().to_string_lossy().contains("WhatsAppDesktop"))));
    let saved_games = home().join("Saved Games");
    let has_saves = std::fs::read_dir(&saved_games).is_ok_and(|mut e| e.next().is_some());
    let others: Vec<String> = disks
        .iter()
        .filter(|d| !d.is_removable() && d.total_space() > 0)
        .map(|d| d.mount_point().to_string_lossy().trim_end_matches('\\').to_owned())
        .filter(|m| !m.to_uppercase().starts_with(&system))
        .collect();
    let browsers_text = browsers.join(", ");
    let others_text = others.join(", ");
    let outside = vec![
        outside_item(
            "navegador",
            tr!("Saved passwords and bookmarks in the browser", "Senhas e favoritos salvos no navegador", "Contraseñas y marcadores guardados en el navegador"),
            if browsers.is_empty() {
                tr!(
                    "Sign in to the browser on the new system, or export the passwords.",
                    "Entre com a conta no navegador no sistema novo, ou exporte as senhas.",
                    "Inicia sesión en el navegador en el sistema nuevo, o exporta las contraseñas."
                )
                .to_owned()
            } else {
                tr!(
                    format!("{browsers_text}: sign in with the account on the new system, or export the passwords."),
                    format!("{browsers_text}: entre com a conta no sistema novo, ou exporte as senhas."),
                    format!("{browsers_text}: inicia sesión con la cuenta en el sistema nuevo, o exporta las contraseñas.")
                )
            },
            !browsers.is_empty(),
        ),
        outside_item(
            "whatsapp",
            tr!("WhatsApp chats", "Conversas do WhatsApp", "Chats de WhatsApp"),
            tr!(
                "The chat backup lives on the phone (Settings > Chats > Backup).",
                "O backup das conversas fica no celular (Configurações > Conversas > Backup).",
                "La copia de los chats está en el teléfono (Ajustes > Chats > Copia de seguridad)."
            )
            .to_owned(),
            whatsapp,
        ),
        outside_item(
            "jogos",
            tr!("Saved games", "Jogos salvos", "Partidas guardadas"),
            tr!(
                "The Saved Games folder isn't inside Documents.",
                "A pasta Jogos Salvos (Saved Games) não fica dentro de Documentos.",
                "La carpeta Partidas guardadas (Saved Games) no está dentro de Documentos."
            )
            .to_owned(),
            has_saves,
        ),
        outside_item(
            "chaves",
            tr!("Windows and program keys", "Chave do Windows e dos programas", "Clave de Windows y de los programas"),
            tr!(
                "Windows is usually tied to your Microsoft account; write down the keys of paid programs.",
                "O Windows costuma ficar preso à conta Microsoft; anote as chaves dos programas pagos.",
                "Windows suele quedar ligado a tu cuenta Microsoft; anota las claves de los programas de pago."
            )
            .to_owned(),
            true,
        ),
        outside_item(
            "outros_discos",
            tr!("Other disks", "Outros discos", "Otros discos"),
            if others.is_empty() {
                tr!("No other disk in this computer.", "Nenhum outro disco neste computador.", "Ningún otro disco en esta computadora.").to_owned()
            } else {
                tr!(
                    format!("{others_text}: formatting the Windows disk doesn't erase them."),
                    format!("{others_text}: formatar o disco do Windows não apaga."),
                    format!("{others_text}: formatear el disco de Windows no los borra.")
                )
            },
            !others.is_empty(),
        ),
    ];
    Ok(json!({
        "pastas": folders,
        "discos": drives,
        "destino": target,
        "fora_das_pastas": outside,
        "observacao": tr!(
            "Read-only: nothing was copied. The folders appear on screen as a block to check; the copy is made with files_copy (the folders in \"caminho\", to the destination). Folders marked no_onedrive are already in the cloud. Downloads comes unchecked: it's usually installers.",
            "Somente leitura: nada foi copiado. As pastas aparecem na tela como bloco para marcar; a cópia é feita com files_copy (as pastas de \"caminho\", para o destino). As que estão no_onedrive já estão na nuvem. Downloads vem desmarcada: costuma ser instalador.",
            "Solo lectura: no se copió nada. Las carpetas aparecen en pantalla como un bloque para marcar; la copia se hace con files_copy (las carpetas de \"caminho\", al destino). Las que están no_onedrive ya están en la nube. Descargas viene sin marcar: suele ser de instaladores."
        ),
    }))
}

/// Passos para a pessoa fazer, que a tela mostra como lista para marcar. Só repete o que veio, conferido.
pub fn show_steps(args: &Value) -> Result<Value, String> {
    let title = arg_str(args, "titulo")?;
    let clip = |s: &str, max: usize| s.trim().chars().take(max).collect::<String>();
    let steps: Vec<Value> = args["passos"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|s| match s {
            Value::String(text) => Some((text.as_str(), "")),
            Value::Object(o) => Some((o.get("texto")?.as_str()?, o.get("detalhe").and_then(Value::as_str).unwrap_or_default())),
            _ => None,
        })
        .filter(|(text, _)| !text.trim().is_empty())
        .take(12)
        .map(|(text, detail)| {
            let detail = clip(detail, 300);
            json!({ "texto": clip(text, 300), "detalhe": (!detail.is_empty()).then_some(detail) })
        })
        .collect();
    if steps.is_empty() {
        return Err(tr!(
            "Missing argument \"passos\": at least one step.",
            "Falta o argumento \"passos\": pelo menos um passo.",
            "Falta el argumento \"passos\": al menos un paso."
        )
        .into());
    }
    let question = args["pergunta"].as_str().map(|q| clip(q, 120)).filter(|q| !q.is_empty());
    Ok(json!({
        "titulo": clip(title, 120),
        "passos": steps,
        "pergunta": question,
        "observacao": tr!(
            "The steps are on screen as a list the person checks off while doing them. Don't repeat the list in the text: one sentence at most.",
            "Os passos já estão na tela como uma lista que a pessoa marca enquanto faz. Não repita a lista no texto: no máximo uma frase.",
            "Los pasos ya están en pantalla como una lista que la persona marca mientras los hace. No repitas la lista en el texto: una frase como mucho."
        ),
    }))
}

/// O que o botão "Abrir" do bloco de arquivo encontrado abre com o programa padrão: documentos e mídia. Programas,
/// scripts e atalhos nunca: abrir um deles é rodar código.
const OPENABLE: [&str; 37] = [
    "pdf", "doc", "docx", "odt", "rtf", "txt", "md", "csv", "xls", "xlsx", "ods", "ppt", "pptx", "odp", "epub", "jpg", "jpeg", "png", "gif", "bmp", "webp",
    "heic", "tif", "tiff", "mp3", "wav", "m4a", "flac", "ogg", "aac", "mp4", "mkv", "avi", "mov", "wmv", "webm", "zip",
];

pub fn can_open(path: &Path) -> bool {
    path.extension().and_then(|e| e.to_str()).is_some_and(|e| OPENABLE.contains(&e.to_ascii_lowercase().as_str()))
}

/// Mostra um arquivo da pessoa no Explorador (selecionado) ou o abre no programa padrão. Só arquivos da pasta do
/// usuário, fora de AppData e das ocultas; abrir, só documentos e mídia.
pub fn show_file(raw: &str, open: bool) -> Result<(), String> {
    let real = check(raw, Access::HomeFile)?;
    if open && !can_open(&real) {
        return Err(tr!(
            "OpenDoo only opens documents, pictures, music and videos. Use \"Show in folder\" for this one.",
            "O OpenDoo só abre documentos, fotos, músicas e vídeos. Use \"Mostrar na pasta\" para este.",
            "OpenDoo solo abre documentos, fotos, música y videos. Usa \"Mostrar en la carpeta\" para este."
        )
        .into());
    }
    crate::shell::explorer(&real, !open)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tools::canonical;

    #[test]
    fn opens_only_documents_and_media() {
        assert!(can_open(Path::new(r"C:\Users\a\Documents\Orçamento.XLSX")));
        assert!(can_open(Path::new("foto.heic")));
        for path in ["setup.exe", "run.bat", "x.ps1", "atalho.lnk", "a.msi", "sem_extensao", "a.js", "a.vbs", "a.cmd", "a.scr"] {
            assert!(!can_open(Path::new(path)), "{path}");
        }
    }

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("opendoo-organize-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn criteria_match_words_types_and_dates() {
        let c = Criteria { words: words_of("Orçamento reforma"), exts: vec!["xlsx".into()], since: parse_ymd("2026-11-28"), until: parse_ymd("2026-12-05") };
        let day = parse_ymd("2026-12-02");
        assert_eq!(c.hits("Orcamento Reforma v3.xlsx", day), Some(2));
        assert_eq!(c.hits("orçamento.xlsx", day), Some(1));
        assert_eq!(c.hits("Orcamento Reforma v3.pdf", day), None);
        assert_eq!(c.hits("Orcamento Reforma v3.xlsx", parse_ymd("2026-10-01")), None);
        assert_eq!(c.hits("fotos.xlsx", day), None);
        assert_eq!(iso(parse_ymd("2026-12-02").unwrap() + Duration::from_secs(21 * 3600 + 14 * 60)), "2026-12-02T21:14:00Z");
        assert!(find(&json!({})).unwrap_err().contains("nome"));
    }

    #[test]
    fn reads_recycle_bin_info() {
        let path: Vec<u8> = r"C:\Users\Ana\Documents\nota.txt".encode_utf16().chain([0]).flat_map(u16::to_le_bytes).collect();
        let mut v2 = vec![];
        v2.extend(2u64.to_le_bytes());
        v2.extend(1234u64.to_le_bytes());
        v2.extend((116_444_736_000_000_000u64 + 10_000_000).to_le_bytes());
        v2.extend(((path.len() / 2) as u32).to_le_bytes());
        v2.extend(&path);
        let (original, size, deleted) = parse_recycle_info(&v2).unwrap();
        assert!(original.to_string_lossy().ends_with(r"Documents\nota.txt"), "{original:?}");
        assert_eq!(size, 1234);
        assert_eq!(deleted, Some(UNIX_EPOCH + Duration::from_secs(1)));
        assert!(parse_recycle_info(&[0; 10]).is_none());
    }

    /// Numa pasta temporária fazendo o papel da pasta do usuário: nada da pessoa é tocado.
    #[test]
    fn moves_without_overwriting_and_moves_back() {
        let home = canonical(&temp_dir("move")).unwrap();
        std::fs::write(home.join("a.pdf"), b"novo").unwrap();
        std::fs::create_dir_all(home.join("Documentos")).unwrap();
        std::fs::write(home.join("Documentos").join("a.pdf"), b"antigo").unwrap();
        let windir = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        let list = json!([
            { "arquivo": home.join("a.pdf"), "pasta": home.join("Documentos") },
            { "arquivo": home.join("nao-existe.pdf"), "pasta": home.join("Documentos") },
            { "arquivo": home.join("Documentos").join("a.pdf"), "pasta": windir },
        ]);
        let out = move_all(list.as_array().unwrap(), &home);
        assert_eq!(out["quantidade_movida"], 1, "{out}");
        assert_eq!(out["falhas"].as_array().unwrap().len(), 2, "{out}");
        assert_eq!(std::fs::read(home.join("Documentos").join("a.pdf")).unwrap(), b"antigo");
        assert_eq!(std::fs::read(home.join("Documentos").join("a (2).pdf")).unwrap(), b"novo");
        let back = json!([{ "arquivo": home.join("Documentos").join("a (2).pdf"), "pasta": home.clone() }]);
        assert_eq!(move_all(back.as_array().unwrap(), &home)["quantidade_movida"], 1);
        assert!(home.join("a (2).pdf").exists());
        assert!(paths::check_in(&home.join(".segredo").to_string_lossy(), Access::MoveDest, &home).is_err());
        assert!(!home.join(".segredo").exists());
        assert!(move_files(&json!({})).unwrap_err().starts_with("Missing argument") || crate::i18n::code() != "en");
        let _ = std::fs::remove_dir_all(home);
    }

    #[test]
    fn steps_are_checked() {
        let out =
            show_steps(&json!({ "titulo": "Reinstalar", "passos": ["Baixar", { "texto": "Instalar", "detalhe": "x64 e x86" }, ""], "pergunta": "Resolveu?" }))
                .unwrap();
        assert_eq!(out["passos"].as_array().unwrap().len(), 2);
        assert_eq!(out["passos"][1]["detalhe"], "x64 e x86");
        assert!(show_steps(&json!({ "titulo": "x", "passos": [] })).is_err());
    }
}
