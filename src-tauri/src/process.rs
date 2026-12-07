//! Os processos que o OpenDoo abre (agentes, MCPs e as perguntas rápidas a eles): sem janela de console, e
//! encerrados junto com tudo o que abriram.

use std::{
    collections::VecDeque,
    ops::{Deref, DerefMut},
    process::{Output, Stdio},
    sync::{Arc, Mutex},
    time::Duration,
};

use tokio::{
    io::{AsyncBufRead, AsyncBufReadExt, AsyncReadExt, BufReader},
    process::{Child, Command},
};

/// A próxima linha, sem o `\n` (nem o `\r`). Bytes que não são UTF-8 viram `�` em vez de encerrar a leitura: no
/// Windows em português o cmd e o npx escrevem em cp850, e uma linha acentuada não pode dar o processo como fechado.
/// `None` só no fim do arquivo ou num erro de leitura. Uma linha maior que `MAX_STDIO_LINE` volta cortada, com
/// `LINE_CUT_MARK` no fim, e o resto dela é descartado até o `\n`.
pub async fn read_line_lossy<R: AsyncBufRead + Unpin>(reader: &mut R, buf: &mut Vec<u8>) -> Option<String> {
    read_line_capped(reader, buf, crate::limits::MAX_STDIO_LINE).await
}

async fn read_line_capped<R: AsyncBufRead + Unpin>(reader: &mut R, buf: &mut Vec<u8>, max: usize) -> Option<String> {
    buf.clear();
    match (&mut *reader).take(max as u64 + 1).read_until(b'\n', buf).await {
        Ok(0) | Err(_) => return None,
        Ok(_) => {}
    }
    let cut = buf.len() > max && buf.last() != Some(&b'\n');
    if cut {
        buf.truncate(max);
        // O resto da linha, aos pedaços, sem guardar.
        let mut rest = Vec::new();
        loop {
            rest.clear();
            match (&mut *reader).take(64 * 1024).read_until(b'\n', &mut rest).await {
                Ok(0) | Err(_) => break,
                Ok(_) if rest.last() == Some(&b'\n') => break,
                Ok(_) => {}
            }
        }
    }
    let mut line = buf.as_slice();
    while let Some(rest) = line.strip_suffix(b"\n").or_else(|| line.strip_suffix(b"\r")) {
        line = rest;
    }
    let mut text = String::from_utf8_lossy(line).into_owned();
    if cut {
        text.push_str(crate::limits::LINE_CUT_MARK);
    }
    Some(text)
}

/// Como `Command::output`, mas numa árvore: no fim (ou no prazo) nada do que o processo abriu fica rodando. Um `.cmd`
/// abre o node como filho, e encerrar só o cmd deixaria o node vivo. `None` se não abriu, falhou ou passou do prazo.
pub async fn output(cmd: &mut Command, timeout: Duration) -> Option<Output> {
    output_within(cmd, timeout).await.ok().flatten()
}

/// O mesmo `output`, para as ferramentas do `opendoo --mcp`, que rodam cada uma na sua thread, fora do runtime.
/// `Ok(None)` se passou do prazo; `Err` se o programa nem abriu.
pub fn output_blocking(cmd: std::process::Command, timeout: Duration) -> std::io::Result<Option<Output>> {
    tauri::async_runtime::block_on(output_within(&mut Command::from(cmd), timeout))
}

async fn output_within(cmd: &mut Command, timeout: Duration) -> std::io::Result<Option<Output>> {
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut tree = Tree::spawn(cmd)?;
    let (Some(mut stdout), Some(mut stderr)) = (tree.stdout.take(), tree.stderr.take()) else { return Err(std::io::ErrorKind::BrokenPipe.into()) };
    let run = async {
        let (mut out, mut err) = (Vec::new(), Vec::new());
        let (read_out, read_err) = tokio::join!(stdout.read_to_end(&mut out), stderr.read_to_end(&mut err));
        read_out?;
        read_err?;
        let status = tree.wait().await?;
        Ok(Output { status, stdout: out, stderr: err })
    };
    tokio::time::timeout(timeout, run).await.map_or(Ok(None), |r| r.map(Some))
}

