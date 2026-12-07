//! As travas de caminho que valem para todas as ferramentas (rede, links, pastas privadas) e o caminhador de pastas
//! que todas usam, para que nenhuma esqueça uma delas.

use std::{
    path::{Component, Path, PathBuf},
    sync::OnceLock,
    time::Instant,
};

use super::{canonical, files::is_startup, home, is_private_config, is_within, network_refused, tidy, user_path};

/// Um caminho de rede (`\\servidor\pasta`, `\\?\UNC\...`) ou de dispositivo (`\\.\...`). Abrir um caminho de rede
/// entrega a identidade do Windows (o hash da senha) a quem controla o servidor, então ele é recusado antes de
/// qualquer abertura.
pub fn is_network(path: &Path) -> bool {
    let lower = path.to_string_lossy().replace('/', "\\").to_lowercase();
    for prefix in [r"\\?\", r"\??\", r"\\.\"] {
        if let Some(rest) = lower.strip_prefix(prefix) {
            let drive = rest.as_bytes().get(1) == Some(&b':');
            return rest.starts_with(r"unc\") || !(drive || rest.starts_with("volume{"));
        }
    }
    lower.starts_with(r"\\")
}

/// O caminho passa por um link (symlink ou junção) que leva à rede. Confere lendo só os próprios links, sem abrir
/// o alvo, ao contrário de `canonicalize`, que abriria.
pub fn reaches_network(path: &Path) -> bool {
    reaches(path, 0)
}

fn reaches(path: &Path, hops: u32) -> bool {
    if is_network(path) {
        return true;
    }
    // Uma corrente comprida de links é mais provável truque que uso de verdade.
    if hops > 16 {
        return true;
    }
    let mut current = PathBuf::new();
    for part in path.components() {
        current.push(part);
        if !matches!(part, Component::Normal(_)) {
            continue;
        }
        let Ok(meta) = std::fs::symlink_metadata(&current) else { return false };
        if is_link(&meta) {
            let Ok(target) = std::fs::read_link(&current) else { return true };
            let target = if target.is_absolute() || is_network(&target) { target } else { current.parent().map(|p| p.join(&target)).unwrap_or(target) };
            if reaches(&target, hops + 1) {
                return true;
            }
        }
    }
    false
}

/// Um atalho (.lnk) ou atalho de internet (.url) que leva a um caminho de rede, pelo alvo, pela pasta de trabalho ou
/// pelo ícone (o Explorer abre o ícone só de mostrar o atalho). Lê só os bytes do próprio atalho.
pub fn shortcut_reaches_network(bytes: &[u8]) -> bool {
    // No .lnk, o LinkInfo marca com o bit 2 quando o alvo está num compartilhamento de rede.
    if lnk_info_flags(bytes).is_some_and(|f| f & 0x2 != 0) {
        return true;
    }
    let utf16 = |skip: usize| {
        let units: Vec<u16> = bytes.get(skip..).unwrap_or_default().as_chunks::<2>().0.iter().map(|&c| u16::from_le_bytes(c)).collect();
        String::from_utf16_lossy(&units)
    };
    [String::from_utf8_lossy(bytes).into_owned(), utf16(0), utf16(1)].iter().any(|text| mentions_network(&text.to_lowercase()))
}

/// O texto tem um `\\servidor` ou um `file://servidor`.
fn mentions_network(lower: &str) -> bool {
    let unc = lower.match_indices(r"\\").any(|(i, _)| lower[i + 2..].chars().next().is_some_and(char::is_alphanumeric));
    let file_host = lower.match_indices("file://").any(|(i, _)| lower[i + 7..].chars().next().is_some_and(|c| c != '/' && !c.is_whitespace()));
    unc || file_host || lower.contains(r"\\?\unc\")
}

/// Os LinkInfoFlags de um .lnk (MS-SHLLINK): 0 se o atalho não tem LinkInfo, `None` se não é um .lnk.
fn lnk_info_flags(b: &[u8]) -> Option<u32> {
    let u32_at = |at: usize| b.get(at..at + 4).map(|s| u32::from_le_bytes([s[0], s[1], s[2], s[3]]));
    if u32_at(0)? != 0x4C {
        return None;
    }
    let flags = u32_at(0x14)?;
    let mut at = 0x4C;
    if flags & 0x1 != 0 {
        at += 2 + b.get(at..at + 2).map(|s| u16::from_le_bytes([s[0], s[1]]))? as usize;
    }
    if flags & 0x2 == 0 {
        return Some(0);
    }
    u32_at(at + 8)
}

/// Um nome de pasta ou arquivo onde moram senhas, configurações dos programas ou coisas do sistema.
pub fn is_private_name(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.starts_with('.')
        || lower.starts_with('$')
        || matches!(lower.as_str(), "appdata" | "application data" | "local settings" | "system volume information")
}

/// Marcado como oculto no Windows.
pub fn is_hidden(meta: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        meta.file_attributes() & 0x2 != 0
    }
    #[cfg(not(windows))]
    {
        let _ = meta;
        false
    }
}

/// Algum pedaço de `path` abaixo de `base` é privado: AppData, `.ssh`, `$RECYCLE.BIN`, ou marcado como oculto.
/// `path` já está dentro de `base`.
pub fn private_below(path: &Path, base: &Path) -> bool {
    let (p, b) = (path.to_string_lossy(), base.to_string_lossy());
    let b = b.trim_end_matches(['\\', '/']);
    let Some(rest) = p.get(b.len()..) else { return false };
    let mut current = PathBuf::from(format!("{b}\\"));
    for name in rest.split(['\\', '/']).filter(|n| !n.is_empty()) {
        current.push(name);
        if is_private_name(name) || std::fs::symlink_metadata(&current).is_ok_and(|m| is_hidden(&m)) {
            return true;
        }
    }
    false
}

/// Um link de verdade: symlink ou junção (ponto de montagem). Os arquivos do OneDrive que estão só na nuvem também
/// são pontos de reanálise, mas com outra marca, e são arquivos normais para quem lista; o Windows separa os dois
/// pelo bit "name surrogate" da marca, que é o que `is_symlink` confere.
pub fn is_link(meta: &std::fs::Metadata) -> bool {
    meta.file_type().is_symlink()
}

/// Um arquivo que está só na nuvem (OneDrive, Dropbox...): o tamanho aparece, mas ler o conteúdo faz o Windows
/// baixar o arquivo inteiro.
pub fn is_cloud_only(meta: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        // OFFLINE, RECALL_ON_OPEN e RECALL_ON_DATA_ACCESS.
        meta.file_attributes() & (0x1000 | 0x4_0000 | 0x40_0000) != 0
    }
    #[cfg(not(windows))]
    {
        let _ = meta;
        false
    }
}

/// Um arquivo ou pasta achado pelo caminhador. `depth` 1 é o que está direto numa das pastas de partida.
pub struct Entry {
    pub path: PathBuf,
    pub meta: std::fs::Metadata,
    pub depth: usize,
}

#[derive(Default)]
pub struct WalkEnd {
    /// O prazo acabou antes de percorrer tudo.
    pub partial: bool,
    /// Pastas e arquivos privados (AppData, ocultos, `.ssh`...) que ficaram de fora.
    pub private_skipped: u64,
    /// Links (symlinks e junções) que não foram seguidos.
    pub links_skipped: u64,
}

/// Percorre as pastas sem seguir links e sem entrar no que é privado. `visit` recebe cada arquivo e cada pasta
/// (antes de entrar nela); numa pasta, devolver `false` faz o caminhador não entrar.
pub fn walk_tree(roots: &[PathBuf], deadline: Option<Instant>, mut visit: impl FnMut(&Entry) -> bool) -> WalkEnd {
    let mut end = WalkEnd::default();
    let mut stack: Vec<(PathBuf, usize)> = roots.iter().rev().map(|r| (r.clone(), 0)).collect();
    while let Some((dir, depth)) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for entry in entries.flatten() {
            if deadline.is_some_and(|d| Instant::now() > d) {
                end.partial = true;
                return end;
            }
            let Ok(meta) = entry.metadata() else { continue };
            if is_link(&meta) {
                end.links_skipped += 1;
                continue;
            }
            if is_private_name(&entry.file_name().to_string_lossy()) || is_hidden(&meta) {
                end.private_skipped += 1;
                continue;
            }
            let item = Entry { path: entry.path(), meta, depth: depth + 1 };
            if visit(&item) && item.meta.is_dir() {
                stack.push((item.path, item.depth));
            }
        }
    }
    end
}

