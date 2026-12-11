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
const SKIP_DIRS: [&str; 8] = ["node_modules", "site-packages", "dist-packages", "__pycache__", "venv", "target", "bower_components", "vendor"];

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

fn parse_ymd(text: &str) -> Option<SystemTime> {
    let mut parts = text.trim().get(..10)?.split('-');
    let (y, m, d) = (parts.next()?.parse().ok()?, parts.next()?.parse().ok()?, parts.next()?.parse().ok()?);
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let days = days_from_civil(y, m, d);
    Some(UNIX_EPOCH + Duration::from_secs(u64::try_from(days).ok()? * 86_400))
}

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
    recycled: Option<(PathBuf, Option<SystemTime>)>,
}

struct Criteria {
    words: Vec<String>,
    exts: Vec<String>,
    since: Option<SystemTime>,
    until: Option<SystemTime>,
}

impl Criteria {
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

/// `$I` da Lixeira: versão, tamanho, hora apagada (FILETIME) e caminho original em UTF-16.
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
            "Falta el argumento \"nome\": di qué buscar (parte del nombre, \"extensoes\" o \"desde\"/\"ate\").",
            "Argument \"nome\" manquant : dis quoi chercher (une partie du nom, \"extensoes\" ou \"desde\"/\"ate\").",
            "缺少参数 \"nome\"：说明要找什么（名称的一部分、\"extensoes\" 或 \"desde\"/\"ate\"）。",
            "引数 \"nome\" がありません。何を探すか指定してください（名前の一部、\"extensoes\"、\"desde\"/\"ate\"）。"
        )
        .into());
    }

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
                Ok(real) => refused.push(json!({ "pasta": tidy(&real), "motivo": tr!("not a folder", "não é uma pasta", "no es una carpeta", "n'est pas un dossier", "不是文件夹", "フォルダーではありません") })),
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
            "Solo lectura: no se abrió ni cambió nada. En orden de cuántas palabras del nombre coinciden, y luego del más reciente. Los que están en la Papelera vienen con su ruta anterior. Las carpetas ocultas, AppData y las carpetas de programas (node_modules...) quedan fuera. La lista aparece en pantalla; di en una frase cuál es el más probable y por qué.",
            "Lecture seule : rien n'a été ouvert ni modifié. Triés par nombre de mots du nom qui correspondent, puis du plus récent. Les fichiers dans la Corbeille viennent avec leur chemin d'origine. Les dossiers cachés, AppData et les dossiers de programmes (node_modules...) sont exclus. La liste apparaît à l'écran ; dis en une phrase lequel est le plus probable et pourquoi.",
            "只读：没有打开或更改任何东西。按名称中匹配的词数排序，然后按最新排序。回收站中的文件附带原来的路径。隐藏文件夹、AppData 和程序文件夹（node_modules……）不包括在内。列表会显示在屏幕上；用一句话说明哪个最有可能，以及为什么。",
            "読み取り専用です。何も開いたり変更したりしていません。名前の一致する単語の数が多い順、次に新しい順に並んでいます。ごみ箱にあるファイルには元のパスが付いています。隠しフォルダー、AppData、プログラムのフォルダー（node_modules など）は除いています。一覧は画面に表示されます。どれがいちばん可能性が高いか、その理由とともに 1 文で伝えてください。"
        ),
    }))
}

type Loose = (PathBuf, u64, bool);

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
        "documentos" => tr!("Documents", "Documentos", "Documentos", "Documents", "文档", "ドキュメント"),
        "imagens" => tr!("Images", "Imagens", "Imágenes", "Images", "图片", "画像"),
        "videos" => tr!("Videos", "Vídeos", "Videos", "Vidéos", "视频", "ビデオ"),
        "musicas" => tr!("Music", "Músicas", "Música", "Musique", "音乐", "ミュージック"),
        "compactados" => tr!("Archives", "Compactados", "Comprimidos", "Archives", "压缩包", "圧縮ファイル"),
        _ => tr!("Installers", "Instaladores", "Instaladores", "Installateurs", "安装程序", "インストーラー"),
    }
}

