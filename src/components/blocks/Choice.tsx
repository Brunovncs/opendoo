import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { appliedFrom, applyChoice, canChoose } from "@/agent/choice";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import type { ChoiceGroup, ChoiceItem, ChoiceVisual } from "@/data/types";
import { locale, texts } from "@/i18n";
import { playKeySound } from "@/lib/keySound";
import { useStoreSelector } from "@/state/context";
import { store } from "@/state/storeRef";
import { CopyButton } from "../CopyButton";
import styles from "./Choice.module.css";

const t = texts({
  en: {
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

const size = (gb: number) =>
  gb < 1
    ? `${Math.max(1, Math.round(gb * 1024)).toLocaleString(locale())} MB`
    : `${gb.toLocaleString(locale(), { maximumFractionDigits: gb < 100 ? 1 : 0, minimumFractionDigits: gb < 10 ? 1 : 0 })} GB`;

/** O tamanho somado, sem os discos virtuais: deles só se sabe o máximo. */
const sum = (items: ChoiceItem[]) => items.filter(i => !i.upTo).reduce((total, i) => total + (i.gb ?? 0), 0);

const itemSize = (item: ChoiceItem) => (item.gb ? (item.upTo ? t().upTo(size(item.gb)) : size(item.gb)) : "");

/**
 * Um plano em que marcar é responder e aprovar. Em blocos, cada item tem o tamanho do espaço que ocupa; em lista, uma
 * linha com a explicação. O botão aplica exatamente o que está marcado; depois de aplicado, o bloco fica só de leitura.
 */
export function ChoiceView({ visual, runId }: { visual: ChoiceVisual; runId: string }) {
  const s = t();
  const all = useMemo(() => visual.groups.flatMap(g => g.items), [visual]);
  const [picked, setPicked] = useState(() => new Set(all.filter(i => i.checked).map(i => i.id)));
  const messages = useStoreSelector(state => state.runs.find(r => r.id === runId)?.messages);
  const applied = useMemo(() => (messages ? appliedFrom(messages, visual) : null), [messages, visual]);
  const ready = useStoreSelector(state => {
    const run = state.runs.find(r => r.id === runId);
    return Boolean(run && canChoose(run));
  });
  const done = Boolean(applied);
  const chosen = done ? new Set(applied!.ids) : picked;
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
  const recycle = visual.mcpId === "file-scout";
  const cta = !on.length
    ? s.pickSomething
    : recycle
      ? marked >= 0.01
        ? s.recycle(size(marked))
        : s.recycleCount(on.length)
      : tiles && marked >= 0.01
        ? s.free(size(marked))
        : s.apply(on.length);
  const script = done ? String(applied!.result.script ?? "") : "";
  const adminInScript = on.some(i => i.admin);

  const go = () => {
    if (store().get().settings.keySound) playKeySound();
    void applyChoice(runId, visual, on.map(i => ({ id: i.id, label: i.label })));
  };

  return (
    <section className={styles.choice} data-done={done || undefined} aria-label={cta}>
      <div className={styles.summary}>
        <div className={styles.total}>
          <span className={styles.totalValue}>{tiles ? size(marked) : s.picked(on.length, all.length)}</span>
          {tiles && <span className={styles.caption}>{s.found(size(listed))}</span>}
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
        <Group key={i} group={group} tiles={tiles} chosen={chosen} done={done} toggle={toggle} />
      ))}

      {done ? (
        <div className={styles.foot}>
          <Badge tone="success" size="sm" icon={<Check size={12} strokeWidth={2} />}>
            {s.applied}
          </Badge>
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
            <Button variant="key" disabled={!on.length || !ready} onClick={go}>
              {cta}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function Group({ group, tiles, chosen, done, toggle }: { group: ChoiceGroup; tiles: boolean; chosen: Set<string>; done: boolean; toggle: (ids: string[], value: boolean) => void }) {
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
        {!done && !group.personal && ids.length > 1 && (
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
              disabled={done}
              title={item.meta}
              style={{ flexGrow: Math.max(1, Math.round((item.gb ?? 0) * 10)), flexBasis: `${Math.min(320, Math.max(128, Math.round((item.gb ?? 0) * 18)))}px` }}
              onClick={() => toggle([item.id], !chosen.has(item.id))}
            >
              <span className={styles.tileLabel}>{item.label}</span>
              <span className={styles.tileSize}>
                {chosen.has(item.id) && <Check size={14} strokeWidth={2} aria-hidden="true" />}
                {itemSize(item)}
              </span>
            </button>
          ))}
          {group.info?.map(info => (
            <div key={info.label} className={styles.tile} data-info title={info.meta} style={{ flexGrow: Math.max(1, Math.round((info.gb ?? 0) * 10)), flexBasis: `${Math.min(320, Math.max(128, Math.round((info.gb ?? 0) * 18)))}px` }}>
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
                <input type="checkbox" className={styles.check} checked={chosen.has(item.id)} disabled={done} onChange={e => toggle([item.id], e.target.checked)} />
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>{item.label}</span>
                  {item.meta && <span className={styles.caption}>{item.meta}</span>}
                </span>
                {item.badge && (
                  <Badge tone={item.badgeTone === "success" || item.badgeTone === "warning" || item.badgeTone === "danger" ? item.badgeTone : "neutral"} size="sm" dot>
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