// ---------- O que cada ferramenta pode tocar ----------

/// Para que um caminho vindo do modelo vai servir. Cada uso tem as suas regras (ver as funções de cada um).
#[derive(Clone, Copy, Debug)]
pub enum Access {
    /// Ler um arquivo ou pasta (`readable`).
    Read,
    /// Mandar para a Lixeira, mover ou mostrar: um arquivo da pasta do usuário (`home_file`).
    HomeFile,
    /// A pasta de destino de uma cópia (`copy_destination`).
    CopyDest,
    /// A pasta de destino de um movimento, criada se faltar (`move_target`).
    MoveDest,
}

/// O caminho de verdade de `raw`, se ele pode ser usado para `access`; senão, o motivo.
pub fn check(raw: &str, access: Access) -> Result<PathBuf, String> {
    check_in(raw, access, real_home())
}

/// Como `check`, com `home` (já resolvida) no lugar da pasta do usuário: os testes usam uma pasta temporária.
pub fn check_in(raw: &str, access: Access, home: &Path) -> Result<PathBuf, String> {
    match access {
        Access::Read => readable(raw),
        Access::HomeFile => home_file(raw, home),
        Access::CopyDest => copy_destination(raw),
        Access::MoveDest => move_target(raw, home),
    }
}

/// A pasta do usuário como o disco a vê (`canonical`), lida uma vez. Compara com caminhos já resolvidos.
pub fn real_home() -> &'static Path {
    static HOME: OnceLock<PathBuf> = OnceLock::new();
    HOME.get_or_init(|| canonical(&home()).unwrap_or_else(|_| home()))
}

