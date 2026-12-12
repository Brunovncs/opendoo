import { mcpsOf } from "@/data/catalog";
import type { Action, Mcp } from "@/data/types";
import { texts } from "@/i18n";
import { hasSchemaLoop, normalizeSchema } from "@/lib/jsonSchema";
import type { ApprovalScope } from "@/state/types";
import type { McpTool, ToolDef } from "./bridge";
import { mcpInfo } from "./mcps";

const t = texts({
  en: {
    passwordCheck:
      "Asks the person for the password in a protected OpenDoo box and checks it on Have I Been Pwned using k-anonymity. Returns only how many times it appeared in data leaks; you never see the password. Don't ask for the password in the chat.",
    installLabel: "Setting up a tool",
    suggestLabel: "Picking OpenDoo actions",
    passwordLabel: "Checking the password against data leaks",
    install: "Installs an MCP of this action, or starts it again if it stopped. Community ones only with the user's permission. Its tools become available on the next round.",
    oneOf: (ids: string) => `One of: ${ids}`,
    suggest: "Shows the user buttons for OpenDoo actions that solve the request. Use only ids from the system list.",
    suggestIds: "Action ids, at most 3",
    andMore: (n: number) => `And ${n} more ${n === 1 ? "item" : "items"}`,
    recycleTitle: (n: number) => `Move ${n === 1 ? "1 file" : `${n} files`} to the Recycle Bin`,
    recycleDetail: "You can restore them from the Windows Recycle Bin.",
    recycleSame: "send files to the Recycle Bin",
    destination: (target: string) => `Destination: ${target || "not given"}.`,
    originals: 'The originals stay where they are. Nothing is deleted or replaced: anything already there with different content gets " (2)" added to its name.',
    wholeFolders: (n: number) => `${n === 1 ? "One source is a whole folder" : `${n} sources are whole folders`}: everything inside is copied, including subfolders.`,
    copyTitle: (n: number, target: string) => `Copy ${n === 1 ? "1 item" : `${n} items`}${target ? ` to ${target}` : ""}`,
    folder: (name: string) => `Folder ${name}`,
    folderMeta: (path: string) => `${path} · copies everything inside`,
    copySame: "copy files",
    printerTitle: "Clear the print queue",
    printerDetail: (printer: string) => `The stuck documents${printer ? ` on ${printer}` : ""} will be cancelled. You can send them to print again.`,
    at: " at ",
    weekly: "every week",
    monthly: "every month",
    yearly: "every year",
    reminderTitle: "Create a reminder",
    reminderDetail: "OpenDoo saves a calendar file (.ics) and opens it in your calendar. Nothing is sent to the internet.",
    reminder: "Reminder",
    reminderSame: "create reminders",
    visitTitle: "Visit the link's website",
    visitDetail: "OpenDoo will contact this address to look at the site. Nothing is downloaded or installed, but the site may record that the link was opened.",
    fetchTitle: "Open this page for the AI?",
    fetchDetail: "The AI wants to read this address. The site receives the full address, including anything written after the ? sign. If it has something you didn't type or don't recognize, don't allow it.",
    moveTitle: (name: string) => `Move ${name}`,
    moveDetail: (from: string, to: string) => `From ${from} to ${to}.`,
    moveSame: "move files",
    filesMoveTitle: (n: number) => `Move ${n === 1 ? "1 file" : `${n} files`} to another folder`,
    filesMoveDetail: 'Nothing is deleted or replaced: a repeated name gets " (2)". You can move them back.',
    into: (folder: string) => `to ${folder}`,
    folderTitle: (name: string) => `Create the folder ${name}`,
    folderSame: "create folders",
  },
  "pt-BR": {
    passwordCheck:
      "Pede a senha à pessoa numa caixa protegida do OpenDoo e confere no Have I Been Pwned por k-anonimato. Devolve só quantas vezes ela apareceu em vazamentos; você nunca vê a senha. Não peça a senha no chat.",
    installLabel: "Preparando uma ferramenta",
    suggestLabel: "Separando ações do OpenDoo",
    passwordLabel: "Conferindo a senha em vazamentos",
    install: "Instala um MCP desta ação, ou inicia de novo um que parou. Os da comunidade só com permissão do usuário. As ferramentas dele ficam disponíveis na volta seguinte.",
    oneOf: (ids: string) => `Um destes: ${ids}`,
    suggest: "Mostra ao usuário botões de ações do OpenDoo que resolvem o pedido. Use só ids da lista do sistema.",
    suggestIds: "Ids das ações, no máximo 3",
    andMore: (n: number) => `E mais ${n} ${n === 1 ? "item" : "itens"}`,
    recycleTitle: (n: number) => `Mover ${n === 1 ? "1 arquivo" : `${n} arquivos`} para a Lixeira`,
    recycleDetail: "Dá para restaurar pela Lixeira do Windows.",
    recycleSame: "mandar arquivos para a Lixeira",
    destination: (target: string) => `Destino: ${target || "não informado"}.`,
    originals: 'Os originais ficam onde estão. Nada é apagado nem substituído: o que já existir lá com outro conteúdo ganha " (2)" no nome.',
    wholeFolders: (n: number) => `${n === 1 ? "Uma origem é uma pasta inteira" : `${n} origens são pastas inteiras`}: leva tudo que está dentro, inclusive as subpastas.`,
    copyTitle: (n: number, target: string) => `Copiar ${n === 1 ? "1 item" : `${n} itens`}${target ? ` para ${target}` : ""}`,
    folder: (name: string) => `Pasta ${name}`,
    folderMeta: (path: string) => `${path} · leva tudo que está dentro`,
    copySame: "copiar arquivos",
    printerTitle: "Limpar a fila de impressão",
    printerDetail: (printer: string) => `Os documentos parados${printer ? ` na ${printer}` : ""} serão cancelados. Dá para mandar imprimir de novo.`,
    at: " às ",
    weekly: "toda semana",
    monthly: "todo mês",
    yearly: "todo ano",
    reminderTitle: "Criar um lembrete",
    reminderDetail: "O OpenDoo grava um arquivo de agenda (.ics) e abre no seu calendário. Nada é enviado para a internet.",
    reminder: "Lembrete",
    reminderSame: "criar lembretes",
    visitTitle: "Acessar o site do link",
    visitDetail: "O OpenDoo vai contatar este endereço para ver o site. Nada é baixado nem instalado, mas o site pode registrar que o link foi aberto.",
    fetchTitle: "Abrir esta página para a IA?",
    fetchDetail: "A IA quer ler este endereço. O site recebe o endereço inteiro, inclusive o que vem depois do sinal ?. Se ele tiver algo que você não digitou ou não reconhece, não permita.",
    moveTitle: (name: string) => `Mover ${name}`,
    moveDetail: (from: string, to: string) => `De ${from} para ${to}.`,
    moveSame: "mover arquivos",
    filesMoveTitle: (n: number) => `Mover ${n === 1 ? "1 arquivo" : `${n} arquivos`} para outra pasta`,
    filesMoveDetail: 'Nada é apagado nem substituído: um nome repetido ganha " (2)". Dá para mover de volta.',
    into: (folder: string) => `para ${folder}`,
    folderTitle: (name: string) => `Criar a pasta ${name}`,
    folderSame: "criar pastas",
  },
  es: {
    passwordCheck:
      "Le pide la contraseña a la persona en un cuadro protegido de OpenDoo y la revisa en Have I Been Pwned con k-anonimato. Devuelve solo cuántas veces apareció en filtraciones; tú nunca ves la contraseña. No pidas la contraseña en el chat.",
    installLabel: "Preparando una herramienta",
    suggestLabel: "Eligiendo acciones de OpenDoo",
    passwordLabel: "Revisando la contraseña en filtraciones",
    install: "Instala un MCP de esta acción, o vuelve a iniciar uno que se detuvo. Los de la comunidad solo con permiso del usuario. Sus herramientas quedan disponibles en la vuelta siguiente.",
    oneOf: (ids: string) => `Uno de estos: ${ids}`,
    suggest: "Muestra al usuario botones de acciones de OpenDoo que resuelven el pedido. Usa solo ids de la lista del sistema.",
    suggestIds: "Ids de las acciones, máximo 3",
    andMore: (n: number) => `Y ${n} ${n === 1 ? "elemento" : "elementos"} más`,
    recycleTitle: (n: number) => `Mover ${n === 1 ? "1 archivo" : `${n} archivos`} a la Papelera de reciclaje`,
    recycleDetail: "Se pueden restaurar desde la Papelera de reciclaje de Windows.",
    recycleSame: "enviar archivos a la Papelera de reciclaje",
    destination: (target: string) => `Destino: ${target || "no indicado"}.`,
    originals: 'Los originales se quedan donde están. No se borra ni se reemplaza nada: lo que ya exista allí con otro contenido recibe " (2)" en el nombre.',
    wholeFolders: (n: number) => `${n === 1 ? "Un origen es una carpeta entera" : `${n} orígenes son carpetas enteras`}: lleva todo lo que hay dentro, incluidas las subcarpetas.`,
    copyTitle: (n: number, target: string) => `Copiar ${n === 1 ? "1 elemento" : `${n} elementos`}${target ? ` a ${target}` : ""}`,
    folder: (name: string) => `Carpeta ${name}`,
    folderMeta: (path: string) => `${path} · lleva todo lo que hay dentro`,
    copySame: "copiar archivos",
    printerTitle: "Limpiar la cola de impresión",
    printerDetail: (printer: string) => `Los documentos detenidos${printer ? ` en ${printer}` : ""} se cancelarán. Puedes mandarlos a imprimir de nuevo.`,
    at: " a las ",
    weekly: "cada semana",
    monthly: "cada mes",
    yearly: "cada año",
    reminderTitle: "Crear un recordatorio",
    reminderDetail: "OpenDoo guarda un archivo de agenda (.ics) y lo abre en tu calendario. No se envía nada a internet.",
    reminder: "Recordatorio",
    reminderSame: "crear recordatorios",
    visitTitle: "Entrar al sitio del enlace",
    visitDetail: "OpenDoo va a contactar esta dirección para ver el sitio. No se descarga ni se instala nada, pero el sitio puede registrar que se abrió el enlace.",
    fetchTitle: "¿Abrir esta página para la IA?",
    fetchDetail: "La IA quiere leer esta dirección. El sitio recibe la dirección completa, incluido lo que va después del signo ?. Si tiene algo que no escribiste o no reconoces, no lo permitas.",
    moveTitle: (name: string) => `Mover ${name}`,
    moveDetail: (from: string, to: string) => `De ${from} a ${to}.`,
    moveSame: "mover archivos",
    filesMoveTitle: (n: number) => `Mover ${n === 1 ? "1 archivo" : `${n} archivos`} a otra carpeta`,
    filesMoveDetail: 'No se borra ni se reemplaza nada: un nombre repetido recibe " (2)". Se pueden mover de vuelta.',
    into: (folder: string) => `a ${folder}`,
    folderTitle: (name: string) => `Crear la carpeta ${name}`,
    folderSame: "crear carpetas",
  },
  fr: {
    passwordCheck:
      "Demande le mot de passe à la personne dans une fenêtre protégée d'OpenDoo et le vérifie sur Have I Been Pwned par k-anonymat. Renvoie seulement le nombre de fois où il est apparu dans des fuites de données ; tu ne vois jamais le mot de passe. Ne demande pas le mot de passe dans le chat.",
    installLabel: "Préparation d'un outil",
    suggestLabel: "Choix d'actions OpenDoo",
    passwordLabel: "Vérification du mot de passe dans les fuites de données",
    install: "Installe un MCP de cette action, ou le redémarre s'il s'est arrêté. Ceux de la communauté seulement avec l'autorisation de l'utilisateur. Ses outils deviennent disponibles au tour suivant.",
    oneOf: (ids: string) => `L'un de ceux-ci : ${ids}`,
    suggest: "Montre à l'utilisateur des boutons d'actions OpenDoo qui répondent à la demande. Utilise seulement des ids de la liste du système.",
    suggestIds: "Ids des actions, 3 au maximum",
    andMore: (n: number) => `Et ${n} ${n === 1 ? "autre élément" : "autres éléments"}`,
    recycleTitle: (n: number) => `Mettre ${n === 1 ? "1 fichier" : `${n} fichiers`} à la Corbeille`,
    recycleDetail: "Vous pouvez les restaurer depuis la Corbeille de Windows.",
    recycleSame: "envoyer des fichiers à la Corbeille",
    destination: (target: string) => `Destination : ${target || "non indiquée"}.`,
    originals: 'Les originaux restent où ils sont. Rien n\'est supprimé ni remplacé : ce qui existe déjà là-bas avec un autre contenu reçoit " (2)" dans son nom.',
    wholeFolders: (n: number) => `${n === 1 ? "Une source est un dossier entier" : `${n} sources sont des dossiers entiers`} : tout ce qu'il y a dedans est copié, sous-dossiers compris.`,
    copyTitle: (n: number, target: string) => `Copier ${n === 1 ? "1 élément" : `${n} éléments`}${target ? ` vers ${target}` : ""}`,
    folder: (name: string) => `Dossier ${name}`,
    folderMeta: (path: string) => `${path} · copie tout ce qu'il contient`,
    copySame: "copier des fichiers",
    printerTitle: "Vider la file d'impression",
    printerDetail: (printer: string) => `Les documents bloqués${printer ? ` sur ${printer}` : ""} seront annulés. Vous pourrez les relancer à l'impression.`,
    at: " à ",
    weekly: "chaque semaine",
    monthly: "chaque mois",
    yearly: "chaque année",
    reminderTitle: "Créer un rappel",
    reminderDetail: "OpenDoo enregistre un fichier d'agenda (.ics) et l'ouvre dans votre calendrier. Rien n'est envoyé sur Internet.",
    reminder: "Rappel",
    reminderSame: "créer des rappels",
    visitTitle: "Visiter le site du lien",
    visitDetail: "OpenDoo va contacter cette adresse pour regarder le site. Rien n'est téléchargé ni installé, mais le site peut enregistrer que le lien a été ouvert.",
    fetchTitle: "Ouvrir cette page pour l'IA ?",
    fetchDetail: "L'IA veut lire cette adresse. Le site reçoit l'adresse entière, y compris ce qui suit le signe ?. Si elle contient quelque chose que vous n'avez pas tapé ou ne reconnaissez pas, ne l'autorisez pas.",
    moveTitle: (name: string) => `Déplacer ${name}`,
    moveDetail: (from: string, to: string) => `De ${from} vers ${to}.`,
    moveSame: "déplacer des fichiers",
    filesMoveTitle: (n: number) => `Déplacer ${n === 1 ? "1 fichier" : `${n} fichiers`} vers un autre dossier`,
    filesMoveDetail: 'Rien n\'est supprimé ni remplacé : un nom en double reçoit " (2)". Vous pouvez les remettre en place.',
    into: (folder: string) => `vers ${folder}`,
    folderTitle: (name: string) => `Créer le dossier ${name}`,
    folderSame: "créer des dossiers",
  },
  "zh-CN": {
    passwordCheck:
      "在 OpenDoo 的受保护输入框中向这个人索要密码，并通过 k-匿名在 Have I Been Pwned 上检查。只返回它在数据泄露中出现的次数；你永远看不到密码。不要在聊天中索要密码。",
    installLabel: "正在准备工具",
    suggestLabel: "正在挑选 OpenDoo 操作",
    passwordLabel: "正在检查密码是否出现在数据泄露中",
    install: "安装这个操作的 MCP，或重新启动已停止的 MCP。社区的 MCP 需要用户许可。它的工具在下一轮可用。",
    oneOf: (ids: string) => `以下之一：${ids}`,
    suggest: "向用户显示能解决请求的 OpenDoo 操作按钮。只使用系统列表中的 id。",
    suggestIds: "操作 id，最多 3 个",
    andMore: (n: number) => `还有 ${n} 项`,
    recycleTitle: (n: number) => `把 ${n} 个文件移到回收站`,
    recycleDetail: "你可以从 Windows 回收站还原它们。",
    recycleSame: "把文件送到回收站",
    destination: (target: string) => `目标位置：${target || "未指定"}。`,
    originals: '原文件保留在原处。不会删除或替换任何东西：目标位置已有的内容不同的同名文件，名称会加上 " (2)"。',
    wholeFolders: (n: number) => `${n === 1 ? "有一个来源是整个文件夹" : `有 ${n} 个来源是整个文件夹`}：里面的所有内容都会复制，包括子文件夹。`,
    copyTitle: (n: number, target: string) => `复制 ${n} 项${target ? `到 ${target}` : ""}`,
    folder: (name: string) => `文件夹 ${name}`,
    folderMeta: (path: string) => `${path} · 复制里面的所有内容`,
    copySame: "复制文件",
    printerTitle: "清空打印队列",
    printerDetail: (printer: string) => `${printer ? `${printer} 上` : ""}卡住的文档将被取消。你可以重新打印它们。`,
    at: " ",
    weekly: "每周",
    monthly: "每月",
    yearly: "每年",
    reminderTitle: "创建提醒",
    reminderDetail: "OpenDoo 会保存一个日历文件（.ics）并在你的日历中打开。不会向互联网发送任何内容。",
    reminder: "提醒",
    reminderSame: "创建提醒",
    visitTitle: "访问链接的网站",
    visitDetail: "OpenDoo 会联系这个地址来查看网站。不会下载或安装任何东西，但网站可能会记录该链接被打开过。",
    fetchTitle: "要为 AI 打开这个网页吗？",
    fetchDetail: "AI 想读取这个网址。网站会收到完整的网址，包括 ? 号后面的内容。如果其中有你没输入过或不认识的内容，请不要允许。",
    moveTitle: (name: string) => `移动 ${name}`,
    moveDetail: (from: string, to: string) => `从 ${from} 到 ${to}。`,
    moveSame: "移动文件",
    filesMoveTitle: (n: number) => `把 ${n} 个文件移到另一个文件夹`,
    filesMoveDetail: '不会删除或替换任何东西：重名的文件会加上 " (2)"。你可以把它们移回来。',
    into: (folder: string) => `到 ${folder}`,
    folderTitle: (name: string) => `创建文件夹 ${name}`,
    folderSame: "创建文件夹",
  },
  ja: {
    passwordCheck:
      "OpenDoo の保護されたボックスでその人にパスワードを尋ね、k-匿名性を使って Have I Been Pwned で確認します。データ漏えいに出てきた回数だけを返します。あなたがパスワードを見ることはありません。チャットでパスワードを尋ねないでください。",
    installLabel: "ツールを準備しています",
    suggestLabel: "OpenDoo のアクションを選んでいます",
    passwordLabel: "パスワードがデータ漏えいにないか確認しています",
    install: "このアクションの MCP をインストールするか、停止したものをもう一度起動します。コミュニティのものはユーザーの許可がある場合だけです。そのツールは次のやり取りで使えるようになります。",
    oneOf: (ids: string) => `次のいずれか：${ids}`,
    suggest: "依頼を解決する OpenDoo のアクションのボタンをユーザーに表示します。システムのリストにある id だけを使ってください。",
    suggestIds: "アクションの id（最大 3 個）",
    andMore: (n: number) => `ほか ${n} 件`,
    recycleTitle: (n: number) => `${n} 個のファイルをごみ箱に移動`,
    recycleDetail: "Windows のごみ箱から元に戻せます。",
    recycleSame: "ファイルをごみ箱に送る",
    destination: (target: string) => `移動先：${target || "指定なし"}。`,
    originals: 'オリジナルはそのままの場所に残ります。削除や上書きは行いません。移動先にすでに内容の異なるものがある場合は、名前に " (2)" が付きます。',
    wholeFolders: (n: number) => `${n === 1 ? "コピー元の 1 つはフォルダー全体です" : `コピー元のうち ${n} 個はフォルダー全体です`}：サブフォルダーも含め、中身がすべてコピーされます。`,
    copyTitle: (n: number, target: string) => `${n} 個の項目を${target ? ` ${target} に` : ""}コピー`,
    folder: (name: string) => `フォルダー ${name}`,
    folderMeta: (path: string) => `${path} · 中身をすべてコピー`,
    copySame: "ファイルをコピーする",
    printerTitle: "印刷キューをクリア",
    printerDetail: (printer: string) => `${printer ? `${printer} で` : ""}止まっているドキュメントはキャンセルされます。もう一度印刷に送ることができます。`,
    at: " ",
    weekly: "毎週",
    monthly: "毎月",
    yearly: "毎年",
    reminderTitle: "リマインダーを作成",
    reminderDetail: "OpenDoo は予定ファイル（.ics）を保存し、カレンダーで開きます。インターネットには何も送信されません。",
    reminder: "リマインダー",
    reminderSame: "リマインダーを作成する",
    visitTitle: "リンク先のサイトにアクセス",
    visitDetail: "OpenDoo はサイトを見るためにこのアドレスに接続します。何もダウンロードやインストールはされませんが、リンクが開かれたことをサイトが記録する場合があります。",
    fetchTitle: "AI のためにこのページを開きますか？",
    fetchDetail: "AI がこのアドレスを読もうとしています。サイトには ? 以降も含めたアドレス全体が届きます。入力した覚えのない内容や見覚えのない内容が含まれていたら、許可しないでください。",
    moveTitle: (name: string) => `${name} を移動`,
    moveDetail: (from: string, to: string) => `${from} から ${to} へ。`,
    moveSame: "ファイルを移動する",
    filesMoveTitle: (n: number) => `${n} 個のファイルを別のフォルダーに移動`,
    filesMoveDetail: '削除や上書きは行いません。同じ名前がある場合は " (2)" が付きます。元に戻すこともできます。',
    into: (folder: string) => `${folder} へ`,
    folderTitle: (name: string) => `フォルダー ${name} を作成`,
    folderSame: "フォルダーを作成する",
  },
});

