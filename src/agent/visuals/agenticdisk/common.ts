import type { Tone } from "@/data/types";
import { texts } from "@/i18n";
import { formatGb } from "@/lib/format";
import { str } from "@/lib/json";
import { appName, folderName, programName } from "../names";

/**
 * O que as famílias de blocos do agenticdisk dividem: tamanhos, nomes amigáveis, o selo de segurança e o nome de cada
 * ação de plano. Os textos do agenticdisk vêm em inglês: os nomes conhecidos ganham uma versão no idioma do app.
 */

/** Textos usados por mais de uma família (visão geral, plano, disco). */
export const commonText = texts({
  en: {
    safe: "Safe",
    caution: "Be careful",
    manual: "Your call",
    inTotal: (size: string) => `${size} in total`,
    bloatApps: (n: string) => `${n} preinstalled apps hardly anyone uses`,
    orphanDriver: (name: string) => `Leftover driver from an uninstalled program (${name})`,
    gpuDriverAge: (name: string, months: string) => `${name} graphics driver, ${months} months old`,
    findBlueScreenCause: (n: string, days: string) => `Find out what caused the ${n} blue screens in the last ${days} days`,
    lowSpace: (drive: string, free: string, total: string) => `Disk ${drive} is low on space: ${free} free of ${total}`,
    stopsAtStartup: (label: string) => `${label} stops opening when Windows starts`,
    remove: (label: string) => `Remove ${label}`,
  },
  "pt-BR": {
    safe: "Seguro",
    caution: "Com cuidado",
    manual: "Você decide",
    inTotal: (size: string) => `${size} no total`,
    bloatApps: (n: string) => `${n} apps pré-instalados que quase ninguém usa`,
    orphanDriver: (name: string) => `Driver esquecido de um programa desinstalado (${name})`,
    gpuDriverAge: (name: string, months: string) => `Driver de vídeo ${name} com ${months} meses`,
    findBlueScreenCause: (n: string, days: string) => `Descobrir a causa das ${n} telas azuis dos últimos ${days} dias`,
    lowSpace: (drive: string, free: string, total: string) => `Disco ${drive} com pouco espaço: ${free} livres de ${total}`,
    stopsAtStartup: (label: string) => `${label} deixa de abrir junto com o Windows`,
    remove: (label: string) => `Remover ${label}`,
  },
  es: {
    safe: "Seguro",
    caution: "Con cuidado",
    manual: "Tú decides",
    inTotal: (size: string) => `${size} en total`,
    bloatApps: (n: string) => `${n} apps preinstaladas que casi nadie usa`,
    orphanDriver: (name: string) => `Controlador olvidado de un programa desinstalado (${name})`,
    gpuDriverAge: (name: string, months: string) => `Controlador de video ${name} con ${months} meses`,
    findBlueScreenCause: (n: string, days: string) => `Averiguar la causa de las ${n} pantallas azules de los últimos ${days} días`,
    lowSpace: (drive: string, free: string, total: string) => `Disco ${drive} con poco espacio: ${free} libres de ${total}`,
    stopsAtStartup: (label: string) => `${label} deja de abrirse al iniciar Windows`,
    remove: (label: string) => `Quitar ${label}`,
  },
});

