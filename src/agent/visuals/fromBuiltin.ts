import type { ChoiceGroup, ChoiceItem, ChoiceVisual, FoundItem, Tone, Visual } from "@/data/types";
import { locale, texts } from "@/i18n";
import { formatGb, isoDate, usedTone } from "@/lib/format";
import { arr, num, opt, record, str, strings } from "@/lib/json";
import type { Drawer, Shape } from "./fromTools";
import { folderName, programName } from "./names";

/**
 * Os blocos das ferramentas embutidas do OpenDoo: o PC, a rede, os arquivos (o file-scout e os MCPs estreitos de
 * arrumar e de backup) e os passos. Formatos em src-tauri/src/tools.rs e tools/{net,files,organize}.rs.
 */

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
  },
});

const mbps = (v: number) => `${v.toLocaleString(locale(), { maximumFractionDigits: v < 10 ? 1 : 0 })} Mbps`;
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};

/** "~\Documents\Obra\2024" vira "Documentos › Obra › 2024": a pasta pessoal no idioma do app e sem o "~". */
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

/** `periodo` é texto ("últimos 90 dias", no idioma do Rust): só o número vale, e a frase sai no idioma do app. */
const periodDays = (r: Record<string, unknown>) => Number(/\d+/.exec(str(r.periodo))?.[0]) || 90;

/** `mcpId`: o MCP que respondeu, o file-scout ou um estreito (arrumar, backup); vai para o bloco de escolha. */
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
  ["files_duplicates", duplicates],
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
]);

/** Os blocos de cada ferramenta embutida, para todos os MCPs embutidos. Um resultado com `erro` não vira bloco. */
export const builtinDraw = new Map<string, Drawer>([...drawers].map(([tool, draw]) => [tool, (r, mcpId) => ("erro" in r ? [] : draw(r, mcpId))]));

const shape =
  (tool: string, test: (r: Record<string, unknown>) => boolean): Shape =>
  r =>
    test(r) ? tool : null;

/**
 * Os resultados das ferramentas embutidas pelas chaves que só elas devolvem (src-tauri/src/tools.rs), para quando o
 * agente não diz qual ferramenta rodou. Conferidos nesta ordem: o mais genérico (net_ping) por último.
 */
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
    shape("net_wifi", r => "tem_wifi" in r),
    shape("net_speedtest", r => "download_mbps" in r),
    shape("net_dns", r => "resolucao_de_nomes" in r),
    shape("net_adapters", r => "adaptadores_em_uso" in r),
    shape("net_ping", r => Array.isArray(r.resultados)),
  ],
};

// ---------- PC ----------

/** Sempre começa pelos medidores: quem chama encaixa outros blocos logo depois deles. */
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

/**
 * O nome que o Windows dá a um processador ou placa de vídeo, separado em fabricante, modelo e o que vem junto
 * ("AMD Ryzen 7 7840HS w/ Radeon 780M Graphics" → AMD, "Ryzen 7 7840HS", "Radeon 780M"). O modelo é o que a pessoa
 * procura; o resto vai para o rótulo e o detalhe.
 */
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
  // "NVIDIA GeForce RTX 4070 Laptop GPU": o "GPU" do fim só repete o rótulo.
  const model = rest.replace(/\s+GPU$/i, "").trim() || rest;
  return { ...(vendor ? { vendor } : {}), model, ...(extra ? { extra } : {}) };
}

/** "Este PC": o que a pessoa não sabe de cabeça e muda o diagnóstico (disco SSD ou HD, há quanto tempo está ligado). */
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

/** Depois de olhar o PC: o disco quase cheio e a memória no limite têm uma ação que resolve. */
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

/** As quedas no tempo e os programas que mais fecharam com erro. */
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

// ---------- Rede ----------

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

/** O caminho até os sites: o roteador, a internet (os destinos do ping) e a tradução de nomes. */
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

/** A velocidade na mesma régua do plano e da ligação do Wi-Fi: quem é o gargalo aparece sem conta. */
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

// ---------- Arquivos ----------

/** O Rust devolve o nome das pastas como estão no disco, que no Windows é sempre em inglês, e a temporária com "(TEMP)". */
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

/**
 * A pasta onde o arquivo está, que é o que separa dois "model.safetensors": "~\Documents\TCC\run1\a.pt" vira "run1", e
 * "~\Videos\a.mp4", "Vídeos". O caminho inteiro fica na dica do bloco.
 */
function filePlace(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  parts.pop();
  if (parts[0] === "~") parts.shift();
  const [first, ...rest] = parts;
  if (first === undefined) return "";
  return rest.at(-1) ?? folderName(first);
}

/**
 * Os instaladores antigos e os maiores arquivos do files_scan como bloco de escolha: o OpenDoo manda para a Lixeira o
 * que estiver marcado. Só os instaladores de verdade (exe, msi) vêm marcados; compactados e imagens de disco podem
 * guardar coisa da pessoa, e os maiores arquivos são dela.
 */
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

/** Downloads por tipo, e o bloco de escolha que move cada tipo para a sua pasta. Instaladores vêm desmarcados. */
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

/** files_move: quantos foram arrumados (ou voltaram, no desfazer) e quantos ficaram por estarem abertos. */
function movedFiles(r: Record<string, unknown>): Visual[] {
  const x = t();
  // Desfazer a arrumação sobe cada arquivo um nível: de Downloads\Documentos\a.pdf para Downloads\a.pdf.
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

/** O backup: as pastas para marcar (com o destino e quanto cabe), os discos e o que mora fora das pastas. */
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

// ---------- Passos ----------

function steps(r: Record<string, unknown>): Visual[] {
  const items = arr(r.passos)
    .map(p => ({ label: str(p.texto), ...(str(p.detalhe) ? { detail: str(p.detalhe) } : {}) }))
    .filter(p => p.label);
  if (!items.length) return [];
  return [{ type: "steps", title: str(r.titulo), items, ...(str(r.pergunta) ? { question: str(r.pergunta) } : {}) }];
}

/** Uma lista de arquivos movidos com origem e destino: desfazer é mover cada um de volta para a pasta de onde saiu. */
export function undoMoves(r: Record<string, unknown>): { arquivo: string; pasta: string }[] {
  return arr(r.movidos)
    .map(m => ({ arquivo: str(m.para), pasta: str(m.de).replace(/[\\/][^\\/]*$/, "") }))
    .filter(m => m.arquivo && m.pasta);
}
