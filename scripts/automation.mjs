// Automação do app de dev pelo CDP do WebView2 (playwright-core). Saídas em .automation/.
//   npm run app:automation -- launch | snapshot | screenshot [arquivo] | goto <rota> | axe | stop
//   npm run app:automation -- click|type --role=... --name=... [--text=...] --allow-mutations
// A porta CDP fica aberta a qualquer programa enquanto o app roda: feche com "stop" ao terminar.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const OUT_DIR = join(root, ".automation");
export const DEFAULT_PORT = 9333;
const PID_FILE = join(OUT_DIR, "app.pid");
const APP_ORIGINS = ["http://127.0.0.1:1420", "http://tauri.localhost", "https://tauri.localhost", "tauri://localhost"];

export const COMMANDS = ["launch", "stop", "snapshot", "screenshot", "goto", "click", "type", "axe"];
export const MUTATIONS = new Set(["click", "type"]);

export class UsageError extends Error {}

export function parseCommand(argv, env = {}) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    strict: true,
    options: {
      port: { type: "string" },
      role: { type: "string" },
      name: { type: "string" },
      text: { type: "string" },
      timeout: { type: "string" },
      "allow-mutations": { type: "boolean", default: false },
    },
  });
  const [command, ...rest] = positionals;
  if (!command || !COMMANDS.includes(command)) throw new UsageError(`comando desconhecido: ${command ?? "(nenhum)"}. Use: ${COMMANDS.join(", ")}`);
  const portText = values.port ?? env.OPENDOO_CDP_PORT ?? String(DEFAULT_PORT);
  const port = Number(portText);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new UsageError(`porta inválida: ${portText}`);
  const timeoutMs = values.timeout === undefined ? undefined : Number(values.timeout);
  if (timeoutMs !== undefined && !(timeoutMs > 0)) throw new UsageError(`--timeout inválido: ${values.timeout}`);
  const parsed = { command, port, timeoutMs, allowMutations: values["allow-mutations"], role: values.role, name: values.name, text: values.text, arg: rest[0] };
  if (command === "goto" && !parsed.arg) throw new UsageError("goto precisa da rota: goto configuracoes");
  if (MUTATIONS.has(command) && (!parsed.role || !parsed.name)) throw new UsageError(`${command} precisa de --role e --name (papel e nome acessível)`);
  if (command === "type" && parsed.text === undefined) throw new UsageError("type precisa de --text");
  assertAllowed(parsed);
  return parsed;
}

export function assertAllowed({ command, allowMutations }) {
  if (MUTATIONS.has(command) && !allowMutations) {
    throw new UsageError(`"${command}" age no app como a pessoa (pode mudar arquivos ou gastar cota de IA). Repita com --allow-mutations se é isso mesmo.`);
  }
}

export function routeHash(route) {
  return `#/${String(route).replace(/^#?\/?/, "")}`;
}

export function outputPath(file, fallback) {
  const path = isAbsolute(file ?? "") ? file : join(OUT_DIR, file ?? fallback);
  const full = resolve(path);
  if (!full.startsWith(resolve(root) + sep)) throw new UsageError(`saída fora do repositório: ${file}`);
  return full;
}

const cdpUrl = port => `http://127.0.0.1:${port}`;

async function cdpReady(port) {
  try {
    const res = await fetch(`${cdpUrl(port)}/json/version`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function launch({ port, timeoutMs = 15 * 60_000 }) {
  if (await cdpReady(port)) {
    console.log(`Já há um app escutando em ${cdpUrl(port)}.`);
    return;
  }
  const scripts = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts ?? {};
  if (!scripts["tauri:dev"]) throw new UsageError('package.json não tem o script "tauri:dev" (o perfil de dev, src-tauri/tauri.dev.conf.json).');
  mkdirSync(OUT_DIR, { recursive: true });
  const log = openSync(join(OUT_DIR, "app.log"), "w");
  const extra = process.env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS;
  const child = spawn("npm run tauri:dev", {
    cwd: root,
    shell: true,
    detached: true,
    windowsHide: true,
    stdio: ["ignore", log, log],
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: [extra, `--remote-debugging-port=${port}`].filter(Boolean).join(" ") },
  });
  writeFileSync(PID_FILE, String(child.pid));
  child.unref();
  console.log(`Compilando e abrindo o app de dev (log em .automation/app.log)...`);
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await cdpReady(port)) {
      console.log(`Pronto: ${cdpUrl(port)}. Feche com "npm run app:automation -- stop".`);
      return;
    }
    if (child.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 2000));
  }
  throw new Error("O app não abriu a porta de depuração a tempo. Veja .automation/app.log.");
}

