//! Agentes falsos para os testes de ponta a ponta. O próprio binário de testes, aberto de novo só com o teste
//! `fake_agent` e a variável `OPENDOO_FAKE`, faz o papel do agente: repete as linhas de um fixture
//! (`tests/fixtures/*.jsonl`, stream-json do Claude Code ou JSONL do Codex) ou responde como um agente ACP roteirizado.
//! Nada aqui abre um agente de verdade nem gasta o plano de ninguém. Fixtures gravados de sessões reais saem do
//! `scripts/record-agent-session.mjs`, já sem segredos.
//!
//! Instruções nos fixtures (linhas com `fake`, que nunca são enviadas):
//! - `{"fake":"exit","code":N}`: sai com o código N;
//! - `{"fake":"silence"}`: fica calado (10 minutos) — para o vigia de silêncio;
//! - `{"fake":"sleep","ms":N}`: espera antes da próxima linha;
//! - ACP: `{"fake":"session_new_error","code":N,"message":"…"}` recusa o `session/new`, e
//!   `{"fake":"prompt_result","result":{…}}` é a resposta do `session/prompt` (padrão: `end_turn`).
//!
//! No ACP, as linhas sem `fake` são enviadas depois do `session/prompt`; um pedido (com `id` e `method`) espera a
//! resposta, e o agente falso conta a opção escolhida num pedaço de texto, `(<optionId>)`.

use std::io::{BufRead, Read, Write};

use super::{claude::ClaudeStream, codex::CodexStream, *};

const SESSION: &str = "fake-acp-1";

fn fixture(name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests").join("fixtures").join(name)
}

/// O comando que abre o agente falso: este binário rodando só `fake_agent`.
fn fake_command(mode: &str, fixture_name: &str) -> Command {
    let mut cmd = Command::new(std::env::current_exe().unwrap());
    cmd.args(["agents::fakes::fake_agent", "--exact", "--nocapture", "--quiet", "--test-threads=1"])
        .env("OPENDOO_FAKE", mode)
        .env("OPENDOO_FAKE_FIXTURE", fixture(fixture_name))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    cmd
}

/// O agente falso. Rodando com os outros testes (sem `OPENDOO_FAKE`), não faz nada.
#[test]
fn fake_agent() {
    let Ok(mode) = std::env::var("OPENDOO_FAKE") else { return };
    let text = std::fs::read_to_string(std::env::var("OPENDOO_FAKE_FIXTURE").unwrap()).unwrap();
    let script: Vec<Value> = text.lines().filter(|l| !l.trim().is_empty()).map(|l| serde_json::from_str(l).unwrap()).collect();
    // Sai daqui mesmo: o resumo do teste não pode ir para o stdout do "agente".
    std::process::exit(match mode.as_str() {
        "lines" => fake_lines(&script),
        "acp" => fake_acp(&script),
        _ => 2,
    });
}

fn send(line: &Value) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{line}");
    let _ = out.flush();
}

fn directive<'a>(script: &'a [Value], name: &str) -> Option<&'a Value> {
    script.iter().find(|l| l["fake"] == name)
}

/// Claude Code e Codex: lê o pedido do stdin até o fim e escreve as linhas do fixture.
fn fake_lines(script: &[Value]) -> i32 {
    let mut prompt = String::new();
    let _ = std::io::stdin().read_to_string(&mut prompt);
    for line in script {
        match line["fake"].as_str() {
            Some("exit") => return line["code"].as_i64().unwrap_or(0) as i32,
            Some("silence") => std::thread::sleep(Duration::from_secs(600)),
            Some("sleep") => std::thread::sleep(Duration::from_millis(line["ms"].as_u64().unwrap_or(0))),
            Some(_) => {}
            None => send(line),
        }
    }
    0
}

