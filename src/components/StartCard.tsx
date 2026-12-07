import { ArrowRight } from "@keyline-icons/react";
import { actionById } from "@/data/catalog";
import { texts } from "@/i18n";
import { useCommands } from "@/state/commands";
import { useStoreSelector } from "@/state/context";
import { store } from "@/state/storeRef";
import { ActionIcon } from "./ActionIcon";
import styles from "./StartCard.module.css";

const t = texts({
  en: { addAndStart: "Add and start" },
  "pt-BR": { addAndStart: "Adicionar e começar" },
  es: { addAndStart: "Agregar y empezar" },
});

/**
 * Uma ação para começar com um clique (a próxima ação de um bloco, as sugestões no fim da conversa). A que ainda não
 * está nas ações da pessoa é adicionada antes de começar.
 */
export function StartCard({ actionId, caption }: { actionId: string; caption: string }) {
  const { runAction } = useCommands();
  const isInstalled = useStoreSelector(state => Boolean(state.installed[actionId]));
  const action = actionById.get(actionId);
  if (!action) return null;
  return (
    <button
      type="button"
      className={styles.startCard}
      onClick={() => {
        if (!isInstalled) store().dispatch({ type: "install", ids: [actionId] });
        runAction(actionId);
      }}
    >
      <ActionIcon name={action.icon} className={styles.startIcon} />
      <span className={styles.startText}>
        <span className={styles.startName}>{action.name}</span>
        <span className={styles.caption}>{isInstalled ? caption : `${caption} · ${t().addAndStart}`}</span>
      </span>
      <ArrowRight size={16} strokeWidth={1.75} className={styles.startArrow} aria-hidden="true" />
    </button>
  );
}
