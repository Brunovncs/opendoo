import { useState } from "react";
import { Check } from "@keyline-icons/react";
import { diagnosticsReport, errorText, reportProblem } from "@/agent/bridge";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { Input } from "@/components/arc/input/input";
import { Textarea } from "@/components/arc/textarea/textarea";
import { texts } from "@/i18n";
import styles from "./ReportDialog.module.css";

const t = texts({
  en: {
    title: "Report a problem",
    about: (name: string) => `About: ${name}`,
    intro: "Tell us what went wrong. It goes straight to the people who make OpenDoo.",
    message: "What happened?",
    email: "Your email (optional)",
    emailHint: "Only if you want a reply",
    diagnostics: "Include the diagnostics",
    diagnosticsWhat: "(version, installed AIs and the end of the log, no keys)",
    show: "See what goes",
    hide: "Hide",
    loading: "Loading…",
    cancel: "Cancel",
    send: "Send",
    sending: "Sending…",
    sent: "Sent. Thank you!",
    sentDetail: "If you left your email, the reply will come there.",
    close: "Close",
    tryAgain: "Try again",
  },
  "pt-BR": {
    title: "Relatar um problema",
    about: (name: string) => `Sobre: ${name}`,
    intro: "Conte o que deu errado. Chega direto para quem faz o OpenDoo.",
    message: "O que aconteceu?",
    email: "Seu e-mail (opcional)",
    emailHint: "Só se quiser uma resposta",
    diagnostics: "Incluir o diagnóstico",
    diagnosticsWhat: "(versão, IAs instaladas e o fim do log, sem chaves)",
    show: "Ver o que vai",
    hide: "Esconder",
    loading: "Carregando…",
    cancel: "Cancelar",
    send: "Enviar",
    sending: "Enviando…",
    sent: "Enviado. Obrigado!",
    sentDetail: "Se você deixou o e-mail, a resposta chega por lá.",
    close: "Fechar",
    tryAgain: "Tentar de novo",
  },
  es: {
    title: "Informar un problema",
    about: (name: string) => `Sobre: ${name}`,
    intro: "Cuéntanos qué salió mal. Llega directo a quienes hacen OpenDoo.",
    message: "¿Qué pasó?",
    email: "Tu correo (opcional)",
    emailHint: "Solo si quieres una respuesta",
    diagnostics: "Incluir el diagnóstico",
    diagnosticsWhat: "(versión, IA instaladas y el final del registro, sin claves)",
    show: "Ver lo que se envía",
    hide: "Ocultar",
    loading: "Cargando…",
    cancel: "Cancelar",
    send: "Enviar",
    sending: "Enviando…",
    sent: "Enviado. ¡Gracias!",
    sentDetail: "Si dejaste tu correo, la respuesta llegará allí.",
    close: "Cerrar",
    tryAgain: "Intentar de nuevo",
  },
  fr: {
    title: "Signaler un problème",
    about: (name: string) => `À propos de : ${name}`,
    intro: "Dites-nous ce qui n'a pas marché. Le message arrive directement à l'équipe d'OpenDoo.",
    message: "Que s'est-il passé ?",
    email: "Votre e-mail (facultatif)",
    emailHint: "Seulement si vous voulez une réponse",
    diagnostics: "Joindre le diagnostic",
    diagnosticsWhat: "(version, IA installées et fin du journal, sans clés)",
    show: "Voir ce qui part",
    hide: "Masquer",
    loading: "Chargement…",
    cancel: "Annuler",
    send: "Envoyer",
    sending: "Envoi…",
    sent: "Envoyé. Merci !",
    sentDetail: "Si vous avez laissé votre e-mail, la réponse arrivera là.",
    close: "Fermer",
    tryAgain: "Réessayer",
  },
  "zh-CN": {
    title: "报告问题",
    about: (name: string) => `关于：${name}`,
    intro: "告诉我们哪里出了问题。消息会直接发给 OpenDoo 的开发者。",
    message: "发生了什么？",
    email: "你的邮箱（可选）",
    emailHint: "只在你想要回复时填写",
    diagnostics: "附上诊断信息",
    diagnosticsWhat: "（版本、已安装的 AI 和日志末尾，不含密钥）",
    show: "查看发送内容",
    hide: "隐藏",
    loading: "正在加载…",
    cancel: "取消",
    send: "发送",
    sending: "正在发送…",
    sent: "已发送，谢谢！",
    sentDetail: "如果你留了邮箱，回复会发到那里。",
    close: "关闭",
    tryAgain: "重试",
  },
  ja: {
    title: "問題を報告",
    about: (name: string) => `対象：${name}`,
    intro: "うまくいかなかったことを教えてください。OpenDooの開発者に直接届きます。",
    message: "何が起きましたか？",
    email: "メールアドレス（任意）",
    emailHint: "返信がほしい場合のみ",
    diagnostics: "診断情報を含める",
    diagnosticsWhat: "（バージョン、インストール済みのAI、ログの末尾。キーは含みません）",
    show: "送信内容を見る",
    hide: "隠す",
    loading: "読み込み中…",
    cancel: "キャンセル",
    send: "送信",
    sending: "送信中…",
    sent: "送信しました。ありがとうございます！",
    sentDetail: "メールアドレスを入力した場合は、そちらに返信が届きます。",
    close: "閉じる",
    tryAgain: "もう一度",
  },
});

