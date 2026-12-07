import type { ChoiceGroup, ChoiceItem, Tone, Visual } from "@/data/types";
import { locale, texts } from "@/i18n";
import { agenticdiskVisuals } from "./fromAgenticdisk";
import { openMeteoVisuals } from "./fromOpenMeteo";
import { searchVisuals } from "./fromSearch";
import { folderName, programName } from "./names";

const t = texts({
  en: {
    disk: (unit: string) => `Disk ${unit}`,
    freeOf: (free: string, total: string) => `${free} free of ${total}`,
    memory: "Memory",
    memoryInUse: (used: string, total: string) => `${used} of ${total} in use`,
    yourComputerNow: "Your computer right now",
    heavyNow: "What's using the most memory right now",
    startup: "Open when Windows starts",
    activeOf: (active: number, total: number) => `${active} active of ${total}`,
    showing: (n: number) => `, showing ${n}`,
    topCrash: (program: string, times: number) => ` The program that closed with an error most often was ${program} (${times} times in 30 days).`,
    noBlueScreens: (days: number) => `No blue screens in the last ${days} days`,
    noCrashDetail: (top: string) => `Windows hasn't frozen or shut down on its own.${top}`,
    blueScreens: (n: number) => (n === 1 ? "1 blue screen" : `${n} blue screens`),
    unexpectedShutdowns: (n: number) => (n === 1 ? "1 unexpected shutdown" : `${n} unexpected shutdowns`),
    problemsTitle: (parts: string[], days: number) => `${parts.join(" and ")} in the last ${days} days`,
    notNormal: (top: string) => `This isn't normal and is worth looking into.${top}`,
    yourFolders: "Your folders",
    measuredTotal: (size: string) => `${size} adding up the measured folders`,
    largestFiles: "Largest files",
    unusedFor: (days: number) => ` · unused for ${days} days`,
    oldInstallers: "Old installers in Downloads",
    oldInstallersHint: "Downloaded more than 90 days ago.",
    bigFiles: "Your largest files",
    bigFilesHint: "Nothing here comes checked.",
    untouched: (days: number) => `untouched for ${days} days`,
    inRecycleBin: (n: number, size: string) => `${n === 1 ? "1 file" : `${n} files`} in the Recycle Bin${size ? ` · ${size}` : ""}`,
    spaceComesBack: "The space comes back when you empty the Recycle Bin. Until then, you can restore them.",
    notMoved: (n: number) => (n === 1 ? "1 file couldn't be moved." : `${n} files couldn't be moved.`),
    timeToInternet: "Time to reach the internet",
    failedOf: (fails: number, tries: number) => `${fails} of ${tries} failed`,
    average: (ms: number) => `${ms} ms on average`,
    failed: "Failed",
    slow: "Slow",
    normal: "Normal",
  },
  "pt-BR": {
    disk: (unit: string) => `Disco ${unit}`,
    freeOf: (free: string, total: string) => `${free} livres de ${total}`,
    memory: "Memória",
    memoryInUse: (used: string, total: string) => `${used} de ${total} em uso`,
    yourComputerNow: "Seu computador agora",
    heavyNow: "O que mais usa memória agora",
    startup: "Abrem junto com o Windows",
    activeOf: (active: number, total: number) => `${active} ativos de ${total}`,
    showing: (n: number) => `, mostrando ${n}`,
    topCrash: (program: string, times: number) => ` O programa que mais fechou com erro foi ${program} (${times} vezes em 30 dias).`,
    noBlueScreens: (days: number) => `Nenhuma tela azul nos últimos ${days} dias`,
    noCrashDetail: (top: string) => `O Windows não travou nem desligou sozinho.${top}`,
    blueScreens: (n: number) => `${n} ${n === 1 ? "tela azul" : "telas azuis"}`,
    unexpectedShutdowns: (n: number) => `${n} ${n === 1 ? "desligamento inesperado" : "desligamentos inesperados"}`,
    problemsTitle: (parts: string[], days: number) => `${parts.join(" e ")} nos últimos ${days} dias`,
    notNormal: (top: string) => `Isso não é normal e vale investigar.${top}`,
    yourFolders: "Suas pastas",
    measuredTotal: (size: string) => `${size} somando as pastas medidas`,
    largestFiles: "Maiores arquivos",
    unusedFor: (days: number) => ` · sem uso há ${days} dias`,
    oldInstallers: "Instaladores antigos em Downloads",
    oldInstallersHint: "Baixados há mais de 90 dias.",
    bigFiles: "Seus maiores arquivos",
    bigFilesHint: "Nada aqui vem marcado.",
    untouched: (days: number) => `sem mudar há ${days} dias`,
    inRecycleBin: (n: number, size: string) => `${n === 1 ? "1 arquivo" : `${n} arquivos`} na Lixeira${size ? ` · ${size}` : ""}`,
    spaceComesBack: "O espaço volta quando você esvaziar a Lixeira. Até lá, dá para restaurar.",
    notMoved: (n: number) => (n === 1 ? "1 arquivo não pôde ser movido." : `${n} arquivos não puderam ser movidos.`),
    timeToInternet: "Tempo até a internet",
    failedOf: (fails: number, tries: number) => `${fails} de ${tries} falharam`,
    average: (ms: number) => `${ms} ms em média`,
    failed: "Falhou",
    slow: "Lento",
    normal: "Normal",
  },
  es: {
    disk: (unit: string) => `Disco ${unit}`,
    freeOf: (free: string, total: string) => `${free} libres de ${total}`,
    memory: "Memoria",
    memoryInUse: (used: string, total: string) => `${used} de ${total} en uso`,
    yourComputerNow: "Tu computadora ahora",
    heavyNow: "Lo que más memoria usa ahora",
    startup: "Se abren al iniciar Windows",
    activeOf: (active: number, total: number) => `${active} activos de ${total}`,
    showing: (n: number) => `, mostrando ${n}`,
    topCrash: (program: string, times: number) => ` El programa que más se cerró con error fue ${program} (${times} veces en 30 días).`,
    noBlueScreens: (days: number) => `Ninguna pantalla azul en los últimos ${days} días`,
    noCrashDetail: (top: string) => `Windows no se ha trabado ni apagado solo.${top}`,
    blueScreens: (n: number) => `${n} ${n === 1 ? "pantalla azul" : "pantallas azules"}`,
    unexpectedShutdowns: (n: number) => `${n} ${n === 1 ? "apagado inesperado" : "apagados inesperados"}`,
    problemsTitle: (parts: string[], days: number) => `${parts.join(" y ")} en los últimos ${days} días`,
    notNormal: (top: string) => `Esto no es normal y vale la pena investigarlo.${top}`,
    yourFolders: "Tus carpetas",
    measuredTotal: (size: string) => `${size} sumando las carpetas medidas`,
    largestFiles: "Archivos más grandes",
    unusedFor: (days: number) => ` · sin uso hace ${days} días`,
    oldInstallers: "Instaladores viejos en Descargas",
    oldInstallersHint: "Descargados hace más de 90 días.",
    bigFiles: "Tus archivos más grandes",
    bigFilesHint: "Nada aquí viene marcado.",
    untouched: (days: number) => `sin cambios hace ${days} días`,
    inRecycleBin: (n: number, size: string) => `${n === 1 ? "1 archivo" : `${n} archivos`} en la Papelera${size ? ` · ${size}` : ""}`,
    spaceComesBack: "El espacio vuelve cuando vacíes la Papelera. Hasta entonces, puedes restaurarlos.",
    notMoved: (n: number) => (n === 1 ? "1 archivo no se pudo mover." : `${n} archivos no se pudieron mover.`),
    timeToInternet: "Tiempo hasta internet",
    failedOf: (fails: number, tries: number) => `${fails} de ${tries} fallaron`,
    average: (ms: number) => `${ms} ms en promedio`,
    failed: "Falló",
    slow: "Lento",
    normal: "Normal",
  },
});