/// Roda o comando com o stdio deste processo e devolve o código de saída. No Windows o filho fica num job só dele:
/// quando este processo acaba (o agente o encerrou), o job leva junto o que o filho abriu.
pub fn run_attached(mut cmd: std::process::Command) -> std::io::Result<i32> {
    std_hidden(&mut cmd);
    let mut child = cmd.stdin(Stdio::inherit()).stdout(Stdio::inherit()).stderr(Stdio::inherit()).spawn()?;
    #[cfg(windows)]
    let _job = {
        use std::os::windows::io::AsRawHandle;
        job::Job::adopt(child.as_raw_handle())
    };
    Ok(child.wait()?.code().unwrap_or(1))
}

/// `CREATE_NO_WINDOW`: um CLI aberto pelo OpenDoo não mostra janela de console.
pub const NO_WINDOW: u32 = 0x0800_0000;

/// Sem janela de console, para um `std::process::Command` (os que não precisam de async).
pub fn std_hidden(cmd: &mut std::process::Command) -> &mut std::process::Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(NO_WINDOW);
    }
    cmd
}

/// Sem janela, e o processo morre se o `Child` sair de escopo.
pub fn hidden(cmd: &mut Command) -> &mut Command {
    cmd.kill_on_drop(true);
    #[cfg(windows)]
    cmd.creation_flags(NO_WINDOW);
    cmd
}

/// Um processo filho e tudo o que ele abrir depois (o npx abre o node; o agente abre comandos e MCPs). Sair de
/// escopo encerra a árvore inteira.
///
/// No Windows cada árvore fica num job object só dela, com `KILL_ON_JOB_CLOSE`: encerrar não depende do PID (que o
/// Windows reaproveita) nem de abrir o `taskkill`, e o job fecha sozinho quando o OpenDoo acaba de qualquer jeito (o
/// updater encerra o processo para instalar a versão nova, e o instalador fecha o app à força). Sem isso o node de
/// um MCP ficaria rodando sozinho e prenderia os arquivos da pasta de dados.
pub struct Tree {
    // Nesta ordem: o processo principal sai primeiro, depois o job leva o resto.
    child: Child,
    #[cfg(windows)]
    job: Option<job::Job>,
}

impl Tree {
    pub fn spawn(cmd: &mut Command) -> std::io::Result<Self> {
        let child = hidden(cmd).spawn()?;
        // Logo depois de criar: o processo leva bem mais que isso para abrir os filhos (o cmd do npx, para abrir o
        // node), que então já nascem no job.
        #[cfg(windows)]
        let job = child.raw_handle().and_then(job::Job::adopt);
        Ok(Self {
            child,
            #[cfg(windows)]
            job,
        })
    }

    /// Encerra a árvore agora, sem esperar. Quem lê a saída do processo vê o fim logo depois.
    pub fn kill(&mut self) {
        #[cfg(windows)]
        if let Some(job) = &self.job {
            job.terminate();
        }
        let _ = self.child.start_kill();
    }
}

impl Deref for Tree {
    type Target = Child;

    fn deref(&self) -> &Child {
        &self.child
    }
}

impl DerefMut for Tree {
    fn deref_mut(&mut self) -> &mut Child {
        &mut self.child
    }
}

#[cfg(windows)]
mod job {
    use std::ffi::c_void;

    use windows::{
        Win32::{
            Foundation::{CloseHandle, HANDLE},
            System::JobObjects::{
                AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
                JobObjectExtendedLimitInformation, SetInformationJobObject, TerminateJobObject,
            },
        },
        core::PCWSTR,
    };

    pub struct Job(pub(super) HANDLE);
    // O handle é só do OpenDoo, e o Windows aceita usá-lo de qualquer thread.
    unsafe impl Send for Job {}
    unsafe impl Sync for Job {}

