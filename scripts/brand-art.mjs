// Gera as imagens de marca do OpenDoo em docs/brand: o logotipo (ícone + nome em Geist) para fundo claro e escuro, e a
// prévia social do GitHub (1280x640), que é enviada à mão em Settings > Social preview do repositório.
//
//   node scripts/brand-art.mjs
//
// Desenha em HTML e fotografa com um navegador Chromium em modo headless (Brave, Chrome ou Edge, o primeiro que achar).
// A fonte vem do @fontsource/geist, embutida no HTML, então o resultado não depende das fontes instaladas. As linhas vêm
// de src/components/brand/lines.ts, importado direto (o Node 22.18+ lê TypeScript sem compilar).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parallelPaths } from "../src/components/brand/lines.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "docs", "brand");
mkdirSync(out, { recursive: true });

const browsers = [
  "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe",
  `${process.env.LOCALAPPDATA}/BraveSoftware/Brave-Browser/Application/brave.exe`,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
];
const browser = browsers.find(existsSync);
if (!browser) throw new Error("Nenhum navegador Chromium encontrado (Brave, Chrome ou Edge).");

const font = weight => readFileSync(join(root, "node_modules/@fontsource/geist/files", `geist-latin-${weight}-normal.woff2`)).toString("base64");
const fonts = [400, 600].map(w => `@font-face{font-family:Geist;font-weight:${w};src:url(data:font/woff2;base64,${font(w)}) format("woff2")}`).join("");
const icon = readFileSync(join(root, "src-tauri/app-icon.svg"), "utf8").replace(/width="1024" height="1024" /, "");

const SIGNATURE = "#ffeaa7", SIDE = "#d4b65a", INK = "#2a2205";

const logo = (ink, bg) => `<div style="display:flex;align-items:center;gap:18px;padding:20px 28px;height:100vh;box-sizing:border-box;background:${bg}">
  <div style="width:72px;height:72px">${icon}</div>
  <span style="font:600 60px/1 Geist;letter-spacing:-.035em;color:${ink}">OpenDoo</span></div>`;

// As linhas da marca (D-020): a primeira baunilha, as paralelas grafite, com a mesma geometria do app.
const LINE_COLORS = [SIGNATURE, "#444444", "#383838"];
const lineGroup = (points, count, gap) => parallelPaths(points, count, gap).map((d, i) => `<path d="${d}" fill="none" stroke="${LINE_COLORS[i]}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
const socialLines = `<svg viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:0;width:100%;height:100%">${lineGroup([[240, -30], [330, 60], [440, 96], [560, 104], [660, 100]], 3, 20)}${lineGroup([[-40, 250], [120, 262], [280, 290], [420, 284], [520, 258], [650, 244]], 2, 22)}</svg>`;

const keys = ["Why is my PC slow?", "Is this message a scam?", "Free up disk space", "Check my drivers", "Was my password leaked?", "Weather forecast"];
const social = `<div style="position:relative;height:100vh;box-sizing:border-box;background:#141414;color:#f2f2f2;padding:88px 96px;display:grid;align-content:space-between">
  ${socialLines}
  <div style="position:relative">
    <div style="display:flex;align-items:center;gap:20px"><div style="width:84px;height:84px">${icon}</div><span style="font:600 68px/1 Geist;letter-spacing:-.035em">OpenDoo</span></div>
    <p style="font:400 34px/1.3 Geist;letter-spacing:-.02em;color:#bdbdbd;margin:28px 0 0">Make AI actually do things.</p>
  </div>
  <div style="position:relative;display:flex;flex-wrap:wrap;gap:14px">${keys.map((k, i) => i === 2
    ? `<span style="font:600 25px/1 Geist;padding:20px 26px;border-radius:20px;background:${SIGNATURE};color:${INK};border:1px solid ${SIDE};border-bottom-width:3px;transform:translateY(5px)">${k}</span>`
    : `<span style="font:400 25px/1 Geist;padding:20px 26px;border-radius:20px;background:#2a2a2a;border:1px solid #333;border-bottom:8px solid #050505">${k}</span>`).join("")}</div></div>`;

const page = body => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fonts}html,body{margin:0;background:transparent}</style></head><body>${body}</body></html>`;

function shoot(name, body, width, height, scale) {
  const html = join(tmpdir(), `opendoo-brand-${name}.html`);
  writeFileSync(html, page(body));
  execFileSync(browser, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000",
    `--force-device-scale-factor=${scale}`, `--window-size=${width},${height}`, `--screenshot=${join(out, `${name}.png`)}`,
    "--virtual-time-budget=2000", pathToFileURL(html).href,
  ], { stdio: "ignore" });
  rmSync(html);
  console.log(`docs/brand/${name}.png`);
}

shoot("logo-light", logo("#151515", "transparent"), 420, 112, 2);
shoot("logo-dark", logo("#f2f2f2", "transparent"), 420, 112, 2);
shoot("social-preview", social, 1280, 640, 1);
