// Canário dos agentes que o OpenDoo instala (src-tauri/src/agent_install.rs): baixa a versão mais nova de cada um pelo
// mesmo caminho do app (npm com sha512, release do GitHub com sha256, registro ACP da Cursor), roda "--version" e, no
// Claude Code, uma conversa de verdade em stream-json contra um servidor de modelo falso local (ANTHROPIC_BASE_URL).
// Nenhuma conta, nenhuma chave real, nenhuma cota. Roda no Windows (canary.yml, a cada 6 h).
//
//   node scripts/agent-cli-canary.mjs                         todos
//   node scripts/agent-cli-canary.mjs --only=codex,opencode   só esses
//   node scripts/agent-cli-canary.mjs --resolve-only          só descobre versão e endereço, sem baixar
//
// Relatório em .automation/canary/report.json. Sai com 1 se algum falhar. Uma versão quebrada vai para
// agent-blocklist.json na main, e o app deixa de oferecê-la.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const NPM = "https://registry.npmjs.org";
const CURSOR_REGISTRY = "https://raw.githubusercontent.com/agentclientprotocol/registry/main/cursor/agent.json";
const TAR = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";

async function getJson(url) {
  const headers = { accept: "application/json", "user-agent": "opendoo-canary" };
  if (url.startsWith("https://api.github.com/") && process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${url} respondeu ${res.status}`);
  return res.json();
}

async function npmArtifact(pkg, version, exe) {
  const meta = await getJson(`${NPM}/${pkg.replace("/", "%2f")}/${version}`);
  const integrity = String(meta.dist?.integrity ?? "").split(" ").find(h => h.startsWith("sha512-"));
  if (!integrity) throw new Error(`${pkg}@${meta.version} sem sha512 publicado`);
  return { version: meta.version, url: meta.dist.tarball, hash: { algorithm: "sha512", base64: integrity.slice(7) }, exe };
}

/** Como o resolve() de agent_install.rs: o que o app baixaria agora num Windows x64. */
const AGENTS = {
  "claude-code": () => npmArtifact("@anthropic-ai/claude-code-win32-x64", "latest", ["claude.exe"]),
  codex: async () => {
    const { version } = await getJson(`${NPM}/@openai%2fcodex/latest`);
    return { ...(await npmArtifact("@openai/codex", `${version}-win32-x64`, ["codex.exe"])), version };
  },
  copilot: () => npmArtifact("@github/copilot-win32-x64", "latest", ["copilot.exe"]),
  opencode: () => npmArtifact("opencode-windows-x64", "latest", ["opencode.exe"]),
  antigravity: async () => {
    const release = await getJson("https://api.github.com/repos/google-antigravity/antigravity-cli/releases/latest");
    const asset = (release.assets ?? []).find(a => a.name === "agy_cli_windows_x64.zip");
    if (!asset) throw new Error(`o release ${release.tag_name} não tem agy_cli_windows_x64.zip`);
    if (!String(asset.digest ?? "").startsWith("sha256:")) throw new Error(`o release ${release.tag_name} não publica o sha256`);
    return { version: release.tag_name, url: asset.browser_download_url, hash: { algorithm: "sha256", hex: asset.digest.slice(7) }, exe: ["agy.exe", "antigravity.exe"] };
  },
  cursor: async () => {
    const entry = await getJson(CURSOR_REGISTRY);
    const url = entry.distribution?.binary?.["windows-x86_64"]?.archive;
    if (!url) throw new Error("o registro ACP não tem a Cursor para windows-x86_64");
    if (new URL(url).host !== "downloads.cursor.com" || !url.endsWith(".zip")) throw new Error(`endereço ou formato inesperado: ${url}`);
    // A Cursor não publica hash (o app também baixa sem conferir).
    return { version: entry.version, url, hash: null, exe: ["cursor-agent.cmd"] };
  },
};

async function download(artifact, file) {
  const res = await fetch(artifact.url, { headers: { "user-agent": "opendoo-canary" }, signal: AbortSignal.timeout(10 * 60_000) });
  if (!res.ok) throw new Error(`download ${artifact.url}: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  writeFileSync(file, bytes);
  if (!artifact.hash) return;
  const digest = createHash(artifact.hash.algorithm).update(bytes);
  const ok = artifact.hash.base64 ? digest.digest("base64") === artifact.hash.base64 : digest.digest("hex") === artifact.hash.hex.toLowerCase();
  if (!ok) throw new Error(`o ${artifact.hash.algorithm} do arquivo baixado não bate com o publicado`);
}

function find(dir, names) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (names.includes(entry.toLowerCase())) return path;
    if (statSync(path).isDirectory()) {
      const inner = find(path, names);
      if (inner) return inner;
    }
  }
  return null;
}

