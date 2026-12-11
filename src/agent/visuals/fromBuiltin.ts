import type { ChoiceGroup, ChoiceItem, ChoiceVisual, FoundItem, Tone, Visual } from "@/data/types";
import { locale, texts } from "@/i18n";
import { formatGb, isoDate, usedTone } from "@/lib/format";
import { arr, num, opt, record, str, strings } from "@/lib/json";
import type { Drawer, Shape } from "./fromTools";
import { folderName, programName } from "./names";

/** Formatos em src-tauri/src/tools.rs e tools/{net,files,organize}.rs. */

const t = texts({
  en: {
    diskMeter: (unit: string) => `Disk ${unit}`,
    freeOf: (free: string, total: string) => `${free} free of ${total}`,
    memoryInUse: (used: string, total: string) => `${used} of ${total} in use`,
    yourComputerNow: "Your computer right now",
    heavyNow: "What's using the most memory right now",
    startup: "Open when Windows starts",
    activeOf: (active: number, total: number) => `${active} active of ${total}`,
    showing: (n: number) => `, showing ${n}`,
    topCrash: (program: string, times: number) => ` The program that closed with an error most often was ${program} (${times} times in 30 days).`,
    noBlueScreens: (days: number) => `No blue screens in the last ${days} days`,
    noCrashDetail: (top: string) => `Windows hasn't frozen or shut down on its own.${top}`,
    blueScreenCount: (n: number) => (n === 1 ? "1 blue screen" : `${n} blue screens`),
    unexpectedShutdowns: (n: number) => (n === 1 ? "1 unexpected shutdown" : `${n} unexpected shutdowns`),
    problemsTitle: (parts: string[], days: number) => `${parts.join(" and ")} in the last ${days} days`,
    notNormal: (top: string) => `This isn't normal and is worth looking into.${top}`,
    yourFolders: "Your folders",
    measuredTotal: (size: string) => `${size} adding up the measured folders`,
    largestFiles: "Largest files",
    unusedFor: (days: number) => ` · unused for ${days} days`,
    oldInstallersTitle: "Old installers in Downloads",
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
    normal: "Normal",
    thisPc: "This PC",
    windows: "System",
    processor: "Processor",
    processorBy: (vendor: string) => `${vendor} processor`,
    cores: (n: number) => `${n} threads`,
    withGraphics: (gpu: string) => `with ${gpu}`,
    memory: "Memory",
    disk: (unit: string, kind: string) => `Disk ${unit}${kind ? ` (${kind})` : ""}`,
    freeShort: (free: string) => `${free} free`,
    graphics: "Graphics",
    graphicsBy: (vendor: string) => `${vendor} graphics`,
    integrated: "integrated",
    uptime: "On for",
    uptimeDays: (d: number) => (d === 1 ? "1 day" : `${d} days`),
    uptimeHours: (h: number) => (h === 1 ? "1 hour" : `${h} hours`),
    restartHelps: "restarting helps",
    nextLowDisk: (unit: string, pct: number) => `Disk ${unit} has only ${pct}% free`,
    nextMemory: (pct: number) => `Memory is ${pct}% used`,
    nextStartup: (n: number) => `${n} programs open with Windows`,
    nextCrashes: "Translates the code of each blue screen, checks the hardware errors and tells the most likely cause.",
    timelineTitle: (days: number) => `Last ${days} days`,
    blueScreens: "Blue screens",
    shutdowns: "Shut down on its own",
    timelineCaption: "Each mark is one time. Marks close together mean it's getting worse.",
    crashingPrograms: "Programs that closed with an error",
    program: "Program",
    times30: "Times in 30 days",
    pathTitle: "From your PC to the websites",
    pc: "This PC",
    router: "Router",
    internet: "Internet",
    sites: "Websites",
    names: "names (DNS)",
    noReply: "didn't reply",
    blocksPing: "doesn't answer tests",
    pathOk: "Everything along the way responded.",
    pathRouter: "The problem is between this PC and the router: Wi-Fi or cable.",
    pathInternet: "The router is fine, but the internet doesn't respond past it: usually the provider.",
    pathDns: "The internet responds, but website names aren't being translated (DNS).",
    pathSlow: "Everything responds, but one stretch is slow.",
    wifiTitle: "Your Wi-Fi",
    network: "Network",
    signal: "Signal",
    band: "Band",
    channel: (c: number) => `channel ${c}`,
    standard: "Standard",
    link: "Link to the router",
    noWifi: "This PC isn't on Wi-Fi",
    noWifiDetail: "It's connected by cable, or has no Wi-Fi card. The Wi-Fi signal isn't the problem here.",
    wifiOff: "Wi-Fi isn't connected",
    wifiOffDetail: "The Wi-Fi card is there, but it isn't connected to any network now.",
    speedTitle: "Speed",
    contracted: "Your plan",
    wifiLink: "Wi-Fi link",
    download: "Download",
    upload: "Upload",
    latency: (ms: number, jitter?: number) => `Response time ${ms} ms${jitter !== undefined ? `, varying ${jitter} ms` : ""}.`,
    wifiLimits: "The Wi-Fi link is slower than your plan: the Wi-Fi is the limit, not the provider.",
    deliversOf: (pct: number) => `You're getting ${pct}% of your plan`,
    deliversGood: "Within what's expected. Measured from this computer, right now.",
    deliversLow: "Below 80% of the plan. Measure again later, ideally by cable, before complaining.",
    deliversBad: "Below 40% of the plan. Measure by cable to rule out the Wi-Fi; if it stays like this, it's the provider.",
    measured: (down: string) => `${down} download`,
    dnsTitle: "Translating website names (DNS)",
    site: "Website",
    time: "Time",
    ok: "OK",
    slow: "Slow",
    failed: "Failed",
    adapters: "Connections in use",
    foundTitle: "What I found",
    foundCaption: (shown: number, total: number, folders: number) =>
      `${total > shown ? `${shown} of ${total}` : shown === 1 ? "1 file" : `${shown} files`} · searched ${folders === 1 ? "1 folder" : `${folders} folders`}`,
    partial: " · stopped at 20 seconds",
    nothingFound: "Nothing with that name",
    nothingFoundDetail: (folders: number) => `I searched ${folders === 1 ? "1 folder" : `${folders} folders`} and the Recycle Bin. Try other words, or say the type of file.`,
    modified: (date: string) => `changed ${date}`,
    wordsHit: (n: number, total: number) => `${n} of ${total} words`,
    downloadsTitle: "Your Downloads, by type",
    downloadsCaption: (n: number, size: string) => `${n} loose files · ${size}`,
    organizeGroup: "Where each type goes",
    organizeHint: "Folders inside Downloads. Nothing is deleted, and it can be undone.",
    installersGroup: "Installers",
    installersHint: "Unchecked: many can go to the Recycle Bin instead.",
    files: (n: number) => (n === 1 ? "1 file" : `${n} files`),
    oldInstallers: (n: number) => `${n} over 90 days old`,
    organizedTitle: (n: number) => (n === 1 ? "1 file tidied up" : `${n} files tidied up`),
    organizedDetail: "Nothing was deleted: they're in folders inside Downloads.",
    undoneTitle: (n: number) => (n === 1 ? "1 file put back" : `${n} files put back`),
    undoneDetail: "They're back where they were.",
    moveFailed: (n: number) => (n === 1 ? " 1 couldn't be moved (it may be open in a program)." : ` ${n} couldn't be moved (they may be open in a program).`),
    backupFolders: "Your folders",
    backupHint: "Downloads comes unchecked: it's usually installers.",
    inOneDrive: "already in OneDrive",
    cloudOnly: (size: string) => `${size} only in the cloud`,
    counting: "still counting",
    disks: "Where the copy can go",
    drive: "Drive",
    free: "Free",
    total: "Total",
    removable: "Removable",
    windowsDisk: "Windows",
    outside: "Outside these folders: save separately",
    outsideFound: "Found here",
    outsideNotFound: "Not found",
    copiedTitle: (n: number, dest: string) => `${n === 1 ? "1 file copied" : `${n.toLocaleString(locale())} files copied`} to ${dest}`,
    copiedDetail: (size: string, same: number, failed: number) =>
      [size, same ? `${same.toLocaleString(locale())} were already there` : "", failed ? `${failed} failed` : ""].filter(Boolean).join(" · ") + ". The originals are still where they were.",
    copyStopped: "The copy stopped partway. Run it again to continue: what's already there is skipped.",
    duplicatesTitle: "Copies of the same file",
    duplicatesCaption: (size: string) => `${size} wasted`,
    copies: (n: number, each: string) => `${n} copies · ${each} each`,
    wasted: (size: string) => `${size} extra`,
    extraCopies: "Extra copies",
    extraCopiesHint: (size: string) => `Identical, checked byte by byte. One copy of each stays. ${size} in all; nothing comes checked.`,
    keptIn: (place: string) => `The one in ${place} stays`,
  },
  "pt-BR": {
    diskMeter: (unit: string) => `Disco ${unit}`,
    freeOf: (free: string, total: string) => `${free} livres de ${total}`,
    memoryInUse: (used: string, total: string) => `${used} de ${total} em uso`,
    yourComputerNow: "Seu computador agora",
    heavyNow: "O que mais usa memória agora",
    startup: "Abrem junto com o Windows",
    activeOf: (active: number, total: number) => `${active} ativos de ${total}`,
    showing: (n: number) => `, mostrando ${n}`,
    topCrash: (program: string, times: number) => ` O programa que mais fechou com erro foi ${program} (${times} vezes em 30 dias).`,
    noBlueScreens: (days: number) => `Nenhuma tela azul nos últimos ${days} dias`,
    noCrashDetail: (top: string) => `O Windows não travou nem desligou sozinho.${top}`,
    blueScreenCount: (n: number) => `${n} ${n === 1 ? "tela azul" : "telas azuis"}`,
    unexpectedShutdowns: (n: number) => `${n} ${n === 1 ? "desligamento inesperado" : "desligamentos inesperados"}`,
    problemsTitle: (parts: string[], days: number) => `${parts.join(" e ")} nos últimos ${days} dias`,
    notNormal: (top: string) => `Isso não é normal e vale investigar.${top}`,
    yourFolders: "Suas pastas",
    measuredTotal: (size: string) => `${size} somando as pastas medidas`,
    largestFiles: "Maiores arquivos",
    unusedFor: (days: number) => ` · sem uso há ${days} dias`,
    oldInstallersTitle: "Instaladores antigos em Downloads",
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
    normal: "Normal",
    thisPc: "Este PC",
    windows: "Sistema",
    processor: "Processador",
    processorBy: (vendor: string) => `Processador ${vendor}`,
    cores: (n: number) => `${n} núcleos lógicos`,
    withGraphics: (gpu: string) => `com ${gpu}`,
    memory: "Memória",
    disk: (unit: string, kind: string) => `Disco ${unit}${kind ? ` (${kind})` : ""}`,
    freeShort: (free: string) => `${free} livres`,
    graphics: "Placa de vídeo",
    graphicsBy: (vendor: string) => `Placa de vídeo ${vendor}`,
    integrated: "integrada",
    uptime: "Ligado há",
    uptimeDays: (d: number) => (d === 1 ? "1 dia" : `${d} dias`),
    uptimeHours: (h: number) => (h === 1 ? "1 hora" : `${h} horas`),
    restartHelps: "reiniciar ajuda",
    nextLowDisk: (unit: string, pct: number) => `O disco ${unit} tem só ${pct}% livre`,
    nextMemory: (pct: number) => `A memória está ${pct}% em uso`,
    nextStartup: (n: number) => `${n} programas abrem com o Windows`,
    nextCrashes: "Traduz o código de cada tela azul, olha os erros de hardware e diz a causa mais provável.",
    timelineTitle: (days: number) => `Últimos ${days} dias`,
    blueScreens: "Telas azuis",
    shutdowns: "Desligou sozinho",
    timelineCaption: "Cada marca é uma vez. Marcas juntas querem dizer que está piorando.",
    crashingPrograms: "Programas que fecharam com erro",
    program: "Programa",
    times30: "Vezes em 30 dias",
    pathTitle: "Do seu PC até os sites",
    pc: "Este PC",
    router: "Roteador",
    internet: "Internet",
    sites: "Sites",
    names: "nomes (DNS)",
    noReply: "não respondeu",
    blocksPing: "não responde a testes",
    pathOk: "Tudo no caminho respondeu.",
    pathRouter: "O problema está entre este PC e o roteador: o Wi-Fi ou o cabo.",
    pathInternet: "O roteador responde, mas a internet não passa dele: costuma ser a operadora.",
    pathDns: "A internet responde, mas o nome dos sites não está sendo traduzido (DNS).",
    pathSlow: "Tudo responde, mas um trecho está lento.",
    wifiTitle: "Seu Wi-Fi",
    network: "Rede",
    signal: "Sinal",
    band: "Faixa",
    channel: (c: number) => `canal ${c}`,
    standard: "Padrão",
    link: "Ligação com o roteador",
    noWifi: "Este PC não está no Wi-Fi",
    noWifiDetail: "Ele está no cabo, ou não tem placa de Wi-Fi. O sinal do Wi-Fi não é o problema aqui.",
    wifiOff: "O Wi-Fi não está conectado",
    wifiOffDetail: "A placa de Wi-Fi existe, mas não está ligada a nenhuma rede agora.",
    speedTitle: "Velocidade",
    contracted: "Seu plano",
    wifiLink: "Ligação do Wi-Fi",
    download: "Download",
    upload: "Upload",
    latency: (ms: number, jitter?: number) => `Tempo de resposta de ${ms} ms${jitter !== undefined ? `, variando ${jitter} ms` : ""}.`,
    wifiLimits: "A ligação do Wi-Fi é menor que o seu plano: quem limita é o Wi-Fi, não a operadora.",
    deliversOf: (pct: number) => `Chegam ${pct}% do seu plano`,
    deliversGood: "Dentro do esperado. Medido deste computador, agora.",
    deliversLow: "Abaixo de 80% do plano. Meça de novo mais tarde, de preferência no cabo, antes de reclamar.",
    deliversBad: "Abaixo de 40% do plano, o mínimo da Anatel por medição. Meça no cabo para tirar o Wi-Fi da conta; se continuar assim, é a operadora.",
    measured: (down: string) => `${down} de download`,
    dnsTitle: "Tradução do nome dos sites (DNS)",
    site: "Site",
    time: "Tempo",
    ok: "Ok",
    slow: "Lento",
    failed: "Falhou",
    adapters: "Conexões em uso",
    foundTitle: "O que eu achei",
    foundCaption: (shown: number, total: number, folders: number) =>
      `${total > shown ? `${shown} de ${total}` : shown === 1 ? "1 arquivo" : `${shown} arquivos`} · procurei em ${folders === 1 ? "1 pasta" : `${folders} pastas`}`,
    partial: " · parei nos 20 segundos",
    nothingFound: "Nada com esse nome",
    nothingFoundDetail: (folders: number) => `Procurei em ${folders === 1 ? "1 pasta" : `${folders} pastas`} e na Lixeira. Tente outras palavras, ou diga o tipo do arquivo.`,
    modified: (date: string) => `mudou em ${date}`,
    wordsHit: (n: number, total: number) => `${n} de ${total} palavras`,
    downloadsTitle: "Seus Downloads, por tipo",
    downloadsCaption: (n: number, size: string) => `${n} arquivos soltos · ${size}`,
    organizeGroup: "Para onde vai cada tipo",
    organizeHint: "Pastas dentro de Downloads. Nada é apagado, e dá para desfazer.",
    installersGroup: "Instaladores",
    installersHint: "Desmarcados: muitos podem ir para a Lixeira em vez disso.",
    files: (n: number) => (n === 1 ? "1 arquivo" : `${n} arquivos`),
    oldInstallers: (n: number) => `${n} com mais de 90 dias`,
    organizedTitle: (n: number) => (n === 1 ? "1 arquivo arrumado" : `${n} arquivos arrumados`),
    organizedDetail: "Nada foi apagado: eles estão em pastas dentro de Downloads.",
    undoneTitle: (n: number) => (n === 1 ? "1 arquivo voltou" : `${n} arquivos voltaram`),
    undoneDetail: "Eles estão de novo onde estavam.",
    moveFailed: (n: number) => (n === 1 ? " 1 não pôde ser movido (pode estar aberto em algum programa)." : ` ${n} não puderam ser movidos (podem estar abertos em algum programa).`),
    backupFolders: "Suas pastas",
    backupHint: "Downloads vem desmarcada: costuma ser instalador.",
    inOneDrive: "já no OneDrive",
    cloudOnly: (size: string) => `${size} só na nuvem`,
    counting: "ainda contando",
    disks: "Para onde a cópia pode ir",
    drive: "Unidade",
    free: "Livre",
    total: "Total",
    removable: "Removível",
    windowsDisk: "Windows",
    outside: "Fora dessas pastas: salve à parte",
    outsideFound: "Tem aqui",
    outsideNotFound: "Não achei",
    copiedTitle: (n: number, dest: string) => `${n === 1 ? "1 arquivo copiado" : `${n.toLocaleString(locale())} arquivos copiados`} para ${dest}`,
    copiedDetail: (size: string, same: number, failed: number) =>
      [size, same ? `${same.toLocaleString(locale())} já estavam lá` : "", failed ? `${failed} falharam` : ""].filter(Boolean).join(" · ") + ". Os originais continuam onde estavam.",
    copyStopped: "A cópia parou no meio. Rode de novo para continuar: o que já está lá é pulado.",
    duplicatesTitle: "Cópias do mesmo arquivo",
    duplicatesCaption: (size: string) => `${size} desperdiçados`,
    copies: (n: number, each: string) => `${n} cópias · ${each} cada`,
    wasted: (size: string) => `${size} a mais`,
    extraCopies: "Cópias a mais",
    extraCopiesHint: (size: string) => `Idênticas, conferidas byte a byte. Uma cópia de cada fica. ${size} ao todo; nada vem marcado.`,
    keptIn: (place: string) => `Fica a de ${place}`,
  },
  es: {
    diskMeter: (unit: string) => `Disco ${unit}`,
    freeOf: (free: string, total: string) => `${free} libres de ${total}`,
    memoryInUse: (used: string, total: string) => `${used} de ${total} en uso`,
    yourComputerNow: "Tu computadora ahora",
    heavyNow: "Lo que más memoria usa ahora",
    startup: "Se abren al iniciar Windows",
    activeOf: (active: number, total: number) => `${active} activos de ${total}`,
    showing: (n: number) => `, mostrando ${n}`,
    topCrash: (program: string, times: number) => ` El programa que más se cerró con error fue ${program} (${times} veces en 30 días).`,
    noBlueScreens: (days: number) => `Ninguna pantalla azul en los últimos ${days} días`,
    noCrashDetail: (top: string) => `Windows no se ha trabado ni apagado solo.${top}`,
    blueScreenCount: (n: number) => `${n} ${n === 1 ? "pantalla azul" : "pantallas azules"}`,
    unexpectedShutdowns: (n: number) => `${n} ${n === 1 ? "apagado inesperado" : "apagados inesperados"}`,
    problemsTitle: (parts: string[], days: number) => `${parts.join(" y ")} en los últimos ${days} días`,
    notNormal: (top: string) => `Esto no es normal y vale la pena investigarlo.${top}`,
    yourFolders: "Tus carpetas",
    measuredTotal: (size: string) => `${size} sumando las carpetas medidas`,
    largestFiles: "Archivos más grandes",
    unusedFor: (days: number) => ` · sin uso hace ${days} días`,
    oldInstallersTitle: "Instaladores viejos en Descargas",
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
    normal: "Normal",
    thisPc: "Esta PC",
    windows: "Sistema",
    processor: "Procesador",
    processorBy: (vendor: string) => `Procesador ${vendor}`,
    cores: (n: number) => `${n} núcleos lógicos`,
    withGraphics: (gpu: string) => `con ${gpu}`,
    memory: "Memoria",
    disk: (unit: string, kind: string) => `Disco ${unit}${kind ? ` (${kind})` : ""}`,
    freeShort: (free: string) => `${free} libres`,
    graphics: "Tarjeta de video",
    graphicsBy: (vendor: string) => `Tarjeta de video ${vendor}`,
    integrated: "integrada",
    uptime: "Encendida hace",
    uptimeDays: (d: number) => (d === 1 ? "1 día" : `${d} días`),
    uptimeHours: (h: number) => (h === 1 ? "1 hora" : `${h} horas`),
    restartHelps: "reiniciar ayuda",
    nextLowDisk: (unit: string, pct: number) => `El disco ${unit} tiene solo ${pct}% libre`,
    nextMemory: (pct: number) => `La memoria está ${pct}% en uso`,
    nextStartup: (n: number) => `${n} programas se abren con Windows`,
    nextCrashes: "Traduce el código de cada pantalla azul, revisa los errores de hardware y dice la causa más probable.",
    timelineTitle: (days: number) => `Últimos ${days} días`,
    blueScreens: "Pantallas azules",
    shutdowns: "Se apagó sola",
    timelineCaption: "Cada marca es una vez. Marcas juntas quieren decir que está empeorando.",
    crashingPrograms: "Programas que se cerraron con error",
    program: "Programa",
    times30: "Veces en 30 días",
    pathTitle: "De tu PC a los sitios",
    pc: "Esta PC",
    router: "Router",
    internet: "Internet",
    sites: "Sitios",
    names: "nombres (DNS)",
    noReply: "no respondió",
    blocksPing: "no responde a pruebas",
    pathOk: "Todo en el camino respondió.",
    pathRouter: "El problema está entre esta PC y el router: el Wi-Fi o el cable.",
    pathInternet: "El router responde, pero internet no pasa de él: suele ser el proveedor.",
    pathDns: "Internet responde, pero el nombre de los sitios no se está traduciendo (DNS).",
    pathSlow: "Todo responde, pero un tramo está lento.",
    wifiTitle: "Tu Wi-Fi",
    network: "Red",
    signal: "Señal",
    band: "Banda",
    channel: (c: number) => `canal ${c}`,
    standard: "Estándar",
    link: "Enlace con el router",
    noWifi: "Esta PC no está en Wi-Fi",
    noWifiDetail: "Está por cable, o no tiene tarjeta de Wi-Fi. La señal del Wi-Fi no es el problema aquí.",
    wifiOff: "El Wi-Fi no está conectado",
    wifiOffDetail: "La tarjeta de Wi-Fi existe, pero no está conectada a ninguna red ahora.",
    speedTitle: "Velocidad",
    contracted: "Tu plan",
    wifiLink: "Enlace del Wi-Fi",
    download: "Descarga",
    upload: "Subida",
    latency: (ms: number, jitter?: number) => `Tiempo de respuesta de ${ms} ms${jitter !== undefined ? `, variando ${jitter} ms` : ""}.`,
    wifiLimits: "El enlace del Wi-Fi es menor que tu plan: lo que limita es el Wi-Fi, no el proveedor.",
    deliversOf: (pct: number) => `Llega el ${pct}% de tu plan`,
    deliversGood: "Dentro de lo esperado. Medido desde esta computadora, ahora.",
    deliversLow: "Por debajo del 80% del plan. Mide de nuevo más tarde, mejor por cable, antes de reclamar.",
    deliversBad: "Por debajo del 40% del plan. Mide por cable para descartar el Wi-Fi; si sigue así, es el proveedor.",
    measured: (down: string) => `${down} de descarga`,
    dnsTitle: "Traducción del nombre de los sitios (DNS)",
    site: "Sitio",
    time: "Tiempo",
    ok: "Ok",
    slow: "Lento",
    failed: "Falló",
    adapters: "Conexiones en uso",
    foundTitle: "Lo que encontré",
    foundCaption: (shown: number, total: number, folders: number) =>
      `${total > shown ? `${shown} de ${total}` : shown === 1 ? "1 archivo" : `${shown} archivos`} · busqué en ${folders === 1 ? "1 carpeta" : `${folders} carpetas`}`,
    partial: " · me detuve a los 20 segundos",
    nothingFound: "Nada con ese nombre",
    nothingFoundDetail: (folders: number) => `Busqué en ${folders === 1 ? "1 carpeta" : `${folders} carpetas`} y en la Papelera. Prueba otras palabras, o di el tipo de archivo.`,
    modified: (date: string) => `cambió el ${date}`,
    wordsHit: (n: number, total: number) => `${n} de ${total} palabras`,
    downloadsTitle: "Tus Descargas, por tipo",
    downloadsCaption: (n: number, size: string) => `${n} archivos sueltos · ${size}`,
    organizeGroup: "Adónde va cada tipo",
    organizeHint: "Carpetas dentro de Descargas. No se borra nada, y se puede deshacer.",
    installersGroup: "Instaladores",
    installersHint: "Sin marcar: muchos pueden ir a la Papelera en lugar de eso.",
    files: (n: number) => (n === 1 ? "1 archivo" : `${n} archivos`),
    oldInstallers: (n: number) => `${n} con más de 90 días`,
    organizedTitle: (n: number) => (n === 1 ? "1 archivo ordenado" : `${n} archivos ordenados`),
    organizedDetail: "No se borró nada: están en carpetas dentro de Descargas.",
    undoneTitle: (n: number) => (n === 1 ? "1 archivo volvió" : `${n} archivos volvieron`),
    undoneDetail: "Están de nuevo donde estaban.",
    moveFailed: (n: number) => (n === 1 ? " 1 no se pudo mover (puede estar abierto en algún programa)." : ` ${n} no se pudieron mover (pueden estar abiertos en algún programa).`),
    backupFolders: "Tus carpetas",
    backupHint: "Descargas viene sin marcar: suele ser de instaladores.",
    inOneDrive: "ya en OneDrive",
    cloudOnly: (size: string) => `${size} solo en la nube`,
    counting: "todavía contando",
    disks: "Adónde puede ir la copia",
    drive: "Unidad",
    free: "Libre",
    total: "Total",
    removable: "Extraíble",
    windowsDisk: "Windows",
    outside: "Fuera de estas carpetas: guárdalo aparte",
    outsideFound: "Está aquí",
    outsideNotFound: "No lo encontré",
    copiedTitle: (n: number, dest: string) => `${n === 1 ? "1 archivo copiado" : `${n.toLocaleString(locale())} archivos copiados`} a ${dest}`,
    copiedDetail: (size: string, same: number, failed: number) =>
      [size, same ? `${same.toLocaleString(locale())} ya estaban ahí` : "", failed ? `${failed} fallaron` : ""].filter(Boolean).join(" · ") + ". Los originales siguen donde estaban.",
    copyStopped: "La copia se detuvo a medias. Ejecútala de nuevo para continuar: lo que ya está ahí se omite.",
    duplicatesTitle: "Copias del mismo archivo",
    duplicatesCaption: (size: string) => `${size} desperdiciados`,
    copies: (n: number, each: string) => `${n} copias · ${each} cada una`,
    wasted: (size: string) => `${size} de más`,
    extraCopies: "Copias de más",
    extraCopiesHint: (size: string) => `Idénticas, comprobadas byte a byte. Una copia de cada una se queda. ${size} en total; nada viene marcado.`,
    keptIn: (place: string) => `Se queda la de ${place}`,
  },
  fr: {
    diskMeter: (unit: string) => `Disque ${unit}`,
    freeOf: (free: string, total: string) => `${free} libres sur ${total}`,
    memoryInUse: (used: string, total: string) => `${used} utilisés sur ${total}`,
    yourComputerNow: "Votre ordinateur en ce moment",
    heavyNow: "Ce qui utilise le plus de mémoire en ce moment",
    startup: "S'ouvrent au démarrage de Windows",
    activeOf: (active: number, total: number) => `${active} actifs sur ${total}`,
    showing: (n: number) => `, ${n} affichés`,
    topCrash: (program: string, times: number) => ` Le programme qui s'est le plus souvent fermé sur une erreur est ${program} (${times} fois en 30 jours).`,
    noBlueScreens: (days: number) => `Aucun écran bleu ces ${days} derniers jours`,
    noCrashDetail: (top: string) => `Windows ne s'est pas bloqué et ne s'est pas éteint tout seul.${top}`,
    blueScreenCount: (n: number) => (n === 1 ? "1 écran bleu" : `${n} écrans bleus`),
    unexpectedShutdowns: (n: number) => (n === 1 ? "1 arrêt inattendu" : `${n} arrêts inattendus`),
    problemsTitle: (parts: string[], days: number) => `${parts.join(" et ")} ces ${days} derniers jours`,
    notNormal: (top: string) => `Ce n'est pas normal et ça vaut la peine de regarder de plus près.${top}`,
    yourFolders: "Vos dossiers",
    measuredTotal: (size: string) => `${size} en additionnant les dossiers mesurés`,
    largestFiles: "Fichiers les plus gros",
    unusedFor: (days: number) => ` · inutilisé depuis ${days} jours`,
    oldInstallersTitle: "Anciens programmes d'installation dans Téléchargements",
    oldInstallersHint: "Téléchargés il y a plus de 90 jours.",
    bigFiles: "Vos plus gros fichiers",
    bigFilesHint: "Rien n'est coché ici.",
    untouched: (days: number) => `pas modifié depuis ${days} jours`,
    inRecycleBin: (n: number, size: string) => `${n === 1 ? "1 fichier" : `${n} fichiers`} dans la Corbeille${size ? ` · ${size}` : ""}`,
    spaceComesBack: "L'espace revient quand vous videz la Corbeille. D'ici là, vous pouvez les restaurer.",
    notMoved: (n: number) => (n === 1 ? "1 fichier n'a pas pu être déplacé." : `${n} fichiers n'ont pas pu être déplacés.`),
    timeToInternet: "Temps pour atteindre Internet",
    failedOf: (fails: number, tries: number) => `${fails} sur ${tries} ont échoué`,
    average: (ms: number) => `${ms} ms en moyenne`,
    normal: "Normal",
    thisPc: "Ce PC",
    windows: "Système",
    processor: "Processeur",
    processorBy: (vendor: string) => `Processeur ${vendor}`,
    cores: (n: number) => `${n} cœurs logiques`,
    withGraphics: (gpu: string) => `avec ${gpu}`,
    memory: "Mémoire",
    disk: (unit: string, kind: string) => `Disque ${unit}${kind ? ` (${kind})` : ""}`,
    freeShort: (free: string) => `${free} libres`,
    graphics: "Carte graphique",
    graphicsBy: (vendor: string) => `Carte graphique ${vendor}`,
    integrated: "intégrée",
    uptime: "Allumé depuis",
    uptimeDays: (d: number) => (d === 1 ? "1 jour" : `${d} jours`),
    uptimeHours: (h: number) => (h === 1 ? "1 heure" : `${h} heures`),
    restartHelps: "redémarrer aide",
    nextLowDisk: (unit: string, pct: number) => `Le disque ${unit} n'a plus que ${pct} % d'espace libre`,
    nextMemory: (pct: number) => `La mémoire est utilisée à ${pct} %`,
    nextStartup: (n: number) => `${n} programmes s'ouvrent avec Windows`,
    nextCrashes: "Traduit le code de chaque écran bleu, vérifie les erreurs matérielles et donne la cause la plus probable.",
    timelineTitle: (days: number) => `${days} derniers jours`,
    blueScreens: "Écrans bleus",
    shutdowns: "S'est éteint tout seul",
    timelineCaption: "Chaque marque correspond à une fois. Des marques rapprochées veulent dire que ça empire.",
    crashingPrograms: "Programmes qui se sont fermés sur une erreur",
    program: "Programme",
    times30: "Fois en 30 jours",
    pathTitle: "De votre PC jusqu'aux sites",
    pc: "Ce PC",
    router: "Routeur",
    internet: "Internet",
    sites: "Sites",
    names: "noms (DNS)",
    noReply: "n'a pas répondu",
    blocksPing: "ne répond pas aux tests",
    pathOk: "Tout a répondu sur le chemin.",
    pathRouter: "Le problème se situe entre ce PC et le routeur : le Wi-Fi ou le câble.",
    pathInternet: "Le routeur répond, mais Internet ne répond pas au-delà : c'est souvent le fournisseur d'accès.",
    pathDns: "Internet répond, mais les noms des sites ne sont pas traduits (DNS).",
    pathSlow: "Tout répond, mais une partie du chemin est lente.",
    wifiTitle: "Votre Wi-Fi",
    network: "Réseau",
    signal: "Signal",
    band: "Bande",
    channel: (c: number) => `canal ${c}`,
    standard: "Norme",
    link: "Liaison avec le routeur",
    noWifi: "Ce PC n'est pas en Wi-Fi",
    noWifiDetail: "Il est branché par câble, ou n'a pas de carte Wi-Fi. Le signal Wi-Fi n'est pas le problème ici.",
    wifiOff: "Le Wi-Fi n'est pas connecté",
    wifiOffDetail: "La carte Wi-Fi est bien là, mais elle n'est connectée à aucun réseau pour l'instant.",
    speedTitle: "Vitesse",
    contracted: "Votre abonnement",
    wifiLink: "Liaison Wi-Fi",
    download: "Téléchargement",
    upload: "Envoi",
    latency: (ms: number, jitter?: number) => `Temps de réponse de ${ms} ms${jitter !== undefined ? `, avec une variation de ${jitter} ms` : ""}.`,
    wifiLimits: "La liaison Wi-Fi est plus lente que votre abonnement : c'est le Wi-Fi qui limite, pas le fournisseur d'accès.",
    deliversOf: (pct: number) => `Vous recevez ${pct} % de votre abonnement`,
    deliversGood: "Dans la norme. Mesuré depuis cet ordinateur, à l'instant.",
    deliversLow: "Moins de 80 % de l'abonnement. Mesurez de nouveau plus tard, de préférence par câble, avant de vous plaindre.",
    deliversBad: "Moins de 40 % de l'abonnement. Mesurez par câble pour écarter le Wi-Fi ; si ça reste comme ça, c'est le fournisseur d'accès.",
    measured: (down: string) => `${down} en téléchargement`,
    dnsTitle: "Traduction des noms de sites (DNS)",
    site: "Site",
    time: "Temps",
    ok: "OK",
    slow: "Lent",
    failed: "Échec",
    adapters: "Connexions utilisées",
    foundTitle: "Ce que j'ai trouvé",
    foundCaption: (shown: number, total: number, folders: number) =>
      `${total > shown ? `${shown} sur ${total}` : shown === 1 ? "1 fichier" : `${shown} fichiers`} · recherche dans ${folders === 1 ? "1 dossier" : `${folders} dossiers`}`,
    partial: " · arrêté au bout de 20 secondes",
    nothingFound: "Rien avec ce nom",
    nothingFoundDetail: (folders: number) => `J'ai cherché dans ${folders === 1 ? "1 dossier" : `${folders} dossiers`} et dans la Corbeille. Essayez d'autres mots, ou précisez le type de fichier.`,
    modified: (date: string) => `modifié le ${date}`,
    wordsHit: (n: number, total: number) => `${n} mots sur ${total}`,
    downloadsTitle: "Vos Téléchargements, par type",
    downloadsCaption: (n: number, size: string) => `${n} fichiers en vrac · ${size}`,
    organizeGroup: "Où va chaque type",
    organizeHint: "Des dossiers dans Téléchargements. Rien n'est supprimé, et c'est réversible.",
    installersGroup: "Programmes d'installation",
    installersHint: "Non cochés : beaucoup peuvent plutôt aller à la Corbeille.",
    files: (n: number) => (n === 1 ? "1 fichier" : `${n} fichiers`),
    oldInstallers: (n: number) => `${n} de plus de 90 jours`,
    organizedTitle: (n: number) => (n === 1 ? "1 fichier rangé" : `${n} fichiers rangés`),
    organizedDetail: "Rien n'a été supprimé : ils sont dans des dossiers à l'intérieur de Téléchargements.",
    undoneTitle: (n: number) => (n === 1 ? "1 fichier remis en place" : `${n} fichiers remis en place`),
    undoneDetail: "Ils sont de nouveau là où ils étaient.",
    moveFailed: (n: number) => (n === 1 ? " 1 n'a pas pu être déplacé (il est peut-être ouvert dans un programme)." : ` ${n} n'ont pas pu être déplacés (ils sont peut-être ouverts dans un programme).`),
    backupFolders: "Vos dossiers",
    backupHint: "Téléchargements n'est pas coché : ce sont surtout des programmes d'installation.",
    inOneDrive: "déjà dans OneDrive",
    cloudOnly: (size: string) => `${size} seulement dans le cloud`,
    counting: "comptage en cours",
    disks: "Où la copie peut aller",
    drive: "Lecteur",
    free: "Libre",
    total: "Total",
    removable: "Amovible",
    windowsDisk: "Windows",
    outside: "Hors de ces dossiers : à sauvegarder à part",
    outsideFound: "Trouvé ici",
    outsideNotFound: "Introuvable",
    copiedTitle: (n: number, dest: string) => `${n === 1 ? "1 fichier copié" : `${n.toLocaleString(locale())} fichiers copiés`} vers ${dest}`,
    copiedDetail: (size: string, same: number, failed: number) =>
      [size, same ? `${same.toLocaleString(locale())} y étaient déjà` : "", failed ? `${failed} ont échoué` : ""].filter(Boolean).join(" · ") + ". Les originaux sont toujours là où ils étaient.",
    copyStopped: "La copie s'est arrêtée en cours de route. Relancez-la pour continuer : ce qui y est déjà est ignoré.",
    duplicatesTitle: "Copies du même fichier",
    duplicatesCaption: (size: string) => `${size} gaspillés`,
    copies: (n: number, each: string) => `${n} copies · ${each} chacune`,
    wasted: (size: string) => `${size} en trop`,
    extraCopies: "Copies en trop",
    extraCopiesHint: (size: string) => `Identiques, vérifiées octet par octet. Une copie de chaque est gardée. ${size} au total ; rien n'est coché.`,
    keptIn: (place: string) => `Celle de ${place} est gardée`,
  },
  "zh-CN": {
    diskMeter: (unit: string) => `磁盘 ${unit}`,
    freeOf: (free: string, total: string) => `${total} 中剩余 ${free}`,
    memoryInUse: (used: string, total: string) => `已用 ${used}，共 ${total}`,
    yourComputerNow: "你的电脑现在的状态",
    heavyNow: "现在最占内存的程序",
    startup: "随 Windows 启动的程序",
    activeOf: (active: number, total: number) => `${total} 个中有 ${active} 个已启用`,
    showing: (n: number) => `，显示 ${n} 个`,
    topCrash: (program: string, times: number) => `出错关闭最多的程序是 ${program}（30 天内 ${times} 次）。`,
    noBlueScreens: (days: number) => `过去 ${days} 天没有蓝屏`,
    noCrashDetail: (top: string) => `Windows 没有卡死，也没有自己关机。${top}`,
    blueScreenCount: (n: number) => `${n} 次蓝屏`,
    unexpectedShutdowns: (n: number) => `${n} 次意外关机`,
    problemsTitle: (parts: string[], days: number) => `过去 ${days} 天有 ${parts.join("和 ")}`,
    notNormal: (top: string) => `这不正常，值得查一查。${top}`,
    yourFolders: "你的文件夹",
    measuredTotal: (size: string) => `已测量的文件夹合计 ${size}`,
    largestFiles: "最大的文件",
    unusedFor: (days: number) => ` · ${days} 天未使用`,
    oldInstallersTitle: "“下载”中的旧安装程序",
    oldInstallersHint: "下载于 90 多天前。",
    bigFiles: "你最大的文件",
    bigFilesHint: "这里默认都不勾选。",
    untouched: (days: number) => `${days} 天没有改动`,
    inRecycleBin: (n: number, size: string) => `回收站中有 ${n} 个文件${size ? ` · ${size}` : ""}`,
    spaceComesBack: "清空回收站后空间才会释放。在那之前，你可以还原它们。",
    notMoved: (n: number) => `${n} 个文件无法移动。`,
    timeToInternet: "连到互联网所需的时间",
    failedOf: (fails: number, tries: number) => `${tries} 次中 ${fails} 次失败`,
    average: (ms: number) => `平均 ${ms} ms`,
    normal: "正常",
    thisPc: "此电脑",
    windows: "系统",
    processor: "处理器",
    processorBy: (vendor: string) => `${vendor} 处理器`,
    cores: (n: number) => `${n} 个逻辑核心`,
    withGraphics: (gpu: string) => `带 ${gpu}`,
    memory: "内存",
    disk: (unit: string, kind: string) => `磁盘 ${unit}${kind ? `（${kind}）` : ""}`,
    freeShort: (free: string) => `剩余 ${free}`,
    graphics: "显卡",
    graphicsBy: (vendor: string) => `${vendor} 显卡`,
    integrated: "集成显卡",
    uptime: "已开机",
    uptimeDays: (d: number) => `${d} 天`,
    uptimeHours: (h: number) => `${h} 小时`,
    restartHelps: "重启一下会有帮助",
    nextLowDisk: (unit: string, pct: number) => `磁盘 ${unit} 只剩 ${pct}% 可用空间`,
    nextMemory: (pct: number) => `内存已使用 ${pct}%`,
    nextStartup: (n: number) => `${n} 个程序随 Windows 启动`,
    nextCrashes: "解读每次蓝屏的代码，检查硬件错误，并给出最可能的原因。",
    timelineTitle: (days: number) => `过去 ${days} 天`,
    blueScreens: "蓝屏",
    shutdowns: "自己关机",
    timelineCaption: "每个标记代表一次。标记越密集，说明情况越糟。",
    crashingPrograms: "出错关闭的程序",
    program: "程序",
    times30: "30 天内次数",
    pathTitle: "从你的电脑到网站",
    pc: "此电脑",
    router: "路由器",
    internet: "互联网",
    sites: "网站",
    names: "域名解析（DNS）",
    noReply: "没有响应",
    blocksPing: "不响应测试",
    pathOk: "沿途全部都有响应。",
    pathRouter: "问题出在这台电脑和路由器之间：Wi-Fi 或网线。",
    pathInternet: "路由器有响应，但再往外的互联网没有响应：通常是网络运营商的问题。",
    pathDns: "互联网有响应，但网站名称没有被解析（DNS）。",
    pathSlow: "全部都有响应，但有一段比较慢。",
    wifiTitle: "你的 Wi-Fi",
    network: "网络",
    signal: "信号",
    band: "频段",
    channel: (c: number) => `信道 ${c}`,
    standard: "标准",
    link: "与路由器的连接",
    noWifi: "这台电脑没有连 Wi-Fi",
    noWifiDetail: "它用的是网线，或者没有 Wi-Fi 网卡。这里的问题不在 Wi-Fi 信号。",
    wifiOff: "Wi-Fi 未连接",
    wifiOffDetail: "Wi-Fi 网卡是有的，但现在没有连接任何网络。",
    speedTitle: "网速",
    contracted: "你的套餐",
    wifiLink: "Wi-Fi 连接速率",
    download: "下载",
    upload: "上传",
    latency: (ms: number, jitter?: number) => `响应时间 ${ms} ms${jitter !== undefined ? `，波动 ${jitter} ms` : ""}。`,
    wifiLimits: "Wi-Fi 连接速率低于你的套餐：限制网速的是 Wi-Fi，不是运营商。",
    deliversOf: (pct: number) => `你拿到了套餐的 ${pct}%`,
    deliversGood: "在正常范围内。这是此刻从这台电脑测得的结果。",
    deliversLow: "低于套餐的 80%。投诉之前，晚点再测一次，最好用网线。",
    deliversBad: "低于套餐的 40%。用网线测一次，排除 Wi-Fi 的影响；如果还是这样，就是运营商的问题。",
    measured: (down: string) => `下载 ${down}`,
    dnsTitle: "网站名称解析（DNS）",
    site: "网站",
    time: "时间",
    ok: "正常",
    slow: "慢",
    failed: "失败",
    adapters: "正在使用的连接",
    foundTitle: "我找到的内容",
    foundCaption: (shown: number, total: number, folders: number) => `${total > shown ? `${total} 个中的 ${shown} 个` : `${shown} 个文件`} · 搜索了 ${folders} 个文件夹`,
    partial: " · 在 20 秒时停止",
    nothingFound: "没有找到这个名称的文件",
    nothingFoundDetail: (folders: number) => `我搜索了 ${folders} 个文件夹和回收站。试试别的词，或者说一下文件类型。`,
    modified: (date: string) => `修改于 ${date}`,
    wordsHit: (n: number, total: number) => `${total} 个词中命中 ${n} 个`,
    downloadsTitle: "你的“下载”文件夹，按类型",
    downloadsCaption: (n: number, size: string) => `${n} 个零散文件 · ${size}`,
    organizeGroup: "每种类型放到哪里",
    organizeHint: "放进“下载”里的文件夹。不会删除任何东西，也可以撤销。",
    installersGroup: "安装程序",
    installersHint: "默认不勾选：很多其实可以直接放进回收站。",
    files: (n: number) => `${n} 个文件`,
    oldInstallers: (n: number) => `${n} 个超过 90 天`,
    organizedTitle: (n: number) => `已整理 ${n} 个文件`,
    organizedDetail: "没有删除任何东西：它们都在“下载”里的文件夹中。",
    undoneTitle: (n: number) => `已放回 ${n} 个文件`,
    undoneDetail: "它们已经回到原来的位置。",
    moveFailed: (n: number) => `${n} 个无法移动（可能在某个程序中打开着）。`,
    backupFolders: "你的文件夹",
    backupHint: "“下载”默认不勾选：里面通常是安装程序。",
    inOneDrive: "已在 OneDrive 中",
    cloudOnly: (size: string) => `${size} 仅在云端`,
    counting: "仍在统计",
    disks: "副本可以放在哪里",
    drive: "驱动器",
    free: "可用",
    total: "总计",
    removable: "可移动",
    windowsDisk: "Windows",
    outside: "这些文件夹之外的内容：请另行保存",
    outsideFound: "在这里找到",
    outsideNotFound: "没有找到",
    copiedTitle: (n: number, dest: string) => `已将 ${n.toLocaleString(locale())} 个文件复制到 ${dest}`,
    copiedDetail: (size: string, same: number, failed: number) =>
      [size, same ? `${same.toLocaleString(locale())} 个已经存在` : "", failed ? `${failed} 个失败` : ""].filter(Boolean).join(" · ") + "。原文件仍在原来的位置。",
    copyStopped: "复制中途停止了。再运行一次即可继续：已经复制的内容会被跳过。",
    duplicatesTitle: "同一个文件的副本",
    duplicatesCaption: (size: string) => `浪费了 ${size}`,
    copies: (n: number, each: string) => `${n} 个副本 · 每个 ${each}`,
    wasted: (size: string) => `多占 ${size}`,
    extraCopies: "多余的副本",
    extraCopiesHint: (size: string) => `完全相同，已逐字节核对。每个文件都会保留一份。共 ${size}；默认都不勾选。`,
    keptIn: (place: string) => `保留 ${place} 中的那份`,
  },
  ja: {
    diskMeter: (unit: string) => `ディスク ${unit}`,
    freeOf: (free: string, total: string) => `${total} 中 ${free} の空き`,
    memoryInUse: (used: string, total: string) => `${total} 中 ${used} を使用中`,
    yourComputerNow: "現在のコンピューター",
    heavyNow: "今いちばんメモリを使っているもの",
    startup: "Windows の起動時に開くもの",
    activeOf: (active: number, total: number) => `${total} 個中 ${active} 個が有効`,
    showing: (n: number) => `、${n} 個を表示`,
    topCrash: (program: string, times: number) => `エラーで閉じた回数が最も多いプログラムは ${program} です（30 日間で ${times} 回）。`,
    noBlueScreens: (days: number) => `過去 ${days} 日間にブルースクリーンはありません`,
    noCrashDetail: (top: string) => `Windows はフリーズも勝手なシャットダウンもしていません。${top}`,
    blueScreenCount: (n: number) => `ブルースクリーン ${n} 回`,
    unexpectedShutdowns: (n: number) => `予期しないシャットダウン ${n} 回`,
    problemsTitle: (parts: string[], days: number) => `過去 ${days} 日間に${parts.join("と")}`,
    notNormal: (top: string) => `これは普通ではないので、調べる価値があります。${top}`,
    yourFolders: "あなたのフォルダー",
    measuredTotal: (size: string) => `測定したフォルダーの合計 ${size}`,
    largestFiles: "大きいファイル",
    unusedFor: (days: number) => ` · ${days} 日間未使用`,
    oldInstallersTitle: "ダウンロード内の古いインストーラー",
    oldInstallersHint: "90 日以上前にダウンロードしたものです。",
    bigFiles: "あなたの大きいファイル",
    bigFilesHint: "ここには最初からチェックの入った項目はありません。",
    untouched: (days: number) => `${days} 日間変更なし`,
    inRecycleBin: (n: number, size: string) => `ごみ箱に ${n} 個のファイル${size ? ` · ${size}` : ""}`,
    spaceComesBack: "ごみ箱を空にすると容量が戻ります。それまでは元に戻せます。",
    notMoved: (n: number) => `${n} 個のファイルを移動できませんでした。`,
    timeToInternet: "インターネットに届くまでの時間",
    failedOf: (fails: number, tries: number) => `${tries} 回中 ${fails} 回失敗`,
    average: (ms: number) => `平均 ${ms} ms`,
    normal: "正常",
    thisPc: "この PC",
    windows: "システム",
    processor: "プロセッサ",
    processorBy: (vendor: string) => `${vendor} プロセッサ`,
    cores: (n: number) => `${n} 論理コア`,
    withGraphics: (gpu: string) => `${gpu} 搭載`,
    memory: "メモリ",
    disk: (unit: string, kind: string) => `ディスク ${unit}${kind ? `（${kind}）` : ""}`,
    freeShort: (free: string) => `${free} の空き`,
    graphics: "グラフィックス",
    graphicsBy: (vendor: string) => `${vendor} グラフィックス`,
    integrated: "内蔵",
    uptime: "起動してから",
    uptimeDays: (d: number) => `${d} 日`,
    uptimeHours: (h: number) => `${h} 時間`,
    restartHelps: "再起動すると改善します",
    nextLowDisk: (unit: string, pct: number) => `ディスク ${unit} の空きは ${pct}% だけです`,
    nextMemory: (pct: number) => `メモリは ${pct}% 使用中です`,
    nextStartup: (n: number) => `${n} 個のプログラムが Windows と一緒に開きます`,
    nextCrashes: "ブルースクリーンごとのコードを読み解き、ハードウェアのエラーを確認して、最も可能性の高い原因を伝えます。",
    timelineTitle: (days: number) => `過去 ${days} 日間`,
    blueScreens: "ブルースクリーン",
    shutdowns: "勝手にシャットダウン",
    timelineCaption: "印 1 つが 1 回です。印が詰まっているほど悪化しています。",
    crashingPrograms: "エラーで閉じたプログラム",
    program: "プログラム",
    times30: "30 日間の回数",
    pathTitle: "PC からウェブサイトまで",
    pc: "この PC",
    router: "ルーター",
    internet: "インターネット",
    sites: "ウェブサイト",
    names: "名前解決（DNS）",
    noReply: "応答なし",
    blocksPing: "テストに応答しません",
    pathOk: "経路上のすべてが応答しました。",
    pathRouter: "問題はこの PC とルーターの間にあります：Wi-Fi かケーブルです。",
    pathInternet: "ルーターは応答していますが、その先のインターネットが応答しません：たいていはプロバイダーの問題です。",
    pathDns: "インターネットは応答していますが、サイトの名前が変換されていません（DNS）。",
    pathSlow: "すべて応答していますが、一部の区間が遅くなっています。",
    wifiTitle: "あなたの Wi-Fi",
    network: "ネットワーク",
    signal: "信号",
    band: "帯域",
    channel: (c: number) => `チャネル ${c}`,
    standard: "規格",
    link: "ルーターとのリンク",
    noWifi: "この PC は Wi-Fi に接続していません",
    noWifiDetail: "ケーブルで接続しているか、Wi-Fi カードがありません。ここでは Wi-Fi の信号は問題ではありません。",
    wifiOff: "Wi-Fi が接続されていません",
    wifiOffDetail: "Wi-Fi カードはありますが、今はどのネットワークにも接続していません。",
    speedTitle: "速度",
    contracted: "ご契約のプラン",
    wifiLink: "Wi-Fi のリンク速度",
    download: "ダウンロード",
    upload: "アップロード",
    latency: (ms: number, jitter?: number) => `応答時間 ${ms} ms${jitter !== undefined ? `、ばらつき ${jitter} ms` : ""}。`,
    wifiLimits: "Wi-Fi のリンク速度が契約プランより遅いため、速度を制限しているのはプロバイダーではなく Wi-Fi です。",
    deliversOf: (pct: number) => `契約プランの ${pct}% が出ています`,
    deliversGood: "想定の範囲内です。今このコンピューターから測定しました。",
    deliversLow: "契約プランの 80% 未満です。苦情を言う前に、できればケーブルで、時間をおいてもう一度測ってください。",
    deliversBad: "契約プランの 40% 未満です。ケーブルで測って Wi-Fi が原因でないか確かめてください。それでも同じなら、プロバイダーの問題です。",
    measured: (down: string) => `ダウンロード ${down}`,
    dnsTitle: "サイト名の変換（DNS）",
    site: "サイト",
    time: "時間",
    ok: "OK",
    slow: "遅い",
    failed: "失敗",
    adapters: "使用中の接続",
    foundTitle: "見つかったもの",
    foundCaption: (shown: number, total: number, folders: number) => `${total > shown ? `${total} 件中 ${shown} 件` : `${shown} 個のファイル`} · ${folders} 個のフォルダーを検索`,
    partial: " · 20 秒で中止",
    nothingFound: "その名前のものはありません",
    nothingFoundDetail: (folders: number) => `${folders} 個のフォルダーとごみ箱を探しました。別の言葉を試すか、ファイルの種類を教えてください。`,
    modified: (date: string) => `${date} に変更`,
    wordsHit: (n: number, total: number) => `${total} 語中 ${n} 語が一致`,
    downloadsTitle: "ダウンロード フォルダー（種類別）",
    downloadsCaption: (n: number, size: string) => `ばらばらのファイル ${n} 個 · ${size}`,
    organizeGroup: "種類ごとの移動先",
    organizeHint: "ダウンロード内のフォルダーです。何も削除されず、元に戻せます。",
    installersGroup: "インストーラー",
    installersHint: "チェックなし：多くはごみ箱に移しても構いません。",
    files: (n: number) => `${n} 個のファイル`,
    oldInstallers: (n: number) => `90 日以上前のもの ${n} 個`,
    organizedTitle: (n: number) => `${n} 個のファイルを整理しました`,
    organizedDetail: "何も削除していません：ダウンロード内のフォルダーにあります。",
    undoneTitle: (n: number) => `${n} 個のファイルを元に戻しました`,
    undoneDetail: "元の場所に戻っています。",
    moveFailed: (n: number) => `${n} 個は移動できませんでした（プログラムで開いている可能性があります）。`,
    backupFolders: "あなたのフォルダー",
    backupHint: "ダウンロードは最初はチェックなしです：たいていはインストーラーだからです。",
    inOneDrive: "OneDrive に保存済み",
    cloudOnly: (size: string) => `${size} はクラウドのみ`,
    counting: "集計中",
    disks: "コピーの保存先",
    drive: "ドライブ",
    free: "空き",
    total: "合計",
    removable: "リムーバブル",
    windowsDisk: "Windows",
    outside: "これらのフォルダーの外にあるもの：別に保存してください",
    outsideFound: "ここにあります",
    outsideNotFound: "見つかりません",
    copiedTitle: (n: number, dest: string) => `${n.toLocaleString(locale())} 個のファイルを ${dest} にコピーしました`,
    copiedDetail: (size: string, same: number, failed: number) =>
      [size, same ? `${same.toLocaleString(locale())} 個はすでにありました` : "", failed ? `${failed} 個は失敗しました` : ""].filter(Boolean).join(" · ") + "。元のファイルはそのまま残っています。",
    copyStopped: "コピーが途中で止まりました。もう一度実行すると続きから再開します：すでにあるものはスキップされます。",
    duplicatesTitle: "同じファイルのコピー",
    duplicatesCaption: (size: string) => `${size} の無駄`,
    copies: (n: number, each: string) => `${n} 個のコピー · 各 ${each}`,
    wasted: (size: string) => `${size} 余分`,
    extraCopies: "余分なコピー",
    extraCopiesHint: (size: string) => `1 バイトずつ確認した、まったく同じファイルです。それぞれ 1 つは残ります。合計 ${size}、最初からチェックの入った項目はありません。`,
    keptIn: (place: string) => `${place} のものを残します`,
  },
});

