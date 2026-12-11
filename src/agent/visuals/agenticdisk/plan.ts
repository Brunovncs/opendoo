import type { ChoiceGroup, ChoiceItem, ChoiceVisual, Visual } from "@/data/types";
import { texts } from "@/i18n";
import { formatGb, usedTone } from "@/lib/format";
import { arr, record, str } from "@/lib/json";
import { capitalize } from "@/lib/text";
import { appName } from "../names";
import { commonText, describe, friendlyName, safety, settingNames, toGb, type Group, type settingText } from "./common";

const t = texts({
  en: {
    groupStartup: "Open when Windows starts",
    groupApps: "Apps that came with Windows",
    groupDevices: "Devices with problems",
    groupDrivers: "Leftover drivers",
    groupSettings: "Windows settings",
    otherSuggestions: "Other suggestions",
    whatToTurnOff: "What you can turn off",
    whatToFix: "What to fix",
    gamingTweaks: "Tweaks for games",
    canUndo: "can be undone",
    noUndo: "no automatic undo",
    canReinstall: "can be reinstalled",
    comesBack: "comes back on its own",
    folders: (n: number) => `${n} folders`,
    needsAdmin: "needs administrator",
    memoryNow: "Memory right now",
    memoryInUse: "Memory in use",
    ofTotal: (part: string, total: string) => `${part} of ${total}`,
    staleGpuDriver: (months: string) => `Graphics driver not updated in ${months} months`,
    staleGpuDriverDetail: (name: string) => `${name}. Old graphics drivers often cause freezes and lower performance in games.`,
    servicesFailed: (n: string) => `${n} services failed when Windows started`,
    servicesFailedDetail: "Programs that try to open with the system and can't. Worth checking if you still use them.",
    nothingToFix: "Nothing to fix in security",
    nothingToFixDetail: "Windows has its main protections turned on.",
    nobodyAsked: "Nobody asked for these",
    nobodyAskedHint: "They come with Windows. They can be reinstalled from the Store.",
    maybeYouUse: "Maybe you use these",
    maybeYouUseHint: "Unchecked: check only what you don't use.",
    coverage: (volume: string) => `What fills disk ${volume}`,
    coverageCaption: (used: string) => `${used} in use`,
    listed: "Listed in the plan",
    notListed: "Not in the plan (your files, programs, Windows)",
    effectTelemetry: "Windows Update keeps working",
    effectActivity: "Stops syncing your history between PCs",
    effectBing: "Start search only looks on this PC",
    effectAdId: "Ads get less personal",
    effectLocation: "Each app has to ask first",
    effectInking: "The keyboard learns less about how you write",
    effectFeedback: "Windows stops asking for your opinion",
    effectNothing: "You lose nothing",
  },
  "pt-BR": {
    groupStartup: "Abrem junto com o Windows",
    groupApps: "Apps que vieram com o Windows",
    groupDevices: "Dispositivos com problema",
    groupDrivers: "Drivers esquecidos",
    groupSettings: "Ajustes do Windows",
    otherSuggestions: "Outras sugestões",
    whatToTurnOff: "O que dá para desligar",
    whatToFix: "O que corrigir",
    gamingTweaks: "Ajustes para jogos",
    canUndo: "dá para desfazer",
    noUndo: "sem desfazer automático",
    canReinstall: "dá para reinstalar",
    comesBack: "volta sozinho",
    folders: (n: number) => `${n} pastas`,
    needsAdmin: "precisa de administrador",
    memoryNow: "Memória agora",
    memoryInUse: "Memória em uso",
    ofTotal: (part: string, total: string) => `${part} de ${total}`,
    staleGpuDriver: (months: string) => `Driver de vídeo com ${months} meses sem atualizar`,
    staleGpuDriverDetail: (name: string) => `${name}. Drivers antigos de vídeo costumam causar travamentos e queda de desempenho em jogos.`,
    servicesFailed: (n: string) => `${n} serviços falharam ao iniciar o Windows`,
    servicesFailedDetail: "Programas que tentam abrir junto com o sistema e não conseguem. Vale ver se eles ainda são usados.",
    nothingToFix: "Nada para corrigir na segurança",
    nothingToFixDetail: "O Windows está com as proteções principais ligadas.",
    nobodyAsked: "Ninguém pediu",
    nobodyAskedHint: "Vêm com o Windows. Dá para instalar de novo pela Loja.",
    maybeYouUse: "Talvez você use",
    maybeYouUseHint: "Desmarcados: marque só o que você não usa.",
    coverage: (volume: string) => `O que enche o disco ${volume}`,
    coverageCaption: (used: string) => `${used} em uso`,
    listed: "No plano",
    notListed: "Fora do plano (seus arquivos, programas, Windows)",
    effectTelemetry: "O Windows Update continua funcionando",
    effectActivity: "Para de sincronizar o histórico entre PCs",
    effectBing: "A busca do Iniciar procura só no PC",
    effectAdId: "Os anúncios ficam menos pessoais",
    effectLocation: "Cada app passa a pedir antes",
    effectInking: "O teclado aprende menos o seu jeito de escrever",
    effectFeedback: "O Windows para de pedir sua opinião",
    effectNothing: "Você não perde nada",
  },
  es: {
    groupStartup: "Se abren al iniciar Windows",
    groupApps: "Apps que vinieron con Windows",
    groupDevices: "Dispositivos con problemas",
    groupDrivers: "Controladores olvidados",
    groupSettings: "Ajustes de Windows",
    otherSuggestions: "Otras sugerencias",
    whatToTurnOff: "Lo que puedes desactivar",
    whatToFix: "Lo que hay que corregir",
    gamingTweaks: "Ajustes para juegos",
    canUndo: "se puede deshacer",
    noUndo: "sin deshacer automático",
    canReinstall: "se puede reinstalar",
    comesBack: "vuelve solo",
    folders: (n: number) => `${n} carpetas`,
    needsAdmin: "necesita administrador",
    memoryNow: "Memoria ahora",
    memoryInUse: "Memoria en uso",
    ofTotal: (part: string, total: string) => `${part} de ${total}`,
    staleGpuDriver: (months: string) => `Controlador de video sin actualizar hace ${months} meses`,
    staleGpuDriverDetail: (name: string) => `${name}. Los controladores de video antiguos suelen causar bloqueos y bajo rendimiento en juegos.`,
    servicesFailed: (n: string) => `${n} servicios fallaron al iniciar Windows`,
    servicesFailedDetail: "Programas que intentan abrirse con el sistema y no lo logran. Vale la pena ver si todavía los usas.",
    nothingToFix: "Nada que corregir en seguridad",
    nothingToFixDetail: "Windows tiene activadas las protecciones principales.",
    nobodyAsked: "Nadie los pidió",
    nobodyAskedHint: "Vienen con Windows. Se pueden reinstalar desde la Tienda.",
    maybeYouUse: "Quizás los uses",
    maybeYouUseHint: "Sin marcar: marca solo lo que no usas.",
    coverage: (volume: string) => `Qué llena el disco ${volume}`,
    coverageCaption: (used: string) => `${used} en uso`,
    listed: "En el plan",
    notListed: "Fuera del plan (tus archivos, programas, Windows)",
    effectTelemetry: "Windows Update sigue funcionando",
    effectActivity: "Deja de sincronizar el historial entre PCs",
    effectBing: "La búsqueda de Inicio busca solo en la PC",
    effectAdId: "Los anuncios son menos personales",
    effectLocation: "Cada app tiene que pedir antes",
    effectInking: "El teclado aprende menos tu forma de escribir",
    effectFeedback: "Windows deja de pedir tu opinión",
    effectNothing: "No pierdes nada",
  },
  fr: {
    groupStartup: "S'ouvrent au démarrage de Windows",
    groupApps: "Applications fournies avec Windows",
    groupDevices: "Périphériques qui ont un problème",
    groupDrivers: "Pilotes oubliés",
    groupSettings: "Réglages de Windows",
    otherSuggestions: "Autres suggestions",
    whatToTurnOff: "Ce que vous pouvez désactiver",
    whatToFix: "Ce qu'il faut corriger",
    gamingTweaks: "Réglages pour les jeux",
    canUndo: "peut être annulé",
    noUndo: "pas d'annulation automatique",
    canReinstall: "peut être réinstallé",
    comesBack: "revient tout seul",
    folders: (n: number) => `${n} dossiers`,
    needsAdmin: "demande les droits d'administrateur",
    memoryNow: "Mémoire en ce moment",
    memoryInUse: "Mémoire utilisée",
    ofTotal: (part: string, total: string) => `${part} sur ${total}`,
    staleGpuDriver: (months: string) => `Pilote graphique pas mis à jour depuis ${months} mois`,
    staleGpuDriverDetail: (name: string) => `${name}. Les vieux pilotes graphiques causent souvent des blocages et des baisses de performances dans les jeux.`,
    servicesFailed: (n: string) => `${n} services ont échoué au démarrage de Windows`,
    servicesFailedDetail: "Des programmes qui essaient de s'ouvrir avec le système et n'y arrivent pas. Vérifiez si vous les utilisez encore.",
    nothingToFix: "Rien à corriger côté sécurité",
    nothingToFixDetail: "Les principales protections de Windows sont activées.",
    nobodyAsked: "Personne ne les a demandées",
    nobodyAskedHint: "Elles sont fournies avec Windows. Vous pouvez les réinstaller depuis le Store.",
    maybeYouUse: "Vous les utilisez peut-être",
    maybeYouUseHint: "Non cochées : cochez seulement ce que vous n'utilisez pas.",
    coverage: (volume: string) => `Ce qui remplit le disque ${volume}`,
    coverageCaption: (used: string) => `${used} utilisés`,
    listed: "Dans le plan",
    notListed: "Hors du plan (vos fichiers, programmes, Windows)",
    effectTelemetry: "Windows Update continue de fonctionner",
    effectActivity: "L'historique n'est plus synchronisé entre vos PC",
    effectBing: "La recherche de Démarrer ne cherche que sur ce PC",
    effectAdId: "Les publicités deviennent moins personnalisées",
    effectLocation: "Chaque application doit d'abord demander",
    effectInking: "Le clavier apprend moins votre façon d'écrire",
    effectFeedback: "Windows arrête de vous demander votre avis",
    effectNothing: "Vous ne perdez rien",
  },
  "zh-CN": {
    groupStartup: "随 Windows 启动的程序",
    groupApps: "Windows 自带的应用",
    groupDevices: "有问题的设备",
    groupDrivers: "残留的驱动",
    groupSettings: "Windows 设置",
    otherSuggestions: "其他建议",
    whatToTurnOff: "可以关闭的项目",
    whatToFix: "需要修复的项目",
    gamingTweaks: "游戏优化",
    canUndo: "可以撤销",
    noUndo: "不能自动撤销",
    canReinstall: "可以重新安装",
    comesBack: "会自动恢复",
    folders: (n: number) => `${n} 个文件夹`,
    needsAdmin: "需要管理员权限",
    memoryNow: "当前内存",
    memoryInUse: "已用内存",
    ofTotal: (part: string, total: string) => `${part} / ${total}`,
    staleGpuDriver: (months: string) => `显卡驱动已经 ${months} 个月没更新`,
    staleGpuDriverDetail: (name: string) => `${name}。旧的显卡驱动经常导致卡死和游戏性能下降。`,
    servicesFailed: (n: string) => `Windows 启动时有 ${n} 个服务失败`,
    servicesFailedDetail: "这些程序想随系统启动，但没能成功。值得看看你是否还在用它们。",
    nothingToFix: "安全方面没有需要修复的",
    nothingToFixDetail: "Windows 的主要保护功能都已开启。",
    nobodyAsked: "没人要的应用",
    nobodyAskedHint: "它们是 Windows 自带的，可以从应用商店重新安装。",
    maybeYouUse: "你可能在用的应用",
    maybeYouUseHint: "默认不勾选：只勾选你不用的。",
    coverage: (volume: string) => `磁盘 ${volume} 被什么占满了`,
    coverageCaption: (used: string) => `已用 ${used}`,
    listed: "在计划中",
    notListed: "不在计划中（你的文件、程序、Windows）",
    effectTelemetry: "Windows 更新照常工作",
    effectActivity: "不再在多台电脑之间同步历史记录",
    effectBing: "“开始”菜单搜索只搜这台电脑",
    effectAdId: "广告不再那么个性化",
    effectLocation: "每个应用都要先征得同意",
    effectInking: "键盘对你书写习惯的学习会减少",
    effectFeedback: "Windows 不再征求你的意见",
    effectNothing: "你不会失去任何东西",
  },
  ja: {
    groupStartup: "Windows の起動時に開くもの",
    groupApps: "Windows に付属のアプリ",
    groupDevices: "問題のあるデバイス",
    groupDrivers: "残ったドライバー",
    groupSettings: "Windows の設定",
    otherSuggestions: "その他の提案",
    whatToTurnOff: "オフにできるもの",
    whatToFix: "修正が必要なもの",
    gamingTweaks: "ゲーム向けの調整",
    canUndo: "元に戻せます",
    noUndo: "自動では元に戻せません",
    canReinstall: "再インストールできます",
    comesBack: "自動的に元に戻ります",
    folders: (n: number) => `${n} 個のフォルダー`,
    needsAdmin: "管理者権限が必要です",
    memoryNow: "現在のメモリ",
    memoryInUse: "使用中のメモリ",
    ofTotal: (part: string, total: string) => `${total} 中 ${part}`,
    staleGpuDriver: (months: string) => `グラフィックス ドライバーが ${months} か月更新されていません`,
    staleGpuDriverDetail: (name: string) => `${name}。古いグラフィックス ドライバーは、フリーズやゲームのパフォーマンス低下の原因になりがちです。`,
    servicesFailed: (n: string) => `Windows の起動時に ${n} 個のサービスが失敗しました`,
    servicesFailedDetail: "システムと一緒に開こうとして失敗しているプログラムです。まだ使っているか確認してみてください。",
    nothingToFix: "セキュリティで修正するものはありません",
    nothingToFixDetail: "Windows の主な保護機能はオンになっています。",
    nobodyAsked: "誰も頼んでいないもの",
    nobodyAskedHint: "Windows に付属しています。ストアから再インストールできます。",
    maybeYouUse: "使っているかもしれないもの",
    maybeYouUseHint: "チェックなし：使っていないものだけチェックしてください。",
    coverage: (volume: string) => `ディスク ${volume} を占めているもの`,
    coverageCaption: (used: string) => `${used} 使用中`,
    listed: "プランに含まれるもの",
    notListed: "プランに含まれないもの（あなたのファイル、プログラム、Windows）",
    effectTelemetry: "Windows Update は引き続き動作します",
    effectActivity: "PC 間で履歴が同期されなくなります",
    effectBing: "スタートの検索はこの PC の中だけを探します",
    effectAdId: "広告のパーソナライズが減ります",
    effectLocation: "各アプリが先に許可を求めるようになります",
    effectInking: "キーボードがあなたの書き方を学習しにくくなります",
    effectFeedback: "Windows が意見を求めなくなります",
    effectNothing: "失うものはありません",
  },
});