/** MCPs embutidos no OpenDoo cujos resultados viram medidores e listas. Formatos em src-tauri/src/tools.rs. */
const builtinDrawn = new Set(["pc-doctor", "net-probe", "file-scout"]);

function builtinVisuals(name: string, result: unknown): Visual[] {
  if (!result || typeof result !== "object" || "erro" in result) return [];
  const r = result as Record<string, unknown>;
  switch (name) {
    case "pc_overview":
      return overview(r);
    case "pc_startup":
      return startup(r);
    case "pc_stability":
      return stability(r);
    case "files_scan":
      return files(r);
    case "files_to_recycle_bin":
      return recycled(r);
    case "net_ping":
      return ping(r);
    default:
      return [];
  }
}

/** Blocos visuais do resultado de um MCP de verdade, para os MCPs que o OpenDoo sabe desenhar. */
export function mcpVisuals(mcpId: string, name: string, result: unknown): Visual[] {
  if (mcpId === "web-search") return searchVisuals(name, result);
  if (!result || typeof result !== "object" || Array.isArray(result)) return [];
  try {
    if (mcpId === "agenticdisk") return agenticdiskVisuals(name, result as Record<string, unknown>);
    if (mcpId === "open-meteo") return openMeteoVisuals(name, result);
    if (builtinDrawn.has(mcpId)) return builtinVisuals(name, result);
    return [];
  } catch {
    return [];
  }
}

