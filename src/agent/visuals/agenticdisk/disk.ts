import type { Visual } from "@/data/types";
import { texts } from "@/i18n";
import { formatGb } from "@/lib/format";
import { arr, record, str } from "@/lib/json";
import { capitalize } from "@/lib/text";
import { consentNote } from "../names";
import { baseName, commonText, describe, friendlyName, safety, toGb } from "./common";

const t = texts({
  en: {
    otherFolders: "Other folders",
    whatFills: (name: string) => `What's taking up ${name}`,
    theDisk: "the disk",
    whereToFree: "Where you can free up space",
    frees: (size: string) => `Frees ${size}`,
    whatWillChange: "What will change",
    keepsRecent: "keeps recent files",
    partInUse: "some of it is in use",
    nothingToFree: "Nothing to free",
    cleanupFrees: "How much the cleanup frees",
    nothingDeletedYet: (size: string) => `${size} in total, nothing deleted yet`,
    freesLower: (size: string) => `frees ${size}`,
    youRunScript: "you run the script as administrator",
    refused: "can't be done, left out",
    changes: (n: number) => (n === 1 ? "1 change" : `${n} changes`),
    doAndFree: (count: string, size: string) => `Make ${count} and free up ${size}?`,
    doOnComputer: (count: string) => `Make ${count} on your computer?`,
    onlyList: "Only what's on the list is changed. Your documents and personal files are never deleted.",
    scriptNote: "Items that need administrator don't run now: they become a script for you to review and run.",
    showingItems: (shown: number, total: number) => `Showing ${shown} of ${total} items.`,
  },
  "pt-BR": {
    otherFolders: "Outras pastas",
    whatFills: (name: string) => `O que ocupa ${name}`,
    theDisk: "o disco",
    whereToFree: "Onde dá para liberar",
    frees: (size: string) => `Libera ${size}`,
    whatWillChange: "O que vai mudar",
    keepsRecent: "guarda os arquivos recentes",
    partInUse: "parte está em uso",
    nothingToFree: "Nada a liberar",
    cleanupFrees: "Quanto a limpeza libera",
    nothingDeletedYet: (size: string) => `${size} no total, nada foi apagado ainda`,
    freesLower: (size: string) => `libera ${size}`,
    youRunScript: "você roda o script como administrador",
    refused: "não dá para fazer, fica de fora",
    changes: (n: number) => (n === 1 ? "1 mudança" : `${n} mudanças`),
    doAndFree: (count: string, size: string) => `Fazer ${count} e liberar ${size}?`,
    doOnComputer: (count: string) => `Fazer ${count} no seu computador?`,
    onlyList: "Só o que está na lista é alterado. Seus documentos e arquivos pessoais nunca são apagados.",
    scriptNote: "Os itens que precisam de administrador não rodam agora: viram um script para você revisar e rodar.",
    showingItems: (shown: number, total: number) => `Mostrando ${shown} de ${total} itens.`,
  },
  es: {
    otherFolders: "Otras carpetas",
    whatFills: (name: string) => `Lo que ocupa ${name}`,
    theDisk: "el disco",
    whereToFree: "Dónde puedes liberar espacio",
    frees: (size: string) => `Libera ${size}`,
    whatWillChange: "Lo que va a cambiar",
    keepsRecent: "conserva los archivos recientes",
    partInUse: "una parte está en uso",
    nothingToFree: "Nada que liberar",
    cleanupFrees: "Cuánto libera la limpieza",
    nothingDeletedYet: (size: string) => `${size} en total, todavía no se borró nada`,
    freesLower: (size: string) => `libera ${size}`,
    youRunScript: "tú ejecutas el script como administrador",
    refused: "no se puede hacer, queda fuera",
    changes: (n: number) => (n === 1 ? "1 cambio" : `${n} cambios`),
    doAndFree: (count: string, size: string) => `¿Hacer ${count} y liberar ${size}?`,
    doOnComputer: (count: string) => `¿Hacer ${count} en tu computadora?`,
    onlyList: "Solo se cambia lo que está en la lista. Tus documentos y archivos personales nunca se borran.",
    scriptNote: "Los elementos que necesitan administrador no se ejecutan ahora: se convierten en un script para que lo revises y ejecutes.",
    showingItems: (shown: number, total: number) => `Mostrando ${shown} de ${total} elementos.`,
  },
  fr: {
    otherFolders: "Autres dossiers",
    whatFills: (name: string) => `Ce qui occupe ${name}`,
    theDisk: "le disque",
    whereToFree: "Où vous pouvez libérer de l'espace",
    frees: (size: string) => `Libère ${size}`,
    whatWillChange: "Ce qui va changer",
    keepsRecent: "garde les fichiers récents",
    partInUse: "une partie est en cours d'utilisation",
    nothingToFree: "Rien à libérer",
    cleanupFrees: "Ce que le nettoyage libère",
    nothingDeletedYet: (size: string) => `${size} au total, rien n'a encore été supprimé`,
    freesLower: (size: string) => `libère ${size}`,
    youRunScript: "vous lancez le script en tant qu'administrateur",
    refused: "impossible, laissé de côté",
    changes: (n: number) => (n === 1 ? "1 changement" : `${n} changements`),
    doAndFree: (count: string, size: string) => `Faire ${count} et libérer ${size} ?`,
    doOnComputer: (count: string) => `Faire ${count} sur votre ordinateur ?`,
    onlyList: "Seul ce qui est dans la liste est modifié. Vos documents et fichiers personnels ne sont jamais supprimés.",
    scriptNote: "Les éléments qui demandent les droits d'administrateur ne s'exécutent pas maintenant : ils deviennent un script que vous pourrez relire et lancer.",
    showingItems: (shown: number, total: number) => `${shown} éléments affichés sur ${total}.`,
  },
  "zh-CN": {
    otherFolders: "其他文件夹",
    whatFills: (name: string) => `${name} 被什么占用了`,
    theDisk: "磁盘",
    whereToFree: "可以释放空间的地方",
    frees: (size: string) => `释放 ${size}`,
    whatWillChange: "将会改变的内容",
    keepsRecent: "保留最近的文件",
    partInUse: "部分正在使用中",
    nothingToFree: "没有可释放的空间",
    cleanupFrees: "清理能释放多少空间",
    nothingDeletedYet: (size: string) => `共 ${size}，还没有删除任何内容`,
    freesLower: (size: string) => `释放 ${size}`,
    youRunScript: "由你以管理员身份运行脚本",
    refused: "无法执行，已跳过",
    changes: (n: number) => `${n} 项更改`,
    doAndFree: (count: string, size: string) => `进行 ${count} 并释放 ${size}？`,
    doOnComputer: (count: string) => `在你的电脑上进行 ${count}？`,
    onlyList: "只会更改列表中的内容。你的文档和个人文件永远不会被删除。",
    scriptNote: "需要管理员权限的项目现在不会运行：它们会变成一个脚本，供你检查后运行。",
    showingItems: (shown: number, total: number) => `显示 ${total} 项中的 ${shown} 项。`,
  },
  ja: {
    otherFolders: "その他のフォルダー",
    whatFills: (name: string) => `${name} を占めているもの`,
    theDisk: "ディスク",
    whereToFree: "空き容量を増やせる場所",
    frees: (size: string) => `${size} を解放`,
    whatWillChange: "変更される内容",
    keepsRecent: "最近のファイルは残します",
    partInUse: "一部は使用中です",
    nothingToFree: "解放できるものはありません",
    cleanupFrees: "クリーンアップで解放される容量",
    nothingDeletedYet: (size: string) => `合計 ${size}、まだ何も削除していません`,
    freesLower: (size: string) => `${size} を解放`,
    youRunScript: "スクリプトはあなたが管理者として実行します",
    refused: "実行できないため除外します",
    changes: (n: number) => `${n} 件の変更`,
    doAndFree: (count: string, size: string) => `${count}を行い、${size} を解放しますか？`,
    doOnComputer: (count: string) => `このコンピューターで${count}を行いますか？`,
    onlyList: "変更されるのはリストにあるものだけです。ドキュメントや個人のファイルが削除されることはありません。",
    scriptNote: "管理者権限が必要な項目は今は実行されません。スクリプトになるので、内容を確認してから実行してください。",
    showingItems: (shown: number, total: number) => `${total} 件中 ${shown} 件を表示しています。`,
  },
});