const mbps = (v: number) => `${v.toLocaleString(locale(), { maximumFractionDigits: v < 10 ? 1 : 0 })} Mbps`;
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};

function placeText(folder: string): string {
  const parts = folder.split(/[\\/]/).filter(Boolean);
  if (parts[0] === "~") parts.shift();
  const [first, ...rest] = parts;
  if (first === undefined) return folder;
  const place = folderName(first);
  return rest.length > 2 ? `${place} › … › ${rest.slice(-2).join(" › ")}` : [place, ...rest].join(" › ");
}

type Next = Extract<Visual, { type: "next" }>["items"][number];
const next = (items: (Next | null)[]): Visual[] => {
  const shown = items.filter((i): i is Next => Boolean(i));
  return shown.length ? [{ type: "next", items: shown.slice(0, 2) }] : [];
};

/** `periodo` vem como texto no idioma do Rust: só o número vale. */
const periodDays = (r: Record<string, unknown>) => Number(/\d+/.exec(str(r.periodo))?.[0]) || 90;

const drawers = new Map<string, Drawer>([
  [
    "pc_overview",
    r => {
      const [meters, ...rest] = overview(r);
      return [meters, ...pcFacts(r), ...rest, ...overviewNext(r)];
    },
  ],
  ["pc_startup", r => [...startup(r), ...startupNext(r)]],
  ["pc_stability", r => [...stability(r), ...stabilityMore(r)]],
  ["files_scan", scanned],
  ["files_to_recycle_bin", recycleDone],
  [
    "files_duplicates",
    (r, mcpId) => {
      const choice = duplicateChoice(r, mcpId);
      return choice ? [choice] : duplicates(r);
    },
  ],
  ["files_find", found],
  ["files_organize", organize],
  ["files_move", movedFiles],
  ["files_backup_plan", backupPlan],
  ["files_copy", copied],
  ["show_steps", steps],
  ["net_ping", r => [...netPath(r), ...ping(r)]],
  ["net_wifi", wifi],
  ["net_speedtest", speed],
  ["net_dns", dns],
  ["net_adapters", adapters],
  ["net_checkup", checkup],
]);

