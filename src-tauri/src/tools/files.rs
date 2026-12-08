use std::{
    collections::{HashMap, HashSet},
    io::{Read, Write},
    path::{Path, PathBuf},
    time::{Duration, Instant, SystemTime},
};

use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use super::{
    CopyArgs, FilesArgs, Folder, arg_list, is_cloud_only, is_link, is_within, known, mb, parse_args,
    paths::{Access, check},
    required, tidy, user_path, walk_tree,
};

const DUPLICATES_BUDGET: Duration = Duration::from_secs(60);
const SHOWN_GROUPS: usize = 40;
/// Abaixo dos 5 minutos que o OpenDoo espera por uma ferramenta.
const COPY_BUDGET: Duration = Duration::from_secs(240);

fn sha256(path: &Path, deadline: Instant) -> Option<[u8; 32]> {
    let mut reader = std::fs::File::open(path).ok()?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    loop {
        if Instant::now() > deadline {
            return None;
        }
        let n = reader.read(&mut buf).ok()?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Some(hasher.finalize().into())
}

/// 64 KB do começo, do meio e do fim: arquivos grandes costumam ter o mesmo cabeçalho.
fn fingerprint(path: &Path) -> Option<[u8; 32]> {
    use std::io::{Seek, SeekFrom};
    let mut file = std::fs::File::open(path).ok()?;
    let len = file.metadata().ok()?.len();
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 64 * 1024];
    for at in [0, len / 2, len.saturating_sub(buf.len() as u64)] {
        file.seek(SeekFrom::Start(at)).ok()?;
        let n = file.read(&mut buf).ok()?;
        hasher.update(&buf[..n]);
    }
    Some(hasher.finalize().into())
}

type SameHash = ([u8; 32], Vec<PathBuf>);

fn same_content(paths: &[PathBuf], deadline: Instant) -> (Vec<SameHash>, bool) {
    let mut by_head: HashMap<[u8; 32], Vec<PathBuf>> = HashMap::new();
    for p in paths {
        if Instant::now() > deadline {
            return (vec![], false);
        }
        if let Some(h) = fingerprint(p) {
            by_head.entry(h).or_default().push(p.clone());
        }
    }
    let mut groups = vec![];
    for candidates in by_head.into_values().filter(|g| g.len() > 1) {
        let mut by_full: HashMap<[u8; 32], Vec<PathBuf>> = HashMap::new();
        for p in candidates {
            match sha256(&p, deadline) {
                Some(h) => by_full.entry(h).or_default().push(p),
                None if Instant::now() > deadline => return (groups, false),
                None => {}
            }
        }
        groups.extend(by_full.into_iter().filter(|(_, g)| g.len() > 1));
    }
    (groups, true)
}

/// Cópias lá dentro são normais, e apagá-las não é decisão da pessoa.
fn is_generated(dir: &Path) -> bool {
    let name = dir.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
    name.starts_with('.')
        || name.starts_with('$')
        || matches!(name.as_str(), "node_modules" | "__pycache__" | "site-packages" | "venv" | "appdata")
        || dir.join("CACHEDIR.TAG").is_file()
        || dir.join("pyvenv.cfg").is_file()
}

