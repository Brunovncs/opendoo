import { useState } from "react";
import { FolderOpen, SquareArrowOutUpRight, Bin } from "@keyline-icons/react";
import { errorText, showFile } from "@/agent/bridge";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { actionById } from "@/data/catalog";
import type { FoundItem, GuideVisual } from "@/data/types";
import { texts } from "@/i18n";
import { useCommands } from "@/state/commands";
import { useStoreSelector } from "@/state/context";
import { Card } from "./Blocks";
import { NextCard } from "./NextCard";
import { useRunIdle } from "./useRunIdle";
import styles from "./Guide.module.css";

const list = (n: number[], and: string) => (n.length === 1 ? `${n[0]}` : `${n.slice(0, -1).join(", ")} ${and} ${n.at(-1)}`);

const t = texts({
  en: {
    yes: "Yes, it worked",
    no: "It didn't work",
    solved: (done: number[]) => `It worked.${done.length ? ` I did step${done.length > 1 ? "s" : ""} ${list(done, "and")}.` : ""}`,
    notSolved: (done: number[], total: number) =>
      done.length === total ? "It didn't work. I did all the steps." : done.length ? `It didn't work. I did step${done.length > 1 ? "s" : ""} ${list(done, "and")}.` : "It didn't work, and I haven't done any step yet.",
    answered: "Answered",
    next: "Next step",
    show: "Show in folder",
    open: "Open",
    inRecycleBin: "In the Recycle Bin",
    restoreHint: "To get a file back, open the Recycle Bin, right-click it and choose Restore.",
  },
  "pt-BR": {
    yes: "Sim, resolveu",
    no: "Não resolveu",
    solved: (done: number[]) => `Resolveu.${done.length ? ` Fiz ${done.length > 1 ? "os passos" : "o passo"} ${list(done, "e")}.` : ""}`,
    notSolved: (done: number[], total: number) =>
      done.length === total ? "Não resolveu. Fiz todos os passos." : done.length ? `Não resolveu. Fiz ${done.length > 1 ? "os passos" : "o passo"} ${list(done, "e")}.` : "Não resolveu, e ainda não fiz nenhum passo.",
    answered: "Respondido",
    next: "Próximo passo",
    show: "Mostrar na pasta",
    open: "Abrir",
    inRecycleBin: "Na Lixeira",
    restoreHint: "Para recuperar um arquivo, abra a Lixeira, clique com o botão direito nele e escolha Restaurar.",
  },
  es: {
    yes: "Sí, se resolvió",
    no: "No se resolvió",
    solved: (done: number[]) => `Se resolvió.${done.length ? ` Hice ${done.length > 1 ? "los pasos" : "el paso"} ${list(done, "y")}.` : ""}`,
    notSolved: (done: number[], total: number) =>
      done.length === total ? "No se resolvió. Hice todos los pasos." : done.length ? `No se resolvió. Hice ${done.length > 1 ? "los pasos" : "el paso"} ${list(done, "y")}.` : "No se resolvió, y todavía no hice ningún paso.",
    answered: "Respondido",
    next: "Siguiente paso",
    show: "Mostrar en la carpeta",
    open: "Abrir",
    inRecycleBin: "En la Papelera",
    restoreHint: "Para recuperar un archivo, abre la Papelera, haz clic derecho sobre él y elige Restaurar.",
  },
  fr: {
    yes: "Oui, ça a marché",
    no: "Ça n'a pas marché",
    solved: (done: number[]) => `Ça a marché.${done.length ? ` J'ai fait ${done.length > 1 ? "les étapes" : "l'étape"} ${list(done, "et")}.` : ""}`,
    notSolved: (done: number[], total: number) =>
      done.length === total ? "Ça n'a pas marché. J'ai fait toutes les étapes." : done.length ? `Ça n'a pas marché. J'ai fait ${done.length > 1 ? "les étapes" : "l'étape"} ${list(done, "et")}.` : "Ça n'a pas marché, et je n'ai encore fait aucune étape.",
    answered: "Répondu",
    next: "Étape suivante",
    show: "Afficher dans le dossier",
    open: "Ouvrir",
    inRecycleBin: "Dans la Corbeille",
    restoreHint: "Pour récupérer un fichier, ouvrez la Corbeille, faites un clic droit dessus et choisissez Restaurer.",
  },
  "zh-CN": {
    yes: "是的，解决了",
    no: "没有解决",
    solved: (done: number[]) => `解决了。${done.length ? `我做了第 ${done.join("、")} 步。` : ""}`,
    notSolved: (done: number[], total: number) =>
      done.length === total ? "没有解决。所有步骤我都做了。" : done.length ? `没有解决。我做了第 ${done.join("、")} 步。` : "没有解决，我还一步都没做。",
    answered: "已回答",
    next: "下一步",
    show: "在文件夹中显示",
    open: "打开",
    inRecycleBin: "在回收站中",
    restoreHint: "要找回文件，打开回收站，右键点击它，然后选择“还原”。",
  },
  ja: {
    yes: "はい、解決しました",
    no: "解決しませんでした",
    solved: (done: number[]) => `解決しました。${done.length ? `手順${done.join("、")}を行いました。` : ""}`,
    notSolved: (done: number[], total: number) =>
      done.length === total ? "解決しませんでした。すべての手順を行いました。" : done.length ? `解決しませんでした。手順${done.join("、")}を行いました。` : "解決しませんでした。まだどの手順も行っていません。",
    answered: "回答済み",
    next: "次の手順",
    show: "フォルダーに表示",
    open: "開く",
    inRecycleBin: "ごみ箱にあります",
    restoreHint: "ファイルを取り戻すには、ごみ箱を開き、ファイルを右クリックして［元に戻す］を選びます。",
  },
});