const appliedText = texts({
  en: {
    freed: (amount: string) => `Freed ${amount}`,
    done: (n: number) => (n === 1 ? "1 change made" : `${n} changes made`),
    failed: (n: number) => (n === 1 ? "1 didn't work" : `${n} didn't work`),
    scripted: (n: number) => (n === 1 ? "1 is waiting for you to run the script" : `${n} are waiting for you to run the script`),
    refused: (n: number) => (n === 1 ? "1 was refused" : `${n} were refused`),
    nothing: "Nothing was changed",
  },
  "pt-BR": {
    freed: (amount: string) => `Liberados ${amount}`,
    done: (n: number) => (n === 1 ? "1 mudança feita" : `${n} mudanças feitas`),
    failed: (n: number) => (n === 1 ? "1 não deu certo" : `${n} não deram certo`),
    scripted: (n: number) => (n === 1 ? "1 espera você rodar o script" : `${n} esperam você rodar o script`),
    refused: (n: number) => (n === 1 ? "1 foi recusada" : `${n} foram recusadas`),
    nothing: "Nada foi alterado",
  },
  es: {
    freed: (amount: string) => `Liberados ${amount}`,
    done: (n: number) => (n === 1 ? "1 cambio hecho" : `${n} cambios hechos`),
    failed: (n: number) => (n === 1 ? "1 no funcionó" : `${n} no funcionaron`),
    scripted: (n: number) => (n === 1 ? "1 espera que ejecutes el script" : `${n} esperan que ejecutes el script`),
    refused: (n: number) => (n === 1 ? "1 fue rechazado" : `${n} fueron rechazados`),
    nothing: "No se cambió nada",
  },
  fr: {
    freed: (amount: string) => `${amount} libérés`,
    done: (n: number) => (n === 1 ? "1 changement effectué" : `${n} changements effectués`),
    failed: (n: number) => (n === 1 ? "1 n'a pas fonctionné" : `${n} n'ont pas fonctionné`),
    scripted: (n: number) => (n === 1 ? "1 attend que vous lanciez le script" : `${n} attendent que vous lanciez le script`),
    refused: (n: number) => (n === 1 ? "1 a été refusé" : `${n} ont été refusés`),
    nothing: "Rien n'a été modifié",
  },
  "zh-CN": {
    freed: (amount: string) => `已释放 ${amount}`,
    done: (n: number) => `已完成 ${n} 项更改`,
    failed: (n: number) => `${n} 项没有成功`,
    scripted: (n: number) => `${n} 项在等你运行脚本`,
    refused: (n: number) => `${n} 项被拒绝`,
    nothing: "没有更改任何内容",
  },
  ja: {
    freed: (amount: string) => `${amount} を解放しました`,
    done: (n: number) => `${n} 件の変更を行いました`,
    failed: (n: number) => `${n} 件はうまくいきませんでした`,
    scripted: (n: number) => `${n} 件はスクリプトの実行待ちです`,
    refused: (n: number) => `${n} 件は拒否されました`,
    nothing: "何も変更されませんでした",
  },
});

