import type { Tone, Visual } from "@/data/types";
import { locale, texts } from "@/i18n";
import { formatGb, isoDate, usedTone } from "@/lib/format";
import { arr, num, record, str } from "@/lib/json";
import { capitalize } from "@/lib/text";
import { baseName, commonText, describe, friendlyName, toGb } from "./common";

/** O agenticdisk olhando o PC: visão geral, quedas e telas azuis, uma área inspecionada, o histórico e um caminho. */

const t = texts({
  en: {
    disk: (mount: string) => `Disk ${mount}`,
    freeOf: (free: string, total: string) => `${free} free of ${total}`,
    memory: "Memory",
    yourComputerNow: "Your computer right now",
    spaceToFree: "Space you can free up",
    safeToClean: "Safe to clean",
    needsYourDecision: "Needs your decision",
    noBlueScreens: (days: number) => `No blue screens in the last ${days} days`,
    noCrashDetail: "Windows hasn't frozen or shut down on its own.",
    blueScreens: (n: number) => (n === 1 ? "1 blue screen" : `${n} blue screens`),
    unexpectedShutdowns: (n: number) => (n === 1 ? "1 unexpected shutdown" : `${n} unexpected shutdowns`),
    problemsTitle: (parts: string[], days: number) => `${parts.join(" and ")} in the last ${days} days`,
    lastBlueScreen: (date: string) => ` The last blue screen was on ${date}.`,
    notNormal: (last: string) => `This isn't normal and is worth looking into.${last}`,
    display: "Graphics",
    net: "Network",
    media: "Audio",
    bluetooth: "Bluetooth",
    mainDrivers: "Main drivers",
    driversCaption: "Installed version and how long ago it came out",
    old: "Old",
    recent: "Recent",
    scanToday: "Quick scan done today",
    lastScan: (days: number) => `Last quick scan ${days} days ago`,
    signaturesCurrent: "protection up to date",
    signaturesAge: (days: number) => `protection from ${days} days ago`,
    tamperOn: "tamper protection on",
    antivirusOn: "Windows antivirus is on",
    antivirusOff: "Windows antivirus is off",
    serious: "Serious",
    warning: "Warning",
    minor: "Minor",
    whatIFound: "What I found",
    failingServices: "Services that fail when Windows starts",
    times: (n: number) => (n === 1 ? "1 time" : `${n} times`),
    lastOn: (date: string) => `last on ${date}`,
    items: (n: number) => `${n} ${n === 1 ? "item" : "items"}`,
    goalSpace: "Disk cleanup",
    goalPrivacy: "Privacy",
    goalDebloat: "Apps and startup",
    goalSecurity: "Security",
    goalSpeed: "Speed",
    goalGaming: "Games",
    goalStability: "Stability",
    goalAll: "General tweaks",
    change: "Change",
    noChanges: "No changes made yet",
    noChangesDetail: "When you approve a change, it shows up here and, if possible, can be undone.",
    changesMade: "Changes already made",
    undone: "Undone",
    undoable: "Can be undone",
    permanent: "Permanent",
    pathMissing: "That path doesn't exist",
    checkName: "Check that the name is right.",
    canDelete: (name: string) => `You can delete what's in ${name}`,
    dontDelete: (name: string) => `Don't delete ${name}`,
    checkFirst: (name: string) => `${name}: check before deleting`,
    changedToday: "changed today",
    unchangedFor: (days: number) => `no changes in ${days} days`,
    changedAgo: (days: number) => `changed ${days} days ago`,
    takesUp: (size: string) => `takes up ${size}`,
    others: "Others",
    whatsInside: "What's inside",
    scorecard: "Protection",
    antivirus: "Antivirus",
    realtime: "Real-time",
    tamper: "Tamper protection",
    signatures: "Definitions",
    lastScanLabel: "Last scan",
    flagged: "Suspicious items",
    otherAntivirus: "Other antivirus",
    on: "On",
    off: "Off",
    today: "Today",
    daysAgo: (n: number) => (n === 1 ? "1 day ago" : `${n} days ago`),
    unchecked: "What I couldn't check",
    uncheckedCaption: "Not checked doesn't mean fine.",
    needsAdmin: "Needs administrator",
    exclusions: "Folders the antivirus skips (exclusions)",
    processes: (n: string) => `${n} open programs`,
    minidumps: "Blue screen records (minidumps)",
    timeline: (days: number) => `Last ${days} days`,
    blueScreensLabel: "Blue screens",
    shutdowns: "Shut down on its own",
    timelineCaption: "Each mark is one time. If you didn't turn it off yourself, check temperature and power supply.",
    codes: "Blue screen errors",
    code: "Code",
    meaning: "What it usually means",
    timesColumn: "Times",
    driver: "Driver",
    version: "Version",
    age: "Age",
    months: (m: number) => (m < 12 ? `${Math.max(1, m)} ${m === 1 ? "month" : "months"}` : `${Math.floor(m / 12)} ${m < 24 ? "year" : "years"}`),
  },
  "pt-BR": {
    disk: (mount: string) => `Disco ${mount}`,
    freeOf: (free: string, total: string) => `${free} livres de ${total}`,
    memory: "Memória",
    yourComputerNow: "Seu computador agora",
    spaceToFree: "Espaço que dá para liberar",
    safeToClean: "Seguro de limpar",
    needsYourDecision: "Precisa da sua decisão",
    noBlueScreens: (days: number) => `Nenhuma tela azul nos últimos ${days} dias`,
    noCrashDetail: "O Windows não travou nem desligou sozinho.",
    blueScreens: (n: number) => `${n} ${n === 1 ? "tela azul" : "telas azuis"}`,
    unexpectedShutdowns: (n: number) => `${n} ${n === 1 ? "desligamento inesperado" : "desligamentos inesperados"}`,
    problemsTitle: (parts: string[], days: number) => `${parts.join(" e ")} nos últimos ${days} dias`,
    lastBlueScreen: (date: string) => ` A última tela azul foi em ${date}.`,
    notNormal: (last: string) => `Isso não é normal e vale investigar.${last}`,
    display: "Vídeo",
    net: "Rede",
    media: "Áudio",
    bluetooth: "Bluetooth",
    mainDrivers: "Drivers principais",
    driversCaption: "Versão instalada e há quanto tempo ela saiu",
    old: "Antigo",
    recent: "Recente",
    scanToday: "Verificação rápida feita hoje",
    lastScan: (days: number) => `Última verificação rápida há ${days} dias`,
    signaturesCurrent: "proteção atualizada",
    signaturesAge: (days: number) => `proteção de ${days} dias atrás`,
    tamperOn: "proteção contra alterações ligada",
    antivirusOn: "Antivírus do Windows ligado",
    antivirusOff: "Antivírus do Windows desligado",
    serious: "Grave",
    warning: "Atenção",
    minor: "Leve",
    whatIFound: "O que achei",
    failingServices: "Serviços que falham ao ligar o Windows",
    times: (n: number) => `${n} ${n === 1 ? "vez" : "vezes"}`,
    lastOn: (date: string) => `a última em ${date}`,
    items: (n: number) => `${n} ${n === 1 ? "item" : "itens"}`,
    goalSpace: "Limpeza do disco",
    goalPrivacy: "Privacidade",
    goalDebloat: "Apps e inicialização",
    goalSecurity: "Segurança",
    goalSpeed: "Velocidade",
    goalGaming: "Jogos",
    goalStability: "Estabilidade",
    goalAll: "Ajustes gerais",
    change: "Mudança",
    noChanges: "Nenhuma mudança feita ainda",
    noChangesDetail: "Quando você aprovar uma mudança, ela aparece aqui e, se der, pode ser desfeita.",
    changesMade: "Mudanças já feitas",
    undone: "Desfeita",
    undoable: "Dá para desfazer",
    permanent: "Definitiva",
    pathMissing: "Esse caminho não existe",
    checkName: "Confira se o nome está certo.",
    canDelete: (name: string) => `Dá para apagar o que tem em ${name}`,
    dontDelete: (name: string) => `Não apague ${name}`,
    checkFirst: (name: string) => `${name}: confira antes de apagar`,
    changedToday: "mudou hoje",
    unchangedFor: (days: number) => `sem mudanças há ${days} dias`,
    changedAgo: (days: number) => `mudou há ${days} dias`,
    takesUp: (size: string) => `ocupa ${size}`,
    others: "Outros",
    whatsInside: "O que tem dentro",
    scorecard: "Proteção",
    antivirus: "Antivírus",
    realtime: "Tempo real",
    tamper: "Contra adulteração",
    signatures: "Definições",
    lastScanLabel: "Última verificação",
    flagged: "Itens suspeitos",
    otherAntivirus: "Outro antivírus",
    on: "Ligado",
    off: "Desligado",
    today: "Hoje",
    daysAgo: (n: number) => (n === 1 ? "Há 1 dia" : `Há ${n} dias`),
    unchecked: "O que não deu para conferir",
    uncheckedCaption: "Não conferido não quer dizer que está tudo bem.",
    needsAdmin: "Precisa de administrador",
    exclusions: "Pastas que o antivírus pula (exclusões)",
    processes: (n: string) => `${n} programas abertos`,
    minidumps: "Registros das telas azuis (minidumps)",
    timeline: (days: number) => `Últimos ${days} dias`,
    blueScreensLabel: "Telas azuis",
    shutdowns: "Desligou sozinho",
    timelineCaption: "Cada marca é uma vez. Se não foi você que desligou, vale olhar a temperatura e a fonte.",
    codes: "Erros das telas azuis",
    code: "Código",
    meaning: "O que costuma ser",
    timesColumn: "Vezes",
    driver: "Driver",
    version: "Versão",
    age: "Idade",
    months: (m: number) => (m < 12 ? `${Math.max(1, m)} ${m === 1 ? "mês" : "meses"}` : `${Math.floor(m / 12)} ${m < 24 ? "ano" : "anos"}`),
  },
  es: {
    disk: (mount: string) => `Disco ${mount}`,
    freeOf: (free: string, total: string) => `${free} libres de ${total}`,
    memory: "Memoria",
    yourComputerNow: "Tu computadora ahora",
    spaceToFree: "Espacio que puedes liberar",
    safeToClean: "Seguro de limpiar",
    needsYourDecision: "Necesita tu decisión",
    noBlueScreens: (days: number) => `Ninguna pantalla azul en los últimos ${days} días`,
    noCrashDetail: "Windows no se ha trabado ni apagado solo.",
    blueScreens: (n: number) => `${n} ${n === 1 ? "pantalla azul" : "pantallas azules"}`,
    unexpectedShutdowns: (n: number) => `${n} ${n === 1 ? "apagado inesperado" : "apagados inesperados"}`,
    problemsTitle: (parts: string[], days: number) => `${parts.join(" y ")} en los últimos ${days} días`,
    lastBlueScreen: (date: string) => ` La última pantalla azul fue el ${date}.`,
    notNormal: (last: string) => `Esto no es normal y vale la pena investigarlo.${last}`,
    display: "Video",
    net: "Red",
    media: "Audio",
    bluetooth: "Bluetooth",
    mainDrivers: "Controladores principales",
    driversCaption: "Versión instalada y hace cuánto salió",
    old: "Antiguo",
    recent: "Reciente",
    scanToday: "Análisis rápido hecho hoy",
    lastScan: (days: number) => `Último análisis rápido hace ${days} días`,
    signaturesCurrent: "protección actualizada",
    signaturesAge: (days: number) => `protección de hace ${days} días`,
    tamperOn: "protección contra alteraciones activada",
    antivirusOn: "Antivirus de Windows activado",
    antivirusOff: "Antivirus de Windows desactivado",
    serious: "Grave",
    warning: "Atención",
    minor: "Leve",
    whatIFound: "Lo que encontré",
    failingServices: "Servicios que fallan al iniciar Windows",
    times: (n: number) => `${n} ${n === 1 ? "vez" : "veces"}`,
    lastOn: (date: string) => `la última el ${date}`,
    items: (n: number) => `${n} ${n === 1 ? "elemento" : "elementos"}`,
    goalSpace: "Limpieza del disco",
    goalPrivacy: "Privacidad",
    goalDebloat: "Apps e inicio",
    goalSecurity: "Seguridad",
    goalSpeed: "Velocidad",
    goalGaming: "Juegos",
    goalStability: "Estabilidad",
    goalAll: "Ajustes generales",
    change: "Cambio",
    noChanges: "Todavía no se hizo ningún cambio",
    noChangesDetail: "Cuando apruebes un cambio, aparecerá aquí y, si se puede, podrás deshacerlo.",
    changesMade: "Cambios ya hechos",
    undone: "Deshecho",
    undoable: "Se puede deshacer",
    permanent: "Definitivo",
    pathMissing: "Esa ruta no existe",
    checkName: "Revisa que el nombre esté bien.",
    canDelete: (name: string) => `Puedes borrar lo que hay en ${name}`,
    dontDelete: (name: string) => `No borres ${name}`,
    checkFirst: (name: string) => `${name}: revisa antes de borrar`,
    changedToday: "cambió hoy",
    unchangedFor: (days: number) => `sin cambios hace ${days} días`,
    changedAgo: (days: number) => `cambió hace ${days} días`,
    takesUp: (size: string) => `ocupa ${size}`,
    others: "Otros",
    whatsInside: "Lo que hay dentro",
    scorecard: "Protección",
    antivirus: "Antivirus",
    realtime: "Tiempo real",
    tamper: "Contra alteraciones",
    signatures: "Definiciones",
    lastScanLabel: "Último análisis",
    flagged: "Elementos sospechosos",
    otherAntivirus: "Otro antivirus",
    on: "Activado",
    off: "Desactivado",
    today: "Hoy",
    daysAgo: (n: number) => (n === 1 ? "Hace 1 día" : `Hace ${n} días`),
    unchecked: "Lo que no pude revisar",
    uncheckedCaption: "No revisado no quiere decir que esté todo bien.",
    needsAdmin: "Necesita administrador",
    exclusions: "Carpetas que el antivirus omite (exclusiones)",
    processes: (n: string) => `${n} programas abiertos`,
    minidumps: "Registros de las pantallas azules (minidumps)",
    timeline: (days: number) => `Últimos ${days} días`,
    blueScreensLabel: "Pantallas azules",
    shutdowns: "Se apagó sola",
    timelineCaption: "Cada marca es una vez. Si no la apagaste tú, revisa la temperatura y la fuente.",
    codes: "Errores de las pantallas azules",
    code: "Código",
    meaning: "Qué suele ser",
    timesColumn: "Veces",
    driver: "Controlador",
    version: "Versión",
    age: "Antigüedad",
    months: (m: number) => (m < 12 ? `${Math.max(1, m)} ${m === 1 ? "mes" : "meses"}` : `${Math.floor(m / 12)} ${m < 24 ? "año" : "años"}`),
  },
});

