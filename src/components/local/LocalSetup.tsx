import { useEffect, useReducer, useRef, useState } from "react";
import { Check, Cpu, Download, FlaskConical, RefreshCw, Search } from "@keyline-icons/react";
import { downloadModel, downloadStatus, loadModel, unloadModel, type DownloadJob, type Hardware, type LocalModel } from "@/agent/bridge";
import { dismissRuntimeError, requestRuntimeOp, useRuntimeOp, type RuntimeOp } from "@/agent/localRuntime";
import { testTools } from "@/agent/modelRunner";
import { useHardware, useLocalProbe, type ProbeState } from "@/agent/useLocal";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { Progress } from "@/components/arc/progress/progress";
import { RadioCards } from "@/components/arc/radio-cards/radio-cards";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Switch } from "@/components/arc/switch/switch";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { Chevron } from "@/components/Chevron";
import { ActiveNote, SetupTitle } from "@/components/connect/SetupParts";
import { useActivateMode } from "@/components/connect/useActivateMode";
import { useDisclosure } from "@/hooks/useDisclosure";
import { InfoTip, TitleWithInfo } from "@/components/InfoTip";
import type { LocalRuntimeId } from "@/data/connections";
import { contextOptions, fitFor, localById, localRuntimes, recommendedModels, temperatureOptions, turnOptions, type RecommendedModel } from "@/data/local";
import { formatSize } from "@/lib/format";
import { locale, texts } from "@/i18n";
import { useDispatch, useStoreSelector } from "@/state/context";
import { isActive } from "@/state/runMachine";
import type { LocalConfig } from "@/state/types";
import page from "@/components/layout/page.module.css";
import rows from "@/components/layout/rows.module.css";
import setup from "@/components/connect/setup.module.css";
import styles from "./LocalSetup.module.css";
import { friendlyError } from "@/agent/errors";