/// Pastas do sistema, onde nenhuma ferramenta lê documentos nem grava.
/// Lidas uma vez: as variáveis do sistema não mudam com o app aberto.
fn system_dirs() -> &'static [PathBuf] {
    static DIRS: OnceLock<Vec<PathBuf>> = OnceLock::new();
    DIRS.get_or_init(|| {
        ["SystemRoot", "windir", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "ProgramData"]
            .iter()
            .filter_map(std::env::var_os)
            .map(PathBuf::from)
            .map(|p| canonical(&p).unwrap_or(p))
            .collect()
    })
}

/// Um caminho que veio do modelo, conferido antes de abrir qualquer coisa: absoluto e sem passar pela rede, nem
/// por um link que leve a ela. Devolve o caminho de verdade (`canonicalize` abre o arquivo, por isso vem depois).
pub(in crate::tools) fn local_real(raw: &str) -> Result<PathBuf, String> {
    let path = user_path(raw);
    if !path.is_absolute() {
        return Err(tr!(
            format!("I need the full path (like C:\\Users\\... or ~\\Documents\\...), not \"{raw}\"."),
            format!("Preciso do caminho completo (como C:\\Users\\... ou ~\\Documents\\...), não \"{raw}\"."),
            format!("Necesito la ruta completa (como C:\\Users\\... o ~\\Documents\\...), no \"{raw}\".")
        ));
    }
    if is_network(&path) || reaches_network(&path) {
        return Err(network_refused());
    }
    let real = canonical(&path).map_err(|_| {
        let shown = tidy(&path);
        tr!(format!("I couldn't find {shown}."), format!("Não achei {shown}."), format!("No encontré {shown}."))
    })?;
    // Uma unidade mapeada (Z: → \\servidor) só aparece como rede depois de resolvida.
    if is_network(&real) {
        return Err(network_refused());
    }
    Ok(real)
}

/// Por que um lugar fica fora do alcance das ferramentas, ou `None` se pode: a pasta do usuário (fora de AppData e
/// das pastas ocultas) e os outros discos (D:, pen drive), também fora das pastas ocultas e privadas deles.
pub(in crate::tools) fn forbidden_place(real: &Path) -> Option<String> {
    if system_dirs().iter().any(|d| is_within(real, d)) {
        let shown = tidy(real);
        return Some(tr!(format!("system folders ({shown})"), format!("pastas do sistema ({shown})"), format!("carpetas del sistema ({shown})")));
    }
    let home = real_home();
    if is_within(real, home) {
        return is_private_config(real, home).then(|| {
            tr!(
                "AppData or hidden folders: that's where programs keep passwords and settings",
                "AppData nem pastas ocultas: lá ficam senhas e configurações dos programas",
                "AppData ni carpetas ocultas: ahí se guardan contraseñas y configuraciones de los programas"
            )
            .to_owned()
        });
    }
    let system_drive = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".into()).to_lowercase();
    if real.to_string_lossy().to_lowercase().starts_with(&system_drive) {
        let shown = tidy(real);
        return Some(tr!(
            format!("{shown} (on the system disk, only your user folder)"),
            format!("{shown} (no disco do sistema, só a sua pasta de usuário)"),
            format!("{shown} (en el disco del sistema, solo tu carpeta de usuario)")
        ));
    }
    let text = real.to_string_lossy();
    let root = text.find('\\').map(|i| &text[..=i]).unwrap_or(&text);
    private_below(real, Path::new(root)).then(|| {
        tr!(
            "hidden or system folders on this disk (like $RECYCLE.BIN and .ssh)",
            "pastas ocultas ou do sistema deste disco (como $RECYCLE.BIN e .ssh)",
            "carpetas ocultas o del sistema de este disco (como $RECYCLE.BIN y .ssh)"
        )
        .to_owned()
    })
}

