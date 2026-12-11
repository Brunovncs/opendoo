import type { Tone, Visual } from "@/data/types";
import { locale, texts } from "@/i18n";
import { formatGb, isoDate, usedTone } from "@/lib/format";
import { arr, num, record, str } from "@/lib/json";
import { capitalize } from "@/lib/text";
import { baseName, commonText, describe, friendlyName, toGb } from "./common";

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
  fr: {
    disk: (mount: string) => `Disque ${mount}`,
    freeOf: (free: string, total: string) => `${free} libres sur ${total}`,
    memory: "Mémoire",
    yourComputerNow: "Votre ordinateur en ce moment",
    spaceToFree: "Espace que vous pouvez libérer",
    safeToClean: "Sans risque à nettoyer",
    needsYourDecision: "À vous de décider",
    noBlueScreens: (days: number) => `Aucun écran bleu ces ${days} derniers jours`,
    noCrashDetail: "Windows ne s'est pas bloqué et ne s'est pas éteint tout seul.",
    blueScreens: (n: number) => (n === 1 ? "1 écran bleu" : `${n} écrans bleus`),
    unexpectedShutdowns: (n: number) => (n === 1 ? "1 arrêt inattendu" : `${n} arrêts inattendus`),
    problemsTitle: (parts: string[], days: number) => `${parts.join(" et ")} ces ${days} derniers jours`,
    lastBlueScreen: (date: string) => ` Le dernier écran bleu date du ${date}.`,
    notNormal: (last: string) => `Ce n'est pas normal et ça vaut la peine de regarder de plus près.${last}`,
    display: "Affichage",
    net: "Réseau",
    media: "Audio",
    bluetooth: "Bluetooth",
    mainDrivers: "Pilotes principaux",
    driversCaption: "Version installée et depuis combien de temps elle est sortie",
    old: "Ancien",
    recent: "Récent",
    scanToday: "Analyse rapide faite aujourd'hui",
    lastScan: (days: number) => `Dernière analyse rapide il y a ${days} jours`,
    signaturesCurrent: "protection à jour",
    signaturesAge: (days: number) => `protection d'il y a ${days} jours`,
    tamperOn: "protection contre les falsifications activée",
    antivirusOn: "L'antivirus de Windows est activé",
    antivirusOff: "L'antivirus de Windows est désactivé",
    serious: "Grave",
    warning: "Attention",
    minor: "Mineur",
    whatIFound: "Ce que j'ai trouvé",
    failingServices: "Services qui échouent au démarrage de Windows",
    times: (n: number) => (n === 1 ? "1 fois" : `${n} fois`),
    lastOn: (date: string) => `la dernière le ${date}`,
    items: (n: number) => `${n} ${n === 1 ? "élément" : "éléments"}`,
    goalSpace: "Nettoyage du disque",
    goalPrivacy: "Confidentialité",
    goalDebloat: "Applications et démarrage",
    goalSecurity: "Sécurité",
    goalSpeed: "Vitesse",
    goalGaming: "Jeux",
    goalStability: "Stabilité",
    goalAll: "Réglages généraux",
    change: "Changement",
    noChanges: "Aucun changement pour l'instant",
    noChangesDetail: "Quand vous approuvez un changement, il apparaît ici et, si possible, peut être annulé.",
    changesMade: "Changements déjà faits",
    undone: "Annulé",
    undoable: "Peut être annulé",
    permanent: "Définitif",
    pathMissing: "Ce chemin n'existe pas",
    checkName: "Vérifiez que le nom est correct.",
    canDelete: (name: string) => `Vous pouvez supprimer ce qu'il y a dans ${name}`,
    dontDelete: (name: string) => `Ne supprimez pas ${name}`,
    checkFirst: (name: string) => `${name} : vérifiez avant de supprimer`,
    changedToday: "modifié aujourd'hui",
    unchangedFor: (days: number) => `aucun changement depuis ${days} jours`,
    changedAgo: (days: number) => `modifié il y a ${days} jours`,
    takesUp: (size: string) => `occupe ${size}`,
    others: "Autres",
    whatsInside: "Ce qu'il y a dedans",
    scorecard: "Protection",
    antivirus: "Antivirus",
    realtime: "Temps réel",
    tamper: "Contre les falsifications",
    signatures: "Définitions",
    lastScanLabel: "Dernière analyse",
    flagged: "Éléments suspects",
    otherAntivirus: "Autre antivirus",
    on: "Activé",
    off: "Désactivé",
    today: "Aujourd'hui",
    daysAgo: (n: number) => (n === 1 ? "Il y a 1 jour" : `Il y a ${n} jours`),
    unchecked: "Ce que je n'ai pas pu vérifier",
    uncheckedCaption: "Non vérifié ne veut pas dire que tout va bien.",
    needsAdmin: "Demande les droits d'administrateur",
    exclusions: "Dossiers que l'antivirus ignore (exclusions)",
    processes: (n: string) => `${n} programmes ouverts`,
    minidumps: "Rapports des écrans bleus (minidumps)",
    timeline: (days: number) => `${days} derniers jours`,
    blueScreensLabel: "Écrans bleus",
    shutdowns: "S'est éteint tout seul",
    timelineCaption: "Chaque marque correspond à une fois. Si ce n'est pas vous qui l'avez éteint, vérifiez la température et l'alimentation.",
    codes: "Erreurs des écrans bleus",
    code: "Code",
    meaning: "Ce que ça veut dire en général",
    timesColumn: "Fois",
    driver: "Pilote",
    version: "Version",
    age: "Âge",
    months: (m: number) => (m < 12 ? `${Math.max(1, m)} mois` : `${Math.floor(m / 12)} ${m < 24 ? "an" : "ans"}`),
  },
  "zh-CN": {
    disk: (mount: string) => `磁盘 ${mount}`,
    freeOf: (free: string, total: string) => `${total} 中剩余 ${free}`,
    memory: "内存",
    yourComputerNow: "你的电脑现在的状态",
    spaceToFree: "可以释放的空间",
    safeToClean: "可以放心清理",
    needsYourDecision: "需要你来决定",
    noBlueScreens: (days: number) => `过去 ${days} 天没有蓝屏`,
    noCrashDetail: "Windows 没有卡死，也没有自己关机。",
    blueScreens: (n: number) => `${n} 次蓝屏`,
    unexpectedShutdowns: (n: number) => `${n} 次意外关机`,
    problemsTitle: (parts: string[], days: number) => `过去 ${days} 天有 ${parts.join("和 ")}`,
    lastBlueScreen: (date: string) => `最近一次蓝屏在 ${date}。`,
    notNormal: (last: string) => `这不正常，值得查一查。${last}`,
    display: "显卡",
    net: "网络",
    media: "音频",
    bluetooth: "蓝牙",
    mainDrivers: "主要驱动",
    driversCaption: "已安装的版本及其发布时间",
    old: "旧",
    recent: "较新",
    scanToday: "今天做过快速扫描",
    lastScan: (days: number) => `上次快速扫描在 ${days} 天前`,
    signaturesCurrent: "保护已是最新",
    signaturesAge: (days: number) => `保护停留在 ${days} 天前`,
    tamperOn: "防篡改保护已开启",
    antivirusOn: "Windows 防病毒已开启",
    antivirusOff: "Windows 防病毒已关闭",
    serious: "严重",
    warning: "注意",
    minor: "轻微",
    whatIFound: "我发现的问题",
    failingServices: "Windows 启动时失败的服务",
    times: (n: number) => `${n} 次`,
    lastOn: (date: string) => `最近一次在 ${date}`,
    items: (n: number) => `${n} 项`,
    goalSpace: "磁盘清理",
    goalPrivacy: "隐私",
    goalDebloat: "应用和启动项",
    goalSecurity: "安全",
    goalSpeed: "速度",
    goalGaming: "游戏",
    goalStability: "稳定性",
    goalAll: "常规优化",
    change: "更改",
    noChanges: "还没有做过任何更改",
    noChangesDetail: "你批准的更改会显示在这里，能撤销的话也可以撤销。",
    changesMade: "已做的更改",
    undone: "已撤销",
    undoable: "可以撤销",
    permanent: "不可撤销",
    pathMissing: "这个路径不存在",
    checkName: "请检查名称是否正确。",
    canDelete: (name: string) => `可以删除 ${name} 里的内容`,
    dontDelete: (name: string) => `不要删除 ${name}`,
    checkFirst: (name: string) => `${name}：删除前请先检查`,
    changedToday: "今天有改动",
    unchangedFor: (days: number) => `已经 ${days} 天没有改动`,
    changedAgo: (days: number) => `${days} 天前有改动`,
    takesUp: (size: string) => `占用 ${size}`,
    others: "其他",
    whatsInside: "里面有什么",
    scorecard: "保护",
    antivirus: "防病毒",
    realtime: "实时保护",
    tamper: "防篡改",
    signatures: "病毒定义",
    lastScanLabel: "上次扫描",
    flagged: "可疑项目",
    otherAntivirus: "其他防病毒软件",
    on: "已开启",
    off: "已关闭",
    today: "今天",
    daysAgo: (n: number) => `${n} 天前`,
    unchecked: "我没能检查的项目",
    uncheckedCaption: "没检查不代表没问题。",
    needsAdmin: "需要管理员权限",
    exclusions: "防病毒软件跳过的文件夹（排除项）",
    processes: (n: string) => `${n} 个打开的程序`,
    minidumps: "蓝屏记录（minidump）",
    timeline: (days: number) => `过去 ${days} 天`,
    blueScreensLabel: "蓝屏",
    shutdowns: "自己关机",
    timelineCaption: "每个标记代表一次。如果不是你自己关的机，建议检查一下温度和电源。",
    codes: "蓝屏错误",
    code: "代码",
    meaning: "通常的原因",
    timesColumn: "次数",
    driver: "驱动",
    version: "版本",
    age: "已发布",
    months: (m: number) => (m < 12 ? `${Math.max(1, m)} 个月` : `${Math.floor(m / 12)} 年`),
  },
  ja: {
    disk: (mount: string) => `ディスク ${mount}`,
    freeOf: (free: string, total: string) => `${total} 中 ${free} の空き`,
    memory: "メモリ",
    yourComputerNow: "現在のコンピューター",
    spaceToFree: "解放できる容量",
    safeToClean: "安全に削除できるもの",
    needsYourDecision: "判断が必要なもの",
    noBlueScreens: (days: number) => `過去 ${days} 日間にブルースクリーンはありません`,
    noCrashDetail: "Windows はフリーズも勝手なシャットダウンもしていません。",
    blueScreens: (n: number) => `ブルースクリーン ${n} 回`,
    unexpectedShutdowns: (n: number) => `予期しないシャットダウン ${n} 回`,
    problemsTitle: (parts: string[], days: number) => `過去 ${days} 日間に${parts.join("と")}`,
    lastBlueScreen: (date: string) => `最後のブルースクリーンは ${date} でした。`,
    notNormal: (last: string) => `これは普通ではないので、調べる価値があります。${last}`,
    display: "グラフィックス",
    net: "ネットワーク",
    media: "オーディオ",
    bluetooth: "Bluetooth",
    mainDrivers: "主なドライバー",
    driversCaption: "インストールされているバージョンと、公開されてからの期間",
    old: "古い",
    recent: "最近",
    scanToday: "今日クイック スキャン済み",
    lastScan: (days: number) => `最後のクイック スキャンは ${days} 日前`,
    signaturesCurrent: "保護は最新です",
    signaturesAge: (days: number) => `保護は ${days} 日前のもの`,
    tamperOn: "改ざん防止はオン",
    antivirusOn: "Windows のウイルス対策はオンです",
    antivirusOff: "Windows のウイルス対策はオフです",
    serious: "重大",
    warning: "注意",
    minor: "軽微",
    whatIFound: "見つかったもの",
    failingServices: "Windows の起動時に失敗するサービス",
    times: (n: number) => `${n} 回`,
    lastOn: (date: string) => `最後は ${date}`,
    items: (n: number) => `${n} 件`,
    goalSpace: "ディスクのクリーンアップ",
    goalPrivacy: "プライバシー",
    goalDebloat: "アプリとスタートアップ",
    goalSecurity: "セキュリティ",
    goalSpeed: "速度",
    goalGaming: "ゲーム",
    goalStability: "安定性",
    goalAll: "全般的な調整",
    change: "変更",
    noChanges: "まだ変更はありません",
    noChangesDetail: "変更を承認するとここに表示され、可能なら元に戻せます。",
    changesMade: "実行済みの変更",
    undone: "元に戻しました",
    undoable: "元に戻せます",
    permanent: "元に戻せません",
    pathMissing: "そのパスは存在しません",
    checkName: "名前が正しいか確認してください。",
    canDelete: (name: string) => `${name} の中身は削除できます`,
    dontDelete: (name: string) => `${name} は削除しないでください`,
    checkFirst: (name: string) => `${name}：削除する前に確認してください`,
    changedToday: "今日変更あり",
    unchangedFor: (days: number) => `${days} 日間変更なし`,
    changedAgo: (days: number) => `${days} 日前に変更あり`,
    takesUp: (size: string) => `${size} を使用`,
    others: "その他",
    whatsInside: "中身",
    scorecard: "保護",
    antivirus: "ウイルス対策",
    realtime: "リアルタイム",
    tamper: "改ざん防止",
    signatures: "定義",
    lastScanLabel: "最後のスキャン",
    flagged: "疑わしい項目",
    otherAntivirus: "ほかのウイルス対策",
    on: "オン",
    off: "オフ",
    today: "今日",
    daysAgo: (n: number) => `${n} 日前`,
    unchecked: "確認できなかったもの",
    uncheckedCaption: "確認していないことは、問題がないという意味ではありません。",
    needsAdmin: "管理者権限が必要",
    exclusions: "ウイルス対策がスキップするフォルダー（除外）",
    processes: (n: string) => `開いているプログラム ${n} 個`,
    minidumps: "ブルースクリーンの記録（ミニダンプ）",
    timeline: (days: number) => `過去 ${days} 日間`,
    blueScreensLabel: "ブルースクリーン",
    shutdowns: "勝手にシャットダウン",
    timelineCaption: "印 1 つが 1 回です。自分で電源を切ったのでなければ、温度と電源ユニットを確認してください。",
    codes: "ブルースクリーンのエラー",
    code: "コード",
    meaning: "よくある原因",
    timesColumn: "回数",
    driver: "ドライバー",
    version: "バージョン",
    age: "経過期間",
    months: (m: number) => (m < 12 ? `${Math.max(1, m)} か月` : `${Math.floor(m / 12)} 年`),
  },
});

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
  fr: {
    driverFroze: "un pilote a bloqué le processeur",
    driverPower: "un pilote n'a pas répondu à l'allumage ou à l'arrêt",
    hardware: "erreur matérielle (processeur, mémoire ou alimentation)",
    ram: "un problème de mémoire RAM",
    driverOrProgram: "un pilote ou un programme système a échoué",
    badMemoryAccess: "un pilote a accédé à une mémoire interdite",
    memoryRead: "échec de lecture de la mémoire",
    systemDriver: "un pilote système a échoué",
    essentialProcess: "un processus essentiel de Windows s'est arrêté",
    corruptedData: "un pilote a corrompu des données système",
    gpu: "la carte graphique a cessé de répondre",
  },
  "zh-CN": {
    driverFroze: "某个驱动让处理器卡住了",
    driverPower: "某个驱动在开机或关机时没有响应",
    hardware: "硬件错误（处理器、内存或电源）",
    ram: "内存条有问题",
    driverOrProgram: "某个驱动或系统程序出错",
    badMemoryAccess: "某个驱动访问了不该访问的内存",
    memoryRead: "读取内存失败",
    systemDriver: "某个系统驱动出错",
    essentialProcess: "某个关键的 Windows 进程停止了",
    corruptedData: "某个驱动损坏了系统数据",
    gpu: "显卡停止了响应",
  },
  ja: {
    driverFroze: "ドライバーがプロセッサをフリーズさせました",
    driverPower: "電源オンまたはオフのときにドライバーが応答しませんでした",
    hardware: "ハードウェアのエラー（プロセッサ、メモリ、電源）",
    ram: "RAM の問題",
    driverOrProgram: "ドライバーまたはシステム プログラムが失敗しました",
    badMemoryAccess: "ドライバーがアクセスしてはいけないメモリにアクセスしました",
    memoryRead: "メモリの読み取りに失敗しました",
    systemDriver: "システム ドライバーが失敗しました",
    essentialProcess: "Windows の重要なプロセスが停止しました",
    corruptedData: "ドライバーがシステム データを破損しました",
    gpu: "グラフィックス カードが応答しなくなりました",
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

/** Não conferido não é o mesmo que tudo bem: o que pediu administrador aparece. */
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

const driverClasses: Record<string, "display" | "net" | "media" | "bluetooth"> = { DISPLAY: "display", NET: "net", MEDIA: "media", BLUETOOTH: "bluetooth" };
const driverClassOrder = Object.keys(driverClasses);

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
    const rest = Math.round((gb - largest.reduce((sum, c) => sum + c.value, 0)) * 10) / 10;
    const segments: Extract<Visual, { type: "breakdown" }>["segments"] = largest.map(c => ({ label: c.label, value: c.value, tone: "accent" }));
    if (rest >= 0.1) segments.push({ label: x.others, value: rest, tone: "neutral" });
    out.push({ type: "breakdown", title: x.whatsInside, caption: commonText().inTotal(formatGb(gb)), unit: "GB", segments });
  }
  return out;
}
