import { useState, type FormEvent } from "react";
import { Check, CircleAlert, Lock, MessageSquareLines, ShieldCheck } from "@keyline-icons/react";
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
  fr: {
    notSent: "Vous ne l'avez pas envoyé.",
    hidden: "Mot de passe masqué",
    checkFailed: "Vérification impossible pour l'instant. Vérifiez votre connexion internet et réessayez.",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    checking: "Vérification",
    notNow: "Pas maintenant",
  },
  "zh-CN": {
    notSent: "你没有发送。",
    hidden: "密码已隐藏",
    checkFailed: "暂时无法查询。请检查网络后重试。",
    showPassword: "显示密码",
    hidePassword: "隐藏密码",
    checking: "正在检查",
    notNow: "以后再说",
  },
  ja: {
    notSent: "送信しませんでした。",
    hidden: "非表示のパスワード",
    checkFailed: "今は確認できませんでした。インターネット接続を確認して、もう一度お試しください。",
    showPassword: "パスワードを表示",
    hidePassword: "パスワードを隠す",
    checking: "確認中",
    notNow: "今はしない",
  },
});

type Request = Extract<RunMessage, { kind: "input" }>;

/** A senha fica só neste estado: conferida aqui (k-anonimato), apagada logo depois; sai só a contagem. */
export function InputMessage({ message, onAnswer }: { message: Request; onAnswer: (answer: InputAnswer | null) => void }) {
  const { field } = message;
  const secret = field.kind === "secret";
  const Icon = secret ? Lock : MessageSquareLines;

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
  const [entry, setEntry] = useState<{ status: "editing"; error?: string } | { status: "checking" }>({ status: "editing" });
  const busy = entry.status === "checking";
  const error = entry.status === "editing" ? entry.error : undefined;
  const Icon = secret ? Lock : MessageSquareLines;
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