/// Só os soltos; downloads em andamento e arquivos mexidos nos últimos 10 minutos ficam.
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
            "Solo lectura: no se movió nada. Solo entran los archivos sueltos en Descargas, cada tipo en una carpeta dentro de Descargas; las subcarpetas, las descargas en curso y los archivos tocados en los últimos 10 minutos se quedan donde están. Para mover, usa files_move con las rutas de \"arquivos\" y la carpeta de \"destino\". No se borra nada, y se puede deshacer moviendo de vuelta.",
            "Lecture seule : rien n'a été déplacé. Seuls les fichiers isolés dans Téléchargements sont regroupés, chaque type dans un dossier à l'intérieur de Téléchargements ; les sous-dossiers, les téléchargements en cours et les fichiers modifiés dans les 10 dernières minutes restent où ils sont. Pour déplacer, utilise files_move avec les chemins de \"arquivos\" et le dossier de \"destino\". Rien n'est supprimé, et on peut annuler en les remettant à leur place.",
            "只读：没有移动任何东西。只整理“下载”中散放的文件，每种类型放进“下载”里的一个文件夹；子文件夹、正在下载的文件和最近 10 分钟内改动过的文件保持原位。要移动，请用 files_move，传入 \"arquivos\" 中的路径和 \"destino\" 中的文件夹。不会删除任何东西，移回去即可撤销。",
            "読み取り専用です。何も移動していません。対象は「ダウンロード」に直接置かれたファイルだけで、種類ごとに「ダウンロード」内のフォルダーにまとめます。サブフォルダー、ダウンロード中のファイル、最近 10 分以内に変更されたファイルはそのままです。移動するには、\"arquivos\" のパスと \"destino\" のフォルダーを指定して files_move を使ってください。何も削除されず、元の場所に戻せば取り消せます。"
        ),
    })
}

pub fn move_files(args: &Value) -> Result<Value, String> {
    let list = args["movimentos"].as_array().filter(|l| !l.is_empty()).ok_or_else(|| {
        tr!(
            "Missing argument \"movimentos\": the list of { arquivo, pasta }.",
            "Falta o argumento \"movimentos\": a lista de { arquivo, pasta }.",
            "Falta el argumento \"movimentos\": la lista de { arquivo, pasta }.",
            "Argument \"movimentos\" manquant : la liste des { arquivo, pasta }.",
            "缺少参数 \"movimentos\"：{ arquivo, pasta } 的列表。",
            "引数 \"movimentos\" がありません。{ arquivo, pasta } の一覧です。"
        )
        .to_owned()
    })?;
    if list.len() > 1000 {
        return Err(tr!(
            "That's too many files at once: send at most 1000 per call.",
            "São muitos arquivos de uma vez: mande no máximo 1000 por chamada.",
            "Son demasiados archivos a la vez: envía como máximo 1000 por llamada.",
            "Cela fait trop de fichiers à la fois : envoie-en au maximum 1000 par appel.",
            "一次的文件太多了：每次调用最多发送 1000 个。",
            "一度に指定するファイルが多すぎます。1 回の呼び出しで 1000 個までにしてください。"
        )
        .into());
    }
    Ok(move_all(list, paths::real_home()))
}

