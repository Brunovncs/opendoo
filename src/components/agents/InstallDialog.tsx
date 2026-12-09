import { useState, type CSSProperties } from "react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { Progress } from "@/components/arc/progress/progress";
import { installAmount, installLine, installProgress } from "@/agent/installProgress";
import type { InstallState } from "@/agent/useAgents";
import type { AgentInfo } from "@/data/agents";
import { texts } from "@/i18n";
import styles from "./InstallDialog.module.css";

const t = texts({
  en: {
    preparing: (name: string) => `Setting up ${name}`,
    updating: (program: string) => `Updating ${program}`,
    downloads: (program: string, by: string) => `Downloading ${program}, the official program ${by}.`,
    installFailed: "Setup didn't finish",
    updateFailed: "The update didn't finish",
    notInstalled: (program: string) => `${program} wasn't installed. Nothing half-done was left on the computer.`,
    keptVersion: (program: string) => `${program} stays on the version it had.`,
    cancel: "Cancel",
    cancelling: "Cancelling…",
    close: "Close",
    tryAgain: "Try again",
  },
  "pt-BR": {
    preparing: (name: string) => `Preparando o ${name}`,
    updating: (program: string) => `Atualizando o ${program}`,
    downloads: (program: string, by: string) => `Baixando o ${program}, o programa oficial ${by}.`,
    installFailed: "A preparação não terminou",
    updateFailed: "A atualização não terminou",
    notInstalled: (program: string) => `O ${program} não foi instalado. Nada pela metade ficou no computador.`,
    keptVersion: (program: string) => `O ${program} continua na versão que tinha.`,
    cancel: "Cancelar",
    cancelling: "Cancelando…",
    close: "Fechar",
    tryAgain: "Tentar de novo",
  },
  es: {
    preparing: (name: string) => `Preparando ${name}`,
    updating: (program: string) => `Actualizando ${program}`,
    downloads: (program: string, by: string) => `Descargando ${program}, el programa oficial ${by}.`,
    installFailed: "La preparación no terminó",
    updateFailed: "La actualización no terminó",
    notInstalled: (program: string) => `${program} no se instaló. No quedó nada a medias en la computadora.`,
    keptVersion: (program: string) => `${program} sigue en la versión que tenía.`,
    cancel: "Cancelar",
    cancelling: "Cancelando…",
    close: "Cerrar",
    tryAgain: "Intentar de nuevo",
  },
});

type Shown = Extract<InstallState, { phase: "running" | "failed" }>;

/**
 * Enquanto baixa, a janela só sai por Cancelar ou pelo fim: assim ninguém troca de IA nem de página no meio.
 * Se falhar, mostra o erro e deixa fechar.
 */
export function InstallDialog({ agent, install, onCancel, onRetry, onClose }: { agent: AgentInfo; install: InstallState; onCancel: () => void; onRetry: () => void; onClose: () => void }) {
  const open = install.phase === "running" || install.phase === "failed";
  // Ao fechar, a janela anima com o último conteúdo em vez de trocar para o estado que a fechou.
  const [shown, setShown] = useState<Shown | null>(null);
  if (open && install !== shown) setShown(install);
  const view = open ? install : shown;
  const running = view?.phase === "running";
  const amount = running ? installAmount(view.event) : null;

  const s = t();
  const title = !view ? "" : view.phase === "failed" ? (view.update ? s.updateFailed : s.installFailed) : view.update ? s.updating(agent.program) : s.preparing(agent.name);
  const description = !view ? "" : view.phase === "failed" ? (view.update ? s.keptVersion(agent.program) : s.notInstalled(agent.program)) : s.downloads(agent.program, agent.by);
  const block = (event: Event) => {
    if (running) event.preventDefault();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next && !running) onClose();
      }}
    >
      <DialogContent
        title={title}
        description={description}
        className={styles.dialog}
        style={{ "--tint": agent.tint } as CSSProperties}
        onEscapeKeyDown={block}
        onPointerDownOutside={block}
        onInteractOutside={block}
        // Foco na janela, não no Cancelar: um Enter ainda segurado do "Preparar" cancelaria a instalação.
        onOpenAutoFocus={event => {
          event.preventDefault();
          (event.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        {view?.phase === "running" && (
          <div className={styles.body}>
            <div className={styles.progress} data-cancelling={view.cancelling || undefined}>
              <Progress value={installProgress(view.event)} label={installLine(view.event, view.cancelling)} showValue />
              {amount && <p className={styles.amount}>{amount}</p>}
            </div>
            <div className={styles.actions}>
              <Button variant="secondary" loading={view.cancelling} onClick={onCancel}>
                {view.cancelling ? s.cancelling : s.cancel}
              </Button>
            </div>
          </div>
        )}
        {view?.phase === "failed" && (
          <div className={styles.body}>
            <Alert tone="danger" title={view.error} />
            <div className={styles.actions}>
              <Button variant="ghost" onClick={onClose}>
                {s.close}
              </Button>
              <Button onClick={onRetry}>{s.tryAgain}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