/** Roda um programa com tempo-limite; devolve código, saída e erro. Nunca lança. */
function run(cmd, args, { env, cwd, timeoutMs = 120_000, input } = {}) {
  return new Promise(done => {
    const child = spawn(cmd, args, { env, cwd, shell: cmd.endsWith(".cmd"), windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", d => (stdout += d));
    child.stderr.on("data", d => (stderr += d));
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on("error", e => (stderr += String(e)));
    child.on("close", code => {
      clearTimeout(timer);
      done({ code, stdout, stderr });
    });
    child.stdin.end(input ?? "");
  });
}

/** Ambiente sem as contas e chaves de quem roda: perfil, AppData e configs dos agentes numa pasta vazia. */
function hermeticEnv(home, extra = {}) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/(_API_KEY|_TOKEN|_SECRET|_PASSWORD)$/i.test(k) || /^(ANTHROPIC|OPENAI|CLAUDE|CODEX|GEMINI|COPILOT|GH|GITHUB|CURSOR|OPENCODE)_/i.test(k)) continue;
    env[k] = v;
  }
  for (const dir of ["AppData/Roaming", "AppData/Local", ".config"]) mkdirSync(join(home, dir), { recursive: true });
  return {
    ...env,
    HOME: home,
    USERPROFILE: home,
    APPDATA: join(home, "AppData", "Roaming"),
    LOCALAPPDATA: join(home, "AppData", "Local"),
    XDG_CONFIG_HOME: join(home, ".config"),
    CLAUDE_CONFIG_DIR: join(home, ".claude"),
    CODEX_HOME: join(home, ".codex"),
    ...extra,
  };
}

function sse(res, events) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  for (const [event, data] of events) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  res.end();
}

const message = model => ({ id: "msg_canary", type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } });

/** Um servidor da API de mensagens da Anthropic que responde "ok" em streaming, só em 127.0.0.1. */
function fakeAnthropic() {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", d => (body += d));
    req.on("end", () => {
      const path = new URL(req.url ?? "/", "http://x").pathname;
      if (req.method === "POST" && path.endsWith("/messages/count_tokens")) {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ input_tokens: 10 }));
      }
      if (req.method !== "POST" || !path.endsWith("/messages")) {
        res.writeHead(404, { "content-type": "application/json" });
        return res.end(JSON.stringify({ type: "error", error: { type: "not_found_error", message: path } }));
      }
      let request = {};
      try {
        request = JSON.parse(body);
      } catch {}
      const model = request.model ?? "claude-canary";
      if (!request.stream) {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ ...message(model), content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" }));
      }
      sse(res, [
        ["message_start", { type: "message_start", message: message(model) }],
        ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
        ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ok" } }],
        ["content_block_stop", { type: "content_block_stop", index: 0 }],
        ["message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } }],
        ["message_stop", { type: "message_stop" }],
      ]);
    });
  });
  return new Promise(ready => server.listen(0, "127.0.0.1", () => ready(server)));
}