const inspectAreas = texts({
  en: {
    security: "Checking security",
    stability: "Checking for crashes and blue screens",
    startup: "Seeing what opens with Windows",
    apps: "Looking at installed programs",
    privacy: "Looking at privacy settings",
    drivers: "Checking drivers",
    cleanup: "Looking for what can be cleaned up",
    system: "Reading the system",
  },
  "pt-BR": {
    security: "Examinando a segurança",
    stability: "Conferindo travamentos e telas azuis",
    startup: "Vendo o que abre com o Windows",
    apps: "Vendo os programas instalados",
    privacy: "Vendo as configurações de privacidade",
    drivers: "Conferindo os drivers",
    cleanup: "Procurando o que dá para limpar",
    system: "Lendo o sistema",
  },
  es: {
    security: "Examinando la seguridad",
    stability: "Revisando bloqueos y pantallas azules",
    startup: "Viendo qué se abre con Windows",
    apps: "Viendo los programas instalados",
    privacy: "Viendo la configuración de privacidad",
    drivers: "Revisando los controladores",
    cleanup: "Buscando qué se puede limpiar",
    system: "Leyendo el sistema",
  },
  fr: {
    security: "Examen de la sécurité",
    stability: "Recherche de plantages et d'écrans bleus",
    startup: "Examen de ce qui s'ouvre avec Windows",
    apps: "Examen des programmes installés",
    privacy: "Examen des paramètres de confidentialité",
    drivers: "Vérification des pilotes",
    cleanup: "Recherche de ce qui peut être nettoyé",
    system: "Lecture du système",
  },
  "zh-CN": {
    security: "正在检查安全",
    stability: "正在检查崩溃和蓝屏",
    startup: "正在查看随 Windows 启动的程序",
    apps: "正在查看已安装的程序",
    privacy: "正在查看隐私设置",
    drivers: "正在检查驱动程序",
    cleanup: "正在查找可以清理的内容",
    system: "正在读取系统信息",
  },
  ja: {
    security: "セキュリティを確認しています",
    stability: "クラッシュやブルースクリーンを確認しています",
    startup: "Windows と一緒に起動するものを確認しています",
    apps: "インストールされているプログラムを確認しています",
    privacy: "プライバシーの設定を確認しています",
    drivers: "ドライバーを確認しています",
    cleanup: "クリーンアップできるものを探しています",
    system: "システムを読み取っています",
  },
});