const choiceText = texts({
  en: {
    spaceSafe: "Safe to clean",
    spaceSafeHint: "Comes back on its own when needed.",
    spaceCaution: "Costs a download again",
    spaceCautionHint: "Pick only what you no longer use.",
    yours: "Your files",
    yoursHint: "Nothing here comes checked.",
    youRun: "you run a command",
    notHere: "you decide outside OpenDoo",
  },
  "pt-BR": {
    spaceSafe: "Pode limpar sem medo",
    spaceSafeHint: "Volta sozinho quando precisar.",
    spaceCaution: "Custa baixar de novo",
    spaceCautionHint: "Marque só o que você não usa mais.",
    yours: "São seus arquivos",
    yoursHint: "Nada aqui vem marcado.",
    youRun: "você roda um comando",
    notHere: "você decide fora do OpenDoo",
  },
  es: {
    spaceSafe: "Se puede limpiar sin miedo",
    spaceSafeHint: "Vuelve solo cuando haga falta.",
    spaceCaution: "Cuesta volver a descargarlo",
    spaceCautionHint: "Marca solo lo que ya no usas.",
    yours: "Son tus archivos",
    yoursHint: "Nada aquí viene marcado.",
    youRun: "tú ejecutas un comando",
    notHere: "lo decides fuera de OpenDoo",
  },
  fr: {
    spaceSafe: "Peut être nettoyé sans crainte",
    spaceSafeHint: "Revient tout seul quand c'est nécessaire.",
    spaceCaution: "Il faudra le retélécharger",
    spaceCautionHint: "Cochez seulement ce que vous n'utilisez plus.",
    yours: "Ce sont vos fichiers",
    yoursHint: "Rien n'est coché ici.",
    youRun: "vous lancez une commande",
    notHere: "vous décidez en dehors d'OpenDoo",
  },
  "zh-CN": {
    spaceSafe: "可以放心清理",
    spaceSafeHint: "需要时会自动恢复。",
    spaceCaution: "之后需要重新下载",
    spaceCautionHint: "只勾选你不再使用的。",
    yours: "这些是你的文件",
    yoursHint: "这里默认都不勾选。",
    youRun: "由你运行一条命令",
    notHere: "在 OpenDoo 之外由你决定",
  },
  ja: {
    spaceSafe: "安心して削除できるもの",
    spaceSafeHint: "必要になれば自動的に元に戻ります。",
    spaceCaution: "もう一度ダウンロードが必要になるもの",
    spaceCautionHint: "もう使っていないものだけチェックしてください。",
    yours: "あなたのファイル",
    yoursHint: "ここには最初からチェックの入った項目はありません。",
    youRun: "コマンドはあなたが実行します",
    notHere: "OpenDoo の外でご自身で判断してください",
  },
});