/** O que os códigos de tela azul mais comuns querem dizer, em uma frase. */
const stopText = texts({
  en: {
    driverFroze: "a driver froze the processor",
    driverPower: "a driver didn't respond while turning on or off",
    hardware: "hardware error (processor, memory or power)",
    ram: "a problem with the RAM",
    driverOrProgram: "a driver or system program failed",
    badMemoryAccess: "a driver accessed memory it shouldn't",
    memoryRead: "failed to read memory",
    systemDriver: "a system driver failed",
    essentialProcess: "an essential Windows process stopped",
    corruptedData: "a driver corrupted system data",
    gpu: "the graphics card stopped responding",
  },
  "pt-BR": {
    driverFroze: "um driver travou o processador",
    driverPower: "um driver não respondeu ao ligar ou desligar",
    hardware: "erro de hardware (processador, memória ou energia)",
    ram: "problema na memória RAM",
    driverOrProgram: "um driver ou programa do sistema falhou",
    badMemoryAccess: "um driver acessou memória que não podia",
    memoryRead: "falha ao ler a memória",
    systemDriver: "um driver do sistema falhou",
    essentialProcess: "um processo essencial do Windows parou",
    corruptedData: "um driver corrompeu dados do sistema",
    gpu: "a placa de vídeo parou de responder",
  },
  es: {
    driverFroze: "un controlador trabó el procesador",
    driverPower: "un controlador no respondió al encender o apagar",
    hardware: "error de hardware (procesador, memoria o energía)",
    ram: "problema en la memoria RAM",
    driverOrProgram: "falló un controlador o programa del sistema",
    badMemoryAccess: "un controlador accedió a memoria que no podía",
    memoryRead: "falla al leer la memoria",
    systemDriver: "falló un controlador del sistema",
    essentialProcess: "se detuvo un proceso esencial de Windows",
    corruptedData: "un controlador dañó datos del sistema",
    gpu: "la tarjeta de video dejó de responder",
  },
});

