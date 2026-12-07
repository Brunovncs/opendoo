import type { CSSProperties } from "react";
import { useDisclosure } from "@/hooks/useDisclosure";
import { texts } from "@/i18n";
import { Chevron } from "./Chevron";
import { CopyButton } from "./CopyButton";
import styles from "./PromptBlock.module.css";

const t = texts({
  en: { copy: "Copy instructions", less: "Show less", all: "Show all" },
  "pt-BR": { copy: "Copiar instruções", less: "Mostrar menos", all: "Mostrar tudo" },
  es: { copy: "Copiar instrucciones", less: "Mostrar menos", all: "Mostrar todo" },
});

/**
 * O texto que um botão entrega ao agente. Quebra as linhas (é prosa, não código) e, com `maxLines`, um prompt longo
 * começa recolhido. `id` serve a quem abre o bloco por um botão (`aria-controls`).
 */
export function PromptBlock({ text, maxLines, id: blockId }: { text: string; maxLines?: number; id?: string }) {
  const { open: expanded, buttonProps, panelProps } = useDisclosure();
  const collapsible = maxLines !== undefined && text.split("\n").length > maxLines;
  const collapsed = collapsible && !expanded;
  const s = t();

  return (
    <figure id={blockId} className={styles.block}>
      <div className={styles.header}>
        <CopyButton value={text} label={s.copy} variant="ghost" />
      </div>
      <pre {...panelProps} className={styles.text} data-collapsed={collapsed || undefined} style={collapsible ? ({ "--lines": maxLines } as CSSProperties) : undefined}>
        {text}
      </pre>
      {collapsible && (
        <button type="button" className={styles.expand} {...buttonProps}>
          {expanded ? s.less : s.all}
          <Chevron open={expanded} speed="fast" className={styles.chevron} />
        </button>
      )}
    </figure>
  );
}
