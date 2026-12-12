import { useEffect, useMemo, useState } from "react";
import { Check, ShieldCheck, Undo } from "@keyline-icons/react";
import { adminScriptRead, adminScriptRun } from "@/agent/bridge";
import { appliedFrom, applyChoice, choiceKind, undoMove, type Applied } from "@/agent/choice";
import { friendlyError } from "@/agent/errors";
import type { AdminScript } from "@/bindings/AdminScript";
import { useDisclosure } from "@/hooks/useDisclosure";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import type { ChoiceGroup, ChoiceItem, ChoiceVisual } from "@/data/types";
import { texts } from "@/i18n";
import { formatGb } from "@/lib/format";
import { pressKeySound } from "@/components/keySound";
import { useStoreSelector } from "@/state/context";
import { CopyButton } from "../CopyButton";
import conv from "../layout/convCard.module.css";
import { badgeTone } from "../statusTone";
import { useRunIdle } from "./useRunIdle";
import styles from "./Choice.module.css";

const t = texts({
  en: {
    organize: (n: number) => (n === 1 ? "Move 1 file into its folder" : `Move ${n} files into their folders`),
    copyTo: (size: string, dest: string) => `Copy ${size} to ${dest}`,
    noRoom: (dest: string, free: string) => `Doesn't fit in ${dest} (${free} free)`,
    noDestination: "Say in the chat where to copy (for example, E:\\)",
    missingDestination: (dest: string) => `${dest} isn't connected. Plug it in and ask me to check again.`,
    fits: (dest: string, free: string) => `${free} free in ${dest}`,
    undo: "Undo",
    windowsDisk: (dest: string) => `${dest} is the Windows disk: formatting erases the copy too. Pick an external drive`,
    undone: "Undone",
    free: (size: string) => `Free up ${size}`,
    recycle: (size: string) => `Send ${size} to the Recycle Bin`,
    recycleCount: (n: number) => (n === 1 ? "Send 1 file to the Recycle Bin" : `Send ${n} files to the Recycle Bin`),
    apply: (n: number) => (n === 1 ? "Apply 1 change" : `Apply ${n} changes`),
    pickSomething: "Pick what can go",
    picked: (n: number, total: number) => `${n} of ${total} checked`,
    found: (size: string) => `${size} found`,
    selectAll: "Check all",
    clearAll: "Uncheck all",
    upTo: (size: string) => `up to ${size}`,
    script: (n: number, amount: string, admin: boolean) =>
      `${n === 1 ? "1 item" : `${n} items`}${amount ? ` (${amount})` : ""} ${n === 1 ? "becomes" : "become"} a script for you to run${admin ? " as administrator" : ""}.`,
    applied: "Done",
    runScript: (admin: boolean) => `Run this in PowerShell${admin ? " opened as administrator" : ""} to finish:`,
    notChosen: "not checked",
    lastStep: "One step left, and it needs administrator rights",
    runAdmin: "Run as administrator",
    viewScript: "See the script",
    uacNote: "Windows will ask whether PowerShell can make changes. That's Windows' own prompt; saying no changes nothing. Then the script asks before each step.",
    opened: "PowerShell opened as administrator. Answer the questions in its window.",
    refused: "You said no to Windows' prompt. Nothing was changed.",
  },
  "pt-BR": {
    organize: (n: number) => (n === 1 ? "Guardar 1 arquivo na pasta" : `Guardar ${n} arquivos nas pastas`),
    copyTo: (size: string, dest: string) => `Copiar ${size} para ${dest}`,
    noRoom: (dest: string, free: string) => `Não cabe em ${dest} (${free} livres)`,
    noDestination: "Diga na conversa para onde copiar (por exemplo, E:\\)",
    missingDestination: (dest: string) => `${dest} não está ligado. Conecte e peça para eu conferir de novo.`,
    fits: (dest: string, free: string) => `${free} livres em ${dest}`,
    undo: "Desfazer",
    windowsDisk: (dest: string) => `${dest} é o disco do Windows: formatar apaga a cópia junto. Escolha um HD externo`,
    undone: "Desfeito",
    free: (size: string) => `Liberar ${size}`,
    recycle: (size: string) => `Mandar ${size} para a Lixeira`,
    recycleCount: (n: number) => (n === 1 ? "Mandar 1 arquivo para a Lixeira" : `Mandar ${n} arquivos para a Lixeira`),
    apply: (n: number) => (n === 1 ? "Aplicar 1 mudança" : `Aplicar ${n} mudanças`),
    pickSomething: "Marque o que pode sair",
    picked: (n: number, total: number) => `${n} de ${total} marcados`,
    found: (size: string) => `${size} encontrados`,
    selectAll: "Marcar todos",
    clearAll: "Desmarcar todos",
    upTo: (size: string) => `até ${size}`,
    script: (n: number, amount: string, admin: boolean) =>
      `${n === 1 ? "1 item" : `${n} itens`}${amount ? ` (${amount})` : ""} ${n === 1 ? "vira" : "viram"} um script para você rodar${admin ? " como administrador" : ""}.`,
    applied: "Feito",
    runScript: (admin: boolean) => `Para terminar, rode isto no PowerShell${admin ? " aberto como administrador" : ""}:`,
    notChosen: "não marcado",
    lastStep: "Falta 1 passo, que precisa de administrador",
    runAdmin: "Executar como administrador",
    viewScript: "Ver o script",
    uacNote: "O Windows vai perguntar se o PowerShell pode fazer alterações. É o aviso do próprio Windows; recusar não muda nada. Depois, o script pergunta antes de cada passo.",
    opened: "O PowerShell abriu como administrador. Responda às perguntas na janela dele.",
    refused: "Você recusou o pedido do Windows. Nada foi mudado.",
  },
  es: {
    organize: (n: number) => (n === 1 ? "Guardar 1 archivo en su carpeta" : `Guardar ${n} archivos en sus carpetas`),
    copyTo: (size: string, dest: string) => `Copiar ${size} a ${dest}`,
    noRoom: (dest: string, free: string) => `No cabe en ${dest} (${free} libres)`,
    noDestination: "Di en la conversación adónde copiar (por ejemplo, E:\\)",
    missingDestination: (dest: string) => `${dest} no está conectado. Conéctalo y pídeme que lo revise de nuevo.`,
    fits: (dest: string, free: string) => `${free} libres en ${dest}`,
    undo: "Deshacer",
    windowsDisk: (dest: string) => `${dest} es el disco de Windows: formatear borra la copia también. Elige un disco externo`,
    undone: "Deshecho",
    free: (size: string) => `Liberar ${size}`,
    recycle: (size: string) => `Enviar ${size} a la Papelera`,
    recycleCount: (n: number) => (n === 1 ? "Enviar 1 archivo a la Papelera" : `Enviar ${n} archivos a la Papelera`),
    apply: (n: number) => (n === 1 ? "Aplicar 1 cambio" : `Aplicar ${n} cambios`),
    pickSomething: "Marca lo que puede irse",
    picked: (n: number, total: number) => `${n} de ${total} marcados`,
    found: (size: string) => `${size} encontrados`,
    selectAll: "Marcar todos",
    clearAll: "Desmarcar todos",
    upTo: (size: string) => `hasta ${size}`,
    script: (n: number, amount: string, admin: boolean) =>
      `${n === 1 ? "1 elemento" : `${n} elementos`}${amount ? ` (${amount})` : ""} ${n === 1 ? "se convierte" : "se convierten"} en un script para que lo ejecutes${admin ? " como administrador" : ""}.`,
    applied: "Hecho",
    runScript: (admin: boolean) => `Para terminar, ejecuta esto en PowerShell${admin ? " abierto como administrador" : ""}:`,
    notChosen: "no marcado",
    lastStep: "Falta 1 paso, que necesita administrador",
    runAdmin: "Ejecutar como administrador",
    viewScript: "Ver el script",
    uacNote: "Windows va a preguntar si PowerShell puede hacer cambios. Es el aviso del propio Windows; si lo rechazas, no cambia nada. Después, el script pregunta antes de cada paso.",
    opened: "PowerShell se abrió como administrador. Responde las preguntas en su ventana.",
    refused: "Rechazaste el aviso de Windows. No se cambió nada.",
  },
  fr: {
    organize: (n: number) => (n === 1 ? "Ranger 1 fichier dans son dossier" : `Ranger ${n} fichiers dans leurs dossiers`),
    copyTo: (size: string, dest: string) => `Copier ${size} vers ${dest}`,
    noRoom: (dest: string, free: string) => `Ne tient pas dans ${dest} (${free} libres)`,
    noDestination: "Dites dans la conversation où copier (par exemple, E:\\)",
    missingDestination: (dest: string) => `${dest} n'est pas branché. Branchez-le et demandez-moi de revérifier.`,
    fits: (dest: string, free: string) => `${free} libres dans ${dest}`,
    undo: "Annuler",
    windowsDisk: (dest: string) => `${dest} est le disque de Windows : le formater effacerait aussi la copie. Choisissez un disque externe`,
    undone: "Annulé",
    free: (size: string) => `Libérer ${size}`,
    recycle: (size: string) => `Envoyer ${size} à la Corbeille`,
    recycleCount: (n: number) => (n === 1 ? "Envoyer 1 fichier à la Corbeille" : `Envoyer ${n} fichiers à la Corbeille`),
    apply: (n: number) => (n === 1 ? "Appliquer 1 changement" : `Appliquer ${n} changements`),
    pickSomething: "Cochez ce qui peut partir",
    picked: (n: number, total: number) => `${n} sur ${total} cochés`,
    found: (size: string) => `${size} trouvés`,
    selectAll: "Tout cocher",
    clearAll: "Tout décocher",
    upTo: (size: string) => `jusqu'à ${size}`,
    script: (n: number, amount: string, admin: boolean) =>
      `${n === 1 ? "1 élément" : `${n} éléments`}${amount ? ` (${amount})` : ""} ${n === 1 ? "devient" : "deviennent"} un script à lancer vous-même${admin ? " en tant qu'administrateur" : ""}.`,
    applied: "Fait",
    runScript: (admin: boolean) => `Pour terminer, lancez ceci dans PowerShell${admin ? " ouvert en tant qu'administrateur" : ""} :`,
    notChosen: "non coché",
    lastStep: "Il reste une étape, qui demande les droits d'administrateur",
    runAdmin: "Exécuter en tant qu'administrateur",
    viewScript: "Voir le script",
    uacNote: "Windows va demander si PowerShell peut faire des modifications. C'est l'avertissement de Windows lui-même ; refuser ne change rien. Ensuite, le script demande avant chaque étape.",
    opened: "PowerShell s'est ouvert en tant qu'administrateur. Répondez aux questions dans sa fenêtre.",
    refused: "Vous avez refusé la demande de Windows. Rien n'a été modifié.",
  },
  "zh-CN": {
    organize: (n: number) => `把 ${n} 个文件放进对应文件夹`,
    copyTo: (size: string, dest: string) => `复制 ${size} 到 ${dest}`,
    noRoom: (dest: string, free: string) => `${dest} 空间不够（剩余 ${free}）`,
    noDestination: "请在对话里说明复制到哪里（例如 E:\\）",
    missingDestination: (dest: string) => `${dest} 没有连接。插上后让我再检查一次。`,
    fits: (dest: string, free: string) => `${dest} 剩余 ${free}`,
    undo: "撤销",
    windowsDisk: (dest: string) => `${dest} 是 Windows 所在的磁盘：格式化会连副本一起清除。请选择外接硬盘`,
    undone: "已撤销",
    free: (size: string) => `释放 ${size}`,
    recycle: (size: string) => `把 ${size} 移到回收站`,
    recycleCount: (n: number) => `把 ${n} 个文件移到回收站`,
    apply: (n: number) => `应用 ${n} 项更改`,
    pickSomething: "勾选可以删除的内容",
    picked: (n: number, total: number) => `已勾选 ${n}/${total}`,
    found: (size: string) => `找到 ${size}`,
    selectAll: "全选",
    clearAll: "全不选",
    upTo: (size: string) => `最多 ${size}`,
    script: (n: number, amount: string, admin: boolean) => `${n} 项${amount ? `（${amount}）` : ""}会变成一个脚本，由你${admin ? "以管理员身份" : ""}运行。`,
    applied: "完成",
    runScript: (admin: boolean) => `最后一步，在${admin ? "以管理员身份打开的 " : " "}PowerShell 中运行：`,
    notChosen: "未勾选",
    lastStep: "还差最后一步，需要管理员权限",
    runAdmin: "以管理员身份运行",
    viewScript: "查看脚本",
    uacNote: "Windows 会询问是否允许 PowerShell 进行更改。这是 Windows 自己的提示，拒绝的话什么都不会改。之后，脚本在每一步之前都会先问你。",
    opened: "PowerShell 已以管理员身份打开。请在它的窗口里回答问题。",
    refused: "你拒绝了 Windows 的请求。什么都没改。",
  },
  ja: {
    organize: (n: number) => `${n}個のファイルをフォルダーに整理`,
    copyTo: (size: string, dest: string) => `${size}を${dest}にコピー`,
    noRoom: (dest: string, free: string) => `${dest}に入りません（空き${free}）`,
    noDestination: "コピー先を会話で教えてください（例：E:\\）",
    missingDestination: (dest: string) => `${dest}が接続されていません。接続してから、もう一度確認するよう頼んでください。`,
    fits: (dest: string, free: string) => `${dest}の空き：${free}`,
    undo: "元に戻す",
    windowsDisk: (dest: string) => `${dest}はWindowsのディスクです。フォーマットするとコピーも消えます。外付けドライブを選んでください`,
    undone: "元に戻しました",
    free: (size: string) => `${size}を解放`,
    recycle: (size: string) => `${size}をごみ箱へ`,
    recycleCount: (n: number) => `${n}個のファイルをごみ箱へ`,
    apply: (n: number) => `${n}件の変更を適用`,
    pickSomething: "削除してよいものを選んでください",
    picked: (n: number, total: number) => `${total}件中${n}件を選択`,
    found: (size: string) => `${size}見つかりました`,
    selectAll: "すべて選択",
    clearAll: "選択を解除",
    upTo: (size: string) => `最大${size}`,
    script: (n: number, amount: string, admin: boolean) => `${n}件${amount ? `（${amount}）` : ""}は、あなたが${admin ? "管理者として" : ""}実行するスクリプトになります。`,
    applied: "完了",
    runScript: (admin: boolean) => `最後に、${admin ? "管理者として開いた" : ""}PowerShellで次を実行してください：`,
    notChosen: "未選択",
    lastStep: "残り1ステップです。管理者の権限が必要です",
    runAdmin: "管理者として実行",
    viewScript: "スクリプトを見る",
    uacNote: "PowerShellに変更を許可するかWindowsが確認します。Windows自身の確認で、拒否すれば何も変わりません。そのあと、スクリプトが各ステップの前に確認します。",
    opened: "PowerShellが管理者として開きました。そのウィンドウで質問に答えてください。",
    refused: "Windowsの確認を拒否しました。何も変更していません。",
  },
});