const day = (date: Date, month: "long" | "short") => date.toLocaleDateString(locale(), { day: "numeric", month });

export function overview(r: Record<string, unknown>): Visual[] {
  const x = t();
  const sections = record(r.sections);
  const system = record(sections.system);
  const items: Extract<Visual, { type: "meters" }>["items"] = [];
  for (const v of arr(system.volumes)) {
    const used = Math.max(0, Math.min(100, 100 - num(v.free_pct)));
    items.push({ label: x.disk(str(v.mount).replace(/\\$/, "")), percent: used, caption: x.freeOf(formatGb(toGb(v.free)), formatGb(toGb(v.size))), tone: usedTone(used) });
  }
  const memory = record(system.memory);
  if (memory.used_pct !== undefined) {
    const used = num(memory.used_pct);
    items.push({ label: x.memory, percent: used, caption: commonText().inTotal(formatGb(toGb(memory.total))), tone: usedTone(used) });
  }
  const out: Visual[] = [];
  if (items.length) out.push({ type: "meters", title: str(system.cpu) || x.yourComputerNow, items });
  out.push(...stability(record(sections.stability)));
  const cleanup = record(sections.cleanup);
  const safe = toGb(cleanup.safe);
  const caution = toGb(cleanup.caution);
  if (safe + caution >= 0.5) {
    out.push({
      type: "breakdown",
      title: x.spaceToFree,
      caption: commonText().inTotal(formatGb(safe + caution)),
      unit: "GB",
      segments: [
        { label: x.safeToClean, value: Math.round(safe * 10) / 10, tone: "success" },
        { label: x.needsYourDecision, value: Math.round(caution * 10) / 10, tone: "warning" },
      ].filter(s => s.value > 0) as Extract<Visual, { type: "breakdown" }>["segments"],
    });
  }
  return out;
}