const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object") : []);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const gb = (v: number) => `${v.toLocaleString(locale(), { maximumFractionDigits: v < 100 ? 1 : 0 })} GB`;
const usedTone = (pct: number): Tone => (pct >= 90 ? "danger" : pct >= 75 ? "warning" : "success");

function overview(r: Record<string, unknown>): Visual[] {
  const x = t();
  const items: Extract<Visual, { type: "meters" }>["items"] = [];
  for (const disk of arr(r.discos)) {
    const free = num(disk.livre_pct);
    const used = Math.max(0, Math.min(100, 100 - free));
    const unit = str(disk.unidade).replace(/\\$/, "");
    items.push({ label: x.disk(unit), percent: used, caption: x.freeOf(gb(num(disk.livre_gb)), gb(num(disk.total_gb))), tone: usedTone(used) });
  }
  const mem = num(r.memoria_em_uso_pct);
  items.splice(Math.min(1, items.length), 0, {
    label: x.memory,
    percent: mem,
    caption: x.memoryInUse(gb(num(r.memoria_em_uso_gb)), gb(num(r.memoria_total_gb))),
    tone: usedTone(mem),
  });
  const out: Visual[] = [{ type: "meters", title: [str(r.sistema), str(r.processador)].filter(Boolean).join(" · ") || x.yourComputerNow, items }];
  const heavy = arr(r.programas_que_mais_usam_memoria).slice(0, 5);
  if (heavy.length) {
    out.push({
      type: "list",
      title: x.heavyNow,
      items: heavy.map(p => {
        const mb = num(p.memoria_mb);
        return { label: programName(str(p.programa)), meta: mb >= 1024 ? gb(mb / 1024) : `${mb.toLocaleString(locale())} MB`, tone: mb >= 4096 ? "warning" : "neutral" };
      }),
    });
  }
  return out;
}

function startup(r: Record<string, unknown>): Visual[] {
  const x = t();
  const active = arr(r.programas).filter(p => p.ativo === true);
  if (!active.length) return [];
  const shown = active.slice(0, 8);
  const more = active.length - shown.length;
  return [
    {
      type: "list",
      title: x.startup,
      caption: `${x.activeOf(active.length, num(r.total) || active.length)}${more > 0 ? x.showing(shown.length) : ""}`,
      items: shown.map(p => ({ label: programName(str(p.programa)) })),
    },
  ];
}

function stability(r: Record<string, unknown>): Visual[] {
  const x = t();
  const bsod = num(r.telas_azuis);
  const shutdowns = num(r.desligamentos_inesperados);
  // `periodo` é texto ("últimos 90 dias", no idioma do Rust): só o número vale, e a frase sai no idioma do app.
  const days = Number(/\d+/.exec(str(r.periodo))?.[0]) || 90;
  const crashes = arr(r.programas_que_mais_fecharam_com_erro_30_dias);
  const top = crashes[0];
  const topText = top ? x.topCrash(str(top.programa), num(top.vezes)) : "";
  if (!bsod && !shutdowns) {
    return [{ type: "verdict", tone: "success", title: x.noBlueScreens(days), detail: x.noCrashDetail(topText) }];
  }
  const parts = [bsod ? x.blueScreens(bsod) : "", shutdowns ? x.unexpectedShutdowns(shutdowns) : ""].filter(Boolean);
  return [{ type: "verdict", tone: bsod ? "danger" : "warning", title: x.problemsTitle(parts, days), detail: x.notNormal(topText) }];
}

