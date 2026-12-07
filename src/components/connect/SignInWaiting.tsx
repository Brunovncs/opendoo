import { SquareArrowOutUpRight } from "@keyline-icons/react";
import { openLink } from "@/agent/bridge";
import { Button } from "@/components/arc/button/button";
import { TextShimmer } from "@/components/arc/text-shimmer/text-shimmer";
import { texts } from "@/i18n";
import setup from "./setup.module.css";

const t = texts({
  en: { openAgain: "Open again", cancel: "Cancel" },
  "pt-BR": { openAgain: "Abrir de novo", cancel: "Cancelar" },
  es: { openAgain: "Abrir de nuevo", cancel: "Cancelar" },
});

/**
 * Esperando a pessoa entrar no navegador: o aviso, "Abrir de novo" (quando já se sabe o endereço) e "Cancelar".
 * `size="sm"` é o dos passos do agente; `className` e `textClassName` vêm de quem usa.
 */
export function SignInWaiting({ text, url, onCancel, size, className, textClassName }: { text: string; url?: string; onCancel: () => void; size?: "sm"; className?: string; textClassName?: string }) {
  const s = t();
  return (
    <div className={className}>
      <TextShimmer className={textClassName}>{text}</TextShimmer>
      <div className={setup.actions}>
        {url && (
          <Button variant="secondary" size={size} onClick={() => openLink(url)}>
            <SquareArrowOutUpRight size={size ? 14 : 16} strokeWidth={1.75} aria-hidden="true" />
            {s.openAgain}
          </Button>
        )}
        <Button variant="ghost" size={size} onClick={onCancel}>
          {s.cancel}
        </Button>
      </div>
    </div>
  );
}