function stability(s: Record<string, unknown>, r: Record<string, unknown> = {}): Visual[] {
  if (s.bluescreens === undefined) return [];
  const x = t();
  const bsod = num(s.bluescreens);
  const unclean = num(s.unclean_restarts_without_bluescreen);
  const days = num(s.window_days) || 90;
  if (!bsod && !unclean) return [{ type: "verdict", tone: "success", title: x.noBlueScreens(days), detail: x.noCrashDetail }];
  const parts = [bsod ? x.blueScreens(bsod) : "", unclean ? x.unexpectedShutdowns(unclean) : ""].filter(Boolean);
  const last = str(arr(s.crashes)[0]?.date);
  const lastText = last ? x.lastBlueScreen(day(new Date(`${last}T12:00:00`), "long")) : "";
  return [{ type: "verdict", tone: bsod ? "danger" : "warning", title: x.problemsTitle(parts, days), detail: x.notNormal(lastText) }, ...crashTimeline(s, r), ...crashCodes(s), ...bootFailures(s)];
}

/** As quedas no tempo: telas azuis pelas datas do agenticdisk e desligamentos sem tela azul pela evidência do achado. */
function crashTimeline(s: Record<string, unknown>, r: Record<string, unknown>): Visual[] {
  const x = t();
  const days = num(s.window_days) || 90;
  const bsod = arr(s.crashes).map(c => str(c.date)).filter(Boolean);
  const shutdowns = arr(r.findings)
    .filter(f => str(f.id) === "stability.unexpected_shutdowns")
    .flatMap(f => (Array.isArray(f.evidence) ? f.evidence : []))
    .filter((e): e is string => typeof e === "string" && /^\d{4}-\d{2}-\d{2}/.test(e));
  if (bsod.length + shutdowns.length < 2) return [];
  return [
    {
      type: "timeline",
      title: x.timeline(days),
      caption: x.timelineCaption,
      days,
      end: isoDate(),
      series: [
        ...(bsod.length ? [{ label: x.blueScreensLabel, tone: "danger" as Tone, dates: bsod }] : []),
        ...(shutdowns.length ? [{ label: x.shutdowns, tone: "warning" as Tone, dates: shutdowns }] : []),
      ],
    },
  ];
}