/// O caminho de verdade de um arquivo ou pasta que uma ferramenta vai ler (ver `local_real` e `forbidden_place`).
/// Um atalho (.lnk, .url) que leva à rede também é recusado, conferido pelos bytes do atalho, sem abrir o alvo.
pub(in crate::tools) fn readable(raw: &str) -> Result<PathBuf, String> {
    let real = local_real(raw)?;
    if let Some(why) = forbidden_place(&real) {
        return Err(tr!(format!("For safety, I don't read {why}."), format!("Por segurança, não leio {why}."), format!("Por seguridad, no leo {why}.")));
    }
    let ext = real.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    if matches!(ext.as_str(), "lnk" | "url") && real.is_file() {
        let mut bytes = vec![];
        let read = std::fs::File::open(&real).and_then(|f| std::io::Read::read_to_end(&mut std::io::Read::take(f, 1024 * 1024), &mut bytes));
        if read.is_err() || shortcut_reaches_network(&bytes) {
            return Err(network_refused());
        }
    }
    Ok(real)
}

/// Confere se um arquivo pode ir para a Lixeira: existe, é arquivo (não pasta nem atalho de pasta), está dentro da
/// pasta do usuário e fora de AppData e das pastas ocultas.
pub(in crate::tools) fn home_file(raw: &str, home: &Path) -> Result<PathBuf, String> {
    let path = user_path(raw);
    if !path.is_absolute() {
        return Err(tr!("I need the full path", "preciso do caminho completo", "necesito la ruta completa").into());
    }
    if reaches_network(&path) {
        return Err(tr!(
            "it's a network path (or goes through a link that leads to the network)",
            "é um caminho de rede (ou passa por um link que leva à rede)",
            "es una ruta de red (o pasa por un enlace que lleva a la red)"
        )
        .into());
    }
    let meta = std::fs::symlink_metadata(&path).map_err(|_| tr!("couldn't find the file", "não achei o arquivo", "no encontré el archivo").to_owned())?;
    if meta.is_dir() || is_link(&meta) {
        return Err(tr!(
            "it's not a file (folders and folder shortcuts don't go to the Recycle Bin this way)",
            "não é um arquivo (pastas e atalhos de pasta não vão para a Lixeira por aqui)",
            "no es un archivo (las carpetas y los accesos directos a carpetas no van a la Papelera de reciclaje por aquí)"
        )
        .into());
    }
    let real = canonical(&path).map_err(|e| e.to_string())?;
    if !is_within(&real, home) {
        return Err(tr!("it's outside your user folder", "está fora da sua pasta de usuário", "está fuera de tu carpeta de usuario").into());
    }
    if is_private_config(&real, home) {
        return Err(tr!(
            "it's in AppData or in a hidden folder, where programs keep their settings",
            "está em AppData ou numa pasta oculta, onde ficam as configurações dos programas",
            "está en AppData o en una carpeta oculta, donde los programas guardan su configuración"
        )
        .into());
    }
    Ok(real)
}