/** Nomes amigáveis para o que o agenticdisk encontra com mais frequência. */
const nameText = texts({
  en: {
    docker: "Docker data",
    wsl: "Linux disk (WSL)",
    huggingFace: "Hugging Face models",
    goModules: "Go modules",
    goBuild: "Go build cache",
    yarn: "Yarn cache",
    npm: "npm cache",
    pnpm: "pnpm cache",
    pip: "pip cache",
    cargo: "Cargo downloads",
    rustBuild: "Rust project builds",
    jsDependencies: "JavaScript project dependencies",
    playwright: "Playwright browsers",
    browserCache: "Browser cache",
    firefox: "Firefox cache",
    temp: "Temporary files",
    spotify: "Spotify cache",
    recycleBin: "Recycle Bin",
    electron: "App cache (VS Code, Discord, Slack, Teams)",
    gradle: "Gradle cache",
    windowsUpdate: "Already-downloaded Windows updates",
    deliveryOptimization: "Windows Delivery Optimization",
    nvidiaShader: "NVIDIA graphics cache",
    shader: "Graphics cache",
    steam: "Steam graphics cache",
    downloadsFolder: "Downloads folder",
    crashDumps: "Crash reports",
    thumbnails: "Windows thumbnails",
    venv: "Python virtual environments",
    conda: "Conda packages",
    nuget: "NuGet cache",
    maven: "Maven cache",
    visualStudio: "Visual Studio cache",
    android: "Android SDK files",
    unity: "Unity cache",
    windowsOld: "Old Windows installation",
    hibernation: "Hibernation file",
    logs: "Log files",
  },
  "pt-BR": {
    docker: "Dados do Docker",
    wsl: "Disco do Linux (WSL)",
    huggingFace: "Modelos do Hugging Face",
    goModules: "Módulos do Go",
    goBuild: "Cache de compilação do Go",
    yarn: "Cache do Yarn",
    npm: "Cache do npm",
    pnpm: "Cache do pnpm",
    pip: "Cache do pip",
    cargo: "Downloads do Cargo",
    rustBuild: "Compilações de projetos Rust",
    jsDependencies: "Dependências de projetos JavaScript",
    playwright: "Navegadores do Playwright",
    browserCache: "Cache dos navegadores",
    firefox: "Cache do Firefox",
    temp: "Arquivos temporários",
    spotify: "Cache do Spotify",
    recycleBin: "Lixeira",
    electron: "Cache de apps (VS Code, Discord, Slack, Teams)",
    gradle: "Cache do Gradle",
    windowsUpdate: "Atualizações do Windows já baixadas",
    deliveryOptimization: "Otimização de entrega do Windows",
    nvidiaShader: "Cache de gráficos da NVIDIA",
    shader: "Cache de gráficos",
    steam: "Cache de gráficos do Steam",
    downloadsFolder: "Pasta Downloads",
    crashDumps: "Relatórios de travamento",
    thumbnails: "Miniaturas do Windows",
    venv: "Ambientes virtuais do Python",
    conda: "Pacotes do Conda",
    nuget: "Cache do NuGet",
    maven: "Cache do Maven",
    visualStudio: "Cache do Visual Studio",
    android: "Arquivos do Android SDK",
    unity: "Cache do Unity",
    windowsOld: "Instalação antiga do Windows",
    hibernation: "Arquivo de hibernação",
    logs: "Arquivos de registro",
  },
  es: {
    docker: "Datos de Docker",
    wsl: "Disco de Linux (WSL)",
    huggingFace: "Modelos de Hugging Face",
    goModules: "Módulos de Go",
    goBuild: "Caché de compilación de Go",
    yarn: "Caché de Yarn",
    npm: "Caché de npm",
    pnpm: "Caché de pnpm",
    pip: "Caché de pip",
    cargo: "Descargas de Cargo",
    rustBuild: "Compilaciones de proyectos Rust",
    jsDependencies: "Dependencias de proyectos JavaScript",
    playwright: "Navegadores de Playwright",
    browserCache: "Caché de los navegadores",
    firefox: "Caché de Firefox",
    temp: "Archivos temporales",
    spotify: "Caché de Spotify",
    recycleBin: "Papelera de reciclaje",
    electron: "Caché de apps (VS Code, Discord, Slack, Teams)",
    gradle: "Caché de Gradle",
    windowsUpdate: "Actualizaciones de Windows ya descargadas",
    deliveryOptimization: "Optimización de distribución de Windows",
    nvidiaShader: "Caché de gráficos de NVIDIA",
    shader: "Caché de gráficos",
    steam: "Caché de gráficos de Steam",
    downloadsFolder: "Carpeta Descargas",
    crashDumps: "Informes de bloqueos",
    thumbnails: "Miniaturas de Windows",
    venv: "Entornos virtuales de Python",
    conda: "Paquetes de Conda",
    nuget: "Caché de NuGet",
    maven: "Caché de Maven",
    visualStudio: "Caché de Visual Studio",
    android: "Archivos del Android SDK",
    unity: "Caché de Unity",
    windowsOld: "Instalación anterior de Windows",
    hibernation: "Archivo de hibernación",
    logs: "Archivos de registro",
  },
});