fn move_all(list: &[Value], home: &Path) -> Value {
    let mut moved = vec![];
    let mut already = 0u64;
    let mut failed = vec![];
    let mut targets: HashMap<&str, Result<PathBuf, String>> = HashMap::new();
    for item in list {
        let raw = item["arquivo"].as_str().unwrap_or_default();
        let folder = item["pasta"].as_str().unwrap_or_default();
        let result = paths::check_in(raw, Access::HomeFile, home).and_then(|src| {
            let dest = targets.entry(folder).or_insert_with(|| paths::check_in(folder, Access::MoveDest, home)).clone()?;
            if src.parent().is_some_and(|p| p == dest) {
                return Ok(None);
            }
            let name = src.file_name().ok_or_else(|| {
                tr!("no file name", "sem nome de arquivo", "sin nombre de archivo", "pas de nom de fichier", "没有文件名", "ファイル名がありません").to_owned()
            })?;
            let mut target = dest.join(name);
            if std::fs::symlink_metadata(&target).is_ok() {
                target = files::free_name(&target).ok_or_else(|| {
                    tr!("no free name", "sem nome livre", "sin nombre libre", "pas de nom libre", "没有可用的名称", "使える名前がありません").to_owned()
                })?;
            }
            std::fs::rename(&src, &target).map_err(|e| {
                if e.raw_os_error() == Some(32) {
                    tr!(
                        "the file is open in another program",
                        "o arquivo está aberto em outro programa",
                        "el archivo está abierto en otro programa",
                        "le fichier est ouvert dans un autre programme",
                        "文件在其他程序中打开",
                        "ファイルがほかのプログラムで開かれています"
                    )
                    .to_owned()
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
            "No se borró ni sobrescribió nada (un nombre repetido recibió \" (2)\"). Para deshacer, llama a files_move llevando cada \"para\" de vuelta a la carpeta de su \"de\".",
            "Rien n'a été supprimé ni écrasé (un nom en double a reçu \" (2)\"). Pour annuler, appelle files_move en ramenant chaque \"para\" dans le dossier de son \"de\".",
            "没有删除或覆盖任何东西（重复的名称加上了 \" (2)\"）。要撤销，请调用 files_move，把每个 \"para\" 移回其 \"de\" 所在的文件夹。",
            "何も削除・上書きしていません（重複した名前には \" (2)\" を付けました）。取り消すには、files_move を呼んで各 \"para\" を \"de\" のフォルダーに戻してください。"
        ),
    })
}

fn outside_item(id: &str, item: &str, detail: String, found: bool) -> Value {
    json!({ "id": id, "item": item, "detalhe": detail, "encontrado": found })
}

fn env_dir(var: &str, rest: &str) -> Option<PathBuf> {
    std::env::var_os(var).map(|v| PathBuf::from(v).join(rest))
}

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
            tr!(
                "Saved passwords and bookmarks in the browser",
                "Senhas e favoritos salvos no navegador",
                "Contraseñas y marcadores guardados en el navegador",
                "Mots de passe et favoris enregistrés dans le navigateur",
                "浏览器中保存的密码和书签",
                "ブラウザーに保存したパスワードとお気に入り"
            ),
            if browsers.is_empty() {
                tr!(
                    "Sign in to the browser on the new system, or export the passwords.",
                    "Entre com a conta no navegador no sistema novo, ou exporte as senhas.",
                    "Inicia sesión en el navegador en el sistema nuevo, o exporta las contraseñas.",
                    "Connectez-vous au navigateur sur le nouveau système, ou exportez les mots de passe.",
                    "在新系统上登录浏览器账号，或者导出密码。",
                    "新しいシステムでブラウザーにサインインするか、パスワードをエクスポートしてください。"
                )
                .to_owned()
            } else {
                tr!(
                    format!("{browsers_text}: sign in with the account on the new system, or export the passwords."),
                    format!("{browsers_text}: entre com a conta no sistema novo, ou exporte as senhas."),
                    format!("{browsers_text}: inicia sesión con la cuenta en el sistema nuevo, o exporta las contraseñas."),
                    format!("{browsers_text} : connectez-vous avec le compte sur le nouveau système, ou exportez les mots de passe."),
                    format!("{browsers_text}：在新系统上登录账号，或者导出密码。"),
                    format!("{browsers_text}：新しいシステムでアカウントにサインインするか、パスワードをエクスポートしてください。")
                )
            },
            !browsers.is_empty(),
        ),
        outside_item(
            "whatsapp",
            tr!("WhatsApp chats", "Conversas do WhatsApp", "Chats de WhatsApp", "Discussions WhatsApp", "WhatsApp 聊天记录", "WhatsApp のトーク"),
            tr!(
                "The chat backup lives on the phone (Settings > Chats > Backup).",
                "O backup das conversas fica no celular (Configurações > Conversas > Backup).",
                "La copia de los chats está en el teléfono (Ajustes > Chats > Copia de seguridad).",
                "La sauvegarde des discussions se trouve sur le téléphone (Paramètres > Discussions > Sauvegarde).",
                "聊天备份保存在手机上（设置 > 聊天 > 聊天备份）。",
                "トークのバックアップはスマートフォンにあります（設定 > チャット > チャットのバックアップ）。"
            )
            .to_owned(),
            whatsapp,
        ),
        outside_item(
            "jogos",
            tr!("Saved games", "Jogos salvos", "Partidas guardadas", "Parties enregistrées", "游戏存档", "ゲームのセーブデータ"),
            tr!(
                "The Saved Games folder isn't inside Documents.",
                "A pasta Jogos Salvos (Saved Games) não fica dentro de Documentos.",
                "La carpeta Partidas guardadas (Saved Games) no está dentro de Documentos.",
                "Le dossier Parties enregistrées (Saved Games) n'est pas dans Documents.",
                "“保存的游戏”（Saved Games）文件夹不在“文档”里。",
                "「保存したゲーム」（Saved Games）フォルダーは「ドキュメント」の中にはありません。"
            )
            .to_owned(),
            has_saves,
        ),
        outside_item(
            "chaves",
            tr!(
                "Windows and program keys",
                "Chave do Windows e dos programas",
                "Clave de Windows y de los programas",
                "Clés de Windows et des programmes",
                "Windows 和程序的密钥",
                "Windows とプログラムのプロダクト キー"
            ),
            tr!(
                "Windows is usually tied to your Microsoft account; write down the keys of paid programs.",
                "O Windows costuma ficar preso à conta Microsoft; anote as chaves dos programas pagos.",
                "Windows suele quedar ligado a tu cuenta Microsoft; anota las claves de los programas de pago.",
                "Windows est généralement lié à votre compte Microsoft ; notez les clés des programmes payants.",
                "Windows 通常绑定在你的 Microsoft 账户上；请记下付费程序的密钥。",
                "Windows はたいてい Microsoft アカウントに結び付いています。有料プログラムのキーは控えておいてください。"
            )
            .to_owned(),
            true,
        ),
        outside_item(
            "outros_discos",
            tr!("Other disks", "Outros discos", "Otros discos", "Autres disques", "其他磁盘", "ほかのディスク"),
            if others.is_empty() {
                tr!(
                    "No other disk in this computer.",
                    "Nenhum outro disco neste computador.",
                    "Ningún otro disco en esta computadora.",
                    "Aucun autre disque dans cet ordinateur.",
                    "这台电脑没有其他磁盘。",
                    "このコンピューターにはほかのディスクがありません。"
                )
                .to_owned()
            } else {
                tr!(
                    format!("{others_text}: formatting the Windows disk doesn't erase them."),
                    format!("{others_text}: formatar o disco do Windows não apaga."),
                    format!("{others_text}: formatear el disco de Windows no los borra."),
                    format!("{others_text} : formater le disque de Windows ne les efface pas."),
                    format!("{others_text}：格式化 Windows 所在的磁盘不会清除它们。"),
                    format!("{others_text}：Windows のディスクをフォーマットしても消えません。")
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
            "Solo lectura: no se copió nada. Las carpetas aparecen en pantalla como un bloque para marcar; la copia se hace con files_copy (las carpetas de \"caminho\", al destino). Las que están no_onedrive ya están en la nube. Descargas viene sin marcar: suele ser de instaladores.",
            "Lecture seule : rien n'a été copié. Les dossiers apparaissent à l'écran sous forme de bloc à cocher ; la copie se fait avec files_copy (les dossiers de \"caminho\", vers la destination). Les dossiers marqués no_onedrive sont déjà dans le cloud. Téléchargements arrive décoché : ce sont en général des programmes d'installation.",
            "只读：没有复制任何东西。这些文件夹会以可勾选的区块显示在屏幕上；复制用 files_copy 完成（把 \"caminho\" 中的文件夹复制到目标位置）。标记为 no_onedrive 的已经在云端。“下载”默认不勾选：里面通常是安装程序。",
            "読み取り専用です。何もコピーしていません。フォルダーはチェックできるブロックとして画面に表示されます。コピーは files_copy で行います（\"caminho\" のフォルダーをコピー先へ）。no_onedrive の付いたフォルダーはすでにクラウドにあります。「ダウンロード」は最初からチェックが外れています。たいていインストーラーだからです。"
        ),
    }))
}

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
            "Falta el argumento \"passos\": al menos un paso.",
            "Argument \"passos\" manquant : au moins une étape.",
            "缺少参数 \"passos\"：至少需要一个步骤。",
            "引数 \"passos\" がありません。少なくとも 1 つの手順が必要です。"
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
            "Los pasos ya están en pantalla como una lista que la persona marca mientras los hace. No repitas la lista en el texto: una frase como mucho.",
            "Les étapes sont à l'écran sous forme de liste que la personne coche au fur et à mesure. Ne répète pas la liste dans le texte : une phrase au maximum.",
            "步骤已经以清单形式显示在屏幕上，对方可以边做边勾选。不要在文字中重复这份清单：最多一句话。",
            "手順は、本人が進めながらチェックできる一覧として画面に表示されています。テキストで一覧を繰り返さないでください。書くとしても 1 文までです。"
        ),
    }))
}