    impl Job {
        /// Um job novo com o processo dentro. Os filhos que o processo abrir depois herdam o job.
        pub fn adopt(process: *mut c_void) -> Option<Self> {
            unsafe {
                // Se algo abaixo falhar, o `Drop` fecha o handle do job ainda vazio.
                let job = Job(CreateJobObjectW(None, PCWSTR::null()).ok()?);
                let mut info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
                info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
                let size = size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32;
                SetInformationJobObject(job.0, JobObjectExtendedLimitInformation, &info as *const _ as *const c_void, size).ok()?;
                AssignProcessToJobObject(job.0, HANDLE(process)).ok()?;
                Some(job)
            }
        }

        pub fn terminate(&self) {
            unsafe {
                let _ = TerminateJobObject(self.0, 1);
            }
        }
    }

    impl Drop for Job {
        fn drop(&mut self) {
            unsafe {
                let _ = CloseHandle(self.0);
            }
        }
    }
}

/// As últimas linhas do stderr de um processo, para explicar por que ele fechou.
#[derive(Clone, Default)]
pub struct StderrTail(Arc<Mutex<VecDeque<String>>>);

impl StderrTail {
    const LINES: usize = 40;
    const LINE_CHARS: usize = 300;

    /// Lê o stderr do processo até o fim, guardando só as últimas linhas não vazias (cada uma cortada).
    pub fn collect(child: &mut Child) -> Self {
        let tail = Self::default();
        if let Some(stderr) = child.stderr.take() {
            let sink = tail.0.clone();
            tokio::spawn(async move {
                let mut reader = BufReader::new(stderr);
                let mut buf = Vec::new();
                while let Some(line) = read_line_lossy(&mut reader, &mut buf).await {
                    let line = line.trim();
                    if line.is_empty() {
                        continue;
                    }
                    if let Ok(mut t) = sink.lock() {
                        if t.len() == Self::LINES {
                            t.pop_front();
                        }
                        t.push_back(crate::redact::redact(line).chars().take(Self::LINE_CHARS).collect());
                    }
                }
            });
        }
        tail
    }

    /// As `n` últimas linhas que explicam algo, da mais antiga para a mais nova. Sem as linhas de pilha e a versão que
    /// o Node imprime depois do erro: elas tomariam o lugar do erro em si.
    pub fn reason(&self, n: usize) -> Vec<String> {
        let Ok(tail) = self.0.lock() else { return vec![] };
        let useful: Vec<&String> = tail.iter().filter(|l| !is_stack_noise(l)).collect();
        useful[useful.len().saturating_sub(n)..].iter().map(|l| (*l).clone()).collect()
    }
}

fn is_stack_noise(line: &str) -> bool {
    line.starts_with("at ") || line.starts_with("Node.js v") || line.chars().all(|c| matches!(c, '^' | '~' | ' '))
}

#[cfg(test)]
mod lines_tests {
    use super::*;

    /// "Não" em cp850 (0xC6 no lugar do ã) no meio: a linha chega com `�` e a leitura continua.
    #[tokio::test]
    async fn lines_that_are_not_utf8_do_not_end_the_reading() {
        let input: &[u8] = b"primeira\r\nN\xc6o encontrado\nterceira";
        let mut reader = BufReader::new(input);
        let mut buf = Vec::new();
        assert_eq!(read_line_lossy(&mut reader, &mut buf).await.as_deref(), Some("primeira"));
        assert_eq!(read_line_lossy(&mut reader, &mut buf).await.as_deref(), Some("N\u{fffd}o encontrado"));
        assert_eq!(read_line_lossy(&mut reader, &mut buf).await.as_deref(), Some("terceira"));
        assert_eq!(read_line_lossy(&mut reader, &mut buf).await, None);
    }

    /// Uma linha maior que o teto volta cortada com a marca; o resto dela some e a próxima linha vem inteira.
    #[tokio::test]
    async fn long_lines_are_cut() {
        let mut input = b"curta\n".to_vec();
        input.extend(std::iter::repeat_n(b'x', 200_000));
        input.extend(b"\nseguinte\n");
        let mut reader = BufReader::new(input.as_slice());
        let mut buf = Vec::new();
        assert_eq!(read_line_capped(&mut reader, &mut buf, 10).await.as_deref(), Some("curta"));
        assert_eq!(read_line_capped(&mut reader, &mut buf, 10).await, Some(format!("xxxxxxxxxx{}", crate::limits::LINE_CUT_MARK)));
        assert!(buf.capacity() < 1000, "guardou a linha inteira: {}", buf.capacity());
        assert_eq!(read_line_capped(&mut reader, &mut buf, 10).await.as_deref(), Some("seguinte"));
        // Exatamente no teto, com o `\n`, não é corte.
        let mut reader = BufReader::new(&b"0123456789\n"[..]);
        assert_eq!(read_line_capped(&mut reader, &mut buf, 10).await.as_deref(), Some("0123456789"));
    }
}