function groupTitle(goal: string, group: Group): string {
  const x = t();
  if (group === "other") return x.otherSuggestions;
  if (group === "apps" || group === "optionalApps") {
    return goal === "debloat" ? (group === "apps" ? x.nobodyAsked : x.maybeYouUse) : x.groupApps;
  }
  if (group !== "settings") return { startup: x.groupStartup, devices: x.groupDevices, drivers: x.groupDrivers }[group];
  return goal === "privacy" ? x.whatToTurnOff : goal === "security" ? x.whatToFix : goal === "gaming" ? x.gamingTweaks : x.groupSettings;
}

const groupOrder: Group[] = ["settings", "apps", "optionalApps", "startup", "devices", "drivers", "other"];

const undoText = (undo: string) => {
  const x = t();
  return /journal/i.test(undo) ? x.canUndo : /reinstall/i.test(undo) ? x.canReinstall : /regenerat/i.test(undo) ? x.comesBack : "";
};

function advice(r: Record<string, unknown>): Visual[] {
  const x = t();
  const out: Visual[] = [];
  for (const a of arr(r.advice)) {
    const title = str(a.title);
    const memory = /Memory is (\d+)% used \(([\d.]+G) of ([\d.]+G)\)/i.exec(title);
    if (memory) {
      const pct = Number(memory[1]);
      out.push({ type: "meters", title: x.memoryNow, items: [{ label: x.memoryInUse, percent: pct, caption: x.ofTotal(formatGb(toGb(memory[2])), formatGb(toGb(memory[3]))), tone: usedTone(pct) }] });
      continue;
    }
    const driver = /^(.+?) driver is (\d+) months old/i.exec(title);
    if (driver) {
      out.push({ type: "verdict", tone: "warning", title: x.staleGpuDriver(driver[2] ?? ""), detail: x.staleGpuDriverDetail((driver[1] ?? "").replace(/\(TM\)|\(R\)/g, "").trim()) });
      continue;
    }
    const services = /^(\d+) services failed/i.exec(title);
    if (services) out.push({ type: "verdict", tone: "warning", title: x.servicesFailed(services[1] ?? ""), detail: x.servicesFailedDetail });
  }
  return out;
}