pub fn duplicates(args: &Value) -> Result<Value, String> {
    let started = Instant::now();
    let deadline = started + DUPLICATES_BUDGET;
    let min_mb = args["min_mb"].as_f64().filter(|n| n.is_finite() && *n >= 0.0).unwrap_or(1.0);
    let min_bytes = ((min_mb * 1024.0 * 1024.0) as u64).max(1);

    let asked = arg_list(args, "pastas");
    let mut roots = vec![];
    let mut skipped = vec![];
    if asked.is_empty() {
        roots.extend(
            [Folder::Downloads, Folder::Desktop, Folder::Documents, Folder::Pictures, Folder::Videos, Folder::Music]
                .into_iter()
                .map(known)
                .filter(|p| p.is_dir()),
        );
    } else {
        for raw in &asked {
            match check(raw, Access::Read) {
                Ok(p) if p.is_dir() => roots.push(p),
                Ok(p) => skipped.push(json!({ "pasta": tidy(&p), "motivo": tr!("not a folder", "não é uma pasta", "no es una carpeta") })),
                Err(e) => skipped.push(json!({ "pasta": raw, "motivo": e })),
            }
        }
    }
    if roots.is_empty() {
        return Err(tr!(
            "None of the requested folders can be checked.",
            "Nenhuma das pastas pedidas pode ser analisada.",
            "Ninguna de las carpetas pedidas se puede analizar."
        )
        .into());
    }

    let mut seen = HashSet::new();
    let mut by_size: HashMap<u64, Vec<PathBuf>> = HashMap::new();
    // Só na nuvem não é aberto (baixaria o arquivo inteiro): entra pelo nome e tamanho.
    let mut by_name: HashMap<(u64, String), Vec<(PathBuf, bool)>> = HashMap::new();
    let mut files = 0u64;
    let mut cloud_files = 0u64;
    let end = walk_tree(&roots, Some(started + DUPLICATES_BUDGET / 2), |e| {
        if e.meta.is_dir() {
            return !is_generated(&e.path);
        }
        let size = e.meta.len();
        if size < min_bytes || !seen.insert(e.path.to_string_lossy().to_lowercase()) {
            return true;
        }
        let cloud = is_cloud_only(&e.meta);
        let name = e.path.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
        by_name.entry((size, name)).or_default().push((e.path.clone(), cloud));
        if cloud {
            cloud_files += 1;
        } else {
            files += 1;
            by_size.entry(size).or_default().push(e.path.clone());
        }
        true
    });
    let mut complete = !end.partial;

    let listed = complete;
    let listing_secs = started.elapsed().as_secs();
    let mut sizes: Vec<(u64, Vec<PathBuf>)> = by_size.into_iter().filter(|(_, g)| g.len() > 1).collect();
    sizes.sort_by_key(|(size, _)| std::cmp::Reverse(*size));
    let mut groups = vec![];
    for (size, paths) in sizes {
        if Instant::now() > deadline {
            complete = false;
            break;
        }
        let (found, finished) = same_content(&paths, deadline);
        groups.extend(found.into_iter().map(|(hash, g)| (size, hash, g)));
        if !finished {
            complete = false;
        }
    }
    groups.sort_by_key(|(size, _, g)| std::cmp::Reverse(size * (g.len() as u64 - 1)));

    let wasted: u64 = groups.iter().map(|(size, _, g)| size * (g.len() as u64 - 1)).sum();
    let inconclusive = !complete && groups.is_empty();
    let passing = [known(Folder::Downloads), known(Folder::Desktop)];
    let shown: Vec<Value> = groups
        .iter()
        .take(SHOWN_GROUPS)
        .map(|(size, hash, paths)| {
            let mut dated: Vec<(Option<SystemTime>, &PathBuf)> = paths.iter().map(|p| (std::fs::metadata(p).and_then(|m| m.modified()).ok(), p)).collect();
            dated.sort();
            let paths: Vec<&PathBuf> = dated.into_iter().map(|(_, p)| p).collect();
            let keep = keeper(&paths, &passing);
            json!({
                "tamanho_mb": mb(*size),
                "copias": paths.len(),
                "desperdicio_mb": mb(size * (paths.len() as u64 - 1)),
                "arquivos": paths.iter().map(|p| tidy(p)).collect::<Vec<_>>(),
                "manter": tidy(paths[keep]),
                "sobras": paths.iter().enumerate().filter(|(i, _)| *i != keep).map(|(_, p)| tidy(p)).collect::<Vec<_>>(),
                "sha256": hash.iter().take(8).map(|b| format!("{b:02x}")).collect::<String>(),
            })
        })
        .collect();
    let mut unverified: Vec<(u64, Vec<PathBuf>)> = by_name
        .into_iter()
        .filter(|(_, g)| g.len() > 1 && g.iter().any(|(_, cloud)| *cloud))
        .map(|((size, _), g)| (size, g.into_iter().map(|(p, _)| p).collect()))
        .collect();
    unverified.sort_by_key(|(size, g)| std::cmp::Reverse(size * (g.len() as u64 - 1)));
    let unverified: Vec<Value> = unverified
        .iter()
        .take(SHOWN_GROUPS)
        .map(|(size, paths)| json!({ "tamanho_mb": mb(*size), "copias": paths.len(), "arquivos": paths.iter().map(|p| tidy(p)).collect::<Vec<_>>() }))
        .collect();
    Ok(json!({
        "pastas": roots.iter().map(|p| tidy(p)).collect::<Vec<_>>(),
        "pastas_ignoradas": skipped,
        "fora_da_analise": tr!(
            "hidden folders, AppData, node_modules and program caches",
            "pastas ocultas, AppData, node_modules e caches de programas",
            "carpetas ocultas, AppData, node_modules y cachés de programas"
        ),
        "itens_privados_pulados": end.private_skipped,
        "tamanho_minimo_mb": min_mb,
        "arquivos_analisados": files,
        "arquivos_so_na_nuvem": cloud_files,
        "provaveis_copias_nao_conferidas": unverified,
        "sobre_as_nao_conferidas": tr!(
            "They involve files that are only in the cloud (OneDrive): opening them to compare the contents would download the whole file, so they were compared only by name and size. They are not guaranteed copies.",
            "Envolvem arquivos que estão só na nuvem (OneDrive): abrir para comparar o conteúdo baixaria o arquivo inteiro, então foram comparados só pelo nome e pelo tamanho. Não são cópias garantidas.",
            "Incluyen archivos que están solo en la nube (OneDrive): abrirlos para comparar el contenido descargaría el archivo entero, así que se compararon solo por nombre y tamaño. No son copias seguras."
        ),
        "listagem_completa": listed,
        "segundos_listando": listing_secs,
        "grupos_de_copias": if inconclusive { Value::Null } else { json!(groups.len()) },
        "espaco_desperdicado_mb": if inconclusive { Value::Null } else { json!(mb(wasted)) },
        "grupos": shown,
        "grupos_mostrados": shown.len(),
        "parcial": !complete,
        "segundos": started.elapsed().as_secs(),
        "observacao": duplicates_note(complete, inconclusive),
    }))
}

