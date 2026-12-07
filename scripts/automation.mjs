// Automação do app de verdade (perfil de dev) pelo protocolo de depuração do WebView2 (CDP), com o playwright-core.
// Para quem testa à mão e para agentes de código: ver a árvore acessível, tirar print, navegar, rodar o axe.
//
//   npm run app:automation -- launch                 sobe "npm run tauri:dev" com a porta de depuração e espera o CDP
//   npm run app:automation -- snapshot               árvore acessível (YAML) da janela
//   npm run app:automation -- screenshot [arquivo]   print em .automation/ (padrão screenshot.png)
//   npm run app:automation -- goto <rota>            troca de tela: configuracoes, marketplace/mcps, acao/<id>...
//   npm run app:automation -- axe                    relatório de acessibilidade (axe-core); sai com 1 se houver violações
//   npm run app:automation -- click --role=button --name="Configurações" --allow-mutations
//   npm run app:automation -- type --role=textbox --name="Mensagem" --text="oi" --allow-mutations
//   npm run app:automation -- stop                   fecha o app que o launch abriu
//
// Opções: --port=<porta> (padrão 9333, ou OPENDOO_CDP_PORT). Saídas em .automation/ (fora do git).
//
// No OpenDoo toda ação é real: um clique pode mandar arquivo para a Lixeira ou gastar a cota de uma IA. Por isso
// click e type só rodam com --allow-mutations. A porta de depuração só existe no processo que o launch abre (variável
// de ambiente), nunca no config do Tauri, e qualquer programa do computador consegue usá-la enquanto o app estiver
// aberto: feche com "stop" ao terminar.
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
/** Comandos que agem na tela como a pessoa: só com --allow-mutations. */
export const MUTATIONS = new Set(["click", "type"]);

export class UsageError extends Error {}

/** Lê a linha de comando. Lança UsageError com o que falta; não toca em nada. */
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

/** A trava: clique e digitação são ações reais no OpenDoo. */
export function assertAllowed({ command, allowMutations }) {
  if (MUTATIONS.has(command) && !allowMutations) {
    throw new UsageError(`"${command}" age no app como a pessoa (pode mudar arquivos ou gastar cota de IA). Repita com --allow-mutations se é isso mesmo.`);
  }
}

/** "configuracoes", "/configuracoes" e "#/configuracoes" viram "#/configuracoes" (rotas de src/lib/router.ts). */
export function routeHash(route) {
  return `#/${String(route).replace(/^#?\/?/, "")}`;
}

/** Caminho de saída: relativo vai para .automation/; nada fora do repositório. */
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
  // A árvore inteira: npm → tauri dev → vite + OpenDoo.exe.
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