const t = texts({
  en: {
    thousands: (n: string) => `${n}K`,
    title: "Local AI",
    titleInfo: "The model runs on your graphics card: nothing leaves the computer and there's no cost per use. Local models are weaker than cloud ones on long tasks, and only the ones that know how to use tools work well.",
    runtimeLabel: "Local AI program",
    downloaded: "Downloaded models",
    downloadedInfo: "OpenDoo loads the model into memory on its own when you run an action.",
    noModels: "No chat models downloaded yet.",
    failed: "That didn't work",
    hideAdvanced: "Hide advanced options",
    showAdvanced: "Show advanced options",
    inUseWith: (name: string) => `In use with ${name}.`,
    inUsePick: "In use. Choose a model.",
    useLocal: "Use local AI",
    searching: (name: string) => `Looking for ${name}`,
    notFound: (name: string) => `Couldn't find ${name}`,
    searchAgain: "Look again",
    connectedAt: (name: string, root: string) => `${name} connected at ${root}`,
    models: (n: number) => (n === 1 ? "1 model" : `${n} models`),
    refreshLabel: "Refresh the model list",
    refresh: "Refresh",
    gpu: (name: string, vram: string) => `${name} with ${vram} of video memory`,
    noGpu: "No dedicated graphics card",
    ram: (total: string, free: string) => ` · ${total} of RAM (${free} free)`,
    aboutMemory: "About memory",
    memoryInfo: "The model needs to fit in video memory to be fast. Whatever doesn't fit goes to RAM and makes answers slower. The context also takes up memory.",
    usesTools: "Uses tools",
    noTools: "No tools",
    reasoning: "Reasoning",
    images: "Images",
    loaded: (context: string | null) => `Loaded${context ? `, ${context} context` : ""}`,
    onDisk: "On disk",
    busyChat: "A conversation is using the local AI right now",
    unload: "Unload",
    load: "Load",
    chosen: "Chosen",
    choose: "Choose",
    recommended: "Recommended for OpenDoo",
    recommendedInfo: "Models that know how to use tools and speak English. LM Studio does the download.",
    downloadFailed: "The download failed. Try again.",
    noJobId: "LM Studio didn't return a download ID.",
    downloading: (name: string) => `Downloading ${name}`,
    paused: (percent: number) => `Paused in LM Studio · ${percent}%`,
    done: "Downloaded",
    tryAgain: "Try again",
    download: (gb: string) => `Download ${gb} GB`,
    mbps: "MB/s",
    behavior: "Behavior",
    behaviorInfo: "Applies to all actions and to the chat while the local AI is in use.",
    think: "Think before answering",
    thinkOn: "Slower, sometimes more careful",
    thinkOff: "Off: much faster answers",
    aboutReasoning: "About reasoning",
    reasoningInfo: "For buttons with clear steps, no reasoning is usually enough: with Qwen3.6, Check my PC took 11 s instead of 58 s, with the same tools.",
    showReasoning: "Show the reasoning in the conversation",
    showReasoningDetail: "Shows up collapsed, above the answer",
    creativity: "Creativity",
    memory: "Conversation memory",
    memoryDetail: "How many tokens the model takes into account, when loading",
    aboutContext: "About conversation memory",
    contextInfo: "More memory lets the model read bigger tool results, but it takes up RAM. 16K is enough for OpenDoo's actions. Takes effect the next time the model is loaded.",
    turnLimit: "Turn limit per conversation",
    turnLimitDetail: "Each turn is one answer from the model",
    toolTest: "Tool test",
    toolTestInfo: "Sends a short question with a fake tool. If the model calls the tool, it can follow OpenDoo's buttons. Loads the model if needed.",
    test: (name: string | null | undefined) => (name ? `Test ${name}` : "Test the model"),
    passed: (seconds: string) => `Passed · ${seconds} s`,
    testFailed: "Didn't call the tool: it may get actions wrong",
    address: "Server address",
    addressDetail: "Only addresses on this computer (127.0.0.1 or localhost).",
    resetAddress: "Back to default",
  },
  "pt-BR": {
    thousands: (n: string) => `${n} mil`,
    title: "IA local",
    titleInfo: "O modelo roda na sua placa de vídeo: nada sai do computador e não há custo por uso. Modelos locais são mais fracos que os da nuvem em tarefas longas, e só funcionam bem os que sabem usar ferramentas.",
    runtimeLabel: "Programa de IA local",
    downloaded: "Modelos baixados",
    downloadedInfo: "O OpenDoo carrega o modelo na memória sozinho quando você roda uma ação.",
    noModels: "Nenhum modelo de conversa baixado ainda.",
    failed: "Não deu certo",
    hideAdvanced: "Esconder opções avançadas",
    showAdvanced: "Mostrar opções avançadas",
    inUseWith: (name: string) => `Em uso com ${name}.`,
    inUsePick: "Em uso. Escolha um modelo.",
    useLocal: "Usar a IA local",
    searching: (name: string) => `Procurando o ${name}`,
    notFound: (name: string) => `Não encontrei o ${name}`,
    searchAgain: "Procurar de novo",
    connectedAt: (name: string, root: string) => `${name} conectado em ${root}`,
    models: (n: number) => (n === 1 ? "1 modelo" : `${n} modelos`),
    refreshLabel: "Atualizar a lista de modelos",
    refresh: "Atualizar",
    gpu: (name: string, vram: string) => `${name} com ${vram} de vídeo`,
    noGpu: "Sem placa de vídeo dedicada",
    ram: (total: string, free: string) => ` · ${total} de RAM (${free} livres)`,
    aboutMemory: "Sobre a memória",
    memoryInfo: "O tamanho do modelo precisa caber na memória de vídeo para ficar rápido. O que passar vai para a RAM e deixa as respostas mais lentas. O contexto também ocupa memória.",
    usesTools: "Usa ferramentas",
    noTools: "Sem ferramentas",
    reasoning: "Raciocínio",
    images: "Imagens",
    loaded: (context: string | null) => `Carregado${context ? `, contexto de ${context}` : ""}`,
    onDisk: "No disco",
    busyChat: "Há uma conversa usando a IA local agora",
    unload: "Descarregar",
    load: "Carregar",
    chosen: "Escolhido",
    choose: "Escolher",
    recommended: "Indicados para o OpenDoo",
    recommendedInfo: "Modelos que sabem usar ferramentas e falam português. O download é feito pelo LM Studio.",
    downloadFailed: "O download falhou. Tente de novo.",
    noJobId: "O LM Studio não devolveu um identificador de download.",
    downloading: (name: string) => `Baixando ${name}`,
    paused: (percent: number) => `Pausado no LM Studio · ${percent}%`,
    done: "Baixado",
    tryAgain: "Tentar de novo",
    download: (gb: string) => `Baixar ${gb} GB`,
    mbps: "MB/s",
    behavior: "Comportamento",
    behaviorInfo: "Valem para todas as ações e para o chat enquanto a IA local estiver em uso.",
    think: "Pensar antes de responder",
    thinkOn: "Mais lento, às vezes mais cuidadoso",
    thinkOff: "Desligado: respostas bem mais rápidas",
    aboutReasoning: "Sobre o raciocínio",
    reasoningInfo: "Para botões com passos claros, sem raciocínio costuma bastar: com o Qwen3.6, Analisar meu PC levou 11 s em vez de 58 s, com as mesmas ferramentas.",
    showReasoning: "Mostrar o raciocínio na conversa",
    showReasoningDetail: "Aparece recolhido, acima da resposta",
    creativity: "Criatividade",
    memory: "Memória da conversa",
    memoryDetail: "Quantos tokens o modelo considera, ao carregar",
    aboutContext: "Sobre a memória da conversa",
    contextInfo: "Mais memória deixa o modelo ler resultados maiores das ferramentas, mas ocupa RAM. 16 mil basta para as ações do OpenDoo. Muda na próxima vez que o modelo for carregado.",
    turnLimit: "Limite de voltas por conversa",
    turnLimitDetail: "Cada volta é uma resposta do modelo",
    toolTest: "Teste de ferramentas",
    toolTestInfo: "Manda uma pergunta curta com uma ferramenta falsa. Se o modelo chamar a ferramenta, ele consegue seguir os botões do OpenDoo. Carrega o modelo se precisar.",
    test: (name: string | null | undefined) => `Testar ${name ?? "o modelo"}`,
    passed: (seconds: string) => `Passou · ${seconds} s`,
    testFailed: "Não chamou a ferramenta: pode errar nas ações",
    address: "Endereço do servidor",
    addressDetail: "Só endereços deste computador (127.0.0.1 ou localhost).",
    resetAddress: "Voltar ao padrão",
  },
  es: {
    thousands: (n: string) => `${n} mil`,
    title: "IA local",
    titleInfo: "El modelo se ejecuta en tu tarjeta de video: nada sale de la computadora y no hay costo por uso. Los modelos locales son más débiles que los de la nube en tareas largas, y solo funcionan bien los que saben usar herramientas.",
    runtimeLabel: "Programa de IA local",
    downloaded: "Modelos descargados",
    downloadedInfo: "OpenDoo carga el modelo en la memoria por su cuenta cuando ejecutas una acción.",
    noModels: "Todavía no hay modelos de conversación descargados.",
    failed: "No funcionó",
    hideAdvanced: "Ocultar opciones avanzadas",
    showAdvanced: "Mostrar opciones avanzadas",
    inUseWith: (name: string) => `En uso con ${name}.`,
    inUsePick: "En uso. Elige un modelo.",
    useLocal: "Usar la IA local",
    searching: (name: string) => `Buscando ${name}`,
    notFound: (name: string) => `No encontré ${name}`,
    searchAgain: "Buscar de nuevo",
    connectedAt: (name: string, root: string) => `${name} conectado en ${root}`,
    models: (n: number) => (n === 1 ? "1 modelo" : `${n} modelos`),
    refreshLabel: "Actualizar la lista de modelos",
    refresh: "Actualizar",
    gpu: (name: string, vram: string) => `${name} con ${vram} de video`,
    noGpu: "Sin tarjeta de video dedicada",
    ram: (total: string, free: string) => ` · ${total} de RAM (${free} libres)`,
    aboutMemory: "Sobre la memoria",
    memoryInfo: "El modelo tiene que caber en la memoria de video para ser rápido. Lo que no cabe va a la RAM y hace que las respuestas sean más lentas. El contexto también ocupa memoria.",
    usesTools: "Usa herramientas",
    noTools: "Sin herramientas",
    reasoning: "Razonamiento",
    images: "Imágenes",
    loaded: (context: string | null) => `Cargado${context ? `, contexto de ${context}` : ""}`,
    onDisk: "En disco",
    busyChat: "Hay una conversación usando la IA local ahora",
    unload: "Liberar memoria",
    load: "Cargar",
    chosen: "Elegido",
    choose: "Elegir",
    recommended: "Recomendados para OpenDoo",
    recommendedInfo: "Modelos que saben usar herramientas y hablan español. LM Studio hace la descarga.",
    downloadFailed: "La descarga falló. Inténtalo de nuevo.",
    noJobId: "LM Studio no devolvió un identificador de descarga.",
    downloading: (name: string) => `Descargando ${name}`,
    paused: (percent: number) => `En pausa en LM Studio · ${percent}%`,
    done: "Descargado",
    tryAgain: "Intentar de nuevo",
    download: (gb: string) => `Descargar ${gb} GB`,
    mbps: "MB/s",
    behavior: "Comportamiento",
    behaviorInfo: "Se aplica a todas las acciones y al chat mientras la IA local esté en uso.",
    think: "Pensar antes de responder",
    thinkOn: "Más lento, a veces más cuidadoso",
    thinkOff: "Desactivado: respuestas mucho más rápidas",
    aboutReasoning: "Sobre el razonamiento",
    reasoningInfo: "Para botones con pasos claros, sin razonamiento suele bastar: con Qwen3.6, Analizar mi PC tardó 11 s en vez de 58 s, con las mismas herramientas.",
    showReasoning: "Mostrar el razonamiento en la conversación",
    showReasoningDetail: "Aparece contraído, arriba de la respuesta",
    creativity: "Creatividad",
    memory: "Memoria de la conversación",
    memoryDetail: "Cuántos tokens tiene en cuenta el modelo, al cargarse",
    aboutContext: "Sobre la memoria de la conversación",
    contextInfo: "Más memoria permite que el modelo lea resultados más grandes de las herramientas, pero ocupa RAM. 16 mil bastan para las acciones de OpenDoo. Cambia la próxima vez que se cargue el modelo.",
    turnLimit: "Límite de turnos por conversación",
    turnLimitDetail: "Cada turno es una respuesta del modelo",
    toolTest: "Prueba de herramientas",
    toolTestInfo: "Envía una pregunta corta con una herramienta falsa. Si el modelo llama a la herramienta, puede seguir los botones de OpenDoo. Carga el modelo si hace falta.",
    test: (name: string | null | undefined) => (name ? `Probar ${name}` : "Probar el modelo"),
    passed: (seconds: string) => `Pasó · ${seconds} s`,
    testFailed: "No llamó a la herramienta: puede fallar en las acciones",
    address: "Dirección del servidor",
    addressDetail: "Solo direcciones de esta computadora (127.0.0.1 o localhost).",
    resetAddress: "Restablecer",
  },
  fr: {
    thousands: (n: string) => `${n}K`,
    title: "IA locale",
    titleInfo: "Le modèle tourne sur votre carte graphique : rien ne quitte l'ordinateur et l'usage ne coûte rien. Les modèles locaux sont moins bons que ceux du cloud sur les tâches longues, et seuls ceux qui savent utiliser des outils marchent bien.",
    runtimeLabel: "Programme d'IA locale",
    downloaded: "Modèles téléchargés",
    downloadedInfo: "OpenDoo charge le modèle en mémoire tout seul quand vous lancez une action.",
    noModels: "Aucun modèle de conversation téléchargé pour l'instant.",
    failed: "Ça n'a pas marché",
    hideAdvanced: "Masquer les options avancées",
    showAdvanced: "Afficher les options avancées",
    inUseWith: (name: string) => `Utilisée avec ${name}.`,
    inUsePick: "Utilisée. Choisissez un modèle.",
    useLocal: "Utiliser l'IA locale",
    searching: (name: string) => `Recherche de ${name}`,
    notFound: (name: string) => `${name} introuvable`,
    searchAgain: "Chercher à nouveau",
    connectedAt: (name: string, root: string) => `${name} connecté sur ${root}`,
    models: (n: number) => (n === 1 ? "1 modèle" : `${n} modèles`),
    refreshLabel: "Actualiser la liste des modèles",
    refresh: "Actualiser",
    gpu: (name: string, vram: string) => `${name} avec ${vram} de mémoire vidéo`,
    noGpu: "Pas de carte graphique dédiée",
    ram: (total: string, free: string) => ` · ${total} de RAM (${free} libres)`,
    aboutMemory: "À propos de la mémoire",
    memoryInfo: "Le modèle doit tenir dans la mémoire vidéo pour être rapide. Ce qui dépasse va dans la RAM et ralentit les réponses. Le contexte occupe aussi de la mémoire.",
    usesTools: "Utilise des outils",
    noTools: "Sans outils",
    reasoning: "Raisonnement",
    images: "Images",
    loaded: (context: string | null) => `Chargé${context ? `, contexte de ${context}` : ""}`,
    onDisk: "Sur le disque",
    busyChat: "Une conversation utilise l'IA locale en ce moment",
    unload: "Décharger",
    load: "Charger",
    chosen: "Choisi",
    choose: "Choisir",
    recommended: "Recommandés pour OpenDoo",
    recommendedInfo: "Des modèles qui savent utiliser des outils et parlent français. LM Studio s'occupe du téléchargement.",
    downloadFailed: "Le téléchargement a échoué. Réessayez.",
    noJobId: "LM Studio n'a pas renvoyé d'identifiant de téléchargement.",
    downloading: (name: string) => `Téléchargement de ${name}`,
    paused: (percent: number) => `En pause dans LM Studio · ${percent} %`,
    done: "Téléchargé",
    tryAgain: "Réessayer",
    download: (gb: string) => `Télécharger ${gb} Go`,
    mbps: "Mo/s",
    behavior: "Comportement",
    behaviorInfo: "S'applique à toutes les actions et au chat tant que l'IA locale est utilisée.",
    think: "Réfléchir avant de répondre",
    thinkOn: "Plus lent, parfois plus soigneux",
    thinkOff: "Désactivé : réponses bien plus rapides",
    aboutReasoning: "À propos du raisonnement",
    reasoningInfo: "Pour les boutons aux étapes claires, se passer du raisonnement suffit en général : avec Qwen3.6, Analyser mon PC a pris 11 s au lieu de 58 s, avec les mêmes outils.",
    showReasoning: "Afficher le raisonnement dans la conversation",
    showReasoningDetail: "Apparaît replié, au-dessus de la réponse",
    creativity: "Créativité",
    memory: "Mémoire de la conversation",
    memoryDetail: "Combien de tokens le modèle prend en compte, au chargement",
    aboutContext: "À propos de la mémoire de la conversation",
    contextInfo: "Plus de mémoire permet au modèle de lire de plus gros résultats d'outils, mais occupe de la RAM. 16K suffisent pour les actions d'OpenDoo. Prend effet au prochain chargement du modèle.",
    turnLimit: "Limite de tours par conversation",
    turnLimitDetail: "Chaque tour est une réponse du modèle",
    toolTest: "Test des outils",
    toolTestInfo: "Envoie une courte question avec un faux outil. Si le modèle appelle l'outil, il saura suivre les boutons d'OpenDoo. Charge le modèle si besoin.",
    test: (name: string | null | undefined) => (name ? `Tester ${name}` : "Tester le modèle"),
    passed: (seconds: string) => `Réussi · ${seconds} s`,
    testFailed: "N'a pas appelé l'outil : il risque de rater des actions",
    address: "Adresse du serveur",
    addressDetail: "Seulement des adresses de cet ordinateur (127.0.0.1 ou localhost).",
    resetAddress: "Par défaut",
  },
  "zh-CN": {
    thousands: (n: string) => `${n}K`,
    title: "本地 AI",
    titleInfo: "模型在你的显卡上运行：数据不会离开电脑，使用也不花钱。在长任务上，本地模型比云端模型弱，而且只有会使用工具的模型才好用。",
    runtimeLabel: "本地 AI 程序",
    downloaded: "已下载的模型",
    downloadedInfo: "你运行操作时，OpenDoo 会自动把模型加载到内存。",
    noModels: "还没有下载对话模型。",
    failed: "没有成功",
    hideAdvanced: "隐藏高级选项",
    showAdvanced: "显示高级选项",
    inUseWith: (name: string) => `正在使用 ${name}。`,
    inUsePick: "使用中。请选择模型。",
    useLocal: "使用本地 AI",
    searching: (name: string) => `正在查找 ${name}`,
    notFound: (name: string) => `没有找到 ${name}`,
    searchAgain: "重新查找",
    connectedAt: (name: string, root: string) => `${name} 已连接到 ${root}`,
    models: (n: number) => `${n} 个模型`,
    refreshLabel: "刷新模型列表",
    refresh: "刷新",
    gpu: (name: string, vram: string) => `${name}，${vram} 显存`,
    noGpu: "没有独立显卡",
    ram: (total: string, free: string) => ` · ${total} 内存（可用 ${free}）`,
    aboutMemory: "关于内存",
    memoryInfo: "模型要装进显存才会快。装不下的部分会放进内存，让回答变慢。上下文也会占用内存。",
    usesTools: "会用工具",
    noTools: "不用工具",
    reasoning: "推理",
    images: "图片",
    loaded: (context: string | null) => `已加载${context ? `，上下文 ${context}` : ""}`,
    onDisk: "在磁盘上",
    busyChat: "现在有对话正在使用本地 AI",
    unload: "卸载",
    load: "加载",
    chosen: "已选择",
    choose: "选择",
    recommended: "适合 OpenDoo 的模型",
    recommendedInfo: "会使用工具、能说中文的模型。由 LM Studio 负责下载。",
    downloadFailed: "下载失败。请重试。",
    noJobId: "LM Studio 没有返回下载 ID。",
    downloading: (name: string) => `正在下载 ${name}`,
    paused: (percent: number) => `已在 LM Studio 中暂停 · ${percent}%`,
    done: "已下载",
    tryAgain: "重试",
    download: (gb: string) => `下载 ${gb} GB`,
    mbps: "MB/s",
    behavior: "行为",
    behaviorInfo: "使用本地 AI 时，对所有操作和聊天都有效。",
    think: "先思考再回答",
    thinkOn: "更慢，有时更仔细",
    thinkOff: "关闭：回答快得多",
    aboutReasoning: "关于推理",
    reasoningInfo: "对于步骤明确的按钮，通常不需要推理：用 Qwen3.6 时，“检查我的电脑”在同样的工具下只用了 11 秒，而不是 58 秒。",
    showReasoning: "在对话中显示推理过程",
    showReasoningDetail: "折叠显示在回答上方",
    creativity: "创造性",
    memory: "对话记忆",
    memoryDetail: "加载时模型会考虑多少 token",
    aboutContext: "关于对话记忆",
    contextInfo: "记忆越多，模型能读的工具结果越大，但会占用内存。16K 足够 OpenDoo 的操作使用。下次加载模型时生效。",
    turnLimit: "每次对话的轮数上限",
    turnLimitDetail: "每一轮是模型的一次回答",
    toolTest: "工具测试",
    toolTestInfo: "发送一个带假工具的简短问题。如果模型调用了这个工具，它就能按照 OpenDoo 的按钮来做。必要时会加载模型。",
    test: (name: string | null | undefined) => (name ? `测试 ${name}` : "测试模型"),
    passed: (seconds: string) => `通过 · ${seconds} 秒`,
    testFailed: "没有调用工具：执行操作时可能出错",
    address: "服务器地址",
    addressDetail: "只能是本机地址（127.0.0.1 或 localhost）。",
    resetAddress: "恢复默认",
  },
  ja: {
    thousands: (n: string) => `${n}K`,
    title: "ローカルAI",
    titleInfo: "モデルはあなたのグラフィックカードで動きます。データはPCの外に出ず、使用料もかかりません。長い作業ではクラウドのモデルより弱く、ツールを使えるモデルでないとうまく動きません。",
    runtimeLabel: "ローカルAIのプログラム",
    downloaded: "ダウンロード済みのモデル",
    downloadedInfo: "アクションを実行すると、OpenDooが自動でモデルをメモリに読み込みます。",
    noModels: "会話用のモデルはまだダウンロードされていません。",
    failed: "うまくいきませんでした",
    hideAdvanced: "詳細オプションを隠す",
    showAdvanced: "詳細オプションを表示",
    inUseWith: (name: string) => `${name}で使用中。`,
    inUsePick: "使用中。モデルを選んでください。",
    useLocal: "ローカルAIを使う",
    searching: (name: string) => `${name}を探しています`,
    notFound: (name: string) => `${name}が見つかりません`,
    searchAgain: "もう一度探す",
    connectedAt: (name: string, root: string) => `${name}に接続済み（${root}）`,
    models: (n: number) => `${n}個のモデル`,
    refreshLabel: "モデルの一覧を更新",
    refresh: "更新",
    gpu: (name: string, vram: string) => `${name}（ビデオメモリ${vram}）`,
    noGpu: "専用のグラフィックカードなし",
    ram: (total: string, free: string) => ` · RAM ${total}（空き${free}）`,
    aboutMemory: "メモリについて",
    memoryInfo: "速く動かすには、モデルがビデオメモリに収まる必要があります。収まらない分はRAMに置かれ、回答が遅くなります。コンテキストもメモリを使います。",
    usesTools: "ツールを使う",
    noTools: "ツールなし",
    reasoning: "推論",
    images: "画像",
    loaded: (context: string | null) => `読み込み済み${context ? `（コンテキスト${context}）` : ""}`,
    onDisk: "ディスク上",
    busyChat: "今、ローカルAIを使っている会話があります",
    unload: "解放",
    load: "読み込む",
    chosen: "選択済み",
    choose: "選択",
    recommended: "OpenDooにおすすめ",
    recommendedInfo: "ツールを使えて、日本語が話せるモデルです。ダウンロードはLM Studioが行います。",
    downloadFailed: "ダウンロードに失敗しました。もう一度お試しください。",
    noJobId: "LM StudioからダウンロードIDが返ってきませんでした。",
    downloading: (name: string) => `${name}をダウンロード中`,
    paused: (percent: number) => `LM Studioで一時停止中 · ${percent}%`,
    done: "ダウンロード済み",
    tryAgain: "もう一度",
    download: (gb: string) => `${gb} GBをダウンロード`,
    mbps: "MB/s",
    behavior: "動作",
    behaviorInfo: "ローカルAIを使っている間、すべてのアクションとチャットに適用されます。",
    think: "答える前に考える",
    thinkOn: "遅くなるが、より慎重になることも",
    thinkOff: "オフ：回答がずっと速くなります",
    aboutReasoning: "推論について",
    reasoningInfo: "手順がはっきりしたボタンなら、たいてい推論なしで十分です。Qwen3.6では、同じツールで「PCをチェック」が58秒ではなく11秒で終わりました。",
    showReasoning: "会話に推論を表示",
    showReasoningDetail: "回答の上に折りたたんで表示されます",
    creativity: "創造性",
    memory: "会話の記憶",
    memoryDetail: "読み込み時にモデルが考慮するトークン数",
    aboutContext: "会話の記憶について",
    contextInfo: "記憶を増やすと、モデルはツールの大きな結果を読めますが、RAMを使います。OpenDooのアクションには16Kで十分です。次にモデルを読み込んだときに反映されます。",
    turnLimit: "会話ごとのターン数の上限",
    turnLimitDetail: "1ターンはモデルの1回の回答です",
    toolTest: "ツールのテスト",
    toolTestInfo: "偽のツールを付けた短い質問を送ります。モデルがツールを呼び出せば、OpenDooのボタンに従えます。必要ならモデルを読み込みます。",
    test: (name: string | null | undefined) => (name ? `${name}をテスト` : "モデルをテスト"),
    passed: (seconds: string) => `合格 · ${seconds}秒`,
    testFailed: "ツールを呼び出しませんでした。アクションで失敗するかもしれません",
    address: "サーバーのアドレス",
    addressDetail: "このPCのアドレスのみ（127.0.0.1またはlocalhost）。",
    resetAddress: "既定に戻す",
  },
});