export function disk(r: Record<string, unknown>): Visual[] {
  const x = t();
  const section = record(record(r.sections).disk);
  const tree = record(section.tree);
  const out: Visual[] = [];
  const subs = arr(tree.sub)
    .map(s => ({ label: baseName(str(s.path)), value: toGb(s.size) }))
    .filter(s => s.value >= 0.05)
    .sort((a, b) => b.value - a.value);
  if (subs.length) {
    const top = subs.slice(0, 6);
    const rest = subs.slice(6).reduce((sum, s) => sum + s.value, 0);
    const segments: Extract<Visual, { type: "breakdown" }>["segments"] = top.map(s => ({ label: s.label, value: Math.round(s.value * 10) / 10, tone: "accent" }));
    if (rest >= 0.1) segments.push({ label: x.otherFolders, value: Math.round(rest * 10) / 10, tone: "neutral" });
    out.push({ type: "breakdown", title: x.whatFills(baseName(str(section.root || tree.path)) || x.theDisk), caption: commonText().inTotal(formatGb(toGb(section.size ?? tree.size))), unit: "GB", segments });
  }
  const findings = arr(r.findings)
    .map(f => {
      const gb = toGb(f.reclaim ?? f.size);
      const s = safety(str(record(f.fix).safety));
      return { gb, row: { label: friendlyName(str(f.title)), meta: formatGb(gb), badge: s?.badge, tone: s?.tone } };
    })
    .filter(f => f.gb >= 0.1)
    .sort((a, b) => b.gb - a.gb)
    .slice(0, 6);
  if (findings.length) out.push({ type: "list", title: x.whereToFree, items: findings.map(f => f.row) });
  return out;
}

