// Grava uma sessão de um agente de verdade como fixture para os testes de ponta a ponta do Rust
// (src-tauri/tests/fixtures/*.jsonl, repetidos pelo agente falso de src-tauri/src/agents/fakes.rs).
//
// ATENÇÃO: roda o agente com a SUA conta e gasta o SEU plano ou créditos. Por isso exige --use-my-plan.
//
//   node scripts/record-agent-session.mjs claude <nome> --use-my-plan [--exe claude] [--prompt "..."]
//   node scripts/record-agent-session.mjs codex  <nome> --use-my-plan [--exe codex]  [--prompt "..."]
//   node scripts/record-agent-session.mjs acp    <nome> --use-my-plan --exe <agente> [--args "--acp --stdio"] [--prompt "..."]
//
// claude e codex: grava as linhas do stdout (stream-json / JSONL). acp: faz initialize, session/new e session/prompt,
// recusa todo pedido de permissão (nada muda no computador) e grava o que o agente manda depois do prompt, mais a
// resposta como `{"fake":"prompt_result"}`. Tudo passa por `redact` e depois por `assertRedacted`, que recusa gravar
// se sobrar a pasta do usuário, o nome dele, o do computador, um e-mail ou algo com cara de chave.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { hostname, homedir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = join(root, "src-tauri", "tests", "fixtures");
const DEFAULT_PROMPT = "Liste os arquivos da pasta atual e diga quantos são. Não mude nada.";
const SECRET_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bsk-ant-[A-Za-z0-9_-]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
  /\b[A-Fa-f0-9]{40,}\b/g,
];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** As formas em que a pasta do usuário aparece num JSON: com `\`, com `\\` (escapada) e com `/`. */
function homeForms(home) {
  const plain = home.replace(/\//g, "\\");
  return [plain.replace(/\\/g, "\\\\"), plain, plain.replace(/\\/g, "/")];
}

export function redact(text, { home = homedir(), user = userInfo().username, host = hostname() } = {}) {
  let out = text;
  for (const form of homeForms(home)) {
    const fake = form.includes("\\\\") ? "C:\\\\Users\\\\pessoa" : form.includes("/") ? "C:/Users/pessoa" : "C:\\Users\\pessoa";
    out = out.replace(new RegExp(escapeRe(form), "gi"), fake);
  }
  for (const pattern of SECRET_PATTERNS) out = out.replace(pattern, "[oculto]");
  out = out.replace(EMAIL, (m) => (m.endsWith("@example.com") ? m : "pessoa@example.com"));
  if (user.length >= 3) out = out.replace(new RegExp(`\\b${escapeRe(user)}\\b`, "gi"), "pessoa");
  if (host.length >= 3) out = out.replace(new RegExp(`\\b${escapeRe(host)}\\b`, "gi"), "PC");
  return out;
}

/** Falha se o texto ainda tiver algo pessoal ou com cara de segredo. */
export function assertRedacted(text, { home = homedir(), user = userInfo().username, host = hostname() } = {}) {
  const problems = [];
  if (homeForms(home).some((f) => text.toLowerCase().includes(f.toLowerCase()))) problems.push("a pasta do usuário");
  if (user.length >= 3 && new RegExp(`\\b${escapeRe(user)}\\b`, "i").test(text)) problems.push("o nome do usuário");
  if (host.length >= 3 && new RegExp(`\\b${escapeRe(host)}\\b`, "i").test(text)) problems.push("o nome do computador");
  if ((text.match(EMAIL) ?? []).some((m) => !m.endsWith("@example.com"))) problems.push("um e-mail");
  if (SECRET_PATTERNS.some((p) => new RegExp(p.source, p.flags.replace("g", "")).test(text))) problems.push("algo com cara de chave");
  if (problems.length) throw new Error(`O fixture ainda tem ${problems.join(", ")}: não gravei.`);
}

function args(argv) {
  const [mode, name, ...rest] = argv;
  const opt = (flag) => {
    const i = rest.indexOf(flag);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  return { mode, name, exe: opt("--exe"), extra: opt("--args"), prompt: opt("--prompt") ?? DEFAULT_PROMPT, consent: rest.includes("--use-my-plan") };
}

function run(exe, argv, input) {
  // Um `.cmd` do npm só abre pelo shell; um `.exe` vai direto, sem o shell mexer nas aspas dos argumentos.
  const child = spawn(exe, argv, { stdio: ["pipe", "pipe", "inherit"], shell: process.platform === "win32" && !/\.exe$/i.test(exe) });
  if (input !== undefined) child.stdin.end(input);
  return child;
}

function collectLines(child) {
  return new Promise((resolve, reject) => {
    let buffer = "";
    child.stdout.on("data", (chunk) => (buffer += chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      const lines = buffer.split(/\r?\n/).filter((l) => l.trim().startsWith("{"));
      if (code) lines.push(JSON.stringify({ fake: "exit", code }));
      resolve(lines);
    });
  });
}

async function recordLines(mode, exe, prompt) {
  const argv =
    mode === "claude"
      ? ["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--permission-mode", "default"]
      : ["exec", "--json", "--skip-git-repo-check", "-c", "sandbox_mode=read-only", "-c", 'approval_policy="never"', "-"];
  return collectLines(run(exe ?? mode, argv, prompt));
}

async function recordAcp(exe, extra, prompt) {
  const child = run(exe, extra ? extra.split(" ") : []);
  const pending = new Map();
  const recorded = [];
  let id = 0;
  let prompting = false;
  let buffer = "";
  const send = (msg) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...msg })}\n`);
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject });
      send({ id, method, params });
    });
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    let at;
    while ((at = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, at).trim();
      buffer = buffer.slice(at + 1);
      if (!line.startsWith("{")) continue;
      const msg = JSON.parse(line);
      if (msg.method === undefined && pending.has(msg.id)) {
        const waiter = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) waiter.reject(new Error(msg.error.message));
        else waiter.resolve(msg.result);
        continue;
      }
      if (prompting) recorded.push(line);
      // Nada muda no computador durante a gravação: toda permissão é recusada.
      if (msg.method === "session/request_permission") {
        const reject = msg.params?.options?.find((o) => String(o.kind).startsWith("reject"));
        send({ id: msg.id, result: { outcome: reject ? { outcome: "selected", optionId: reject.optionId } : { outcome: "cancelled" } } });
      } else if (msg.method !== undefined && msg.id !== undefined) {
        send({ id: msg.id, error: { code: -32601, message: "not offered while recording" } });
      }
    }
  });
  try {
    await request("initialize", { protocolVersion: 1, clientCapabilities: {} });
    const { sessionId } = await request("session/new", { cwd: process.cwd(), mcpServers: [] });
    prompting = true;
    const result = await request("session/prompt", { sessionId, prompt: [{ type: "text", text: prompt }] });
    recorded.push(JSON.stringify({ fake: "prompt_result", result }));
    // O agente falso responde com a sessão dele.
    return recorded.map((l) => l.split(sessionId).join("fake-acp-1"));
  } finally {
    child.kill();
  }
}

async function main() {
  const { mode, name, exe, extra, prompt, consent } = args(process.argv.slice(2));
  if (!["claude", "codex", "acp"].includes(mode) || !/^[a-z0-9-]+$/.test(name ?? "")) {
    console.error("Uso: node scripts/record-agent-session.mjs <claude|codex|acp> <nome-em-minusculas> --use-my-plan [--exe ...] [--args ...] [--prompt ...]");
    process.exit(2);
  }
  if (!consent) {
    console.error("Isto roda o agente com a sua conta e gasta o seu plano. Rode de novo com --use-my-plan se é isso mesmo.");
    process.exit(2);
  }
  if (mode === "acp" && !exe) {
    console.error("No modo acp, diga o agente com --exe.");
    process.exit(2);
  }
  const lines = mode === "acp" ? await recordAcp(exe, extra, prompt) : await recordLines(mode, exe, prompt);
  const text = redact(`${lines.join("\n")}\n`);
  assertRedacted(text);
  const file = join(FIXTURES, `${mode}-${name}.jsonl`);
  writeFileSync(file, text);
  console.log(`Gravado: ${file} (${lines.length} linhas). Revise antes de commitar.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