/** Os de embedding também aparecem na lista do programa, mas não rodam ações. */
const isChat = (m: LocalModel) => m.kind === "llm" || m.kind === "vlm";

const formatContext = (n: number) => t().thousands(Math.round(n / 1024).toLocaleString(locale()));

function useLocal() {
  const local = useStoreSelector(s => s.connection.local);
  const dispatch = useDispatch();
  const update = (change: Partial<LocalConfig>) => dispatch({ type: "updateLocal", local: change });
  return { dispatch, local, update };
}

export function LocalSetup({ onDone }: { onDone?: () => void }) {
  const { local, update } = useLocal();
  const { active, activate } = useActivateMode("local", onDone);
  const runtime = localById.get(local.runtime) ?? localRuntimes[0];
  const { state: found, refresh } = useLocalProbe(local.runtime, local.baseUrl);
  const hw = useHardware();
  const op = useRuntimeOp();
  const advanced = useDisclosure();

  useEffect(() => dismissRuntimeError, []);

  const models = found.status === "ok" ? found.probe.models.filter(isChat) : [];
  const selected = models.find(m => m.id === local.model);
  // Descarregar o modelo no meio de uma execução derrubaria a resposta que está sendo gerada.
  const inUse = useStoreSelector(s => s.runs.some(r => r.engine === "local" && isActive(r.status)));

  const vram = hw?.gpus[0]?.vramBytes ?? 0;
  const ram = hw?.ramTotal ?? 0;

  const choose = (m: LocalModel) => update({ model: m.id, modelName: m.name });

  const s = t();

  const perform = (kind: "load" | "unload" | "test", model: string, task: () => Promise<unknown>) => requestRuntimeOp(kind, model, task).finally(() => void refresh());

  return (
    <div className={styles.panel}>
      <SetupTitle title={s.title} info={s.titleInfo} />

      <RadioCards
        aria-label={s.runtimeLabel}
        layout="list"
        value={local.runtime}
        onValueChange={v => {
          const next = localById.get(v as LocalRuntimeId)!;
          update({ runtime: next.id, baseUrl: next.defaultUrl });
        }}
        options={localRuntimes.map(r => ({ value: r.id, label: r.name, description: r.requires }))}
      />

      <ConnectionStatus runtimeName={runtime.name} start={runtime.start} state={found} onRetry={() => void refresh()} />

      {found.status === "ok" && (
        <section className={styles.block} aria-labelledby="local-models">
          <TitleWithInfo
            as="h4"
            id="local-models"
            className={styles.subtitle}
            title={s.downloaded}
            info={s.downloadedInfo}
          />
          {models.length ? (
            <div className={rows.group}>
              {models.map(m => (
                <ModelRow
                  key={m.id}
                  model={m}
                  selected={m.id === local.model}
                  vram={vram}
                  ram={ram}
                  advanced={advanced.open}
                  op={op}
                  inUse={inUse}
                  onChoose={() => choose(m)}
                  onLoad={() => void perform("load", m.id, () => loadModel(local.runtime, local.baseUrl, m.id, local.contextLength))}
                  onUnload={() => void perform("unload", m.id, () => unloadModel(local.runtime, local.baseUrl, m.instanceId ?? m.id))}
                />
              ))}
            </div>
          ) : (
            <p className={page.sectionHint}>{s.noModels}</p>
          )}
          {op.status === "idle" && op.error && (
            <Alert tone="danger" title={s.failed}>
              {op.error}
            </Alert>
          )}
        </section>
      )}

      {found.status === "ok" && local.runtime === "lmstudio" && (
        <Recommended key={local.baseUrl} downloaded={models} vram={vram} ram={ram} baseUrl={local.baseUrl} onFinished={() => void refresh()} />
      )}

      <button type="button" className={styles.advancedToggle} {...advanced.buttonProps}>
        {advanced.open ? s.hideAdvanced : s.showAdvanced}
        <Chevron open={advanced.open} />
      </button>

      {advanced.open && (
        <div {...advanced.panelProps} className={styles.advanced}>
          {hw && <HardwareLine hw={hw} />}
          {found.status === "ok" && <LocalBehavior />}
          {found.status === "ok" && selected && (
            <ToolTest
              key={selected.id}
              op={op}
              onRun={() =>
                void perform("test", selected.id, async () => {
                  const out = await testTools(local);
                  update({ toolCheck: { model: selected.id, ok: out.ok, ms: out.ms, at: Date.now() } });
                })
              }
            />
          )}
          <AdvancedAddress key={local.runtime} value={local.baseUrl} defaultUrl={runtime.defaultUrl} onSave={baseUrl => update({ baseUrl })} />
        </div>
      )}

      <div className={setup.actions}>
        {active ? (
          <ActiveNote>{selected ? s.inUseWith(selected.name) : s.inUsePick}</ActiveNote>
        ) : (
          <Button disabled={!selected} onClick={() => activate()}>
            {s.useLocal}
          </Button>
        )}
      </div>
    </div>
  );
}

