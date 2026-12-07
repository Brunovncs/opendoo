import { useState, type FormEvent } from "react";
import { Check, CircleAlert, LockKeyhole, MessageSquareText, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { PasswordField } from "@/components/arc/password-field/password-field";
import { Textarea } from "@/components/arc/textarea/textarea";
import type { InputAnswer } from "@/agent/control";
import { texts } from "@/i18n";
import { pwnedCount, pwnedOutcome } from "@/lib/pwned";
import type { RunMessage } from "@/state/types";
import conv from "./layout/convCard.module.css";
import { badgeTone } from "./statusTone";
import styles from "./InputMessage.module.css";

const t = texts({
  en: {
    notSent: "You didn't send it.",
    hidden: "Hidden password",
    checkFailed: "Couldn't check right now. Check your internet and try again.",
    showPassword: "Show password",
    hidePassword: "Hide password",
    checking: "Checking",
    notNow: "Not now",
  },
  "pt-BR": {
    notSent: "Você não enviou.",
    hidden: "Senha escondida",
    checkFailed: "Não deu para consultar agora. Confira a internet e tente de novo.",
    showPassword: "Mostrar senha",
    hidePassword: "Esconder senha",
    checking: "Conferindo",
    notNow: "Agora não",
  },
  es: {
    notSent: "No lo enviaste.",
    hidden: "Contraseña oculta",
    checkFailed: "No se pudo consultar ahora. Revisa tu conexión a internet e inténtalo de nuevo.",
    showPassword: "Mostrar contraseña",
    hidePassword: "Ocultar contraseña",
    checking: "Revisando",
    notNow: "Ahora no",
  },
});

type Request = Extract<RunMessage, { kind: "input" }>;

/**
 * Um pedido no meio da execução. A senha vive só no estado deste componente: é conferida aqui (k-anonimato),
 * apagada logo depois, e para fora sai apenas a contagem.
 */
export function InputMessage({ message, onAnswer }: { message: Request; onAnswer: (answer: InputAnswer | null) => void }) {
  const { field } = message;
  const secret = field.kind === "secret";
  const Icon = secret ? LockKeyhole : MessageSquareText;

  if (message.status !== "pending") {
    return (
      <section className={`${conv.card} ${styles.input}`} data-status={message.status} aria-label={field.title}>
        <div className={styles.inputHead}>
          <Icon size={20} strokeWidth={1.75} className={styles.inputIcon} aria-hidden="true" />
          <div className={styles.inputText}>
            <h3 className={styles.title}>{field.title}</h3>
            {message.status === "cancelled" ? (
              <p className={styles.caption}>{t().notSent}</p>
            ) : secret ? (
              <p className={styles.masked} aria-label={t().hidden}>
                {message.shown}
              </p>
            ) : (
              <p className={styles.sent}>{message.shown}</p>
            )}
          </div>
        </div>
        {message.outcome && (
          <div>
            <Badge tone={badgeTone(message.outcome.tone)} size="sm" icon={message.outcome.tone === "success" ? <Check size={12} strokeWidth={2} /> : <CircleAlert size={12} strokeWidth={2} />}>
              {message.outcome.text}
            </Badge>
          </div>
        )}
      </section>
    );
  }

  return <PendingInput message={message} onAnswer={onAnswer} />;
}

function PendingInput({ message, onAnswer }: { message: Request; onAnswer: (answer: InputAnswer | null) => void }) {
  const { field } = message;
  const secret = field.kind === "secret";
  const [value, setValue] = useState("");
  // Ou a pessoa está digitando (talvez depois de uma consulta que falhou), ou a senha está sendo conferida.
  const [entry, setEntry] = useState<{ status: "editing"; error?: string } | { status: "checking" }>({ status: "editing" });
  const busy = entry.status === "checking";
  const error = entry.status === "editing" ? entry.error : undefined;
  const Icon = secret ? LockKeyhole : MessageSquareText;
  const s = t();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const text = value.trim();
    if (!text || busy) return;
    if (!secret) {
      onAnswer({ shown: text });
      return;
    }
    setEntry({ status: "checking" });
    try {
      const count = await pwnedCount(value);
      setValue("");
      onAnswer({ shown: "••••••••••", count, outcome: pwnedOutcome(count) });
    } catch {
      setEntry({ status: "editing", error: s.checkFailed });
    }
  };

  return (
    <form className={`${conv.card} ${styles.input}`} data-status="pending" data-secret={secret || undefined} aria-label={field.title} onSubmit={submit}>
      <div className={styles.inputHead}>
        <Icon size={20} strokeWidth={1.75} className={styles.inputIcon} aria-hidden="true" />
        <div className={styles.inputText}>
          <h3 className={styles.title}>{field.title}</h3>
          <p className={styles.detail}>{field.detail}</p>
        </div>
      </div>

      {secret ? (
        <PasswordField
          label={field.label}
          value={value}
          onChange={e => setValue(e.target.value)}
          autoComplete="off"
          autoFocus
          disabled={busy}
          messages={{ showPassword: s.showPassword, hidePassword: s.hidePassword }}
        />
      ) : (
        <Textarea label={field.label} value={value} onChange={e => setValue(e.target.value)} placeholder={field.placeholder} rows={4} autoFocus />
      )}

      <p className={styles.note}>
        <ShieldCheck size={16} strokeWidth={1.75} className={styles.noteIcon} aria-hidden="true" />
        <span>{field.note}</span>
      </p>

      {error && <Alert tone="danger" title={error} />}

      <div className={styles.actions}>
        <Button type="submit" disabled={!value.trim() || busy}>
          {busy ? s.checking : field.submitLabel}
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => onAnswer(null)}>
          {s.notNow}
        </Button>
      </div>
    </form>
  );
}