const planGoals = texts({
  en: {
    space: "Building the cleanup plan",
    speed: "Building the speed plan",
    privacy: "Building the privacy plan",
    debloat: "Building the apps and startup plan",
    security: "Building the security plan",
    stability: "Building the stability plan",
    gaming: "Building the gaming plan",
    all: "Building the full plan",
  },
  "pt-BR": {
    space: "Montando o plano de limpeza",
    speed: "Montando o plano de velocidade",
    privacy: "Montando o plano de privacidade",
    debloat: "Montando o plano de apps e inicialização",
    security: "Montando o plano de segurança",
    stability: "Montando o plano de estabilidade",
    gaming: "Montando o plano para jogos",
    all: "Montando o plano completo",
  },
  es: {
    space: "Armando el plan de limpieza",
    speed: "Armando el plan de velocidad",
    privacy: "Armando el plan de privacidad",
    debloat: "Armando el plan de apps e inicio",
    security: "Armando el plan de seguridad",
    stability: "Armando el plan de estabilidad",
    gaming: "Armando el plan para juegos",
    all: "Armando el plan completo",
  },
  fr: {
    space: "Préparation du plan de nettoyage",
    speed: "Préparation du plan de vitesse",
    privacy: "Préparation du plan de confidentialité",
    debloat: "Préparation du plan des applications et du démarrage",
    security: "Préparation du plan de sécurité",
    stability: "Préparation du plan de stabilité",
    gaming: "Préparation du plan pour les jeux",
    all: "Préparation du plan complet",
  },
  "zh-CN": {
    space: "正在制定清理计划",
    speed: "正在制定提速计划",
    privacy: "正在制定隐私计划",
    debloat: "正在制定应用和启动项计划",
    security: "正在制定安全计划",
    stability: "正在制定稳定性计划",
    gaming: "正在制定游戏计划",
    all: "正在制定完整计划",
  },
  ja: {
    space: "クリーンアップのプランを作っています",
    speed: "高速化のプランを作っています",
    privacy: "プライバシーのプランを作っています",
    debloat: "アプリとスタートアップのプランを作っています",
    security: "セキュリティのプランを作っています",
    stability: "安定性のプランを作っています",
    gaming: "ゲーム向けのプランを作っています",
    all: "全体のプランを作っています",
  },
});