function ConnectionStatus({ runtimeName, start, state, onRetry }: { runtimeName: string; start: string; state: ProbeState; onRetry: () => void }) {
  const s = t();
  if (state.status === "loading") {
    return <TextShimmer className={styles.status}>{s.searching(runtimeName)}</TextShimmer>;
  }
  if (state.status === "error") {
    return (
      <div className={styles.block}>
        <Alert tone="warning" title={s.notFound(runtimeName)}>
          {start}
        </Alert>
        <p className={styles.hint}>{state.error}</p>
        <div className={setup.actions}>
          <Button variant="secondary" onClick={onRetry}>
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            {s.searchAgain}
          </Button>
        </div>
      </div>
    );
  }
  const count = state.probe.models.filter(isChat).length;
  return (
    <div className={styles.statusRow}>
      <ActiveNote>{s.connectedAt(runtimeName, state.probe.root.replace(/^https?:\/\//, ""))}</ActiveNote>
      <span className={styles.hint}>{s.models(count)}</span>
      <Button variant="ghost" size="sm" onClick={onRetry} aria-label={s.refreshLabel}>
        <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
        {s.refresh}
      </Button>
    </div>
  );
}

function HardwareLine({ hw }: { hw: Hardware }) {
  const gpu = hw.gpus[0];
  const s = t();
  return (
    <p className={styles.hardware}>
      <Cpu size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>
        {gpu ? s.gpu(gpu.name, formatSize(gpu.vramBytes)) : s.noGpu}
        {s.ram(formatSize(hw.ramTotal), formatSize(hw.ramAvailable))}
      </span>
      <InfoTip label={s.aboutMemory}>{s.memoryInfo}</InfoTip>
    </p>
  );
}

function ModelRow({
  model,
  selected,
  vram,
  ram,
  advanced,
  op,
  inUse,
  onChoose,
  onLoad,
  onUnload,
}: {
  model: LocalModel;
  selected: boolean;
  vram: number;
  ram: number;
  advanced: boolean;
  op: RuntimeOp;
  inUse: boolean;
  onChoose: () => void;
  onLoad: () => void;
  onUnload: () => void;
}) {
  const fit = model.sizeBytes && vram ? fitFor(model.sizeBytes, vram, ram) : null;
  const meta = [model.params, model.quantization, model.sizeBytes ? formatSize(model.sizeBytes, 1000) : null].filter(Boolean).join(" · ");
  const busy = op.status === "busy";
  const doing = busy && op.model === model.id ? op.kind : null;
  const s = t();
  return (
    <div className={`${rows.row} ${styles.modelRow}`} data-selected={selected || undefined}>
      <div className={rows.rowMain}>
        <span className={rows.rowTitle}>{model.name}</span>
        {meta && <span className={rows.rowDetail}>{meta}</span>}
        <div className={styles.badges}>
          {model.tools === true && (
            <Badge size="sm" tone="success">
              {s.usesTools}
            </Badge>
          )}
          {model.tools === false && (
            <Badge size="sm" tone="warning">
              {s.noTools}
            </Badge>
          )}
          {fit && (
            <Badge size="sm" tone={fit.tone} dot>
              {fit.label}
            </Badge>
          )}
          {advanced && model.reasoning && <Badge size="sm">{s.reasoning}</Badge>}
          {advanced && model.vision && <Badge size="sm">{s.images}</Badge>}
          {advanced && (
            <span className={styles.loadState}>{model.loaded ? s.loaded(model.loadedContext ? formatContext(model.loadedContext) : null) : s.onDisk}</span>
          )}
        </div>
      </div>
      <div className={rows.rowActions}>
        {advanced &&
          (model.loaded ? (
            <Button variant="ghost" size="sm" loading={doing === "unload"} disabled={busy || inUse} title={inUse ? s.busyChat : undefined} onClick={onUnload}>
              {s.unload}
            </Button>
          ) : (
            <Button variant="ghost" size="sm" loading={doing === "load"} disabled={busy} onClick={onLoad}>
              {s.load}
            </Button>
          ))}
        {selected ? (
          <Badge tone="info" icon={<Check size={12} strokeWidth={2} />}>
            {s.chosen}
          </Badge>
        ) : (
          <Button variant="secondary" size="sm" onClick={onChoose}>
            {s.choose}
          </Button>
        )}
      </div>
    </div>
  );
}

function Recommended({ downloaded, vram, ram, baseUrl, onFinished }: { downloaded: LocalModel[]; vram: number; ram: number; baseUrl: string; onFinished: () => void }) {
  const missing = recommendedModels.filter(r => !downloaded.some(m => m.id.toLowerCase().includes(r.match)));
  if (!missing.length) return null;
  const s = t();
  return (
    <section className={styles.block} aria-labelledby="local-recommended">
      <TitleWithInfo
        as="h4"
        id="local-recommended"
        className={styles.subtitle}
        title={s.recommended}
        info={s.recommendedInfo}
      />
      <div className={rows.group}>
        {missing.map(r => (
          <RecommendedRow key={r.download} model={r} vram={vram} ram={ram} baseUrl={baseUrl} onFinished={onFinished} />
        ))}
      </div>
    </section>
  );
}

type DownloadState =
  | { status: "idle"; error?: string }
  | { status: "starting" }
  | { status: "downloading"; jobId: string; job: DownloadJob }
  | { status: "paused"; jobId: string; job: DownloadJob }
  | { status: "done" }
  | { status: "failed"; error: string };

type DownloadEvent = { type: "start" } | { type: "job"; job: DownloadJob } | { type: "error"; error: string };

function downloadReducer(state: DownloadState, event: DownloadEvent): DownloadState {
  switch (event.type) {
    case "start":
      return state.status === "idle" || state.status === "failed" ? { status: "starting" } : state;
    case "error":
      return state.status === "done" ? state : { status: "failed", error: event.error };
    case "job": {
      if (state.status === "done" || state.status === "idle" || state.status === "failed") return state;
      const { job } = event;
      if (job.status === "completed" || job.status === "already_downloaded") return { status: "done" };
      if (job.status === "failed") return { status: "failed", error: t().downloadFailed };
      const jobId = job.job_id ?? ("jobId" in state ? state.jobId : undefined);
      if (!jobId) return { status: "failed", error: t().noJobId };
      return job.status === "paused" ? { status: "paused", jobId, job } : { status: "downloading", jobId, job };
    }
  }
}

function RecommendedRow({ model, vram, ram, baseUrl, onFinished }: { model: RecommendedModel; vram: number; ram: number; baseUrl: string; onFinished: () => void }) {
  const [state, send] = useReducer(downloadReducer, { status: "idle" });
  const fit = vram ? fitFor(model.sizeGb * 1e9, vram, ram) : null;
  const jobId = state.status === "downloading" || state.status === "paused" ? state.jobId : null;

  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    let inFlight = false;
    const timer = window.setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const job = await downloadStatus(baseUrl, jobId);
        if (!stopped) send({ type: "job", job });
      } catch (e) {
        if (!stopped) send({ type: "error", error: friendlyError(e) });
      } finally {
        inFlight = false;
      }
    }, 1000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [jobId, baseUrl]);

  const done = state.status === "done";
  const notified = useRef(false);
  useEffect(() => {
    if (!done || notified.current) return;
    notified.current = true;
    onFinished();
  }, [done, onFinished]);

  const start = async () => {
    send({ type: "start" });
    try {
      send({ type: "job", job: await downloadModel(baseUrl, model.download) });
    } catch (e) {
      send({ type: "error", error: friendlyError(e) });
    }
  };

  const job = "job" in state ? state.job : null;
  const percent = job?.total_size_bytes ? Math.round(((job.downloaded_bytes ?? 0) / job.total_size_bytes) * 100) : 0;
  const s = t();

  return (
    <div className={rows.row}>
      <div className={rows.rowMain}>
        <span className={rows.rowTitle}>{model.name}</span>
        <span className={rows.rowDetail}>{model.why}</span>
        {fit && (
          <div className={styles.badges}>
            <Badge size="sm" tone={fit.tone} dot>
              {fit.label}
            </Badge>
          </div>
        )}
        {(state.status === "downloading" || state.status === "paused") && (
          <div className={styles.download}>
            <Progress value={percent} max={100} aria-label={s.downloading(model.name)} />
            <span className={styles.hint}>
              {state.status === "paused" ? s.paused(percent) : `${percent}%`}
              {state.status === "downloading" && job?.bytes_per_second ? ` · ${Math.round(job.bytes_per_second / 1e6)} ${s.mbps}` : ""}
            </span>
          </div>
        )}
        {state.status === "failed" && <span className={styles.errorText}>{state.error}</span>}
      </div>
      <div className={rows.rowActions}>
        {done ? (
          <Badge tone="success" icon={<Check size={12} strokeWidth={2} />}>
            {s.done}
          </Badge>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            loading={state.status === "starting"}
            disabled={state.status === "downloading" || state.status === "paused"}
            onClick={() => void start()}
          >
            <Download size={14} strokeWidth={1.75} aria-hidden="true" />
            {state.status === "failed" ? s.tryAgain : s.download(model.sizeGb.toLocaleString(locale()))}
          </Button>
        )}
      </div>
    </div>
  );
}

