import { memo } from "react";
import { BadgeCheck, Play } from "@keyline-icons/react";
import { Button } from "@/components/arc/button/button";
import type { Action } from "@/data/types";
import { texts } from "@/i18n";
import { href } from "@/lib/router";
import { useCommands } from "@/state/commands";
import { useStoreSelector } from "@/state/context";
import { store } from "@/state/storeRef";
import { ActionIcon } from "./ActionIcon";
import styles from "./ActionCard.module.css";

const t = texts({
  en: { verified: "Verified", added: "Added", add: "Add", start: "Start" },
  "pt-BR": { verified: "Verificado", added: "Adicionada", add: "Adicionar", start: "Começar" },
  es: { verified: "Verificado", added: "Agregada", add: "Agregar", start: "Empezar" },
  fr: { verified: "Vérifié", added: "Ajoutée", add: "Ajouter", start: "Commencer" },
  "zh-CN": { verified: "已验证", added: "已添加", add: "添加", start: "开始" },
  ja: { verified: "確認済み", added: "追加済み", add: "追加", start: "始める" },
});

export const ActionCard = memo(function ActionCard({ action }: { action: Action }) {
  const entry = useStoreSelector(s => s.installed[action.id]);
  const { runAction } = useCommands();
  const s = t();

  return (
    <article className={styles.card}>
      <a className={styles.link} href={href({ name: "action", id: action.id })}>
        <ActionIcon name={action.icon} size={22} className={styles.icon} keycap />
        <span className={styles.name}>{action.name}</span>
        <span className={styles.summary}>{action.summary}</span>
      </a>
      <div className={styles.footer}>
        <span className={styles.publisher}>
          {action.publisher}
          {action.verified && <BadgeCheck size={14} strokeWidth={1.75} className={styles.verified} role="img" aria-label={s.verified} />}
        </span>
        {entry?.enabled ? (
          <Button variant="secondary" size="sm" onClick={() => runAction(action.id)}>
            <Play size={14} strokeWidth={1.75} aria-hidden="true" />
            {s.start}
          </Button>
        ) : entry ? (
          <Button variant="secondary" size="sm" disabled>
            {s.added}
          </Button>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => store().dispatch({ type: "install", ids: [action.id] })}>
            {s.add}
          </Button>
        )}
      </div>
    </article>
  );
});