const size = formatGb;

/** Sem os discos virtuais: deles só se sabe o máximo. */
const sum = (items: ChoiceItem[]) => items.filter(i => !i.upTo).reduce((total, i) => total + (i.gb ?? 0), 0);

const tileFlex = (gb = 0) => ({ flexGrow: Math.max(1, Math.round(gb * 10)), flexBasis: `${Math.round(Math.min(360, 152 + gb * 28))}px` });

const sameApplied = (a: Applied | null, b: Applied | null) =>
  a === b || (a !== null && b !== null && a.result === b.result && a.undone === b.undone && a.ids.length === b.ids.length && a.ids.every((id, i) => id === b.ids[i]));

const itemSize = (item: ChoiceItem) => (item.gb === undefined ? "" : item.upTo ? t().upTo(size(item.gb)) : size(item.gb));

export function ChoiceView({ visual, runId }: { visual: ChoiceVisual; runId: string }) {
  const s = t();
  const all = useMemo(() => visual.groups.flatMap(g => g.items), [visual]);
  const [picked, setPicked] = useState(() => new Set(all.filter(i => i.checked).map(i => i.id)));
  // Um índice de aplicados por lista de mensagens (choice.ts): os blocos da conversa dividem o mesmo.
  const record = useStoreSelector(state => {
    const messages = state.runs.find(r => r.id === runId)?.messages;
    return messages ? appliedFrom(messages, visual) : null;
  }, sameApplied);
  const ready = useRunIdle(runId);
  const applied = Boolean(record);
  const chosen = record ? new Set(record.ids) : picked;
  const on = all.filter(i => chosen.has(i.id));
  const tiles = visual.layout === "tiles";

  const toggle = (ids: string[], value: boolean) =>
    setPicked(prev => {
      const next = new Set(prev);
      for (const id of ids) {
        if (value) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const marked = sum(on);
  const later = on.filter(i => i.script);
  const laterGb = sum(later);
  const listed = sum(all);
  // A Lixeira não libera o disco até ser esvaziada: o botão não promete espaço.
  const kind = choiceKind(visual);
  const recycle = kind === "recycle";
  const organizing = kind === "organize";
  const backup = kind === "backup";
  const dest = backup ? visual.destination : undefined;
  // A cópia precisa de folga: o que a pessoa marcou mais uns 5%, como o Rust confere no plano.
  const noRoom = Boolean(dest?.exists && dest.freeGb !== undefined && marked * 1.05 > dest.freeGb);
  const blocked = backup && (!dest?.exists || noRoom || Boolean(dest.windowsDisk));
  const fileCount = on.reduce((n, i) => n + (i.files?.length ?? 0), 0);
  const cta = !on.length
    ? s.pickSomething
    : backup
      ? !dest
        ? s.noDestination
        : !dest.exists
          ? s.missingDestination(dest.path)
          : dest.windowsDisk
            ? s.windowsDisk(dest.path)
            : noRoom
            ? s.noRoom(dest.path, size(dest.freeGb ?? 0))
            : s.copyTo(size(marked), dest.path)
      : organizing
        ? s.organize(fileCount)
        : recycle
          ? marked >= 0.01
            ? s.recycle(size(marked))
            : s.recycleCount(on.length)
          : tiles && marked >= 0.01
            ? s.free(size(marked))
            : s.apply(on.length);
  const script = record ? String(record.result.script ?? "") : "";
  const adminInScript = on.some(i => i.admin);

  const go = () => {
    pressKeySound();
    void applyChoice(runId, visual, on.map(i => ({ id: i.id, label: i.label })));
  };

  return (
    <section className={`${conv.card} ${styles.choice}`} data-done={applied || undefined} aria-label={cta}>
      <div className={styles.summary}>
        <div className={styles.total}>
          <span className={styles.totalValue}>{tiles ? size(marked) : s.picked(on.length, all.length)}</span>
          {tiles && <span className={styles.caption}>{dest?.exists && dest.freeGb !== undefined ? s.fits(dest.path, size(dest.freeGb)) : s.found(size(listed))}</span>}
        </div>
        {tiles && (
          <div className={styles.bar} aria-hidden="true">
            {visual.groups.map((g, i) => {
              const gb = sum(g.items.filter(item => chosen.has(item.id)));
              return <span key={i} className={styles.barPart} data-tone={g.tone} style={{ width: `${listed ? (gb / listed) * 100 : 0}%` }} />;
            })}
          </div>
        )}
      </div>

      {visual.groups.map((group, i) => (
        <Group key={i} group={group} tiles={tiles} chosen={chosen} applied={applied} toggle={toggle} />
      ))}

      {record ? (
        <div className={styles.foot}>
          <div className={styles.doneRow}>
            <Badge tone={record.undone ? "neutral" : "success"} size="sm" icon={record.undone ? <Undo size={12} strokeWidth={2} /> : <Check size={12} strokeWidth={2} />}>
              {record.undone ? s.undone : s.applied}
            </Badge>
            {organizing && !record.undone && (
              <Button size="sm" variant="ghost" disabled={!ready} onClick={() => void undoMove(runId, visual, record.result)}>
                <Undo size={14} strokeWidth={1.75} aria-hidden="true" />
                {s.undo}
              </Button>
            )}
          </div>
          {script && <AdminScriptRun path={script} admin={adminInScript} />}
        </div>
      ) : (
        <div className={styles.foot}>
          {later.length > 0 && <p className={styles.caption}>{s.script(later.length, laterGb >= 0.01 ? size(laterGb) : "", later.some(i => i.admin))}</p>}
          <div>
            {dest?.note && !dest.exists && <p className={styles.caption}>{dest.note}</p>}
            <Button variant="key" disabled={!on.length || !ready || blocked} onClick={go}>
              {cta}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function Group({ group, tiles, chosen, applied, toggle }: { group: ChoiceGroup; tiles: boolean; chosen: Set<string>; applied: boolean; toggle: (ids: string[], value: boolean) => void }) {
  const s = t();
  const ids = group.items.map(i => i.id);
  const allOn = ids.length > 0 && ids.every(id => chosen.has(id));
  return (
    <div className={styles.group}>
      <div className={styles.groupHead}>
        <div className={styles.groupText}>
          <h3 className={styles.groupTitle}>
            {tiles && <span className={styles.dot} data-tone={group.tone} aria-hidden="true" />}
            {group.title}
          </h3>
          {group.hint && <span className={styles.caption}>{group.hint}</span>}
        </div>
        {!applied && !group.personal && ids.length > 1 && (
          <button type="button" className={styles.link} onClick={() => toggle(ids, !allOn)}>
            {allOn ? s.clearAll : s.selectAll}
          </button>
        )}
      </div>
      {tiles ? (
        <div className={styles.tiles}>
          {group.items.map(item => (
            <button
              key={item.id}
              type="button"
              className={styles.tile}
              data-on={chosen.has(item.id) || undefined}
              data-tone={group.tone}
              aria-pressed={chosen.has(item.id)}
              disabled={applied}
              title={item.meta}
              style={tileFlex(item.gb)}
              onClick={() => toggle([item.id], !chosen.has(item.id))}
            >
              <span className={styles.tileName}>
                <span className={styles.tileLabel}>{item.label}</span>
                {item.place && <span className={styles.tilePlace}>{item.place}</span>}
                {item.stays && (
                  <span className={styles.tileStays}>
                    <Check size={14} strokeWidth={2} aria-hidden="true" />
                    {item.stays}
                  </span>
                )}
              </span>
              <span className={styles.tileSize}>
                {chosen.has(item.id) && <Check size={14} strokeWidth={2} aria-hidden="true" />}
                {itemSize(item)}
              </span>
            </button>
          ))}
          {group.info?.map(info => (
            <div key={info.label} className={styles.tile} data-info title={info.meta} style={tileFlex(info.gb)}>
              <span className={styles.tileLabel}>{info.label}</span>
              <span className={styles.tileSize}>{[info.gb ? size(info.gb) : "", info.meta].filter(Boolean).join(" · ")}</span>
            </div>
          ))}
        </div>
      ) : (
        <ul className={styles.rows}>
          {group.items.map(item => (
            <li key={item.id}>
              <label className={styles.row} data-on={chosen.has(item.id) || undefined}>
                <input type="checkbox" className={styles.check} checked={chosen.has(item.id)} disabled={applied} onChange={e => toggle([item.id], e.target.checked)} />
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>{item.label}</span>
                  {item.meta && <span className={styles.caption}>{item.meta}</span>}
                </span>
                {item.badge && (
                  <Badge tone={badgeTone(item.badgeTone)} size="sm" dot>
                    {item.badge}
                  </Badge>
                )}
                {item.gb ? <span className={styles.rowSize}>{itemSize(item)}</span> : null}
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type RunState = { kind: "idle" } | { kind: "starting" } | { kind: "opened" } | { kind: "refused" } | { kind: "failed"; message: string };

/** O hash lido aqui é o que roda: se o arquivo mudar depois, o Rust recusa. */
function AdminScriptRun({ path, admin }: { path: string; admin: boolean }) {
  const [loaded, setLoaded] = useState<AdminScript | null>(null);
  const [state, setState] = useState<RunState>({ kind: "idle" });
  const { open, buttonProps, panelProps } = useDisclosure();
  const s = t();
  const command = `powershell -ExecutionPolicy Bypass -File "${path}"`;

  useEffect(() => {
    let live = true;
    adminScriptRead(path).then(
      script => live && setLoaded(script),
      (error: unknown) => live && setState({ kind: "failed", message: friendlyError(error) }),
    );
    return () => {
      live = false;
    };
  }, [path]);

  const run = () => {
    if (!loaded) return;
    pressKeySound();
    setState({ kind: "starting" });
    adminScriptRun(path, loaded.sha256).then(
      () => setState({ kind: "opened" }),
      (error: unknown) => setState((error as { kind?: string } | null)?.kind === "cancelled" ? { kind: "refused" } : { kind: "failed", message: friendlyError(error) }),
    );
  };

  return (
    <div className={styles.script}>
      <span className={styles.scriptTitle}>{s.lastStep}</span>
      <div className={styles.scriptActions}>
        <Button variant="key" disabled={!loaded || state.kind === "starting"} loading={state.kind === "starting"} onClick={run}>
          <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" />
          {s.runAdmin}
        </Button>
        <Button variant="ghost" disabled={!loaded} {...buttonProps}>
          {s.viewScript}
        </Button>
      </div>
      <p className={styles.caption} role="status">
        {state.kind === "opened" ? s.opened : state.kind === "refused" ? s.refused : state.kind === "failed" ? state.message : s.uacNote}
      </p>
      {open && loaded && (
        <div {...panelProps} className={styles.scriptPanel}>
          <pre className={styles.scriptText}>{loaded.text}</pre>
          <span className={styles.caption}>{s.runScript(admin)}</span>
          <div className={styles.command}>
            <code>{command}</code>
            <CopyButton value={command} iconOnly variant="ghost" />
          </div>
        </div>
      )}
    </div>
  );
}