function LocalBehavior() {
  const { local, update } = useLocal();
  const s = t();
  return (
    <section className={styles.block} aria-labelledby="local-behavior">
      <TitleWithInfo as="h4" id="local-behavior" className={styles.subtitle} title={s.behavior} info={s.behaviorInfo} />
      <div className={rows.group}>
        <div className={rows.row}>
          <div className={rows.rowMain}>
            <span className={rows.rowTitle}>{s.think}</span>
            <span className={rows.rowDetail}>{local.reasoning ? s.thinkOn : s.thinkOff}</span>
          </div>
          <InfoTip label={s.aboutReasoning}>{s.reasoningInfo}</InfoTip>
          <Switch checked={local.reasoning} onCheckedChange={reasoning => update({ reasoning })} aria-label={s.think} />
        </div>
        <div className={rows.row}>
          <div className={rows.rowMain}>
            <span className={rows.rowTitle}>{s.showReasoning}</span>
            <span className={rows.rowDetail}>{s.showReasoningDetail}</span>
          </div>
          <Switch checked={local.showReasoning} onCheckedChange={showReasoning => update({ showReasoning })} aria-label={s.showReasoning} />
        </div>
        <div className={`${rows.row} ${styles.controlRow}`}>
          <div className={rows.rowMain}>
            <span className={rows.rowTitle}>{s.creativity}</span>
          </div>
          <SegmentedControl label={s.creativity} options={temperatureOptions} value={String(local.temperature)} onValueChange={v => update({ temperature: Number(v) })} />
        </div>
        <div className={`${rows.row} ${styles.controlRow}`}>
          <div className={rows.rowMain}>
            <span className={rows.rowTitle}>{s.memory}</span>
            <span className={rows.rowDetail}>{s.memoryDetail}</span>
          </div>
          <InfoTip label={s.aboutContext}>{s.contextInfo}</InfoTip>
          <SegmentedControl label={s.memory} options={contextOptions} value={String(local.contextLength)} onValueChange={v => update({ contextLength: Number(v) })} />
        </div>
        <div className={`${rows.row} ${styles.controlRow}`}>
          <div className={rows.rowMain}>
            <span className={rows.rowTitle}>{s.turnLimit}</span>
            <span className={rows.rowDetail}>{s.turnLimitDetail}</span>
          </div>
          <SegmentedControl label={s.turnLimit} options={turnOptions} value={String(local.maxTurns)} onValueChange={v => update({ maxTurns: Number(v) })} />
        </div>
      </div>
    </section>
  );
}