/** O modelo só recebe quantas vezes a senha apareceu (k-anonimato no HIBP). */
const passwordCheck = (): ToolDef => ({
  type: "function",
  function: {
    name: "password_check",
    description: t().passwordCheck,
    parameters: { type: "object", properties: {}, required: [] },
  },
});

/** `asks`: só lê, mas contata um endereço escolhido pela IA; pede um cartão a cada chamada, sem "explique antes". */
export type Route = { kind: "opendoo" } | { kind: "secret" } | { kind: "mcp"; mcpId: string; readOnly: boolean; asks: boolean; label: string };

export interface Toolset {
  defs: ToolDef[];
  routes: Map<string, Route>;
  skipped: { mcpId: string; tool: string }[];
}

export function argLabel(name: string, args: unknown): string | undefined {
  const a = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
  if (name === "pc_inspect" && typeof a.area === "string") return (inspectAreas() as Record<string, string>)[a.area];
  if (name === "pc_plan" && typeof a.goal === "string") return (planGoals() as Record<string, string>)[a.goal];
  return undefined;
}

export function toolLabel(name: string, route?: Route): string {
  const s = t();
  if (name === "mcp_install") return s.installLabel;
  if (name === "suggest_actions") return s.suggestLabel;
  if (name === "password_check") return s.passwordLabel;
  if (route?.kind === "mcp") return route.label;
  return name;
}