/// Um agente ACP: responde ao `initialize` e ao `session/new` e, no `session/prompt`, manda o roteiro.
fn fake_acp(script: &[Value]) -> i32 {
    let stdin = std::io::stdin();
    let mut input = stdin.lock().lines().map_while(Result::ok).filter_map(|l| serde_json::from_str::<Value>(&l).ok());
    while let Some(msg) = input.next() {
        let id = msg["id"].clone();
        match msg["method"].as_str() {
            Some("initialize") => send(&json!({ "jsonrpc": "2.0", "id": id, "result": { "protocolVersion": 1, "agentCapabilities": {} } })),
            Some("session/new") => match directive(script, "session_new_error") {
                Some(e) => send(&json!({ "jsonrpc": "2.0", "id": id, "error": { "code": e["code"], "message": e["message"] } })),
                None => send(&json!({ "jsonrpc": "2.0", "id": id, "result": { "sessionId": SESSION } })),
            },
            Some("session/prompt") => {
                for step in script.iter().filter(|l| l.get("fake").is_none()) {
                    send(step);
                    if step.get("id").is_some() && step.get("method").is_some() {
                        let Some(reply) = input.by_ref().find(|r| r["id"] == step["id"] && r.get("method").is_none()) else { return 1 };
                        let option = reply.pointer("/result/outcome/optionId").and_then(Value::as_str).unwrap_or("cancelled");
                        send(&json!({ "jsonrpc": "2.0", "method": "session/update", "params": { "sessionId": SESSION, "update": {
                            "sessionUpdate": "agent_message_chunk", "content": { "type": "text", "text": format!("({option})") } } } }));
                    }
                }
                if directive(script, "silence").is_some() {
                    std::thread::sleep(Duration::from_secs(600));
                }
                let result = directive(script, "prompt_result").map(|d| d["result"].clone()).unwrap_or(json!({ "stopReason": "end_turn" }));
                send(&json!({ "jsonrpc": "2.0", "id": id, "result": result }));
            }
            Some(_) if !id.is_null() => send(&json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": "não existe no agente falso" } })),
            _ => {}
        }
    }
    0
}

/// Os eventos de uma execução, como a tela os recebe (JSON), passando pelo `RunCtl` como no `run`.
struct Seen {
    events: Mutex<Vec<Value>>,
}

impl Seen {
    fn new() -> Self {
        Self { events: Mutex::default() }
    }

    fn emit<'a>(&'a self, ctl: &'a RunCtl) -> impl Fn(AgentEvent) + 'a {
        move |e: AgentEvent| {
            ctl.observe(&e);
            // A pessoa permite no cartão.
            if let AgentEvent::Permission { request, .. } = &e
                && let Some(tx) = ctl.permissions.lock().unwrap().remove(request)
            {
                let _ = tx.send(true);
            }
            self.events.lock().unwrap().push(serde_json::to_value(&e).unwrap());
        }
    }

    fn of(&self, kind: &str) -> Vec<Value> {
        self.events.lock().unwrap().iter().filter(|e| e["type"] == kind).cloned().collect()
    }

    fn text(&self) -> String {
        self.of("text").iter().filter_map(|e| e["text"].as_str()).collect()
    }
}

fn request(agent: AgentId, session: Option<&str>) -> RunRequest {
    RunRequest {
        run_id: "fake-run".into(),
        agent,
        prompt: "Faça a tarefa de teste.".into(),
        session: session.map(str::to_owned),
        mcps: vec![],
        grant: vec![],
        elevated: false,
        model: None,
    }
}

/// Um prazo para o teste nunca travar a suíte se algo der errado.
async fn within<T>(work: impl std::future::Future<Output = T>) -> T {
    tokio::time::timeout(Duration::from_secs(60), work).await.expect("o agente falso não terminou")
}

#[tokio::test]
async fn claude_text_and_tools() {
    let (ctl, seen) = (RunCtl::new(), Seen::new());
    let stream = ClaudeStream::new(RunOutcome::default());
    let outcome = within(run_lines(&mut fake_command("lines", "claude-text-tools.jsonl"), "Claude Code", "oi", stream, &ctl, &seen.emit(&ctl))).await.unwrap();
    assert_eq!(outcome.session.as_deref(), Some("fake-session-1"));
    assert_eq!((outcome.text.as_str(), outcome.error.as_deref()), ("Vou ler o arquivo. Pronto.", None));
    assert_eq!((outcome.input_tokens, outcome.output_tokens, outcome.cost_usd), (Some(150), Some(20), Some(0.0123)));
    assert_eq!(seen.text(), "Vou ler o arquivo.");
    let done: Vec<Value> = seen.of("tool").into_iter().filter(|t| t["status"] == "done").collect();
    assert_eq!(done.len(), 2);
    // O arquivo lido não vai para a tela; o resultado do MCP vai, para virar bloco.
    assert!(done[0].get("output").is_none());
    assert_eq!((done[1]["name"].as_str(), done[1]["output"].as_str()), (Some("mcp__opendoo-pc__pc_overview"), Some("{\"sistema\":\"Windows 11\"}")));
    let limits = seen.of("limits");
    assert_eq!((limits[0]["fiveHourResetsAt"].as_i64(), limits[0]["sevenDayResetsAt"].as_i64()), (Some(1_800_000_000_000), Some(1_800_500_000_000)));
}

#[tokio::test]
async fn claude_sign_in_refused() {
    let (ctl, seen) = (RunCtl::new(), Seen::new());
    let stream = ClaudeStream::new(RunOutcome::default());
    let mut outcome = within(run_lines(&mut fake_command("lines", "claude-sign-in.jsonl"), "Claude Code", "oi", stream, &ctl, &seen.emit(&ctl))).await.unwrap();
    assert!(outcome.sign_in_again && outcome.error.is_none());
    finish_outcome(&mut outcome, &ctl);
    assert_eq!(outcome.cause, Some(FailCause::Auth));
}

/// O agente abre uma ferramenta e fica calado: o vigia para a execução no prazo de ferramenta aberta (aqui encurtado),
/// com o passo em que ela estava.
#[tokio::test]
async fn claude_silence_is_stopped() {
    let (ctl, seen) = (RunCtl::with_stall_limits(Duration::from_millis(100), Duration::from_millis(400)), Seen::new());
    let opened = tokio::sync::Notify::new();
    let emit = seen.emit(&ctl);
    let emit = |e: AgentEvent| {
        let tool = matches!(e, AgentEvent::Tool { .. });
        emit(e);
        if tool {
            opened.notify_one();
        }
    };
    let stream = ClaudeStream::new(RunOutcome::default());
    let mut cmd = fake_command("lines", "claude-silence.jsonl");
    let run = run_lines(&mut cmd, "Claude Code", "oi", stream, &ctl, &emit);
    let watch = async {
        // Só depois da ferramenta aberta: o relógio parado andaria antes de o processo escrever a primeira linha.
        opened.notified().await;
        ctl.watch().await
    };
    let started = Instant::now();
    let mut outcome = within(async {
        tokio::select! {
            outcome = run => outcome.unwrap(),
            () = watch => unreachable!(),
        }
    })
    .await;
    // O prazo valeu o de ferramenta aberta, não o curto.
    assert!(started.elapsed() >= Duration::from_millis(400));
    finish_outcome(&mut outcome, &ctl);
    assert_eq!(outcome.cause, Some(FailCause::Stalled { step: Some("Instalando pacotes".into()) }));
    assert!(!outcome.cancelled && outcome.error.is_some());
}

#[tokio::test]
async fn codex_text_and_command() {
    let (ctl, seen) = (RunCtl::new(), Seen::new());
    let stream = CodexStream::new(RunOutcome::default());
    let outcome = within(run_lines(&mut fake_command("lines", "codex-text-command.jsonl"), "Codex", "oi", stream, &ctl, &seen.emit(&ctl))).await.unwrap();
    assert_eq!((outcome.session.as_deref(), outcome.error.as_deref()), (Some("fake-thread-1"), None));
    assert_eq!((outcome.input_tokens, outcome.output_tokens), (Some(200), Some(30)));
    assert_eq!(seen.text(), "Encontrei 2 pastas.");
    let tools = seen.of("tool");
    assert_eq!(tools.iter().map(|t| t["status"].as_str().unwrap()).collect::<Vec<_>>(), ["running", "done"]);
}

#[tokio::test]
async fn codex_usage_limit_has_its_cause() {
    let (ctl, seen) = (RunCtl::new(), Seen::new());
    let stream = CodexStream::new(RunOutcome::default());
    let outcome = within(run_lines(&mut fake_command("lines", "codex-usage-limit.jsonl"), "Codex", "oi", stream, &ctl, &seen.emit(&ctl))).await.unwrap();
    assert_eq!(outcome.cause, Some(FailCause::UsageLimit { resets_at: None }));
    assert!(outcome.error.as_deref().is_some_and(|e| e.contains("usage limit")));
}

/// O mesmo comando falhando 4 vezes: a execução para na hora (o agente falso ficaria calado por 10 minutos).
#[tokio::test]
async fn codex_loop_is_stopped() {
    let (ctl, seen) = (RunCtl::new(), Seen::new());
    let stream = CodexStream::new(RunOutcome::default());
    let mut outcome =
        within(run_lines(&mut fake_command("lines", "codex-repeated-failure.jsonl"), "Codex", "oi", stream, &ctl, &seen.emit(&ctl))).await.unwrap();
    finish_outcome(&mut outcome, &ctl);
    assert_eq!(outcome.cause, Some(FailCause::Stalled { step: Some("Remove-Item X:\\nada".into()) }));
    assert!(!outcome.cancelled);
}

#[tokio::test]
async fn acp_text_tool_and_permission() {
    let (ctl, seen) = (RunCtl::new(), Seen::new());
    let workspace = std::env::temp_dir();
    let outcome = within(acp::run_acp_with(
        &mut fake_command("acp", "acp-text-tool-permission.jsonl"),
        &request(AgentId::Copilot, None),
        &workspace,
        &[],
        &ctl,
        &seen.emit(&ctl),
    ))
    .await
    .unwrap();
    assert_eq!((outcome.session.as_deref(), outcome.error.as_deref(), outcome.session_lost), (Some(SESSION), None, false));
    assert_eq!((outcome.input_tokens, outcome.output_tokens), (Some(10), Some(5)));
    // A permissão chegou à tela, a pessoa permitiu e o agente recebeu a opção de permitir.
    assert_eq!(seen.of("permission")[0]["title"], "Get-Date");
    assert_eq!(seen.text(), "Vou conferir. (allow) Pronto.");
    let tools = seen.of("tool");
    assert_eq!(tools.iter().map(|t| t["status"].as_str().unwrap()).collect::<Vec<_>>(), ["running", "done"]);
}

/// A sessão pedida não pôde ser retomada (o agente não sabe retomar): a execução segue numa nova e avisa.
#[tokio::test]
async fn acp_lost_session_is_reported() {
    let (ctl, seen) = (RunCtl::new(), Seen::new());
    let workspace = std::env::temp_dir();
    let outcome = within(acp::run_acp_with(
        &mut fake_command("acp", "acp-text-tool-permission.jsonl"),
        &request(AgentId::Copilot, Some("sessao-antiga")),
        &workspace,
        &[],
        &ctl,
        &seen.emit(&ctl),
    ))
    .await
    .unwrap();
    assert!(outcome.session_lost);
    assert_eq!(outcome.session.as_deref(), Some(SESSION));
    assert_eq!(seen.of("notice").len(), 1);
}

#[tokio::test]
async fn acp_sign_in_refused() {
    let (ctl, seen) = (RunCtl::new(), Seen::new());
    let workspace = std::env::temp_dir();
    let result =
        within(acp::run_acp_with(&mut fake_command("acp", "acp-sign-in.jsonl"), &request(AgentId::Copilot, None), &workspace, &[], &ctl, &seen.emit(&ctl)))
            .await;
    assert!(matches!(result, Err(RunError::SignInAgain)));
}

/// Calado depois do primeiro texto: o vigia para a execução no prazo sem ferramenta aberta (aqui encurtado) e o agente
/// recebe o `session/cancel`.
#[tokio::test]
async fn acp_silence_is_stopped() {
    let (ctl, seen) = (RunCtl::with_stall_limits(Duration::from_millis(100), Duration::from_millis(400)), Seen::new());
    let spoke = tokio::sync::Notify::new();
    let emit = seen.emit(&ctl);
    let emit = |e: AgentEvent| {
        let text = matches!(e, AgentEvent::Text { .. });
        emit(e);
        if text {
            spoke.notify_one();
        }
    };
    let workspace = std::env::temp_dir();
    let mut cmd = fake_command("acp", "acp-silence.jsonl");
    let req = request(AgentId::Copilot, None);
    let run = acp::run_acp_with(&mut cmd, &req, &workspace, &[], &ctl, &emit);
    let watch = async {
        spoke.notified().await;
        ctl.watch().await
    };
    let mut outcome = within(async {
        tokio::select! {
            outcome = run => outcome.unwrap(),
            () = watch => unreachable!(),
        }
    })
    .await;
    finish_outcome(&mut outcome, &ctl);
    assert_eq!(outcome.cause, Some(FailCause::Stalled { step: None }));
}