/** Ajustes do Windows que os planos de privacidade, programas e segurança oferecem. */
export const settingText = texts({
  en: {
    promotedApps: "Windows installs promoted apps on its own (Candy Crush, TikTok)",
    promotionalRecommendations: "Promotional recommendations in Start",
    suggestedApps: "Suggested apps and ads in Start",
    tipsNotifications: "Tips and suggestions notifications",
    activityHistory: "Activity history sent to Microsoft",
    telemetry: "Microsoft telemetry service",
    bing: "Start search sent to Bing",
    lockScreen: "Tips and ads on the lock screen",
    settingsApp: "Suggestions in the Settings app",
    feedback: "Windows feedback requests",
    inking: "Collection of what you write and type",
    advertisingId: "Advertising ID",
    location: "Location access allowed for all apps",
    driverBlocklist: "Vulnerable driver blocklist turned off",
    smartScreen: "SmartScreen turned off",
    firewall: "Windows Firewall turned off",
    realtime: "Real-time protection turned off",
    uac: "User Account Control turned off",
    gameMode: "Game Mode",
    gameDvr: "Background game recording",
    powerPlan: "Power plan",
    gpuScheduling: "Hardware-accelerated GPU scheduling",
    mouseAcceleration: "Mouse acceleration",
  },
  "pt-BR": {
    promotedApps: "Windows instala apps promovidos sozinho (Candy Crush, TikTok)",
    promotionalRecommendations: "Recomendações promocionais no Iniciar",
    suggestedApps: "Apps sugeridos e anúncios no Iniciar",
    tipsNotifications: "Notificações de dicas e sugestões",
    activityHistory: "Histórico de atividades enviado à Microsoft",
    telemetry: "Serviço de telemetria da Microsoft",
    bing: "Pesquisa do Iniciar enviada ao Bing",
    lockScreen: "Dicas e anúncios na tela de bloqueio",
    settingsApp: "Sugestões no app Configurações",
    feedback: "Pedidos de opinião do Windows",
    inking: "Coleta do que você escreve e digita",
    advertisingId: "Identificador de anúncios",
    location: "Acesso à localização liberado para todos os apps",
    driverBlocklist: "Bloqueio de drivers vulneráveis desligado",
    smartScreen: "SmartScreen desligado",
    firewall: "Firewall do Windows desligado",
    realtime: "Proteção em tempo real desligada",
    uac: "Controle de conta de usuário desligado",
    gameMode: "Modo de jogo",
    gameDvr: "Gravação de jogo em segundo plano",
    powerPlan: "Plano de energia",
    gpuScheduling: "Agendamento de GPU por hardware",
    mouseAcceleration: "Aceleração do mouse",
  },
  es: {
    promotedApps: "Windows instala apps promocionadas por su cuenta (Candy Crush, TikTok)",
    promotionalRecommendations: "Recomendaciones promocionales en Inicio",
    suggestedApps: "Apps sugeridas y anuncios en Inicio",
    tipsNotifications: "Notificaciones de consejos y sugerencias",
    activityHistory: "Historial de actividades enviado a Microsoft",
    telemetry: "Servicio de telemetría de Microsoft",
    bing: "Búsqueda de Inicio enviada a Bing",
    lockScreen: "Consejos y anuncios en la pantalla de bloqueo",
    settingsApp: "Sugerencias en la app Configuración",
    feedback: "Solicitudes de opinión de Windows",
    inking: "Recopilación de lo que escribes y tecleas",
    advertisingId: "Identificador de publicidad",
    location: "Acceso a la ubicación permitido para todas las apps",
    driverBlocklist: "Bloqueo de controladores vulnerables desactivado",
    smartScreen: "SmartScreen desactivado",
    firewall: "Firewall de Windows desactivado",
    realtime: "Protección en tiempo real desactivada",
    uac: "Control de cuentas de usuario desactivado",
    gameMode: "Modo de juego",
    gameDvr: "Grabación de juegos en segundo plano",
    powerPlan: "Plan de energía",
    gpuScheduling: "Programación de GPU acelerada por hardware",
    mouseAcceleration: "Aceleración del mouse",
  },
});

/** "58.9G", "915M", "392B" ou um número de bytes, em GB. */
export function toGb(v: unknown): number {
  if (typeof v === "number") return v / 1024 ** 3;
  const m = /^\s*([\d.]+)\s*([BKMGT])?/i.exec(str(v));
  if (!m) return 0;
  const power = { B: 0, K: 1, M: 2, G: 3, T: 4 }[(m[2] ?? "B").toUpperCase() as "B"] ?? 0;
  return (Number(m[1]) * 1024 ** power) / 1024 ** 3;
}

const names: [RegExp, keyof ReturnType<typeof nameText>][] = [
  [/docker/i, "docker"],
  [/wsl/i, "wsl"],
  [/hugging ?face/i, "huggingFace"],
  [/go module/i, "goModules"],
  [/go build/i, "goBuild"],
  [/yarn/i, "yarn"],
  [/npm package|npm cache/i, "npm"],
  [/pnpm/i, "pnpm"],
  [/pip /i, "pip"],
  [/cargo/i, "cargo"],
  [/rust build/i, "rustBuild"],
  [/node_modules|npm\/pnpm\/yarn dependencies/i, "jsDependencies"],
  [/playwright/i, "playwright"],
  [/chromium|browser .*cache/i, "browserCache"],
  [/firefox/i, "firefox"],
  [/temp files|temporary/i, "temp"],
  [/spotify/i, "spotify"],
  [/recycle bin/i, "recycleBin"],
  [/electron/i, "electron"],
  [/gradle/i, "gradle"],
  [/windows update/i, "windowsUpdate"],
  [/delivery optimization/i, "deliveryOptimization"],
  [/nvidia shader/i, "nvidiaShader"],
  [/amd shader|directx shader/i, "shader"],
  [/steam/i, "steam"],
  [/downloads folder/i, "downloadsFolder"],
  [/crash dump|memory dump/i, "crashDumps"],
  [/thumbnail/i, "thumbnails"],
  [/virtual ?env|venv/i, "venv"],
  [/conda/i, "conda"],
  [/nuget/i, "nuget"],
  [/maven/i, "maven"],
  [/visual studio/i, "visualStudio"],
  [/android/i, "android"],
  [/unity/i, "unity"],
  [/windows\.old|previous windows/i, "windowsOld"],
  [/hibernat/i, "hibernation"],
  [/log files|logs\b/i, "logs"],
];