type Params = Record<string, { type: string; description: string; items?: { type: string } }>;

function def(name: string, description: string, params: Params = {}, required: string[] = []): ToolDef {
  return { type: "function", function: { name, description, parameters: { type: "object", properties: params, required } } };
}

function realTool(tool: McpTool, outside: boolean): ToolDef {
  const raw = (tool.inputSchema ?? { type: "object", properties: {} }) as Record<string, unknown>;
  const { $schema: _schema, ...schema } = outside ? normalizeSchema(raw) : raw;
  const description = (tool.description ?? tool.title ?? tool.name).replace(/\s+/g, " ").slice(0, 1200);
  return { type: "function", function: { name: tool.name, description, parameters: { type: "object", properties: {}, ...schema } } };
}

export function offeredTools(mcp: Mcp, tools: McpTool[]): McpTool[] {
  const offer = mcp.runtime.offer;
  return offer ? tools.filter(tool => offer.includes(tool.name)) : tools;
}

export function toolsForAction(action: Action, installedMcps: string[]): Toolset {
  const s = t();
  const servers = mcpsOf(action);
  const defs: ToolDef[] = [
    def(
      "mcp_install",
      s.install,
      { mcp_id: { type: "string", description: s.oneOf(servers.map(server => server.id).join(", ")) } },
      ["mcp_id"],
    ),
  ];
  const routes = new Map<string, Route>([["mcp_install", { kind: "opendoo" }]]);
  const skipped: Toolset["skipped"] = [];
  if (action.input?.kind === "secret") {
    defs.push(passwordCheck());
    routes.set("password_check", { kind: "secret" });
  }
  for (const mcp of servers) {
    if (!installedMcps.includes(mcp.id)) continue;
    const outside = mcp.runtime.kind !== "builtin";
    for (const tool of offeredTools(mcp, mcpInfo(mcp.id)?.tools ?? [])) {
      if (routes.has(tool.name)) continue;
      // Um esquema recursivo derrubaria a volta inteira no provedor.
      if (outside && hasSchemaLoop(tool.inputSchema)) {
        skipped.push({ mcpId: mcp.id, tool: tool.name });
        continue;
      }
      defs.push(realTool(tool, outside));
      // A lista do catálogo manda: a dica "só leitura" do MCP só pode deixar mais restrito.
      const listed = mcp.readOnly?.includes(tool.name) ?? false;
      const readOnly = listed && tool.annotations?.readOnlyHint !== false && tool.annotations?.destructiveHint !== true;
      const asks = mcp.asks?.includes(tool.name) ?? false;
      routes.set(tool.name, { kind: "mcp", mcpId: mcp.id, readOnly: readOnly && !asks, asks, label: mcp.labels?.[tool.name] ?? tool.annotations?.title ?? tool.title ?? tool.name });
    }
  }
  return { defs, routes, skipped };
}