/// Programas, scripts e atalhos nunca: abrir um deles é rodar código.
const OPENABLE: [&str; 37] = [
    "pdf", "doc", "docx", "odt", "rtf", "txt", "md", "csv", "xls", "xlsx", "ods", "ppt", "pptx", "odp", "epub", "jpg", "jpeg", "png", "gif", "bmp", "webp",
    "heic", "tif", "tiff", "mp3", "wav", "m4a", "flac", "ogg", "aac", "mp4", "mkv", "avi", "mov", "wmv", "webm", "zip",
];

pub fn can_open(path: &Path) -> bool {
    path.extension().and_then(|e| e.to_str()).is_some_and(|e| OPENABLE.contains(&e.to_ascii_lowercase().as_str()))
}

pub fn show_file(raw: &str, open: bool) -> Result<(), String> {
    let real = check(raw, Access::HomeFile)?;
    if open && !can_open(&real) {
        return Err(tr!(
            "OpenDoo only opens documents, pictures, music and videos. Use \"Show in folder\" for this one.",
            "O OpenDoo só abre documentos, fotos, músicas e vídeos. Use \"Mostrar na pasta\" para este.",
            "OpenDoo solo abre documentos, fotos, música y videos. Usa \"Mostrar en la carpeta\" para este.",
            "OpenDoo ouvre seulement les documents, photos, musiques et vidéos. Utilisez \"Afficher dans le dossier\" pour celui-ci.",
            "OpenDoo 只能打开文档、照片、音乐和视频。这个文件请用“在文件夹中显示”。",
            "OpenDoo で開けるのは文書、写真、音楽、動画だけです。このファイルには「フォルダーに表示」を使ってください。"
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