export const friendlyName = (title: string) => {
  const key = names.find(([re]) => re.test(title))?.[1];
  return key ? nameText()[key] : title;
};

const safetyLevels: Record<string, { badge: "safe" | "caution" | "manual"; tone: Tone }> = {
  safe: { badge: "safe", tone: "success" },
  caution: { badge: "caution", tone: "warning" },
  manual: { badge: "manual", tone: "neutral" },
};

export const safety = (key: string): { badge: string; tone: Tone } | undefined => {
  const level = safetyLevels[key];
  return level && { badge: commonText()[level.badge], tone: level.tone };
};

export const baseName = (path: string) => folderName(path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? path);

/** Ajustes do Windows que os planos de privacidade, programas e segurança oferecem. */
export const settingNames: [RegExp, keyof ReturnType<typeof settingText>][] = [
  [/silently installs promoted|promoted apps/i, "promotedApps"],
  [/promotional recommendations/i, "promotionalRecommendations"],
  [/suggested apps|ads in start/i, "suggestedApps"],
  [/tips, tricks|suggestions notifications/i, "tipsNotifications"],
  [/activity history/i, "activityHistory"],
  [/telemetry|diagtrack/i, "telemetry"],
  [/bing/i, "bing"],
  [/lock screen/i, "lockScreen"],
  [/settings app/i, "settingsApp"],
  [/asks for feedback/i, "feedback"],
  [/inking|typing personalization/i, "inking"],
  [/advertising id/i, "advertisingId"],
  [/location access/i, "location"],
  [/vulnerable driver blocklist/i, "driverBlocklist"],
  [/smartscreen/i, "smartScreen"],
  [/firewall/i, "firewall"],
  [/real-?time protection/i, "realtime"],
  [/uac|user account control/i, "uac"],
  [/game mode/i, "gameMode"],
  [/game ?dvr|game bar capture|background recording/i, "gameDvr"],
  [/power plan|high performance/i, "powerPlan"],
  [/hardware-accelerated gpu|hags/i, "gpuScheduling"],
  [/mouse acceleration|enhance pointer/i, "mouseAcceleration"],
];

export type Group = "settings" | "apps" | "optionalApps" | "startup" | "devices" | "drivers" | "other";

/** Nome amigável de uma ação de plano, e o grupo em que ela entra. */
export function describe(title: string): { label: string; group: Group } {
  const x = commonText();
  const startup = /^Launches at sign-in:\s*(.+)$/i.exec(title);
  if (startup) return { label: programName(startup[1] ?? ""), group: "startup" };
  const optional = /^Optional app:\s*\S+\s*\((.+)\)$/i.exec(title);
  if (optional) return { label: appName(optional[1] ?? ""), group: "optionalApps" };
  const bloat = /^(\d+) preinstalled apps nobody asked for/i.exec(title);
  if (bloat) return { label: x.bloatApps(bloat[1] ?? ""), group: "apps" };
  const orphan = /^Driver service '(.+)' points to a file that no longer exists/i.exec(title);
  if (orphan) return { label: x.orphanDriver(orphan[1] ?? ""), group: "drivers" };
  const gpuAge = /^(.+) driver is (\d+) months old/i.exec(title);
  if (gpuAge) return { label: x.gpuDriverAge(gpuAge[1] ?? "", gpuAge[2] ?? ""), group: "other" };
  const device = /^(.+?):\s*(device cannot start|not present or not working|.*\(code \d+\))/i.exec(title);
  if (device) return { label: device[1] ?? "", group: "devices" };
  const bsod = /^(\d+) blue screens? in the last (\d+) days/i.exec(title);
  if (bsod) return { label: x.findBlueScreenCause(bsod[1] ?? "", bsod[2] ?? ""), group: "other" };
  const lowSpace = /^Volume (\S+?)\\? is low on space: ([\d.]+[KMGT]) free of ([\d.]+[KMGT])/i.exec(title);
  if (lowSpace) return { label: x.lowSpace(lowSpace[1] ?? "", formatGb(toGb(lowSpace[2] ?? "")), formatGb(toGb(lowSpace[3] ?? ""))), group: "other" };
  const setting = settingNames.find(([re]) => re.test(title));
  if (setting) return { label: settingText()[setting[1]], group: "settings" };
  return { label: friendlyName(title), group: "other" };
}