function coverage(r: Record<string, unknown>): Visual[] {
  const c = record(r.coverage);
  const listed = toGb(c.listed_here);
  const rest = toGb(c.not_listed);
  if (listed + rest < 1) return [];
  const x = t();
  return [
    {
      type: "breakdown",
      title: x.coverage(str(c.volume).replace(/\\$/, "") || "C:"),
      caption: x.coverageCaption(formatGb(toGb(c.used) || listed + rest)),
      unit: "GB",
      segments: [
        { label: x.listed, value: Math.round(listed * 10) / 10, tone: "success" },
        { label: x.notListed, value: Math.round(rest * 10) / 10, tone: "neutral" },
      ],
    },
  ];
}

export function plan(r: Record<string, unknown>): Visual[] {
  const actions = arr(r.actions);
  const goal = str(r.goal) || "space";
  const choice = planChoice(r, actions, goal);
  if (goal === "space") return [...coverage(r), ...(choice ? [choice] : [])];
  const out: Visual[] = [...advice(r)];
  if (choice) out.push(choice);
  else if (goal === "security") out.push({ type: "verdict", tone: "success", title: t().nothingToFix, detail: t().nothingToFixDetail });
  return out;
}

export function applied(r: Record<string, unknown>): Visual[] {
  if (str(r.status) !== "applied") return [];
  const a = appliedText();
  const count = (status: string) => arr(r.outcomes).filter(o => str(o.status) === status).length;
  const done = count("done") + count("partial");
  const failed = count("failed");
  const scripted = count("scripted");
  const refused = count("refused");
  const gb = toGb(r.freed);
  const title = gb >= 0.01 ? a.freed(formatGb(gb)) : done ? a.done(done) : a.nothing;
  const detail = capital([gb >= 0.01 && done ? a.done(done) : "", failed ? a.failed(failed) : "", refused ? a.refused(refused) : "", scripted ? a.scripted(scripted) : ""].filter(Boolean).join(" · ")) ?? "";
  return [{ type: "verdict", tone: failed || refused ? "warning" : done ? "success" : "neutral", title, detail }];
}