export function toolsForChat(): Toolset {
  return {
    defs: [
      def(
        "suggest_actions",
        t().suggest,
        { action_ids: { type: "array", items: { type: "string" }, description: t().suggestIds } },
        ["action_ids"],
      ),
    ],
    routes: new Map([["suggest_actions", { kind: "opendoo" }]]),
    skipped: [],
  };
}

const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? [v] : []);
const fileName = (path: string) => path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || path;

/** Sem acesso ao disco aqui: a pasta é reconhecida só pelo caminho. */
const looksLikeFolder = (path: string) => /[\\/]$/.test(path.trim()) || /^~[\\/]?$/.test(path.trim()) || !/\.[a-z0-9]{1,8}$/i.test(fileName(path.trim()));

/** O resto vira uma linha com a contagem: nada fica escondido sem aviso. */
const MAX_ITEMS = 20;

function capped(items: { label: string; meta?: string }[]): { label: string; meta?: string }[] {
  if (items.length <= MAX_ITEMS) return items;
  const more = items.length - MAX_ITEMS + 1;
  return [...items.slice(0, MAX_ITEMS - 1), { label: t().andMore(more) }];
}

export interface ToolApproval {
  title: string;
  detail: string;
  items?: { label: string; meta?: string }[];
  same?: ApprovalScope;
}