/** Cada código de tela azul com o que ele costuma ser e quantas vezes apareceu. */
function crashCodes(s: Record<string, unknown>): Visual[] {
  const x = t();
  const counts = new Map<string, number>();
  for (const c of arr(s.crashes)) {
    const code = str(c.code).toLowerCase();
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  if (!counts.size) return [];
  return [
    {
      type: "table",
      title: x.codes,
      columns: [x.code, x.meaning, x.timesColumn],
      rows: [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([code, n]) => ({ cells: [code, stopCodes[code] ? stopText()[stopCodes[code]] : "—", String(n)], ...(n >= 3 ? { tone: "danger" as Tone } : {}) })),
    },
  ];
}

/** O que o agenticdisk não conseguiu ler sem administrador: aparece, porque não conferido não é o mesmo que tudo bem. */
function unchecked(r: Record<string, unknown>): Visual[] {
  const x = t();
  const spots = (Array.isArray(r.blind_spots) ? r.blind_spots : []).filter((b): b is string => typeof b === "string");
  if (!spots.length) return [];
  return [
    {
      type: "list",
      title: x.unchecked,
      caption: x.uncheckedCaption,
      items: spots.slice(0, 6).map(spot => {
        const text = spot.replace(/^[a-z]+:\s*/i, "");
        const processes = /^(\d+) running processes/i.exec(text);
        const label = /exclusion/i.test(text) ? x.exclusions : processes ? x.processes(processes[1] ?? "") : /minidump/i.test(text) ? x.minidumps : text;
        return { label, ...(/admin/i.test(text) ? { badge: x.needsAdmin, tone: "neutral" as Tone } : {}) };
      }),
    },
  ];
}

/** O placar da proteção: cada item ligado ou desligado, a idade das definições e da última verificação. */
function scorecard(sec: Record<string, unknown>): Visual[] {
  const d = record(sec.defender);
  if (d.antivirus === undefined) return [];
  const x = t();
  const onOff = (v: unknown) => ({ value: v === true ? x.on : x.off, tone: (v === true ? "success" : "danger") as Tone });
  const age = (n: number) => (n === 0 ? x.today : x.daysAgo(n));
  const sig = num(d.signature_age_days);
  const scan = num(d.quick_scan_age_days);
  const flagged = num(sec.flagged);
  const others = (Array.isArray(sec.other_antivirus) ? sec.other_antivirus : []).map(a => (typeof a === "string" ? a : str(record(a).name))).filter(Boolean);
  return [
    {
      type: "facts",
      title: x.scorecard,
      items: [
        { label: x.antivirus, ...onOff(d.antivirus) },
        { label: x.realtime, ...onOff(d.realtime) },
        { label: x.tamper, ...onOff(d.tamper_protection) },
        { label: x.signatures, value: age(sig), tone: sig > 7 ? "warning" : "success" },
        { label: x.lastScanLabel, value: age(scan), tone: scan > 14 ? "warning" : "success" },
        { label: x.flagged, value: String(flagged), tone: flagged ? "danger" : "success" },
        ...(others.length ? [{ label: x.otherAntivirus, value: others.join(", ") }] : []),
      ],
    },
  ];
}

/**
 * Uma área inspecionada: estabilidade tem quadros próprios; segurança mostra o antivírus; drivers mostra a idade dos
 * principais; o resto, os achados.
 */
export function inspect(r: Record<string, unknown>): Visual[] {
  const sections = record(r.sections);
  if (sections.stability) return [...stability(record(sections.stability), r), ...unchecked(r)];
  const out: Visual[] = [];
  if (sections.security) out.push(...defender(record(record(sections.security).defender)), ...scorecard(record(sections.security)));
  out.push(...findingsList(r));
  if (sections.drivers) out.push(...driverAges(record(sections.drivers)));
  out.push(...unchecked(r));
  return out;
}

/** As classes de driver que a pessoa reconhece e costuma atualizar, na ordem em que importam. */
const driverClasses: Record<string, "display" | "net" | "media" | "bluetooth"> = { DISPLAY: "display", NET: "net", MEDIA: "media", BLUETOOTH: "bluetooth" };
const driverClassOrder = Object.keys(driverClasses);

/** Vídeo, rede, áudio e Bluetooth com versão e idade (só com `full`). Virtuais (VPN, Steam, Parsec) ficam de fora. */
function driverAges(d: Record<string, unknown>): Visual[] {
  const x = t();
  const now = Date.now();
  const virtual = /virtual|tunnel|tap-windows|vpn|streaming|emulat|wan miniport/i;
  const rows = arr(d.third_party)
    .filter(r => !virtual.test(str(r.device)))
    .flatMap(r => {
      const kind = driverClasses[str(r.class)];
      return kind ? [{ r, kind, months: Math.floor((now - new Date(`${str(r.date)}T12:00:00`).getTime()) / (30.4 * 86_400_000)) }] : [];
    })
    .filter(({ months }) => Number.isFinite(months))
    .sort((a, b) => driverClassOrder.indexOf(str(a.r.class)) - driverClassOrder.indexOf(str(b.r.class)) || b.months - a.months)
    .slice(0, 6);
  if (!rows.length) return [];
  return [
    {
      type: "table",
      title: x.mainDrivers,
      caption: x.driversCaption,
      columns: [x.driver, x.version, x.age],
      rows: rows.map(({ r, kind, months }) => ({
        cells: [`${x[kind]}: ${str(r.device).replace(/\((R|TM)\)/g, "").replace(/\s+/g, " ").trim()}`, str(r.version), x.months(months)],
        badge: months >= 12 ? x.old : x.recent,
        tone: months >= 24 ? "warning" : months >= 12 ? "neutral" : "success",
      })),
    },
  ];
}

function defender(d: Record<string, unknown>): Visual[] {
  if (d.antivirus === undefined) return [];
  const x = t();
  const on = d.antivirus === true && d.realtime === true;
  const scan = num(d.quick_scan_age_days);
  const sig = num(d.signature_age_days);
  const detail = [scan === 0 ? x.scanToday : x.lastScan(scan), sig <= 1 ? x.signaturesCurrent : x.signaturesAge(sig), d.tamper_protection ? x.tamperOn : ""].filter(Boolean).join(", ");
  return [{ type: "verdict", tone: on ? (sig > 7 ? "warning" : "success") : "danger", title: on ? x.antivirusOn : x.antivirusOff, detail: `${detail}.` }];
}

const severity: Record<string, { badge: "serious" | "warning" | "minor"; tone: Tone; rank: number }> = {
  critical: { badge: "serious", tone: "danger", rank: 0 },
  high: { badge: "serious", tone: "danger", rank: 1 },
  medium: { badge: "warning", tone: "warning", rank: 2 },
  low: { badge: "minor", tone: "neutral", rank: 3 },
};

function findingsList(r: Record<string, unknown>): Visual[] {
  const x = t();
  const rows = arr(r.findings)
    .flatMap(f => {
      const sev = severity[str(f.severity)];
      return sev ? [{ f, sev }] : [];
    })
    .sort((a, b) => a.sev.rank - b.sev.rank)
    .slice(0, 6)
    .map(({ f, sev }) => {
      const gb = toGb(f.reclaim ?? f.size);
      return { label: describe(str(f.title)).label, meta: gb >= 0.1 ? formatGb(gb) : undefined, badge: x[sev.badge], tone: sev.tone };
    });
  return rows.length ? [{ type: "list", title: x.whatIFound, items: rows }] : [];
}

const stopCodes: Record<string, keyof ReturnType<typeof stopText>> = {
  "0x133": "driverFroze",
  "0x9f": "driverPower",
  "0x124": "hardware",
  "0x1a": "ram",
  "0x3b": "driverOrProgram",
  "0xd1": "badMemoryAccess",
  "0xa": "badMemoryAccess",
  "0x50": "memoryRead",
  "0x7e": "systemDriver",
  "0xef": "essentialProcess",
  "0x139": "corruptedData",
  "0x116": "gpu",
  "0x119": "gpu",
};

/** Serviços que falharam ao iniciar: { nome: [vezes, "AAAA-MM-DD"] }. */
function bootFailures(s: Record<string, unknown>): Visual[] {
  const x = t();
  const entries = Object.entries(record(s.boot_service_failures))
    .map(([name, v]) => ({ name: name.replace(/\(R\)|\(TM\)/g, "").replace(/\s+/g, " ").trim(), count: Array.isArray(v) ? num(v[0]) : 0, last: Array.isArray(v) ? str(v[1]) : "" }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  if (!entries.length) return [];
  return [
    {
      type: "list",
      title: x.failingServices,
      items: entries.map(e => ({
        label: e.name,
        meta: [x.times(e.count), e.last ? x.lastOn(day(new Date(`${e.last}T12:00:00`), "short")) : ""].filter(Boolean).join(", "),
        tone: e.count >= 10 ? "warning" : "neutral",
      })),
    },
  ];
}

const goalNames: Record<string, "goalSpace" | "goalPrivacy" | "goalDebloat" | "goalSecurity" | "goalSpeed" | "goalGaming" | "goalStability" | "goalAll"> = {
  space: "goalSpace",
  privacy: "goalPrivacy",
  debloat: "goalDebloat",
  security: "goalSecurity",
  speed: "goalSpeed",
  gaming: "goalGaming",
  stability: "goalStability",
  all: "goalAll",
};

export function history(r: Record<string, unknown>): Visual[] {
  const x = t();
  const runs = arr(r.runs).slice(0, 8);
  if (!runs.length) return [{ type: "verdict", tone: "neutral", title: x.noChanges, detail: x.noChangesDetail }];
  return [
    {
      type: "list",
      title: x.changesMade,
      items: runs.map(run => {
        const goalKey = goalNames[str(run.plan).split("-")[0] ?? ""];
        const goal = goalKey ? x[goalKey] : x.change;
        const when = day(new Date(num(run.created) * 1000), "short");
        const count = Array.isArray(run.actions) ? run.actions.length : 0;
        const state: { badge: string; tone: Tone } = run.undone ? { badge: x.undone, tone: "neutral" } : run.undoable ? { badge: x.undoable, tone: "success" } : { badge: x.permanent, tone: "neutral" };
        return { label: goal, meta: `${when} · ${x.items(count)}`, ...state };
      }),
    },
  ];
}

export function explain(r: Record<string, unknown>): Visual[] {
  const x = t();
  if (r.exists === false) return [{ type: "verdict", tone: "neutral", title: x.pathMissing, detail: x.checkName }];
  const verdict = str(r.verdict);
  const rule = record(r.rule);
  const name = baseName(str(r.path));
  const gb = toGb(r.size);
  const idle = num(r.idle_days);
  const tone: Tone = r.protected || /protected|never|do not/i.test(verdict) ? "danger" : /safe/i.test(verdict) ? "success" : "warning";
  const title = tone === "success" ? x.canDelete(name) : tone === "danger" ? x.dontDelete(name) : x.checkFirst(name);
  const what = rule.what ? friendlyName(str(rule.what)) : "";
  const used = idle === 0 ? x.changedToday : idle > 30 ? x.unchangedFor(idle) : x.changedAgo(idle);
  const detail = [what && what !== str(rule.what) ? what : "", gb ? x.takesUp(formatGb(gb)) : "", used].filter(Boolean).join(" · ");
  const out: Visual[] = [{ type: "verdict", tone, title, detail: detail ? capitalize(detail) : verdict }];
  const largest = arr(r.largest)
    .map(c => ({ label: baseName(str(c.path)), value: Math.round(toGb(c.size) * 10) / 10 }))
    .filter(c => c.value >= 0.05)
    .slice(0, 5);
  if (largest.length >= 2) {
    // As porcentagens contam a pasta inteira: o que não está entre as maiores entra como "Outros".
    const rest = Math.round((gb - largest.reduce((sum, c) => sum + c.value, 0)) * 10) / 10;
    const segments: Extract<Visual, { type: "breakdown" }>["segments"] = largest.map(c => ({ label: c.label, value: c.value, tone: "accent" }));
    if (rest >= 0.1) segments.push({ label: x.others, value: rest, tone: "neutral" });
    out.push({ type: "breakdown", title: x.whatsInside, caption: commonText().inTotal(formatGb(gb)), unit: "GB", segments });
  }
  return out;
}
