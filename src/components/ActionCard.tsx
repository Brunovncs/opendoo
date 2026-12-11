import { memo } from "react";
import { BadgeCheck } from "@keyline-icons/react";
import { Button } from "@/components/arc/button/button";
import type { Action } from "@/data/types";
import { texts } from "@/i18n";
import { href } from "@/lib/router";
import { useStoreSelector } from "@/state/context";
import { store } from "@/state/storeRef";
import { ActionIcon } from "./ActionIcon";
import styles from "./ActionCard.module.css";

const t = texts({
  en: { verified: "Verified", added: "Added", add: "Add" },
  "pt-BR": { verified: "Verificado", added: "Adicionada", add: "Adicionar" },
  es: { verified: "Verificado", added: "Agregada", add: "Agregar" },
  fr: { verified: "Vérifié", added: "Ajoutée", add: "Ajouter" },
  "zh-CN": { verified: "已验证", added: "已添加", add: "添加" },
  ja: { verified: "確認済み", added: "追加済み", add: "追加" },
});

export const ActionCard = memo(function ActionCard({ action }: { action: Action }) {
  const isInstalled = useStoreSelector(s => Boolean(s.installed[action.id]));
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
        {isInstalled ? (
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