/** Consentimentos que o agenticdisk proíbe a IA de escolher sozinha: nunca vêm marcados. */
const personal = new Set(["user_data", "evidence", "project", "software", "rollback"]);

const capital = (text: string) => (text ? capitalize(text) : undefined);

function planChoice(r: Record<string, unknown>, actions: Record<string, unknown>[], goal: string): ChoiceVisual | null {
  const id = str(r.plan);
  if (!id || !actions.length) return null;
  const groups = goal === "space" ? spaceGroups(r, actions) : listGroups(goal, actions);
  return groups.length ? { type: "choice", source: "agenticdisk", planId: id, goal, layout: goal === "space" ? "tiles" : "list", groups } : null;
}

function choiceItem(a: Record<string, unknown>, label: string, extra: string[]): ChoiceItem {
  const x = t();
  const script = /script/i.test(str(a.runs));
  const admin = Boolean(a.admin);
  const consent = str(a.consent);
  const level = str(a.safety);
  const reclaim = a.reclaim !== undefined ? toGb(a.reclaim) : 0;
  const whole = a.reclaim === undefined && a.size !== undefined ? toGb(a.size) : 0;
  const meta = capital([...extra, admin ? x.needsAdmin : script ? choiceText().youRun : ""].filter(Boolean).join(" · "));
  return {
    id: str(a.id),
    label,
    ...(meta ? { meta } : {}),
    ...(reclaim || whole ? { gb: Math.round((reclaim || whole) * 1000) / 1000 } : {}),
    ...(whole ? { upTo: true } : {}),
    ...(script ? { script: true } : {}),
    ...(admin ? { admin: true } : {}),
    checked: level === "safe" && !personal.has(consent),
  };
}