fn duplicates_note(complete: bool, inconclusive: bool) -> &'static str {
    if complete {
        tr!(
            "Identical copies, checked byte by byte (SHA-256). Read-only: nothing was deleted.",
            "Cópias idênticas, conferidas byte a byte (SHA-256). Somente leitura: nada foi apagado.",
            "Copias idénticas, comprobadas byte a byte (SHA-256). Solo lectura: no se borró nada."
        )
    } else if inconclusive {
        tr!(
            "The check went past 60 seconds and stopped before comparing everything. No copy turned up in what was compared, but that does not mean there are none: say so, and offer to check one folder at a time (pastas). Read-only: nothing was deleted.",
            "A análise passou de 60 segundos e parou antes de comparar tudo. Nenhuma cópia apareceu no que foi comparado, mas isso não quer dizer que não haja: diga isso e ofereça analisar uma pasta por vez (pastas). Somente leitura: nada foi apagado.",
            "El análisis superó los 60 segundos y se detuvo antes de comparar todo. No apareció ninguna copia en lo comparado, pero eso no quiere decir que no las haya: dilo y ofrece analizar una carpeta a la vez (pastas). Solo lectura: no se borró nada."
        )
    } else {
        tr!(
            "The check went past 60 seconds and stopped partway: the groups shown are real, but there may be more copies. Read-only: nothing was deleted.",
            "A análise passou de 60 segundos e parou no meio: os grupos mostrados são reais, mas pode haver mais cópias. Somente leitura: nada foi apagado.",
            "El análisis superó los 60 segundos y se detuvo a medias: los grupos mostrados son reales, pero puede haber más copias. Solo lectura: no se borró nada."
        )
    }
}

fn keeper(paths: &[&PathBuf], passing: &[PathBuf]) -> usize {
    paths.iter().position(|p| !passing.iter().any(|dir| is_within(p, dir))).unwrap_or(0)
}

#[cfg(windows)]
fn shell_delete(paths: &[&Path]) -> (i32, bool) {
    use std::os::windows::ffi::OsStrExt;

    use windows::{
        Win32::UI::Shell::{FO_DELETE, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_NOERRORUI, FOF_SILENT, FOF_WANTNUKEWARNING, SHFILEOPSTRUCTW, SHFileOperationW},
        core::PCWSTR,
    };

    // Cada caminho termina com um zero e a lista inteira com mais um.
    let mut from: Vec<u16> = vec![];
    for path in paths {
        from.extend(path.as_os_str().encode_wide());
        from.push(0);
    }
    from.push(0);
    // FOF_WANTNUKEWARNING: se não couber na Lixeira, o Windows pergunta antes de apagar de vez.
    let flags = FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI | FOF_WANTNUKEWARNING;
    let mut op = SHFILEOPSTRUCTW { wFunc: FO_DELETE, pFrom: PCWSTR(from.as_ptr()), fFlags: flags.0 as u16, ..Default::default() };
    let code = unsafe { SHFileOperationW(&mut op) };
    (code, op.fAnyOperationsAborted.as_bool())
}

/// Um cancelamento (a pessoa não deixou apagar de vez) não tenta de novo: perguntaria outra vez.
#[cfg(windows)]
fn recycle_all(paths: &[&Path]) -> Vec<Result<(), String>> {
    if paths.is_empty() {
        return vec![];
    }
    let (code, aborted) = shell_delete(paths);
    paths
        .iter()
        .map(|path| match () {
            _ if !path.exists() => Ok(()),
            _ if code != 0 && !aborted && paths.len() > 1 => recycle(path),
            _ => outcome(path, code, aborted),
        })
        .collect()
}

#[cfg(windows)]
fn recycle(path: &Path) -> Result<(), String> {
    let (code, aborted) = shell_delete(&[path]);
    outcome(path, code, aborted)
}

#[cfg(windows)]
fn outcome(path: &Path, code: i32, aborted: bool) -> Result<(), String> {
    if aborted {
        return Err(tr!(
            "canceled (the file didn't fit in the Recycle Bin and wasn't deleted)",
            "cancelado (o arquivo não cabia na Lixeira e não foi apagado)",
            "cancelado (el archivo no cabía en la Papelera de reciclaje y no se borró)"
        )
        .into());
    }
    if code != 0 {
        return Err(match code {
            0x20 | 0x05 => tr!(
                "the file is open in another program or there's no permission",
                "o arquivo está aberto em outro programa ou sem permissão",
                "el archivo está abierto en otro programa o no hay permiso"
            )
            .into(),
            other => tr!(
                format!("Windows refused (code {other:#x})"),
                format!("o Windows recusou (código {other:#x})"),
                format!("Windows lo rechazó (código {other:#x})")
            ),
        });
    }
    if path.exists() {
        return Err(tr!("Windows didn't move the file", "o Windows não moveu o arquivo", "Windows no movió el archivo").into());
    }
    Ok(())
}