export const builtinDraw = new Map<string, Drawer>([...drawers].map(([tool, draw]) => [tool, (r, mcpId) => ("erro" in r ? [] : draw(r, mcpId))]));

const shape =
  (tool: string, test: (r: Record<string, unknown>) => boolean): Shape =>
  r =>
    test(r) ? tool : null;

/** Conferidos nesta ordem: o mais genérico (net_ping) por último. */
export const builtinShapes: Record<string, Shape[]> = {
  "file-scout": [
    shape("files_scan", r => "instaladores_antigos_em_downloads" in r && "pastas" in r),
    // files_move também devolve "movidos": vem antes da Lixeira, pelo "ja_estavam_la" que só ele tem.
    shape("files_move", r => "ja_estavam_la" in r && "movidos" in r),
    shape("files_to_recycle_bin", r => "movidos" in r && "quantidade_movida" in r),
    shape("files_find", r => "criterios" in r && Array.isArray(r.resultados)),
    shape("files_organize", r => "arquivos_soltos" in r && "grupos" in r),
    shape("files_backup_plan", r => "fora_das_pastas" in r),
    shape("files_copy", r => "arquivos_copiados" in r),
    shape("files_duplicates", r => "grupos_de_copias" in r),
  ],
  "step-guide": [shape("show_steps", r => "titulo" in r && Array.isArray(r.passos))],
  "pc-doctor": [
    shape("pc_overview", r => "memoria_em_uso_pct" in r && "discos" in r),
    shape("pc_startup", r => "programas" in r && "ativos" in r),
    shape("pc_stability", r => "telas_azuis" in r),
  ],
  "net-probe": [
    shape("net_checkup", r => "caminho" in r && "nomes" in r),
    shape("net_wifi", r => "tem_wifi" in r),
    shape("net_speedtest", r => "download_mbps" in r),
    shape("net_dns", r => "resolucao_de_nomes" in r),
    shape("net_adapters", r => "adaptadores_em_uso" in r),
    shape("net_ping", r => Array.isArray(r.resultados)),
  ],
};