const bySize = (a: { gb?: number }, b: { gb?: number }) => (b.gb ?? 0) - (a.gb ?? 0);

function spaceGroups(r: Record<string, unknown>, actions: Record<string, unknown>[]): ChoiceGroup[] {
  const x = t();
  const c = choiceText();
  const tiers: Record<"safe" | "caution" | "yours", ChoiceItem[]> = { safe: [], caution: [], yours: [] };
  for (const a of actions) {
    const folders = arr(a.items).length;
    const item = choiceItem(a, friendlyName(str(a.title)), [undoText(str(a.undo)), folders > 1 ? x.folders(folders) : ""]);
    const tier = personal.has(str(a.consent)) || str(a.safety) === "manual" ? "yours" : str(a.safety) === "safe" ? "safe" : "caution";
    tiers[tier].push(item);
  }
  const info = arr(r.advice)
    .filter(a => a.size !== undefined)
    .map(a => ({ label: friendlyName(str(a.title)), meta: capital(c.notHere), gb: toGb(a.size) }));
  const groups: ChoiceGroup[] = [
    { title: c.spaceSafe, hint: c.spaceSafeHint, tone: "success", items: tiers.safe.sort(bySize) },
    { title: c.spaceCaution, hint: c.spaceCautionHint, tone: "warning", items: tiers.caution.sort(bySize) },
    { title: c.yours, hint: c.yoursHint, tone: "accent", personal: true, items: tiers.yours.sort(bySize), ...(info.length ? { info: info.sort(bySize) } : {}) },
  ];
  return groups.filter(g => g.items.length || g.info?.length);
}