const toolScope = (mcpId: string, name: string, label: string): ApprovalScope => ({ key: `mcp:${mcpId}:${name}`, label });

export function approvalFor(name: string, args: Record<string, unknown>, mcpId = ""): ToolApproval | null {
  const same = (label: string) => toolScope(mcpId, name, label);
  const s = t();
  switch (name) {
    case "files_to_recycle_bin": {
      const paths = list(args.arquivos);
      return {
        title: s.recycleTitle(paths.length),
        detail: s.recycleDetail,
        items: capped(paths.map(p => ({ label: fileName(p), meta: p }))),
        same: same(s.recycleSame),
      };
    }
    case "files_copy": {
      // Copiar cria arquivos no destino: sempre com confirmação, cada origem à vista.
      const paths = list(args.arquivos);
      const target = String(args.destino ?? "").trim();
      const folders = paths.filter(looksLikeFolder).length;
      const notes = [s.destination(target), s.originals, folders ? s.wholeFolders(folders) : ""];
      return {
        title: s.copyTitle(paths.length, target ? fileName(target) : ""),
        detail: notes.filter(Boolean).join("\n"),
        items: capped(paths.map(p => (looksLikeFolder(p) ? { label: s.folder(fileName(p)), meta: s.folderMeta(p) } : { label: fileName(p), meta: p }))),
        same: same(s.copySame),
      };
    }
    case "files_move": {
      const moves = (Array.isArray(args.movimentos) ? args.movimentos : []).map(m => {
        const move = (m ?? {}) as Record<string, unknown>;
        return { file: String(move.arquivo ?? ""), folder: String(move.pasta ?? "") };
      });
      return {
        title: s.filesMoveTitle(moves.length),
        detail: s.filesMoveDetail,
        items: capped(moves.map(m => ({ label: fileName(m.file), meta: s.into(m.folder) }))),
        same: same(s.moveSame),
      };
    }
    case "printer_clear_queue": {
      const printer = String(args.impressora ?? "");
      return { title: s.printerTitle, detail: s.printerDetail(printer) };
    }
    case "calendar_reminder": {
      const when = [args.data, args.hora].filter(Boolean).map(String).join(s.at);
      const repeat = { semanal: s.weekly, mensal: s.monthly, anual: s.yearly }[String(args.repetir ?? "")];
      return {
        title: s.reminderTitle,
        detail: s.reminderDetail,
        items: [{ label: String(args.titulo ?? s.reminder), meta: [when, repeat].filter(Boolean).join(", ") }],
        same: same(s.reminderSame),
      };
    }
    case "link_visit": {
      // Diferente de link_inspect, aqui o site é contatado: quem mandou o link pode saber do acesso.
      const url = String(args.url ?? "");
      return {
        title: s.visitTitle,
        detail: s.visitDetail,
        items: url ? [{ label: url }] : undefined,
      };
    }
    case "web_read":
    case "youtube_transcript": {
      // Sem "o mesmo de novo": cada endereço é visto antes, porque pode levar para fora o que a IA leu.
      const url = String(args.url ?? "").trim();
      return { title: s.fetchTitle, detail: s.fetchDetail, items: [{ label: url || "?" }] };
    }
    case "move_file":
      return {
        title: s.moveTitle(fileName(String(args.source ?? ""))),
        detail: s.moveDetail(String(args.source ?? ""), String(args.destination ?? "")),
        same: same(s.moveSame),
      };
    case "create_directory":
      return { title: s.folderTitle(fileName(String(args.path ?? ""))), detail: String(args.path ?? ""), same: same(s.folderSame) };
    default:
      return null;
  }
}