#[cfg(all(test, windows))]
mod tests {
    use std::{process::Stdio, time::Duration};

    use tokio::io::AsyncReadExt;
    use windows::{
        Win32::{Foundation::HANDLE, System::JobObjects::IsProcessInJob},
        core::BOOL,
    };

    use super::*;

    /// O neto (o `ping` que o `cmd` abre com `start /b` antes de sair) herda o stdout: o stdout só chega ao fim quando
    /// ele sai. Sem o job, isso levaria os 30 segundos do ping.
    #[tokio::test]
    async fn dropping_the_tree_ends_the_grandchildren() {
        let mut cmd = Command::new("cmd");
        cmd.args(["/c", "start /b ping -n 30 127.0.0.1"]).stdout(Stdio::piped());
        let mut tree = Tree::spawn(&mut cmd).expect("cmd");
        let job = tree.job.as_ref().expect("job criado");
        let mut inside = BOOL(0);
        unsafe { IsProcessInJob(HANDLE(tree.raw_handle().expect("handle")), Some(job.0), &mut inside) }.expect("IsProcessInJob");
        assert!(inside.as_bool());
        let mut stdout = tree.stdout.take().expect("stdout");
        tokio::time::sleep(Duration::from_millis(500)).await;
        drop(tree);
        let mut rest = Vec::new();
        let read = tokio::time::timeout(Duration::from_secs(10), stdout.read_to_end(&mut rest)).await;
        assert!(read.is_ok(), "o neto continuou rodando");
    }

    /// O neto segura o stdout: sem a árvore, o `output` esperaria os 30 segundos do ping.
    #[tokio::test]
    async fn output_gives_up_and_ends_the_tree() {
        let mut cmd = Command::new("cmd");
        cmd.args(["/c", "start /b ping -n 30 127.0.0.1"]);
        let started = std::time::Instant::now();
        assert!(output(&mut cmd, Duration::from_secs(1)).await.is_none());
        assert!(started.elapsed() < Duration::from_secs(10));
        let mut cmd = Command::new("cmd");
        cmd.args(["/c", "echo oi"]);
        let out = output(&mut cmd, Duration::from_secs(10)).await.expect("echo");
        assert!(out.status.success() && String::from_utf8_lossy(&out.stdout).trim() == "oi");
    }

    /// Como as ferramentas do `--mcp` chamam: fora do runtime, separando "não abriu" de "passou do prazo".
    #[test]
    fn output_blocking_tells_late_from_missing() {
        let mut cmd = std::process::Command::new("cmd");
        cmd.args(["/c", "echo oi"]);
        let out = output_blocking(cmd, Duration::from_secs(10)).expect("abriu").expect("no prazo");
        assert_eq!(String::from_utf8_lossy(&out.stdout).trim(), "oi");
        let mut cmd = std::process::Command::new("cmd");
        cmd.args(["/c", "ping -n 30 127.0.0.1 >nul"]);
        assert!(output_blocking(cmd, Duration::from_millis(500)).expect("abriu").is_none());
        assert!(output_blocking(std::process::Command::new("opendoo-nao-existe.exe"), Duration::from_secs(5)).is_err());
    }

    #[tokio::test]
    async fn kill_ends_the_tree() {
        let mut cmd = Command::new("cmd");
        cmd.args(["/c", "ping -n 30 127.0.0.1 >nul"]);
        let mut tree = Tree::spawn(&mut cmd).expect("cmd");
        tree.kill();
        assert!(tokio::time::timeout(Duration::from_secs(10), tree.wait()).await.is_ok());
    }
}