function stop() {
  if (!existsSync(PID_FILE)) {
    console.log("Nenhum app aberto pelo launch.");
    return;
  }
  const pid = readFileSync(PID_FILE, "utf8").trim();
  spawnSync("taskkill", ["/PID", pid, "/T", "/F"], { stdio: "inherit" });
  rmSync(PID_FILE, { force: true });
}

async function connect(port) {
  if (!(await cdpReady(port))) throw new Error(`Nada escutando em ${cdpUrl(port)}. Rode "npm run app:automation -- launch" antes.`);
  const { chromium } = await import("playwright-core");
  const browser = await chromium.connectOverCDP(cdpUrl(port));
  const pages = browser.contexts().flatMap(c => c.pages());
  const page = pages.find(p => APP_ORIGINS.some(o => p.url().startsWith(o)));
  if (!page) {
    await browser.close();
    throw new Error(`A janela do OpenDoo não apareceu entre as páginas: ${pages.map(p => p.url()).join(", ") || "(nenhuma)"}`);
  }
  return { browser, page };
}

async function axe(page) {
  const { default: axeCore } = await import("axe-core");
  // Avaliado pelo CDP, fora da CSP da página (script-src 'self' recusaria um <script> injetado).
  await page.evaluate(axeCore.source);
  const results = await page.evaluate(() => globalThis.axe.run(document, { resultTypes: ["violations"] }));
  const file = outputPath(undefined, "axe.json");
  writeFileSync(file, JSON.stringify(results.violations, null, 2));
  for (const v of results.violations) {
    console.log(`${v.impact ?? "?"}  ${v.id}: ${v.help} (${v.nodes.length})`);
    for (const node of v.nodes.slice(0, 3)) console.log(`    ${node.target.join(" ")}`);
  }
  console.log(`${results.violations.length} violações. Relatório: ${file}`);
  return results.violations.length ? 1 : 0;
}

async function run(cmd) {
  if (cmd.command === "launch") return void (await launch(cmd));
  if (cmd.command === "stop") return void stop();
  const { browser, page } = await connect(cmd.port);
  const timeout = cmd.timeoutMs ?? 10_000;
  try {
    switch (cmd.command) {
      case "snapshot": {
        const tree = await page.locator("body").ariaSnapshot({ timeout });
        mkdirSync(OUT_DIR, { recursive: true });
        writeFileSync(outputPath(undefined, "snapshot.yml"), tree);
        console.log(tree);
        return 0;
      }
      case "screenshot": {
        const file = outputPath(cmd.arg, "screenshot.png");
        mkdirSync(dirname(file), { recursive: true });
        await page.screenshot({ path: file, timeout });
        console.log(file);
        return 0;
      }
      case "goto": {
        await page.evaluate(hash => (window.location.hash = hash), routeHash(cmd.arg));
        console.log(page.url());
        return 0;
      }
      case "click":
        await page.getByRole(cmd.role, { name: cmd.name, exact: true }).click({ timeout });
        return 0;
      case "type":
        await page.getByRole(cmd.role, { name: cmd.name, exact: true }).fill(cmd.text, { timeout });
        return 0;
      case "axe":
        mkdirSync(OUT_DIR, { recursive: true });
        return await axe(page);
    }
  } finally {
    // Só desconecta: o app continua aberto.
    await browser.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = (await run(parseCommand(process.argv.slice(2), process.env))) ?? 0;
  } catch (e) {
    console.error(e instanceof UsageError ? `uso: ${e.message}` : (e?.message ?? e));
    process.exitCode = e instanceof UsageError ? 2 : 1;
  }
}
