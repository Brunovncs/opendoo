import type { ReactNode } from "react";
import { ChevronRight } from "@keyline-icons/react";
import { tr } from "@/i18n";
import styles from "./TechDetails.module.css";

export function TechDetails({ children, label, className }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <details className={[styles.details, className].filter(Boolean).join(" ")}>
      <summary className={styles.summary}>
        <ChevronRight size={14} strokeWidth={1.75} className={styles.chevron} aria-hidden="true" />
        {label ?? tr({ en: "Technical details", "pt-BR": "Detalhes técnicos", es: "Detalles técnicos", fr: "Détails techniques", "zh-CN": "技术细节", ja: "技術的な詳細" })}
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