/** Recebe `key` com o id do modelo: o resultado não passa para outro. */
function ToolTest({ op, onRun }: { op: RuntimeOp; onRun: () => void }) {
  const { local } = useLocal();
  const check = local.toolCheck;
  const busy = op.status === "busy";
  const testing = busy && op.kind === "test";
  const s = t();

  return (
    <section className={styles.block} aria-labelledby="local-test">
      <TitleWithInfo
        as="h4"
        id="local-test"
        className={styles.subtitle}
        title={s.toolTest}
        info={s.toolTestInfo}
      />
      <div className={setup.actions}>
        <Button variant="secondary" loading={testing} disabled={busy && !testing} onClick={onRun}>
          <FlaskConical size={16} strokeWidth={1.75} aria-hidden="true" />
          {s.test(local.modelName)}
        </Button>
        {check && !testing && (
          <Badge tone={check.ok ? "success" : "danger"} dot>
            {check.ok ? s.passed((check.ms / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })) : s.testFailed}
          </Badge>
        )}
      </div>
    </section>
  );
}

/** Recebe `key` com o runtime: trocar de programa recomeça o rascunho. */
function AdvancedAddress({ value, defaultUrl, onSave }: { value: string; defaultUrl: string; onSave: (url: string) => void }) {
  const [draft, setDraft] = useState(value);
  const save = () => {
    const next = draft.trim();
    if (next && next !== value) onSave(next);
  };
  const s = t();
  return (
    <div className={styles.address}>
      <Input
        label={s.address}
        description={s.addressDetail}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={e => e.key === "Enter" && save()}
      />
      {value !== defaultUrl && (
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            setDraft(defaultUrl);
            onSave(defaultUrl);
          }}
        >
          {s.resetAddress}
        </button>
      )}
    </div>
  );
}