type Phase = { kind: "editing" } | { kind: "sending" } | { kind: "sent" } | { kind: "failed"; error: string };

/** "Relatar um problema": só sai do computador quando a pessoa aperta Enviar (`usage.rs`, decisão 32). */
export function ReportDialog({ open, onClose, about }: { open: boolean; onClose: () => void; about?: { id: string; name: string } | undefined }) {
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [withDiagnostics, setWithDiagnostics] = useState(true);
  const [preview, setPreview] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "editing" });
  const s = t();

  const reset = () => {
    setMessage("");
    setEmail("");
    setWithDiagnostics(true);
    setShowPreview(false);
    setPreview(null);
    setPhase({ kind: "editing" });
  };
  const close = () => {
    onClose();
    // O texto some só depois que a janela terminou de sair.
    window.setTimeout(reset, 250);
  };

  const togglePreview = () => {
    const next = !showPreview;
    setShowPreview(next);
    if (next && preview === null) diagnosticsReport().then(setPreview, error => setPreview(errorText(error)));
  };

  const send = async () => {
    setPhase({ kind: "sending" });
    try {
      const address = email.trim();
      await reportProblem({ message, diagnostics: withDiagnostics, ...(address && { email: address }), ...(about && { context: about.id }) });
      setPhase({ kind: "sent" });
    } catch (error) {
      setPhase({ kind: "failed", error: errorText(error) });
    }
  };

  const sent = phase.kind === "sent";
  const sending = phase.kind === "sending";

  return (
    <Dialog open={open} onOpenChange={next => !next && close()}>
      <DialogContent title={sent ? s.sent : s.title} description={sent ? s.sentDetail : about ? s.about(about.name) : s.intro}>
        {sent ? (
          <div className={styles.body}>
            <span className={styles.done} aria-hidden="true">
              <Check size={16} />
            </span>
            <div className={styles.actions}>
              <Button variant="secondary" onClick={close}>
                {s.close}
              </Button>
            </div>
          </div>
        ) : (
          <form
            className={styles.body}
            onSubmit={event => {
              event.preventDefault();
              if (message.trim() && !sending) void send();
            }}
          >
            <Textarea label={s.message} rows={4} maxLength={4000} value={message} onChange={event => setMessage(event.target.value)} disabled={sending} required />
            <Input label={s.email} type="email" autoComplete="email" placeholder={s.emailHint} value={email} onChange={event => setEmail(event.target.value)} disabled={sending} />
            <div className={styles.diagnostics}>
              <label className={styles.check}>
                <input type="checkbox" checked={withDiagnostics} onChange={event => setWithDiagnostics(event.target.checked)} disabled={sending} />
                <span>
                  {s.diagnostics} <span className={styles.muted}>{s.diagnosticsWhat}</span>
                </span>
              </label>
              <button type="button" className={styles.link} onClick={togglePreview} aria-expanded={showPreview}>
                {showPreview ? s.hide : s.show}
              </button>
              {showPreview && <pre className={styles.preview}>{preview ?? s.loading}</pre>}
            </div>
            {phase.kind === "failed" && <Alert tone="danger" title={phase.error} />}
            <div className={styles.actions}>
              <Button type="button" variant="ghost" onClick={close}>
                {s.cancel}
              </Button>
              <Button type="submit" loading={sending} disabled={!message.trim()}>
                {sending ? s.sending : phase.kind === "failed" ? s.tryAgain : s.send}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