#[cfg(not(windows))]
fn recycle(_: &Path) -> Result<(), String> {
    Err(tr!("Only available on Windows in this version.", "Disponível só no Windows nesta versão.", "Disponible solo en Windows en esta versión.").into())
}

#[cfg(not(windows))]
fn recycle_all(paths: &[&Path]) -> Vec<Result<(), String>> {
    paths.iter().map(|path| recycle(path)).collect()
}

fn measure(path: &Path) -> (u64, bool) {
    let meta = std::fs::symlink_metadata(path).ok();
    let only_cloud = meta.as_ref().is_some_and(is_cloud_only);
    (if only_cloud { 0 } else { meta.map(|m| m.len()).unwrap_or(0) }, only_cloud)
}

enum Recycling {
    Ready(PathBuf, u64, bool),
    Refused(String),
    Repeated,
}

pub fn to_recycle_bin(args: &Value) -> Result<Value, String> {
    let files = parse_args::<FilesArgs>(args)?.arquivos;
    if files.is_empty() {
        return Err(tr!(
            "Missing argument \"arquivos\": the list of files to send to the Recycle Bin.",
            "Falta o argumento \"arquivos\": a lista de arquivos a mandar para a Lixeira.",
            "Falta el argumento \"arquivos\": la lista de archivos para enviar a la Papelera de reciclaje."
        )
        .into());
    }
    if files.len() > 500 {
        return Err(tr!(
            "That's too many files at once: send at most 500 per call.",
            "São muitos arquivos de uma vez: mande no máximo 500 por chamada.",
            "Son demasiados archivos a la vez: envía como máximo 500 por llamada."
        )
        .into());
    }
    let mut moved = vec![];
    let mut cloud = vec![];
    let mut failed = vec![];
    let mut bytes = 0u64;
    let mut seen = HashSet::new();
    let items: Vec<Recycling> = files
        .iter()
        .map(|raw| match check(raw, Access::HomeFile) {
            Ok(path) if !seen.insert(path.clone()) => Recycling::Repeated,
            Ok(path) => {
                let (size, only_cloud) = measure(&path);
                Recycling::Ready(path, size, only_cloud)
            }
            Err(reason) => Recycling::Refused(reason),
        })
        .collect();
    let ready: Vec<&Path> = items.iter().filter_map(|item| if let Recycling::Ready(path, ..) = item { Some(path.as_path()) } else { None }).collect();
    let mut outcomes = recycle_all(&ready).into_iter();
    for (raw, item) in files.iter().zip(items) {
        let result = match item {
            Recycling::Ready(path, size, only_cloud) => outcomes
                .next()
                .unwrap_or_else(|| Err(tr!("Windows didn't move the file", "o Windows não moveu o arquivo", "Windows no movió el archivo").into()))
                .map(|_| (path, size, only_cloud)),
            Recycling::Refused(reason) => Err(reason),
            Recycling::Repeated => check(raw, Access::HomeFile).and_then(|path| {
                let (size, only_cloud) = measure(&path);
                recycle(&path).map(|_| (path, size, only_cloud))
            }),
        };
        match result {
            Ok((path, size, only_cloud)) => {
                bytes += size;
                if only_cloud {
                    cloud.push(tidy(&path));
                }
                moved.push(tidy(&path));
            }
            Err(reason) => failed.push(json!({ "arquivo": tidy(&user_path(raw)), "motivo": reason })),
        }
    }
    let mut out = json!({
        "movidos": moved,
        "quantidade_movida": moved.len(),
        "liberado_mb": mb(bytes),
        "falhas": failed,
        "observacao": tr!(
            "The files went to the Recycle Bin, not deleted for good: you can restore them from there. The space only comes back when the Recycle Bin is emptied.",
            "Os arquivos foram para a Lixeira, não apagados de vez: dá para restaurar por lá. O espaço só volta quando a Lixeira for esvaziada.",
            "Los archivos fueron a la Papelera de reciclaje, no se borraron para siempre: puedes restaurarlos desde ahí. El espacio solo se recupera cuando se vacía la Papelera de reciclaje."
        ),
    });
    if !cloud.is_empty() {
        out["estavam_so_na_nuvem"] = json!(cloud);
        out["sobre_a_nuvem"] = json!(tr!(
            "These files were only in OneDrive, with no copy on this computer: they go to the OneDrive Recycle Bin (at onedrive.com), where you can restore them for a while, and they don't free up disk space.",
            "Estes arquivos estavam só no OneDrive, sem cópia neste computador: vão para a Lixeira do OneDrive (em onedrive.com), onde dá para restaurar por um tempo, e não liberam espaço no disco.",
            "Estos archivos estaban solo en OneDrive, sin copia en esta computadora: van a la Papelera de reciclaje de OneDrive (en onedrive.com), donde se pueden restaurar por un tiempo, y no liberan espacio en el disco."
        ));
    }
    Ok(out)
}