/// A pasta de destino de uma cópia, conferida antes de gravar qualquer coisa: existe, é local (nem rede, nem link
/// para a rede), não é a pasta Inicializar e fica onde as ferramentas podem mexer (fora do sistema, de AppData e
/// das pastas ocultas e privadas, também em outros discos).
pub(in crate::tools) fn copy_destination(raw: &str) -> Result<PathBuf, String> {
    let path = user_path(raw);
    // O mesmo caso do "Não achei" de local_real: caminho completo, local, que não existe.
    let missing = || path.is_absolute() && !is_network(&path) && !reaches_network(&path) && canonical(&path).is_err();
    let dest = local_real(raw).map_err(|e| {
        if missing() {
            let path = tidy(&path);
            tr!(
                format!("The destination folder {path} doesn't exist."),
                format!("A pasta de destino {path} não existe."),
                format!("La carpeta de destino {path} no existe.")
            )
        } else {
            e
        }
    })?;
    if !dest.is_dir() {
        let dest = tidy(&dest);
        return Err(tr!(
            format!("The destination {dest} is not a folder."),
            format!("O destino {dest} não é uma pasta."),
            format!("El destino {dest} no es una carpeta.")
        ));
    }
    if is_startup(&dest) {
        return Err(tr!(
            "For safety, I don't copy anything into the Windows Startup folder: whatever is there opens by itself every time the computer starts.",
            "Por segurança, não copio nada para a pasta Inicializar do Windows: o que fica lá abre sozinho toda vez que o computador liga.",
            "Por seguridad, no copio nada en la carpeta Inicio de Windows: lo que está ahí se abre solo cada vez que se enciende la computadora."
        )
        .into());
    }
    if let Some(why) = forbidden_place(&dest) {
        return Err(tr!(
            format!("For safety, I don't copy anything into {why}."),
            format!("Por segurança, não copio nada para {why}."),
            format!("Por seguridad, no copio nada en {why}.")
        ));
    }
    Ok(dest)
}