const previewGb = (p: Record<string, unknown>) => {
  const detail = record(p.detail);
  return toGb(detail.freed ?? detail.size ?? p.reclaim ?? p.size);
};

export function preview(r: Record<string, unknown>): Visual[] {
  const x = t();
  const items = arr(r.preview);
  if (!items.length) return [];
  const rows = items.map(p => {
    const gb = previewGb(p);
    const s = safety(str(p.safety));
    return { gb, row: { label: describe(str(p.title)).label, meta: gb ? x.frees(formatGb(gb)) : undefined, badge: s?.badge, tone: s?.tone } };
  });
  const total = rows.reduce((sum, row) => sum + row.gb, 0);
  return [{ type: "list", title: x.whatWillChange, caption: total ? commonText().inTotal(formatGb(total)) : undefined, items: rows.map(row => row.row) }];
}

export function cleanPreview(r: Record<string, unknown>): Visual[] {
  const x = t();
  const report = record(r.result);
  const rows = arr(report.items)
    .map(i => {
      const gb = toGb(i.freed);
      const notes = [i.kept ? x.keepsRecent : "", i.skipped ? x.partInUse : ""].filter(Boolean).join(" · ");
      return { gb, row: { label: baseName(str(i.path)) || str(i.rule), meta: [gb ? x.frees(formatGb(gb)) : x.nothingToFree, notes].filter(Boolean).join(" · ") } };
    })
    .sort((a, b) => b.gb - a.gb)
    .slice(0, 8);
  if (!rows.length) return [];
  const total = toGb(report.freed) || rows.reduce((sum, row) => sum + row.gb, 0);
  return [{ type: "list", title: x.cleanupFrees, caption: total ? x.nothingDeletedYet(formatGb(total)) : undefined, items: rows.map(row => row.row) }];
}

export function previewApproval(r: Record<string, unknown>): { title: string; detail: string; items: { label: string; meta?: string }[] } | null {
  const x = t();
  const lines = arr(r.preview);
  if (!lines.length) return null;
  let total = 0;
  let script = false;
  const items = lines.slice(0, 20).map(p => {
    const gb = previewGb(p);
    total += gb;
    const byUser = /script/i.test(str(p.runs));
    script ||= byUser;
    const parts = [
      gb ? x.freesLower(formatGb(gb)) : "",
      safety(str(p.safety))?.badge.toLowerCase() ?? "",
      consentNote(str(p.consent)),
      byUser ? x.youRunScript : "",
      record(p.detail).refused ? x.refused : "",
    ].filter(Boolean);
    const meta = parts.join(" · ");
    const { label, group } = describe(str(p.title));
    const action = group === "startup" ? commonText().stopsAtStartup(label) : group === "apps" ? commonText().remove(label) : label;
    return { label: action, meta: meta ? capitalize(meta) : undefined };
  });
  const count = x.changes(lines.length);
  const title = total >= 0.01 ? x.doAndFree(count, formatGb(total)) : x.doOnComputer(count);
  const detail = [x.onlyList, script ? x.scriptNote : "", lines.length > items.length ? x.showingItems(items.length, lines.length) : ""].filter(Boolean).join(" ");
  return { title, detail, items };
}