#[derive(Default)]
struct CopyStats {
    files: u64,
    bytes: u64,
    folders: u64,
    skipped: u64,
    private_skipped: u64,
    links_skipped: u64,
    timed_out: bool,
    renamed: Vec<String>,
    failed: Vec<Value>,
}

impl CopyStats {
    fn fail(&mut self, path: &Path, reason: impl Into<String>) {
        if self.failed.len() < 50 {
            self.failed.push(json!({ "arquivo": tidy(path), "motivo": reason.into() }));
        }
    }
}

fn other_names(target: &Path) -> impl Iterator<Item = PathBuf> + '_ {
    let stem = target.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let ext = target.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    let dir = target.parent().map(Path::to_path_buf).unwrap_or_default();
    (2..10_000).map(move |n| dir.join(format!("{stem} ({n}){ext}")))
}

pub(super) fn free_name(target: &Path) -> Option<PathBuf> {
    other_names(target).find(|p| std::fs::symlink_metadata(p).is_err())
}

fn place_file(meta: &std::fs::Metadata, target: PathBuf) -> Option<PathBuf> {
    let taken = |p: &Path| std::fs::symlink_metadata(p).ok();
    let Some(existing) = taken(&target) else { return Some(target) };
    if existing.is_file() && same_file(meta, &existing) {
        return None;
    }
    for candidate in other_names(&target) {
        match taken(&candidate) {
            Some(m) if m.is_file() && same_file(meta, &m) => return None,
            Some(_) => continue,
            None => return Some(candidate),
        }
    }
    None
}

/// Dois segundos de folga: FAT/exFAT guardam a hora de 2 em 2 segundos.
fn same_file(a: &std::fs::Metadata, b: &std::fs::Metadata) -> bool {
    let close = match (a.modified(), b.modified()) {
        (Ok(x), Ok(y)) => x.duration_since(y).or_else(|_| y.duration_since(x)).is_ok_and(|d| d <= Duration::from_secs(2)),
        _ => false,
    };
    a.len() == b.len() && close
}

/// Um arquivo ou link com esse nome faz a pasta ganhar outro nome, para nunca gravar através dele.
fn make_dir(src: &Path, target: PathBuf, stats: &mut CopyStats) -> Option<PathBuf> {
    let mut target = target;
    if std::fs::symlink_metadata(&target).is_ok_and(|m| !m.is_dir()) {
        let Some(free) = free_name(&target) else {
            stats.fail(
                src,
                tr!("couldn't find a free name at the destination", "não achei um nome livre no destino", "no encontré un nombre libre en el destino"),
            );
            return None;
        };
        if stats.renamed.len() < 30 {
            stats.renamed.push(tidy(&free));
        }
        target = free;
    }
    if let Err(e) = std::fs::create_dir_all(&target) {
        stats.fail(
            src,
            tr!(
                format!("couldn't create the folder at the destination: {e}"),
                format!("não consegui criar a pasta no destino: {e}"),
                format!("no pude crear la carpeta en el destino: {e}")
            ),
        );
        return None;
    }
    stats.folders += 1;
    Some(target)
}

enum CopyError {
    Late,
    Io(String),
}

/// Com `create_new`, nunca sobrescreve; e nunca deixa meio arquivo para trás.
fn copy_bytes(src: &Path, meta: &std::fs::Metadata, target: &Path, deadline: Instant) -> Result<u64, CopyError> {
    let io = |e: std::io::Error| CopyError::Io(e.to_string());
    let mut from = std::fs::File::open(src).map_err(io)?;
    let mut to = std::fs::OpenOptions::new().write(true).create_new(true).open(target).map_err(io)?;
    let mut copy = || {
        let mut buf = vec![0u8; 1 << 20];
        let mut total = 0u64;
        loop {
            if Instant::now() > deadline {
                return Err(CopyError::Late);
            }
            let n = from.read(&mut buf).map_err(io)?;
            if n == 0 {
                break;
            }
            to.write_all(&buf[..n]).map_err(io)?;
            total += n as u64;
        }
        if let Ok(modified) = meta.modified() {
            let _ = to.set_modified(modified);
        }
        Ok(total)
    };
    let result = copy();
    if result.is_err() {
        drop(to);
        let _ = std::fs::remove_file(target);
    }
    result
}

fn copy_file(src: &Path, meta: &std::fs::Metadata, dest_dir: &Path, stats: &mut CopyStats, deadline: Instant) {
    if Instant::now() > deadline {
        stats.timed_out = true;
        return;
    }
    let Some(name) = src.file_name() else { return };
    let wanted = dest_dir.join(name);
    let Some(target) = place_file(meta, wanted.clone()) else {
        stats.skipped += 1;
        return;
    };
    if target != wanted && stats.renamed.len() < 30 {
        stats.renamed.push(tidy(&target));
    }
    match copy_bytes(src, meta, &target, deadline) {
        Ok(n) => {
            stats.files += 1;
            stats.bytes += n;
        }
        Err(CopyError::Late) => stats.timed_out = true,
        Err(CopyError::Io(reason)) => stats.fail(src, reason),
    }
}