/// A pasta para onde um arquivo vai: dentro da pasta do usuário, fora de AppData, das pastas ocultas e da pasta
/// Inicializar. É criada se não existir.
fn move_target(raw: &str, home: &Path) -> Result<PathBuf, String> {
    let path = user_path(raw);
    let outside = || {
        tr!("the folder is outside your user folder", "a pasta fica fora da sua pasta de usuário", "la carpeta está fuera de tu carpeta de usuario").to_owned()
    };
    if !path.is_absolute() || path.components().any(|c| matches!(c, std::path::Component::ParentDir)) {
        return Err(outside());
    }
    if !is_within(&path, home) && !canonical(&path).is_ok_and(|p| is_within(&p, home)) {
        return Err(outside());
    }
    if reaches_network(&path) {
        return Err(network_refused());
    }
    if !path.exists() {
        // Cada pedaço novo também não pode ser privado (".config", "AppData").
        if path.components().any(|c| is_private_name(&c.as_os_str().to_string_lossy())) {
            return Err(tr!("hidden or private folder", "pasta oculta ou privada", "carpeta oculta o privada").into());
        }
        std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    }
    let real = canonical(&path).map_err(|e| e.to_string())?;
    if !real.is_dir() {
        return Err(tr!("it's not a folder", "não é uma pasta", "no es una carpeta").into());
    }
    if !is_within(&real, home) {
        return Err(outside());
    }
    if is_private_config(&real, home) || is_startup(&real) {
        return Err(tr!(
            "it's AppData, a hidden folder or the Startup folder",
            "é AppData, uma pasta oculta ou a pasta Inicializar",
            "es AppData, una carpeta oculta o la carpeta Inicio"
        )
        .into());
    }
    Ok(real)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A pasta do usuário das regras é a resolvida, a mesma com que os caminhos são comparados (o "Mostrar na pasta"
    /// usava a crua, e um perfil com junção ou letra diferente recusava os próprios arquivos da pessoa).
    #[test]
    fn checks_use_the_real_home() {
        assert_eq!(real_home(), canonical(&home()).unwrap());
        assert!(check("~", Access::HomeFile).is_err());
        assert!(check(r"\\servidor\pasta\a.txt", Access::Read).unwrap_err().contains("network"));
        assert!(check("~/.ssh", Access::CopyDest).is_err());
        let windir = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        assert!(check(&format!(r"{windir}\win.ini"), Access::HomeFile).is_err());
        assert!(system_dirs().iter().any(|d| is_within(d, Path::new(&windir)) || is_within(Path::new(&windir), d)));
    }

    #[test]
    fn network_paths() {
        assert!(is_network(Path::new(r"\\servidor\pasta\a.txt")));
        assert!(is_network(Path::new("//servidor/pasta")));
        assert!(is_network(Path::new(r"\\?\UNC\servidor\pasta")));
        assert!(is_network(Path::new(r"\??\UNC\servidor\pasta")));
        assert!(is_network(Path::new(r"\\.\PhysicalDrive0")));
        assert!(!is_network(Path::new(r"\\?\C:\Users\Ana")));
        assert!(!is_network(Path::new(r"C:\Users\Ana")));
        assert!(!is_network(Path::new(r"\\?\Volume{0b1c}\x")));
        assert!(!reaches_network(Path::new(r"C:\nao\existe\mesmo")));
        assert!(reaches_network(Path::new(r"\\servidor\x")));
    }

    fn lnk(flags: u32, tail: &[u8]) -> Vec<u8> {
        let mut b = vec![0u8; 0x4C];
        b[0] = 0x4C;
        b[0x14..0x18].copy_from_slice(&flags.to_le_bytes());
        b.extend_from_slice(tail);
        b
    }

    #[test]
    fn shortcuts_to_the_network() {
        // LinkInfo com o bit de rede, sem nenhum texto de caminho.
        let mut info = vec![0u8; 28];
        info[8] = 0x2;
        assert!(shortcut_reaches_network(&lnk(0x2, &info)));
        // Caminho local no LinkInfo: não é rede.
        info[8] = 0x1;
        let utf16 = |s: &str| s.encode_utf16().flat_map(u16::to_le_bytes).collect::<Vec<u8>>();
        let mut local = lnk(0x2 | 0x80, &info);
        local.extend(utf16(r"C:\Users\Ana\Documents\nota.txt"));
        assert!(!shortcut_reaches_network(&local));
        // Ícone em \\servidor, em UTF-16 começando num byte ímpar.
        let mut icon = lnk(0x80, &[7]);
        icon.extend(utf16(r"\\maquina\icones\a.ico"));
        assert!(shortcut_reaches_network(&icon));
        assert!(shortcut_reaches_network(b"[InternetShortcut]\r\nURL=file://servidor/pasta/a.pdf\r\n"));
        assert!(shortcut_reaches_network(b"[InternetShortcut]\r\nURL=https://gov.br\r\nIconFile=\\\\srv\\x.ico\r\n"));
        assert!(!shortcut_reaches_network(b"[InternetShortcut]\r\nURL=file:///C:/Users/Ana/a.pdf\r\n"));
        assert!(!shortcut_reaches_network(b"[InternetShortcut]\r\nURL=https://gov.br/\r\n"));
    }

    #[test]
    fn private_names() {
        for name in [".ssh", ".aws", ".gnupg", "AppData", "$RECYCLE.BIN", "System Volume Information"] {
            assert!(is_private_name(name), "{name}");
        }
        for name in ["Documents", "Fotos 2024", "app.data"] {
            assert!(!is_private_name(name), "{name}");
        }
        assert!(private_below(Path::new(r"D:\Backup\.ssh\id_rsa"), Path::new(r"D:\")));
        assert!(private_below(Path::new(r"D:\$RECYCLE.BIN\x"), Path::new("D:\\")));
        assert!(!private_below(Path::new(r"D:\Fotos\2024\a.jpg"), Path::new(r"D:\")));
    }

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("opendoo-paths-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn walker_skips_private_and_links() {
        let dir = temp_dir("walk");
        std::fs::create_dir_all(dir.join("fotos").join("viagem")).unwrap();
        std::fs::create_dir_all(dir.join(".ssh")).unwrap();
        std::fs::create_dir_all(dir.join("AppData").join("Roaming")).unwrap();
        std::fs::write(dir.join("fotos").join("viagem").join("a.jpg"), b"a").unwrap();
        std::fs::write(dir.join(".ssh").join("id_rsa"), b"segredo").unwrap();
        std::fs::write(dir.join("AppData").join("Roaming").join("senhas.json"), b"{}").unwrap();
        std::fs::write(dir.join("nota.txt"), b"n").unwrap();
        #[cfg(windows)]
        {
            // Uma junção (não precisa de administrador) apontando para a pasta privada.
            let mut cmd = std::process::Command::new("cmd");
            cmd.args(["/d", "/c", "mklink", "/J"]).arg(dir.join("atalho")).arg(dir.join(".ssh"));
            let made = crate::process::std_hidden(&mut cmd).output().is_ok_and(|o| o.status.success());
            assert!(made);
        }
        let mut files = vec![];
        let end = walk_tree(std::slice::from_ref(&dir), None, |e| {
            if e.meta.is_file() {
                files.push(e.path.file_name().unwrap().to_string_lossy().into_owned());
            }
            true
        });
        files.sort();
        assert_eq!(files, ["a.jpg", "nota.txt"]);
        assert_eq!(end.private_skipped, 2);
        #[cfg(windows)]
        assert_eq!(end.links_skipped, 1);
        assert!(!end.partial);
        let _ = std::fs::remove_dir_all(dir);
    }
}