/** "'Microsoft.BingNews','Microsoft.GetHelp'" vira "Notícias (Bing), Ajuda": os nomes que o pacote de apps remove. */
function bundleApps(script: string): string {
  const apps = [...script.matchAll(/'([A-Za-z0-9.]+)'/g)]
    .map(([, pkg = ""]) => pkg.replace(/^(Microsoft\.Windows\.|MicrosoftWindows\.|Microsoft\.)/, "").replace(/^Windows(?=[A-Z])/, ""))
    .map(name => appName(name.replace(/([a-z])([A-Z])/g, "$1 $2")));
  return [...new Set(apps)].join(", ");
}

const effects: Partial<Record<keyof ReturnType<typeof settingText>, keyof ReturnType<typeof t>>> = {
  telemetry: "effectTelemetry",
  activityHistory: "effectActivity",
  bing: "effectBing",
  advertisingId: "effectAdId",
  location: "effectLocation",
  inking: "effectInking",
  feedback: "effectFeedback",
  promotedApps: "effectNothing",
  promotionalRecommendations: "effectNothing",
  suggestedApps: "effectNothing",
  tipsNotifications: "effectNothing",
  lockScreen: "effectNothing",
  settingsApp: "effectNothing",
};

function effect(title: string): string {
  const key = settingNames.find(([re]) => re.test(title))?.[1];
  const text = key && effects[key];
  const value = text ? t()[text] : "";
  return typeof value === "string" ? value.charAt(0).toLowerCase() + value.slice(1) : "";
}

function listGroups(goal: string, actions: Record<string, unknown>[]): ChoiceGroup[] {
  const x = t();
  const byGroup = new Map<Group, { a: Record<string, unknown>; text: string; what: string; parts: string[] }[]>();
  for (const a of actions) {
    const { label, group } = describe(str(a.title));
    const text = group === "startup" ? commonText().stopsAtStartup(label) : group === "apps" || group === "optionalApps" ? commonText().remove(label) : label;
    const what = group === "apps" ? bundleApps(str(a.script)) : "";
    const lost = group === "settings" && goal === "privacy" ? effect(str(a.title)) : "";
    byGroup.set(group, [...(byGroup.get(group) ?? []), { a, text, what, parts: [lost, undoText(str(a.undo))].filter(Boolean) }]);
  }
  return groupOrder.flatMap(group => {
    const rows = byGroup.get(group) ?? [];
    const [first] = rows;
    if (!first) return [];
    const shared = first.parts.filter(part => rows.every(r => r.parts.includes(part)));
    const undoable = rows.filter(r => r.parts.includes(x.canUndo)).length;
    const mostly = !shared.includes(x.canUndo) && rows.length >= 3 && undoable * 3 >= rows.length * 2;
    if (mostly) shared.push(x.canUndo);
    const items = rows.map(({ a, text, what, parts }) => {
      const s = str(a.safety) === "safe" ? undefined : safety(str(a.safety));
      const own = [...(what ? [what] : []), ...(mostly && !parts.includes(x.canUndo) ? [x.noUndo] : []), ...parts.filter(part => !shared.includes(part))];
      return { ...choiceItem(a, text, own), ...(s ? { badge: s.badge, badgeTone: s.tone } : {}) };
    });
    const own = goal === "debloat" && group === "apps" ? x.nobodyAskedHint : goal === "debloat" && group === "optionalApps" ? x.maybeYouUseHint : "";
    const hint = capital([own, ...shared].filter(Boolean).join(" · "));
    return [{ title: groupTitle(goal, group), ...(hint ? { hint } : {}), tone: "neutral" as const, items }];
  });
}
