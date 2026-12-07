import { useMemo, useState } from "react";
import { Check, Undo } from "@keyline-icons/react";
import { appliedFrom, applyChoice, choiceKind, undoMove, type Applied } from "@/agent/choice";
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
  },
});

const size = formatGb;

/** O tamanho somado, sem os discos virtuais: deles só se sabe o máximo. */
const sum = (items: ChoiceItem[]) => items.filter(i => !i.upTo).reduce((total, i) => total + (i.gb ?? 0), 0);

/**
 * O bloco cresce com o tamanho: no mínimo um terço da linha (o nome de um arquivo cabe sem quebrar no meio), e os
 * grandes chegam a dois terços.
 */
const tileFlex = (gb = 0) => ({ flexGrow: Math.max(1, Math.round(gb * 10)), flexBasis: `${Math.round(Math.min(360, 152 + gb * 28))}px` });

/** O mesmo aplicado de antes (mesmos itens, mesmo resultado): o bloco não desenha de novo a cada trecho da conversa. */
const sameApplied = (a: Applied | null, b: Applied | null) =>
  a === b || (a !== null && b !== null && a.result === b.result && a.undone === b.undone && a.ids.length === b.ids.length && a.ids.every((id, i) => id === b.ids[i]));

const itemSize = (item: ChoiceItem) => (item.gb === undefined ? "" : item.upTo ? t().upTo(size(item.gb)) : size(item.gb));

/**
 * Um plano em que marcar é responder e aprovar. Em blocos, cada item tem o tamanho do espaço que ocupa; em lista, uma
 * linha com a explicação. O botão aplica exatamente o que está marcado; depois de aplicado, o bloco fica só de leitura.
 */
export function ChoiceView({ visual, runId }: { visual: ChoiceVisual; runId: string }) {
  const s = t();
  const all = useMemo(() => visual.groups.flatMap(g => g.items), [visual]);
  const [picked, setPicked] = useState(() => new Set(all.filter(i => i.checked).map(i => i.id)));
  // O índice de aplicados é um por lista de mensagens (choice.ts): todos os blocos da conversa dividem o mesmo.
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
          {script && (
            <div className={styles.script}>
              <span className={styles.caption}>{s.runScript(adminInScript)}</span>
              <div className={styles.command}>
                <code>{`powershell -ExecutionPolicy Bypass -File "${script}"`}</code>
                <CopyButton value={`powershell -ExecutionPolicy Bypass -File "${script}"`} iconOnly variant="ghost" />
              </div>
            </div>
          )}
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