export function GuideView({ visual, runId, stepId }: { visual: GuideVisual; runId: string; stepId: string }) {
  switch (visual.type) {
    case "steps":
      return <Steps visual={visual} runId={runId} stepId={stepId} />;
    case "next":
      return <Next visual={visual} runId={runId} />;
    case "found":
      return <Found visual={visual} />;
  }
}

function Steps({ visual, runId, stepId }: { visual: Extract<GuideVisual, { type: "steps" }>; runId: string; stepId: string }) {
  const s = t();
  const [checkedSteps, setCheckedSteps] = useState<Set<number>>(() => new Set());
  const { sendFollowUp } = useCommands();
  const answered = useStoreSelector(state => {
    const messages = state.runs.find(r => r.id === runId)?.messages ?? [];
    const at = messages.findIndex(m => m.id === stepId);
    return at >= 0 && messages.slice(at + 1).some(m => m.kind === "user");
  });
  const ready = useRunIdle(runId);
  const marked = [...checkedSteps].sort((a, b) => a - b).map(i => i + 1);
  const answer = (solved: boolean) => sendFollowUp(runId, solved ? s.solved(marked) : s.notSolved(marked, visual.items.length));
  return (
    <Card title={visual.title}>
      <ol className={styles.steps}>
        {visual.items.map((item, i) => (
          <li key={i}>
            <label className={styles.step} data-on={checkedSteps.has(i) || undefined}>
              <input
                type="checkbox"
                className={styles.check}
                checked={checkedSteps.has(i)}
                onChange={e =>
                  setCheckedSteps(prev => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(i);
                    else next.delete(i);
                    return next;
                  })
                }
              />
              <span className={styles.number} aria-hidden="true">
                {i + 1}
              </span>
              <span className={styles.stepText}>
                <span className={styles.stepLabel}>{item.label}</span>
                {item.detail && <span className={styles.caption}>{item.detail}</span>}
              </span>
            </label>
          </li>
        ))}
      </ol>
      {visual.question && (
        <div className={styles.question}>
          <span className={styles.questionText}>{visual.question}</span>
          {answered ? (
            <Badge tone="neutral" size="sm">
              {s.answered}
            </Badge>
          ) : (
            <div className={styles.answers}>
              <Button size="sm" disabled={!ready} onClick={() => answer(true)}>
                {s.yes}
              </Button>
              <Button size="sm" variant="secondary" disabled={!ready} onClick={() => answer(false)}>
                {s.no}
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function Next({ visual, runId }: { visual: Extract<GuideVisual, { type: "next" }>; runId: string }) {
  const installedById = useStoreSelector(state => state.installed);
  const items = visual.items.filter(item => actionById.has(item.actionId) && installedById[item.actionId]?.enabled !== false);
  if (!items.length) return null;
  return (
    <section className={styles.next} aria-label={t().next}>
      {items.map(item => (
        <NextCard key={item.actionId} actionId={item.actionId} reason={item.reason} runId={runId} />
      ))}
    </section>
  );
}

/** As mesmas extensões que o Rust abre (tools/organize.rs, OPENABLE). */
const openable = /\.(pdf|docx?|odt|rtf|txt|md|csv|xlsx?|ods|pptx?|odp|epub|jpe?g|png|gif|bmp|webp|heic|tiff?|mp3|wav|m4a|flac|ogg|aac|mp4|mkv|avi|mov|wmv|webm|zip)$/i;

function Found({ visual }: { visual: Extract<GuideVisual, { type: "found" }> }) {
  return (
    <Card title={visual.title} caption={visual.caption}>
      <ul className={styles.found}>
        {visual.items.map(item => (
          <FoundRow key={item.path} item={item} />
        ))}
      </ul>
      {visual.items.some(item => item.recycled) && <p className={styles.caption}>{t().restoreHint}</p>}
    </Card>
  );
}

function FoundRow({ item }: { item: FoundItem }) {
  const s = t();
  const [error, setError] = useState("");
  const canOpen = !item.recycled && openable.test(item.path);
  const reveal = (open: boolean) => {
    setError("");
    showFile(item.path, open).catch(e => setError(errorText(e)));
  };
  return (
    <li className={styles.foundRow}>
      <span className={styles.foundText}>
        <span className={styles.foundName} title={item.path}>
          {item.name}
        </span>
        <span className={styles.caption}>{[item.place, item.meta].filter(Boolean).join(" · ")}</span>
        {error && <span className={styles.error}>{error}</span>}
      </span>
      {item.recycled ? (
        <Badge tone="warning" size="sm" icon={<Bin size={12} strokeWidth={2} />}>
          {s.inRecycleBin}
        </Badge>
      ) : (
        <span className={styles.foundActions}>
          {item.badge && (
            <Badge tone="success" size="sm" dot>
              {item.badge}
            </Badge>
          )}
          <Button size="sm" variant="ghost" onClick={() => reveal(false)} aria-label={`${s.show}: ${item.name}`}>
            <FolderOpen size={14} strokeWidth={1.75} aria-hidden="true" />
            {s.show}
          </Button>
          {canOpen && (
            <Button size="sm" variant="secondary" onClick={() => reveal(true)} aria-label={`${s.open}: ${item.name}`}>
              <SquareArrowOutUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
              {s.open}
            </Button>
          )}
        </span>
      )}
    </li>
  );
}