/** O formato que agents/claude.rs lê: linhas JSON com o init do sistema, a mensagem do assistente e o resultado. */
async function claudeSmoke(exe, home) {
  const server = await fakeAnthropic();
  try {
    const env = hermeticEnv(home, {
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`,
      ANTHROPIC_API_KEY: "sk-ant-canary-fake",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      DISABLE_AUTOUPDATER: "1",
    });
    const r = await run(exe, ["-p", "Responda só: ok", "--output-format", "stream-json", "--verbose"], { env, cwd: home, timeoutMs: 180_000 });
    const lines = r.stdout.split(/\r?\n/).filter(Boolean).map(line => {
      try {
        return JSON.parse(line);
      } catch {
        return { unparsed: line };
      }
    });
    const problems = [];
    if (r.code !== 0) problems.push(`saiu com ${r.code}: ${r.stderr.slice(-500)}`);
    if (lines.some(l => l.unparsed)) problems.push("linha que não é JSON no stream-json");
    if (!lines.some(l => l.type === "system" && l.subtype === "init")) problems.push('sem {"type":"system","subtype":"init"}');
    if (!lines.some(l => l.type === "assistant")) problems.push('sem {"type":"assistant"}');
    const result = lines.find(l => l.type === "result");
    if (!result) problems.push('sem {"type":"result"}');
    else if (result.is_error || !String(result.result ?? "").includes("ok")) problems.push(`resultado inesperado: ${JSON.stringify(result).slice(0, 300)}`);
    if (problems.length) throw new Error(problems.join("; "));
  } finally {
    server.close();
  }
}

async function check(id, { resolveOnly, work }) {
  const out = { id, ok: false, step: "resolve" };
  try {
    const artifact = await AGENTS[id]();
    Object.assign(out, { version: artifact.version, url: artifact.url });
    if (resolveOnly) return { ...out, ok: true };
    const dir = join(work, id);
    mkdirSync(dir, { recursive: true });
    const archive = join(dir, artifact.url.endsWith(".zip") ? "pacote.zip" : "pacote.tgz");
    out.step = "download";
    await download(artifact, archive);
    out.step = "extract";
    const files = join(dir, "files");
    mkdirSync(files, { recursive: true });
    const x = await run(TAR, ["-xf", archive, "-C", files]);
    if (x.code !== 0) throw new Error(`tar: ${x.stderr.slice(-300)}`);
    const exe = find(files, artifact.exe);
    if (!exe) throw new Error(`o pacote não tem ${artifact.exe.join(" nem ")}`);
    const home = join(dir, "home");
    out.step = "--version";
    const v = await run(exe, ["--version"], { env: hermeticEnv(home), cwd: home, timeoutMs: 60_000 });
    if (v.code !== 0) throw new Error(`--version saiu com ${v.code}: ${(v.stderr || v.stdout).slice(-300)}`);
    out.reported = v.stdout.trim().split(/\r?\n/)[0];
    if (!/\d+\.\d+/.test(out.reported)) throw new Error(`--version não mostrou uma versão: ${out.reported}`);
    if (id === "claude-code") {
      out.step = "stream-json";
      await claudeSmoke(exe, home);
    }
    return { ...out, ok: true, step: "done" };
  } catch (e) {
    return { ...out, error: e?.message ?? String(e) };
  }
}

const { values } = parseArgs({ options: { only: { type: "string" }, "resolve-only": { type: "boolean", default: false } } });
const ids = values.only ? values.only.split(",").map(s => s.trim()) : Object.keys(AGENTS);
const unknown = ids.filter(id => !AGENTS[id]);
if (unknown.length) {
  console.error(`agente desconhecido: ${unknown.join(", ")}. Conhecidos: ${Object.keys(AGENTS).join(", ")}`);
  process.exit(2);
}
const work = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), "opendoo-canary-"));
const results = [];
for (const id of ids) {
  const r = await check(id, { resolveOnly: values["resolve-only"], work });
  console.log(`${r.ok ? "ok  " : "FALHOU"} ${id} ${r.version ?? ""} ${r.ok ? (r.reported ?? "") : `(${r.step}) ${r.error}`}`);
  results.push(r);
}
const reportDir = join(root, ".automation", "canary");
mkdirSync(reportDir, { recursive: true });
writeFileSync(join(reportDir, "report.json"), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
if (existsSync(work)) rmSync(work, { recursive: true, force: true });
process.exitCode = results.every(r => r.ok) ? 0 : 1;
