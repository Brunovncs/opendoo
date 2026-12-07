// Liga os hooks versionados em .githooks (git config core.hooksPath .githooks). Roda no "prepare", ou seja, a cada
// npm install. Fora de um repositório git (pacote baixado) e na CI não faz nada.
import { spawnSync } from "node:child_process";

const git = (...args) => spawnSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

if (process.env.CI) process.exit(0);
const top = git("rev-parse", "--show-toplevel");
if (top.status !== 0) process.exit(0);

const current = git("config", "--get", "core.hooksPath").stdout?.trim();
if (current === ".githooks") process.exit(0);
if (current) {
  console.warn(`core.hooksPath já aponta para "${current}"; os hooks do OpenDoo (.githooks) não foram ligados.`);
  process.exit(0);
}
const set = spawnSync("git", ["config", "core.hooksPath", ".githooks"], { cwd: top.stdout.trim(), stdio: "inherit" });
if (set.status !== 0) process.exit(set.status ?? 1);
console.log("Hooks do git ligados a partir de .githooks (pre-commit).");