function overview(r: Record<string, unknown>): [Visual, ...Visual[]] {
  const x = t();
  const items: Extract<Visual, { type: "meters" }>["items"] = [];
  for (const disk of arr(r.discos)) {
    const free = num(disk.livre_pct);
    const used = Math.max(0, Math.min(100, 100 - free));
    const unit = str(disk.unidade).replace(/\\$/, "");
    items.push({ label: x.diskMeter(unit), percent: used, caption: x.freeOf(formatGb(num(disk.livre_gb)), formatGb(num(disk.total_gb))), tone: usedTone(used) });
  }
  const mem = num(r.memoria_em_uso_pct);
  items.splice(Math.min(1, items.length), 0, {
    label: x.memory,
    percent: mem,
    caption: x.memoryInUse(formatGb(num(r.memoria_em_uso_gb)), formatGb(num(r.memoria_total_gb))),
    tone: usedTone(mem),
  });
  const out: [Visual, ...Visual[]] = [{ type: "meters", title: [str(r.sistema), str(r.processador)].filter(Boolean).join(" · ") || x.yourComputerNow, items }];
  const heavy = arr(r.programas_que_mais_usam_memoria).slice(0, 5);
  if (heavy.length) {
    out.push({
      type: "list",
      title: x.heavyNow,
      items: heavy.map(p => {
        const mb = num(p.memoria_mb);
        return { label: programName(str(p.programa)), meta: formatGb(mb / 1024), tone: mb >= 4096 ? "warning" : "neutral" };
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
  const days = periodDays(r);
  const crashes = arr(r.programas_que_mais_fecharam_com_erro_30_dias);
  const top = crashes[0];
  const topText = top ? x.topCrash(str(top.programa), num(top.vezes)) : "";
  if (!bsod && !shutdowns) {
    return [{ type: "verdict", tone: "success", title: x.noBlueScreens(days), detail: x.noCrashDetail(topText) }];
  }
  const parts = [bsod ? x.blueScreenCount(bsod) : "", shutdowns ? x.unexpectedShutdowns(shutdowns) : ""].filter(Boolean);
  return [{ type: "verdict", tone: bsod ? "danger" : "warning", title: x.problemsTitle(parts, days), detail: x.notNormal(topText) }];
}

const vendors: Record<string, string> = { amd: "AMD", intel: "Intel", nvidia: "NVIDIA", qualcomm: "Qualcomm" };

export function chipName(raw: string): { vendor?: string; model: string; extra?: string } {
  let name = raw
    .replace(/\((R|TM)\)|®|™/gi, "")
    .replace(/\s+@\s*[\d.,]+\s*GHz.*$/i, "")
    .replace(/\s+(CPU|Processor)\b.*$/i, "")
    .replace(/\s+\d+-Core\b.*$/i, "")
    .replace(/^\d+(st|nd|rd|th)\s+Gen\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  let extra: string | undefined;
  const bundled = /\s+(?:w\/|with)\s+(.+)$/i.exec(name);
  if (bundled?.[1]) {
    extra = bundled[1].replace(/\s+Graphics$/i, "").trim();
    name = name.slice(0, bundled.index).trim();
  }
  const first = name.split(" ")[0] ?? "";
  const vendor = vendors[first.toLowerCase()];
  const rest = vendor ? name.slice(first.length).trim() : name;
  const model = rest.replace(/\s+GPU$/i, "").trim() || rest;
  return { ...(vendor ? { vendor } : {}), model, ...(extra ? { extra } : {}) };
}

function pcFacts(r: Record<string, unknown>): Visual[] {
  const x = t();
  const items: Extract<Visual, { type: "facts" }>["items"] = [];
  const cpu = chipName(str(r.processador));
  if (cpu.model) {
    const detail = [num(r.nucleos_logicos) ? x.cores(num(r.nucleos_logicos)) : "", cpu.extra ? x.withGraphics(cpu.extra) : ""].filter(Boolean).join(" · ");
    items.push({ label: cpu.vendor ? x.processorBy(cpu.vendor) : x.processor, value: cpu.model, ...(detail ? { detail } : {}) });
  }
  if (num(r.memoria_total_gb)) items.push({ label: x.memory, value: formatGb(Math.round(num(r.memoria_total_gb))) });
  for (const d of arr(r.discos).slice(0, 2)) {
    const kind = /ssd/i.test(str(d.tipo)) ? "SSD" : /hdd/i.test(str(d.tipo)) ? "HD" : "";
    const free = num(d.livre_pct);
    items.push({ label: x.disk(str(d.unidade).replace(/\\$/, ""), kind), value: formatGb(num(d.total_gb)), detail: x.freeShort(formatGb(num(d.livre_gb))), tone: free < 10 ? "danger" : free < 20 ? "warning" : undefined });
  }
  const gpu = arr(r.placas_de_video).find(v => v.integrada !== true) ?? arr(r.placas_de_video)[0];
  const card = chipName(str(gpu?.nome));
  if (gpu && card.model) {
    items.push({ label: card.vendor ? x.graphicsBy(card.vendor) : x.graphics, value: card.model, ...(gpu.integrada === true ? { detail: x.integrated } : {}) });
  }
  const hours = num(r.ligado_ha_horas);
  if (r.ligado_ha_horas !== undefined) {
    const days = Math.floor(hours / 24);
    items.push({ label: x.uptime, value: days ? x.uptimeDays(days) : x.uptimeHours(hours), ...(days >= 7 ? { detail: x.restartHelps, tone: "warning" as Tone } : {}) });
  }
  return items.length ? [{ type: "facts", title: x.thisPc, ...(str(r.sistema) ? { caption: str(r.sistema) } : {}), items }] : [];
}

function overviewNext(r: Record<string, unknown>): Visual[] {
  const x = t();
  const low = arr(r.discos).find(d => num(d.livre_pct) < 15);
  const memory = num(r.memoria_em_uso_pct);
  return next([
    low ? { actionId: "faxina-disco", reason: x.nextLowDisk(str(low.unidade).replace(/\\$/, ""), Math.round(num(low.livre_pct))) } : null,
    memory >= 85 ? { actionId: "pc-lento-real", reason: x.nextMemory(Math.round(memory)) } : null,
  ]);
}

function startupNext(r: Record<string, unknown>): Visual[] {
  const active = arr(r.programas).filter(p => p.ativo === true).length;
  return active >= 8 ? next([{ actionId: "pc-lento-real", reason: t().nextStartup(active) }]) : [];
}

function stabilityMore(r: Record<string, unknown>): Visual[] {
  const x = t();
  const days = periodDays(r);
  const bsod = strings(r.datas_telas_azuis);
  const off = strings(r.datas_desligamentos_inesperados);
  const out: Visual[] = [];
  if (bsod.length + off.length >= 2) {
    out.push({
      type: "timeline",
      title: x.timelineTitle(days),
      caption: x.timelineCaption,
      days,
      end: isoDate(),
      series: [
        ...(bsod.length ? [{ label: x.blueScreens, tone: "danger" as Tone, dates: bsod }] : []),
        ...(off.length ? [{ label: x.shutdowns, tone: "warning" as Tone, dates: off }] : []),
      ],
    });
  }
  const crashes = arr(r.programas_que_mais_fecharam_com_erro_30_dias).filter(c => num(c.vezes) > 0);
  if (crashes.length >= 2) {
    out.push({
      type: "table",
      title: x.crashingPrograms,
      columns: [x.program, x.times30],
      rows: crashes.map(c => ({ cells: [programName(str(c.programa)), String(num(c.vezes))], ...(num(c.vezes) >= 10 ? { tone: "warning" as Tone } : {}) })),
    });
  }
  if (num(r.telas_azuis) || num(r.desligamentos_inesperados)) out.push(...next([{ actionId: "telas-azuis", reason: x.nextCrashes }]));
  return out;
}

type Link = "ok" | "slow" | "bad" | "unknown";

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

function netPath(r: Record<string, unknown>): Visual[] {
  const x = t();
  const rows = arr(r.resultados);
  if (!rows.length) return [];
  const router = r.roteador && typeof r.roteador === "object" ? record(r.roteador) : null;
  const okRows = rows.filter(row => num(row.falhas) < num(row.tentativas || 4));
  const internetMs = okRows.length ? Math.round(okRows.reduce((s, row) => s + num(row.media_ms), 0) / okRows.length) : 0;
  const internet: Link = !okRows.length ? "bad" : internetMs > 150 || rows.some(row => num(row.falhas) > 0) ? "slow" : "ok";
  // Roteador que não responde ao teste com a internet funcionando só bloqueia o ping: não é falha.
  const routerLink: Link = !router ? "unknown" : router.respondeu === true ? (num(router.ms) > 50 ? "slow" : "ok") : internet === "bad" ? "bad" : "unknown";
  const names = r.nomes_de_sites && typeof r.nomes_de_sites === "object" ? record(r.nomes_de_sites) : null;
  const dnsLink: Link = !names ? "unknown" : names.ok === true ? (num(names.ms) > 800 ? "slow" : "ok") : "bad";
  const links: Link[] = [routerLink, internet, dnsLink];
  const caption =
    routerLink === "bad"
      ? x.pathRouter
      : internet === "bad"
        ? x.pathInternet
        : dnsLink === "bad"
          ? x.pathDns
          : links.includes("slow")
            ? x.pathSlow
            : x.pathOk;
  const routerMeta = !router ? "" : router.respondeu === true ? `${num(router.ms)} ms` : routerLink === "unknown" ? x.blocksPing : x.noReply;
  return [
    {
      type: "path",
      title: x.pathTitle,
      caption,
      nodes: [
        { label: x.pc },
        { label: x.router, ...(routerMeta ? { meta: routerMeta } : {}) },
        { label: x.internet, meta: okRows.length ? `${internetMs} ms` : x.noReply },
        { label: x.sites, meta: names ? (names.ok === true ? `${x.names} · ${num(names.ms)} ms` : x.names) : x.names },
      ],
      links,
    },
  ];
}

function wifi(r: Record<string, unknown>): Visual[] {
  const x = t();
  if (r.tem_wifi === false) return [{ type: "verdict", tone: "neutral", title: x.noWifi, detail: x.noWifiDetail }];
  const list = arr(r.interfaces);
  const w = list.find(i => i.conectado === true) ?? list[0];
  if (!w || r.conectado === false) return [{ type: "verdict", tone: "warning", title: x.wifiOff, detail: x.wifiOffDetail }];
  const signal = opt(w.sinal_pct);
  const items: Extract<Visual, { type: "facts" }>["items"] = [];
  if (signal !== undefined) items.push({ label: x.signal, value: `${signal}%`, ...(str(w.sinal) ? { detail: str(w.sinal) } : {}), tone: signal < 40 ? "danger" : signal < 60 ? "warning" : "success" });
  if (str(w.faixa)) items.push({ label: x.band, value: str(w.faixa), ...(opt(w.canal) !== undefined ? { detail: x.channel(num(w.canal)) } : {}) });
  const down = opt(w.recepcao_mbps);
  const up = opt(w.transmissao_mbps);
  if (down !== undefined || up !== undefined) items.push({ label: x.link, value: mbps(Math.max(down ?? 0, up ?? 0)), ...(down !== undefined && up !== undefined && down !== up ? { detail: `↓ ${mbps(down)} · ↑ ${mbps(up)}` } : {}) });
  if (str(w.geracao) || str(w.padrao)) items.push({ label: x.standard, value: str(w.geracao) || str(w.padrao), ...(str(w.geracao) && str(w.padrao) ? { detail: str(w.padrao) } : {}) });
  return items.length ? [{ type: "facts", title: x.wifiTitle, ...(str(w.rede) ? { caption: `${x.network}: ${str(w.rede)}` } : {}), items }] : [];
}

function speed(r: Record<string, unknown>): Visual[] {
  const x = t();
  const down = opt(r.download_mbps);
  if (down === undefined) return [];
  const up = opt(r.upload_mbps);
  const plan = opt(r.contratado_mbps);
  const link = opt(r.wifi_link_mbps);
  const pct = plan ? Math.round((down / plan) * 100) : undefined;
  const tone: Tone = pct === undefined ? "neutral" : pct >= 80 ? "success" : pct >= 40 ? "warning" : "danger";
  const items: Extract<Visual, { type: "scale" }>["items"] = [];
  if (plan) items.push({ label: x.contracted, value: plan, display: mbps(plan) });
  if (link) items.push({ label: x.wifiLink, value: link, display: mbps(link), tone: plan && link < plan ? "warning" : "neutral" });
  items.push({ label: x.download, value: down, display: mbps(down), tone: pct === undefined ? "success" : tone });
  if (up !== undefined) items.push({ label: x.upload, value: up, display: mbps(up) });
  const latency = opt(r.latencia_ms);
  const caption = [latency !== undefined ? x.latency(Math.round(latency), opt(r.variacao_ms) !== undefined ? Math.round(num(r.variacao_ms)) : undefined) : "", link && plan && link < plan ? x.wifiLimits : ""]
    .filter(Boolean)
    .join(" ");
  const out: Visual[] = [];
  if (pct !== undefined) {
    out.push({ type: "verdict", tone, title: x.deliversOf(pct), detail: pct >= 80 ? x.deliversGood : pct >= 40 ? x.deliversLow : x.deliversBad });
  }
  out.push({ type: "scale", title: pct === undefined ? x.measured(mbps(down)) : x.speedTitle, ...(caption ? { caption } : {}), items });
  return out;
}

function dns(r: Record<string, unknown>): Visual[] {
  const x = t();
  const rows = arr(r.resolucao_de_nomes);
  if (!rows.length) return [];
  return [
    {
      type: "table",
      title: x.dnsTitle,
      columns: [x.site, x.time],
      rows: rows.map(row => {
        const ms = num(row.ms);
        const ok = row.ok === true;
        return { cells: [str(row.site), ok ? `${ms} ms` : "—"], badge: !ok ? x.failed : ms > 800 ? x.slow : x.ok, tone: !ok ? "danger" : ms > 800 ? "warning" : "success" };
      }),
    },
  ];
}

function adapters(r: Record<string, unknown>): Visual[] {
  const rows = arr(r.adaptadores_em_uso);
  if (!rows.length) return [];
  return [
    {
      type: "list",
      title: t().adapters,
      items: rows.slice(0, 6).map(a => ({ label: str(a.adaptador), meta: strings(a.enderecos).filter(ip => !ip.includes(":")).join(", ") || undefined })),
    },
  ];
}

/** O Wi-Fi só aparece conectado: no cabo, "Wi-Fi desligado" seria falso alarme. */
function checkup(r: Record<string, unknown>): Visual[] {
  const part = (key: string, draw: (p: Record<string, unknown>) => Visual[]) => {
    const p = record(r[key]);
    return "erro" in p ? [] : draw(p);
  };
  const onWifi = arr(record(r.wifi).interfaces).some(i => i.conectado === true);
  return [...part("caminho", netPath), ...(onWifi ? part("wifi", wifi) : []), ...part("velocidade", speed), ...part("nomes", dns), ...part("adaptadores", adapters)];
}

/** No disco as pastas se chamam sempre em inglês; a temporária vem com "(TEMP)". */
function scanned(r: Record<string, unknown>, mcpId: string): Visual[] {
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
      caption: x.measuredTotal(formatGb(total)),
      unit: "GB",
      segments: folders.map(f => ({ label: f.label, value: f.value, tone: f.temp ? "success" : "accent" })),
    });
  }
  const choice = fileChoice(r, mcpId);
  if (choice) return [...out, choice];
  const big = arr(r.maiores_arquivos).slice(0, 4);
  if (big.length) {
    out.push({
      type: "list",
      title: x.largestFiles,
      items: big.map(f => {
        const days = num(f.dias_sem_mudar);
        const path = str(f.arquivo);
        return { label: path.split(/[\\/]/).pop() ?? path, meta: `${formatGb(num(f.tamanho_gb))}${days > 90 ? x.unusedFor(days) : ""}`, tone: days > 365 ? "warning" : "neutral" };
      }),
    });
  }
  return out;
}

const fileLabel = (path: string) => path.split(/[\\/]/).pop() || path;

function filePlace(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  parts.pop();
  if (parts[0] === "~") parts.shift();
  const [first, ...rest] = parts;
  if (first === undefined) return "";
  return rest.at(-1) ?? folderName(first);
}

/** Só instaladores (exe, msi) vêm marcados: compactados, imagens de disco e os maiores são da pessoa. */
function fileChoice(r: Record<string, unknown>, mcpId: string): Visual | null {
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
      return { id: path, label: fileLabel(path), place: filePlace(path), meta: [path, days > 90 ? x.untouched(days) : ""].filter(Boolean).join(" · "), gb: num(f.tamanho_gb), checked: false };
    })
    .filter(f => f.id && !seen.has(f.id));
  const groups: ChoiceGroup[] = [
    { title: x.oldInstallersTitle, hint: x.oldInstallersHint, tone: "success", items: installers },
    { title: x.bigFiles, hint: x.bigFilesHint, tone: "accent", personal: true, items: big },
  ];
  const shown = groups.filter(g => g.items.length);
  if (!shown.length) return null;
  return { type: "choice", source: "files", kind: "recycle", mcpId, goal: "space", layout: "tiles", groups: shown };
}

function recycleDone(r: Record<string, unknown>): Visual[] {
  const x = t();
  const moved = Array.isArray(r.movidos) ? r.movidos.length : 0;
  const failed = arr(r.falhas).length;
  if (!moved && !failed) return [];
  const mb = num(r.liberado_mb);
  const amount = mb > 0 ? formatGb(mb / 1024) : "";
  const detail = [moved ? x.spaceComesBack : "", failed ? x.notMoved(failed) : ""].filter(Boolean).join(" ");
  return [{ type: "verdict", tone: failed ? "warning" : "success", title: x.inRecycleBin(moved, amount), detail }];
}

function found(r: Record<string, unknown>): Visual[] {
  const x = t();
  const rows = arr(r.resultados);
  const folders = Math.max(1, strings(r.pastas_procuradas).length);
  if (!rows.length) return [{ type: "verdict", tone: "neutral", title: x.nothingFound, detail: x.nothingFoundDetail(folders) }];
  const words = strings(record(r.criterios).palavras).length;
  const items: FoundItem[] = rows.map(f => {
    const recycled = f.na_lixeira === true;
    const where = recycled ? str(f.caminho_original) : str(f.pasta);
    const folder = recycled ? where.replace(/[\\/][^\\/]*$/, "") : where;
    const date = shortDate(str(f.modificado));
    return {
      path: str(f.arquivo),
      name: str(f.nome) || str(f.arquivo).split(/[\\/]/).pop() || "",
      place: placeText(folder),
      meta: [date ? x.modified(date) : "", formatGb(num(f.tamanho_kb) / 1024 ** 2)].filter(Boolean).join(" · "),
      ...(recycled ? { recycled: true } : {}),
      ...(words > 1 && num(f.palavras_no_nome) === words ? { badge: x.wordsHit(words, words) } : {}),
    };
  });
  return [{ type: "found", title: x.foundTitle, caption: `${x.foundCaption(items.length, num(r.total_encontrado) || items.length, folders)}${r.parcial === true ? x.partial : ""}`, items }];
}

function organize(r: Record<string, unknown>, mcpId: string): Visual[] {
  const x = t();
  const groups = arr(r.grupos).filter(g => num(g.quantidade) > 0);
  if (!groups.length) return [];
  const total = groups.reduce((s, g) => s + num(g.tamanho_mb), 0);
  const out: Visual[] = [
    {
      type: "breakdown",
      title: x.downloadsTitle,
      caption: x.downloadsCaption(num(r.arquivos_soltos) || groups.reduce((s, g) => s + num(g.quantidade), 0), formatGb(total / 1024)),
      unit: "GB",
      segments: groups.map(g => ({ label: str(g.nome), value: Math.round((num(g.tamanho_mb) / 1024) * 100) / 100, tone: str(g.tipo) === "instaladores" ? "success" : "accent" })),
    },
  ];
  const item = (g: Record<string, unknown>): ChoiceItem => {
    const exts = strings(g.extensoes).slice(0, 4).join(", ");
    const old = num(g.com_mais_de_90_dias);
    return {
      id: str(g.tipo),
      label: str(g.nome),
      place: placeText(str(g.destino)),
      meta: [x.files(num(g.quantidade)), exts, old ? x.oldInstallers(old) : ""].filter(Boolean).join(" · "),
      gb: num(g.tamanho_mb) / 1024,
      checked: str(g.tipo) !== "instaladores",
      files: strings(g.arquivos),
      to: str(g.destino),
    };
  };
  const kinds = groups.filter(g => str(g.tipo) !== "instaladores").map(item);
  const installers = groups.filter(g => str(g.tipo) === "instaladores").map(item);
  const choice: ChoiceVisual = {
    type: "choice",
    source: "files",
    kind: "organize",
    mcpId,
    goal: "organize",
    layout: "tiles",
    groups: [
      ...(kinds.length ? [{ title: x.organizeGroup, hint: x.organizeHint, tone: "accent" as const, items: kinds }] : []),
      ...(installers.length ? [{ title: x.installersGroup, hint: x.installersHint, tone: "success" as const, items: installers }] : []),
    ],
  };
  out.push(choice);
  return out;
}

const parent = (path: string) => path.replace(/[\\/][^\\/]*$/, "").toLowerCase();

function movedFiles(r: Record<string, unknown>): Visual[] {
  const x = t();
  // Desfazer sobe cada arquivo um nível: Downloads\Documentos\a.pdf → Downloads\a.pdf.
  const pairs = arr(r.movidos).map(m => ({ de: str(m.de), para: str(m.para) }));
  const undo = pairs.length > 0 && pairs.every(m => parent(m.para) === parent(parent(m.de)));
  const n = num(r.quantidade_movida) || arr(r.movidos).length;
  const failed = arr(r.falhas).length;
  if (!n && !failed) return [];
  return [
    {
      type: "verdict",
      tone: failed ? "warning" : "success",
      title: undo ? x.undoneTitle(n) : x.organizedTitle(n),
      detail: `${undo ? x.undoneDetail : x.organizedDetail}${failed ? x.moveFailed(failed) : ""}`,
    },
  ];
}

function backupPlan(r: Record<string, unknown>, mcpId: string): Visual[] {
  const x = t();
  const out: Visual[] = [];
  const items: ChoiceItem[] = arr(r.pastas)
    .filter(p => str(p.caminho))
    .map(p => {
      const cloud = num(p.so_na_nuvem_gb);
      return {
        id: str(p.caminho),
        label: folderName(str(p.pasta)),
        meta: [
          x.files(num(p.arquivos)),
          p.no_onedrive === true ? x.inOneDrive : "",
          cloud >= 0.1 ? x.cloudOnly(formatGb(cloud)) : "",
          p.contagem_parcial === true ? x.counting : "",
        ]
          .filter(Boolean)
          .join(" · "),
        gb: num(p.tamanho_gb),
        checked: p.sugerida !== false,
      };
    });
  const dest = record(r.destino);
  if (items.length) {
    out.push({
      type: "choice",
      source: "files",
      kind: "backup",
      mcpId,
      goal: "backup",
      layout: "tiles",
      groups: [{ title: x.backupFolders, hint: x.backupHint, tone: "accent", personal: true, items }],
      ...(str(dest.caminho)
        ? {
            destination: {
              path: str(dest.caminho),
              exists: dest.existe === true,
              ...(opt(dest.livre_gb) !== undefined ? { freeGb: num(dest.livre_gb) } : {}),
              ...(str(dest.motivo) ? { note: str(dest.motivo) } : {}),
              ...(dest.mesmo_disco_do_windows === true ? { windowsDisk: true } : {}),
            },
          }
        : {}),
    });
  }
  const disks = arr(r.discos);
  if (disks.length) {
    out.push({
      type: "table",
      title: x.disks,
      columns: [x.drive, x.free, x.total],
      rows: disks.map(d => ({
        cells: [[str(d.unidade).replace(/\\$/, ""), str(d.nome)].filter(Boolean).join(" · "), formatGb(num(d.livre_gb)), formatGb(num(d.total_gb))],
        ...(d.do_windows === true ? { badge: x.windowsDisk, tone: "neutral" as Tone } : d.removivel === true ? { badge: x.removable, tone: "success" as Tone } : {}),
      })),
    });
  }
  const outside = arr(r.fora_das_pastas);
  if (outside.length) {
    out.push({
      type: "list",
      title: x.outside,
      items: outside.map(o => ({
        label: str(o.item),
        ...(str(o.detalhe) ? { meta: str(o.detalhe) } : {}),
        badge: o.encontrado === true ? x.outsideFound : x.outsideNotFound,
        tone: o.encontrado === true ? ("warning" as Tone) : ("neutral" as Tone),
      })),
    });
  }
  return out;
}

function copied(r: Record<string, unknown>): Visual[] {
  const x = t();
  const n = num(r.arquivos_copiados);
  const failed = arr(r.falhas).length;
  if (!n && !failed && !num(r.ja_existiam_iguais)) return [];
  const done = r.concluida !== false;
  return [
    {
      type: "verdict",
      tone: failed || !done ? "warning" : "success",
      title: x.copiedTitle(n, str(r.destino)),
      detail: done ? x.copiedDetail(formatGb(num(r.copiado_mb) / 1024), num(r.ja_existiam_iguais), failed) : x.copyStopped,
    },
  ];
}

/** São arquivos da pessoa: nenhuma cópia vem marcada; a que fica (`manter`) nem entra. */
function duplicateChoice(r: Record<string, unknown>, mcpId: string): Visual | null {
  const x = t();
  const items: ChoiceItem[] = arr(r.grupos).flatMap(g => {
    const kept = filePlace(str(g.manter));
    return strings(g.sobras).map(path => ({
      id: path,
      label: fileLabel(path),
      place: filePlace(path),
      meta: path,
      ...(kept ? { stays: x.keptIn(kept) } : {}),
      gb: num(g.tamanho_mb) / 1024,
      checked: false,
    }));
  });
  if (!items.length) return null;
  const total = formatGb(items.reduce((sum, item) => sum + (item.gb ?? 0), 0));
  return { type: "choice", source: "files", kind: "recycle", mcpId, goal: "space", layout: "tiles", groups: [{ title: x.extraCopies, hint: x.extraCopiesHint(total), tone: "accent", personal: true, items }] };
}

function duplicates(r: Record<string, unknown>): Visual[] {
  const x = t();
  const groups = arr(r.grupos).filter(g => strings(g.arquivos).length > 1);
  if (!groups.length) return [];
  return [
    {
      type: "list",
      title: x.duplicatesTitle,
      caption: x.duplicatesCaption(formatGb(num(r.espaco_desperdicado_mb) / 1024)),
      items: groups.slice(0, 8).map(g => {
        const files = strings(g.arquivos);
        const name = fileLabel(files[0] ?? "");
        const places = [...new Set(files.map(f => placeText(f.replace(/[\\/][^\\/]*$/, ""))))].slice(0, 3).join(" · ");
        return { label: name, meta: `${x.copies(num(g.copias) || files.length, formatGb(num(g.tamanho_mb) / 1024))} · ${places}`, badge: x.wasted(formatGb((num(g.desperdicio_mb) || num(g.tamanho_mb) * (files.length - 1)) / 1024)), tone: "warning" as Tone };
      }),
    },
  ];
}

function steps(r: Record<string, unknown>): Visual[] {
  const items = arr(r.passos)
    .map(p => ({ label: str(p.texto), ...(str(p.detalhe) ? { detail: str(p.detalhe) } : {}) }))
    .filter(p => p.label);
  if (!items.length) return [];
  return [{ type: "steps", title: str(r.titulo), items, ...(str(r.pergunta) ? { question: str(r.pergunta) } : {}) }];
}

export function undoMoves(r: Record<string, unknown>): { arquivo: string; pasta: string }[] {
  return arr(r.movidos)
    .map(m => ({ arquivo: str(m.para), pasta: str(m.de).replace(/[\\/][^\\/]*$/, "") }))
    .filter(m => m.arquivo && m.pasta);
}