fn copy_into(src: &Path, dest_dir: &Path, stats: &mut CopyStats, deadline: Instant) {
    let Ok(meta) = std::fs::symlink_metadata(src) else { return stats.fail(src, tr!("not found", "não achei", "no lo encontré")) };
    if is_link(&meta) {
        return stats.fail(
            src,
            tr!(
                "it's a folder shortcut (link); I don't follow links",
                "é um atalho de pasta (link); não sigo links",
                "es un acceso directo a carpeta (enlace); no sigo enlaces"
            ),
        );
    }
    if !meta.is_dir() {
        return copy_file(src, &meta, dest_dir, stats, deadline);
    }
    let Some(name) = src.file_name() else { return };
    let Some(root) = make_dir(src, dest_dir.join(name), stats) else { return };
    let mut targets = HashMap::from([(src.to_path_buf(), root)]);
    let end = walk_tree(&[src.to_path_buf()], Some(deadline), |e| {
        let (Some(dir), Some(name)) = (e.path.parent().and_then(|p| targets.get(p)).cloned(), e.path.file_name()) else { return false };
        if !e.meta.is_dir() {
            copy_file(&e.path, &e.meta, &dir, stats, deadline);
            return true;
        }
        match make_dir(&e.path, dir.join(name), stats) {
            Some(target) => {
                targets.insert(e.path.clone(), target);
                true
            }
            None => false,
        }
    });
    stats.private_skipped += end.private_skipped;
    stats.links_skipped += end.links_skipped;
    stats.timed_out |= end.partial;
}