/** O Rust devolve o nome das pastas como estão no disco, que no Windows é sempre em inglês, e a temporária com "(TEMP)". */
function files(r: Record<string, unknown>): Visual[] {
  const x = t();
  const folders = arr(r.pastas)
    .map(p => ({ label: folderName(str(p.pasta)), temp: /tempor|\(TEMP\)/i.test(str(p.pasta)), value: num(p.tamanho_gb) }))
    .filter(p => p.value >= 0.1)
    .sort((a, b) => b.value - a.value);
  const out: Visual[] = [];
  if (folders.length) {
    const total = folders.reduce((sum, f) => sum + f.value, 0);
    out.push({
      type: "breakdown",
      title: x.yourFolders,
      caption: x.measuredTotal(gb(total)),
      unit: "GB",
      segments: folders.map(f => ({ label: f.label, value: f.value, tone: f.temp ? "success" : "accent" })),
    });
  }
  const choice = fileChoice(r);
  if (choice) return [...out, choice];
  const big = arr(r.maiores_arquivos).slice(0, 4);
  if (big.length) {
    out.push({
      type: "list",
      title: x.largestFiles,
      items: big.map(f => {
        const days = num(f.dias_sem_mudar);
        const path = str(f.arquivo);
        return { label: path.split(/[\\/]/).pop() ?? path, meta: `${gb(num(f.tamanho_gb))}${days > 90 ? x.unusedFor(days) : ""}`, tone: days > 365 ? "warning" : "neutral" };
      }),
    });
  }
  return out;
}

const fileLabel = (path: string) => path.split(/[\\/]/).pop() || path;

/**
 * Os instaladores antigos e os maiores arquivos do files_scan como bloco de escolha: o OpenDoo manda para a Lixeira o
 * que estiver marcado. Só os instaladores de verdade (exe, msi) vêm marcados; compactados e imagens de disco podem
 * guardar coisa da pessoa, e os maiores arquivos são dela.
 */
function fileChoice(r: Record<string, unknown>): Visual | null {
  const x = t();
  const installers: ChoiceItem[] = arr(record(r.instaladores_antigos_em_downloads).arquivos)
    .map(f => {
      const path = str(f.caminho);
      return { id: path, label: fileLabel(path), meta: path, gb: num(f.tamanho_mb) / 1024, checked: /\.(exe|msi)$/i.test(path) };
    })
    .filter(f => f.id);
  const seen = new Set(installers.map(i => i.id));
  const big: ChoiceItem[] = arr(r.maiores_arquivos)
    .map(f => {
      const path = str(f.arquivo);
      const days = num(f.dias_sem_mudar);
      return { id: path, label: fileLabel(path), meta: [path, days > 90 ? x.untouched(days) : ""].filter(Boolean).join(" · "), gb: num(f.tamanho_gb), checked: false };
    })
    .filter(f => f.id && !seen.has(f.id));
  const groups: ChoiceGroup[] = [
    { title: x.oldInstallers, hint: x.oldInstallersHint, tone: "success", items: installers },
    { title: x.bigFiles, hint: x.bigFilesHint, tone: "accent", personal: true, items: big },
  ];
  const shown = groups.filter(g => g.items.length);
  if (!shown.length) return null;
  return { type: "choice", mcpId: "file-scout", plan: "files_scan", goal: "space", layout: "tiles", groups: shown };
}

function recycled(r: Record<string, unknown>): Visual[] {
  const x = t();
  const moved = Array.isArray(r.movidos) ? r.movidos.length : 0;
  const failed = arr(r.falhas).length;
  if (!moved && !failed) return [];
  const mb = num(r.liberado_mb);
  const amount = mb >= 1024 ? gb(mb / 1024) : mb > 0 ? `${Math.max(1, Math.round(mb)).toLocaleString(locale())} MB` : "";
  const detail = [moved ? x.spaceComesBack : "", failed ? x.notMoved(failed) : ""].filter(Boolean).join(" ");
  return [{ type: "verdict", tone: failed ? "warning" : "success", title: x.inRecycleBin(moved, amount), detail }];
}

function ping(r: Record<string, unknown>): Visual[] {
  const x = t();
  const rows = arr(r.resultados);
  if (!rows.length) return [];
  return [
    {
      type: "list",
      title: x.timeToInternet,
      items: rows.map(row => {
        const fails = num(row.falhas);
        const ms = num(row.media_ms);
        const tone: Tone = fails > 0 ? "danger" : ms > 100 ? "warning" : "success";
        return { label: str(row.destino), meta: fails > 0 ? x.failedOf(fails, num(row.tentativas)) : x.average(ms), badge: fails > 0 ? x.failed : ms > 100 ? x.slow : x.normal, tone };
      }),
    },
  ];
}
