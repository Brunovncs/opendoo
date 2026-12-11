import { ConfirmButton } from "@/components/ConfirmButton";
import { RunList } from "@/components/RunList";
import { sameSummaries, summarize } from "@/components/runSummary";
import { Button } from "@/components/arc/button/button";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { texts } from "@/i18n";
import { useClock } from "@/lib/clock";
import { navigate } from "@/lib/router";
import { useDispatch, useStoreSelector } from "@/state/context";
import { isActive } from "@/state/runMachine";
import page from "@/components/layout/page.module.css";

const t = texts({
  en: {
    title: "History",
    clear: "Clear history",
    clearPrompt: "Delete the history?",
    delete: "Delete",
    cleared: "History deleted",
    empty: "Nothing here yet",
    emptyDetail: "Every conversation with the AI shows up here, with everything it did.",
    goHome: "Go to home",
  },
  "pt-BR": {
    title: "Histórico",
    clear: "Limpar histórico",
    clearPrompt: "Apagar o histórico?",
    delete: "Apagar",
    cleared: "Histórico apagado",
    empty: "Nada por aqui ainda",
    emptyDetail: "Cada conversa com a IA aparece aqui, com tudo o que ela fez.",
    goHome: "Ir para o início",
  },
  es: {
    title: "Historial",
    clear: "Borrar historial",
    clearPrompt: "¿Borrar el historial?",
    delete: "Borrar",
    cleared: "Historial borrado",
    empty: "Nada por aquí todavía",
    emptyDetail: "Cada conversación con la IA aparece aquí, con todo lo que hizo.",
    goHome: "Ir al inicio",
  },
  fr: {
    title: "Historique",
    clear: "Effacer l'historique",
    clearPrompt: "Supprimer l'historique ?",
    delete: "Supprimer",
    cleared: "Historique supprimé",
    empty: "Rien pour l'instant",
    emptyDetail: "Chaque conversation avec l'IA apparaît ici, avec tout ce qu'elle a fait.",
    goHome: "Aller à l'accueil",
  },
  "zh-CN": {
    title: "历史记录",
    clear: "清除历史记录",
    clearPrompt: "删除历史记录？",
    delete: "删除",
    cleared: "历史记录已删除",
    empty: "这里还什么都没有",
    emptyDetail: "和 AI 的每次对话都会显示在这里，包括它做的所有事情。",
    goHome: "回到首页",
  },
  ja: {
    title: "履歴",
    clear: "履歴を消去",
    clearPrompt: "履歴を削除しますか？",
    delete: "削除",
    cleared: "履歴を削除しました",
    empty: "まだ何もありません",
    emptyDetail: "AIとの会話はすべて、AIが行ったことと一緒にここに表示されます。",
    goHome: "ホームへ",
  },
});

export function History() {
  const runs = useStoreSelector(s => s.runs.map(summarize), sameSummaries);
  const dispatch = useDispatch();
  const { now } = useClock();
  const s = t();
  const finished = runs.some(r => !isActive(r.status));

  return (
    <div className={page.stack}>
      <header className={page.headerRow}>
        <h1 className={page.title}>{s.title}</h1>
        {finished && (
          <ConfirmButton
            label={s.clear}
            prompt={s.clearPrompt}
            confirmLabel={s.delete}
            doneLabel={s.cleared}
            onConfirm={() => dispatch({ type: "clearHistory" })}
          />
        )}
      </header>

      {runs.length ? (
        <RunList runs={runs} now={now} />
      ) : (
        <EmptyState
          title={s.empty}
          description={s.emptyDetail}
          action={<Button onClick={() => navigate({ name: "home" })}>{s.goHome}</Button>}
        />
      )}
    </div>
  );
}