/// As pastas físicas têm o nome em inglês mesmo no Windows em português.
pub(super) fn is_startup(dest: &Path) -> bool {
    let lower = format!("{}\\", dest.to_string_lossy().replace('/', "\\").to_lowercase());
    lower.contains(r"\start menu\programs\startup\")
}

pub const MAX_COPY: usize = 500;

pub fn copy(args: &Value) -> Result<Value, String> {
    let CopyArgs { arquivos: sources, destino } = parse_args(args)?;
    if sources.is_empty() {
        return Err(tr!(
            "Missing argument \"arquivos\": the files or folders to copy.",
            "Falta o argumento \"arquivos\": os arquivos ou pastas a copiar.",
            "Falta el argumento \"arquivos\": los archivos o carpetas que se van a copiar."
        )
        .into());
    }
    if sources.len() > MAX_COPY {
        return Err(tr!(
            format!("That's too many items at once: send at most {MAX_COPY} per call."),
            format!("São muitos itens de uma vez: mande no máximo {MAX_COPY} por chamada."),
            format!("Son demasiados elementos a la vez: envía como máximo {MAX_COPY} por llamada.")
        ));
    }
    let dest = check(required(&destino, "destino")?, Access::CopyDest)?;
    let mut stats = CopyStats::default();
    let mut sources_ok = vec![];
    for raw in &sources {
        // As mesmas regras da leitura: nada de AppData, pastas ocultas ou do sistema indo parar num pen drive.
        match check(raw, Access::Read) {
            Ok(real) => sources_ok.push(real),
            Err(reason) => stats.failed.push(json!({ "arquivo": tidy(&user_path(raw)), "motivo": reason })),
        }
    }
    Ok(copy_paths(&sources_ok, &dest, stats))
}

fn copy_paths(sources: &[PathBuf], dest: &Path, stats: CopyStats) -> Value {
    copy_paths_until(sources, dest, stats, Instant::now() + COPY_BUDGET)
}

fn copy_paths_until(sources: &[PathBuf], dest: &Path, mut stats: CopyStats, deadline: Instant) -> Value {
    let started = Instant::now();
    for src in sources {
        if src.is_dir() && is_within(dest, src) {
            stats.fail(
                src,
                tr!(
                    "the destination is inside this folder; copying would loop forever",
                    "o destino fica dentro desta pasta; copiar daria uma volta sem fim",
                    "el destino está dentro de esta carpeta; copiar daría vueltas sin fin"
                ),
            );
            continue;
        }
        if stats.timed_out {
            break;
        }
        copy_into(src, dest, &mut stats, deadline);
    }
    let mut note = tr!(
        "Nothing was overwritten: whatever already existed unchanged at the destination was skipped, and anything with the same name but different content got a \" (2)\" added to its name. The originals are still where they were.",
        "Nada foi sobrescrito: o que já existia igual no destino foi pulado, e o que tinha o mesmo nome mas era diferente ganhou um \" (2)\" no nome. Os originais continuam onde estavam.",
        "No se sobrescribió nada: lo que ya existía igual en el destino se omitió, y lo que tenía el mismo nombre pero era distinto recibió un \" (2)\" en el nombre. Los originales siguen donde estaban."
    )
    .to_owned();
    if stats.private_skipped > 0 || stats.links_skipped > 0 {
        note.push_str(tr!(
            " Private folders (AppData, hidden, .ssh and the like) and links were left out on purpose.",
            " Pastas privadas (AppData, ocultas, .ssh e afins) e links ficaram de fora de propósito.",
            " Las carpetas privadas (AppData, ocultas, .ssh y similares) y los enlaces quedaron fuera a propósito."
        ));
    }
    if stats.timed_out {
        let minutes = COPY_BUDGET.as_secs() / 60;
        note = tr!(
            format!(
                "The copy went past {minutes} minutes and stopped partway, so it wouldn't hold up the other tools. What was already copied is at the destination; call files_copy again with the same arguments to continue (whatever is already there is skipped). {note}"
            ),
            format!(
                "A cópia passou de {minutes} minutos e parou no meio, para não travar as outras ferramentas. O que já foi copiado está no destino; chame files_copy de novo com os mesmos argumentos para continuar (o que já está lá é pulado). {note}"
            ),
            format!(
                "La copia superó los {minutes} minutos y se detuvo a medias, para no trabar las otras herramientas. Lo que ya se copió está en el destino; llama a files_copy de nuevo con los mismos argumentos para continuar (lo que ya está ahí se omite). {note}"
            )
        );
    }
    json!({
        "destino": tidy(dest),
        "concluida": !stats.timed_out,
        "arquivos_copiados": stats.files,
        "copiado_mb": mb(stats.bytes),
        "pastas_criadas_ou_usadas": stats.folders,
        "ja_existiam_iguais": stats.skipped,
        "renomeados_para_nao_sobrescrever": stats.renamed,
        "itens_privados_pulados": stats.private_skipped,
        "links_nao_seguidos": stats.links_skipped,
        "falhas": stats.failed,
        "segundos": started.elapsed().as_secs(),
        "observacao": note,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tools::{
        canonical, home,
        paths::{copy_destination, home_file},
    };

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("opendoo-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn finds_identical_files_only() {
        let dir = temp_dir("dups");
        let big = vec![7u8; 200_000];
        let mut other = big.clone();
        other[150_000] = 8;
        std::fs::write(dir.join("a.bin"), &big).unwrap();
        std::fs::create_dir(dir.join("sub")).unwrap();
        std::fs::write(dir.join("sub").join("b.bin"), &big).unwrap();
        std::fs::write(dir.join("c.bin"), &other).unwrap();
        let (groups, done) = same_content(&[dir.join("a.bin"), dir.join("sub").join("b.bin"), dir.join("c.bin")], Instant::now() + Duration::from_secs(30));
        assert!(done);
        assert_eq!(groups.len(), 1);
        assert_eq!(groups[0].1.len(), 2);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn copy_never_overwrites() {
        let dir = temp_dir("copy");
        let (src, dest) = (dir.join("origem"), dir.join("destino"));
        std::fs::create_dir_all(src.join("fotos")).unwrap();
        std::fs::create_dir_all(&dest).unwrap();
        std::fs::write(src.join("fotos").join("a.jpg"), b"aaa").unwrap();
        std::fs::write(src.join("nota.txt"), b"nova").unwrap();
        std::fs::write(dest.join("nota.txt"), b"antiga!").unwrap();
        let sources = [src.join("fotos"), src.join("nota.txt")];
        let out = copy_paths(&sources, &dest, CopyStats::default());
        assert_eq!(out["arquivos_copiados"], 2, "{out}");
        assert_eq!(std::fs::read(dest.join("nota.txt")).unwrap(), b"antiga!");
        assert_eq!(std::fs::read(dest.join("nota (2).txt")).unwrap(), b"nova");
        assert_eq!(std::fs::read(dest.join("fotos").join("a.jpg")).unwrap(), b"aaa");
        let again = copy_paths(&sources, &dest, CopyStats::default());
        assert_eq!(again["arquivos_copiados"], 0, "{again}");
        assert_eq!(again["ja_existiam_iguais"], 2, "{again}");
        assert!(!dest.join("nota (3).txt").exists());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn copy_refuses_system_folders_and_loops() {
        let windir = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        assert!(copy(&json!({ "arquivos": ["~"], "destino": format!(r"{windir}\Temp") })).is_err());
        let dir = temp_dir("loop");
        std::fs::create_dir_all(dir.join("dentro")).unwrap();
        let out = copy_paths(std::slice::from_ref(&dir), &dir.join("dentro"), CopyStats::default());
        assert_eq!(out["falhas"].as_array().unwrap().len(), 1, "{out}");
        assert_eq!(out["arquivos_copiados"], 0, "{out}");
        let home = canonical(&home()).unwrap();
        if is_within(&canonical(&dir).unwrap(), &home) {
            let refused = copy(&json!({ "arquivos": [dir.join("dentro")], "destino": dir.clone() })).unwrap_err();
            assert!(refused.contains("AppData"), "{refused}");
        }
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn copy_destination_guards() {
        assert!(is_startup(Path::new(r"C:\Users\Ana\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup")));
        assert!(is_startup(Path::new(r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs\StartUp\x")));
        assert!(!is_startup(Path::new(r"D:\Backup\Startup")));
        if let Ok(appdata) = std::env::var("APPDATA") {
            let startup = Path::new(&appdata).join(r"Microsoft\Windows\Start Menu\Programs\Startup");
            if startup.is_dir() {
                assert!(copy_destination(&startup.to_string_lossy()).unwrap_err().contains("Startup"));
            }
            assert!(copy_destination(&appdata).is_err());
        }
        assert!(copy_destination(r"\\servidor\pasta").unwrap_err().contains("network"));
        assert!(copy_destination("~/.ssh").is_err());
        assert!(copy_destination("relativo").is_err());
        let windir = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        assert!(copy_destination(&windir).unwrap_err().contains("system"));
        assert!(copy_destination("~").is_ok());
    }

    #[test]
    fn copy_skips_private_folders_inside() {
        let dir = temp_dir("private");
        let (src, dest) = (dir.join("casa"), dir.join("pendrive"));
        for sub in ["Documentos", ".ssh", "AppData"] {
            std::fs::create_dir_all(src.join(sub)).unwrap();
            std::fs::write(src.join(sub).join("a.txt"), sub).unwrap();
        }
        std::fs::create_dir_all(&dest).unwrap();
        let out = copy_paths(std::slice::from_ref(&src), &dest, CopyStats::default());
        assert_eq!(out["arquivos_copiados"], 1, "{out}");
        assert_eq!(out["itens_privados_pulados"], 2, "{out}");
        assert!(dest.join("casa").join("Documentos").join("a.txt").is_file());
        assert!(!dest.join("casa").join(".ssh").exists() && !dest.join("casa").join("AppData").exists());
        let again = copy_paths(std::slice::from_ref(&src), &dest, CopyStats::default());
        assert_eq!(again["ja_existiam_iguais"], 1, "{again}");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn copy_stops_at_the_deadline() {
        let dir = temp_dir("late");
        let (src, dest) = (dir.join("a.bin"), dir.join("destino"));
        std::fs::write(&src, vec![1u8; 10_000]).unwrap();
        std::fs::create_dir_all(&dest).unwrap();
        let out = copy_paths_until(std::slice::from_ref(&src), &dest, CopyStats::default(), Instant::now() - Duration::from_secs(1));
        assert_eq!(out["concluida"], false, "{out}");
        assert_eq!(out["arquivos_copiados"], 0, "{out}");
        assert!(!dest.join("a.bin").exists());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn recycle_bin_guards() {
        let home = canonical(&home()).unwrap();
        assert!(home_file(r"C:\Windows\win.ini", &home).is_err());
        assert!(home_file("~", &home).is_err());
        assert!(home_file("~/AppData/Local/naoexiste.txt", &home).is_err());
        let temp = std::env::temp_dir().join(format!("opendoo-recycle-{}.txt", std::process::id()));
        std::fs::write(&temp, b"x").unwrap();
        if is_within(&canonical(&temp).unwrap(), &home) {
            assert!(home_file(&temp.to_string_lossy(), &home).unwrap_err().contains("AppData"));
        }
        let _ = std::fs::remove_file(temp);
    }

    #[test]
    fn keeps_the_oldest_copy_outside_passing_folders() {
        let passing = [PathBuf::from(r"C:\Users\ana\Downloads"), PathBuf::from(r"C:\Users\ana\Desktop")];
        let (download, desktop, photos) =
            (PathBuf::from(r"C:\Users\ana\Downloads\a.jpg"), PathBuf::from(r"C:\Users\ana\Desktop\a.jpg"), PathBuf::from(r"C:\Users\ana\Pictures\a.jpg"));
        assert_eq!(keeper(&[&download, &desktop, &photos], &passing), 2);
        assert_eq!(keeper(&[&photos, &download], &passing), 0);
        assert_eq!(keeper(&[&desktop, &download], &passing), 0);
    }

    /// Lixeira de verdade: `cargo test --lib recycles_in_one_call -- --ignored`.
    #[test]
    #[cfg(windows)]
    #[ignore]
    fn recycles_in_one_call() {
        let dir = std::env::temp_dir();
        let files: Vec<PathBuf> = (0..2).map(|i| dir.join(format!("opendoo-recycle-{}-{i}.txt", std::process::id()))).collect();
        for f in &files {
            std::fs::write(f, b"x").unwrap();
        }
        let paths: Vec<&Path> = files.iter().map(PathBuf::as_path).collect();
        assert_eq!(recycle_all(&paths), [Ok(()), Ok(())]);
        assert!(files.iter().all(|f| !f.exists()));
    }
}
