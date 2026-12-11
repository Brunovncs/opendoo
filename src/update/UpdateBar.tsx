import { useState, type CSSProperties } from "react";
import { Download, RefreshCw, RotateCcw, Sparkles, X } from "@keyline-icons/react";
import { Button } from "@/components/arc/button/button";
import { KeyboardPattern } from "@/components/brand/Brand";
import { texts } from "@/i18n";
import { openLink } from "@/agent/bridge";
import { dismissUnfinished, dismissUpdatedNotice, downloadUpdate, installUpdate, RELEASES_URL, useAppVersion, useInstallBlocker, useUpdateState, type UpdateState } from "./updater";
import { releasesBetween } from "./changelog";
import { WhatsNew } from "./WhatsNew";
import styles from "./UpdateBar.module.css";

const t = texts({
  en: {
    available: (v: string) => `Version ${v} of OpenDoo is available.`,
    update: "Update",
    whatsNew: "What's new",
    later: "Hide until next time",
    updating: (v: string) => `Downloading version ${v}…`,
    updatingPercent: (v: string, p: number) => `Downloading version ${v}… ${p}%`,
    ready: (v: string) => `Version ${v} is ready. Restart OpenDoo to use it.`,
    restart: "Restart now",
    restarting: "Restarting…",
    failed: "The update didn't work.",
    retry: "Try again",
    unfinished: (v: string) => `The update to version ${v} didn't finish.`,
    installer: "Download the installer",
  },
  "pt-BR": {
    available: (v: string) => `A versão ${v} do OpenDoo está disponível.`,
    update: "Atualizar",
    whatsNew: "Ver novidades",
    later: "Esconder até a próxima vez",
    updating: (v: string) => `Baixando a versão ${v}…`,
    updatingPercent: (v: string, p: number) => `Baixando a versão ${v}… ${p}%`,
    ready: (v: string) => `A versão ${v} está pronta. Reinicie o OpenDoo para usar.`,
    restart: "Reiniciar agora",
    restarting: "Reiniciando…",
    failed: "A atualização não deu certo.",
    retry: "Tentar de novo",
    unfinished: (v: string) => `A atualização para a versão ${v} não terminou.`,
    installer: "Baixar o instalador",
  },
  es: {
    available: (v: string) => `La versión ${v} de OpenDoo está disponible.`,
    update: "Actualizar",
    whatsNew: "Ver novedades",
    later: "Ocultar hasta la próxima vez",
    updating: (v: string) => `Descargando la versión ${v}…`,
    updatingPercent: (v: string, p: number) => `Descargando la versión ${v}… ${p}%`,
    ready: (v: string) => `La versión ${v} está lista. Reinicia OpenDoo para usarla.`,
    restart: "Reiniciar ahora",
    restarting: "Reiniciando…",
    failed: "La actualización no funcionó.",
    retry: "Intentar de nuevo",
    unfinished: (v: string) => `La actualización a la versión ${v} no terminó.`,
    installer: "Descargar el instalador",
  },
  fr: {
    available: (v: string) => `La version ${v} d'OpenDoo est disponible.`,
    update: "Mettre à jour",
    whatsNew: "Nouveautés",
    later: "Masquer jusqu'à la prochaine fois",
    updating: (v: string) => `Téléchargement de la version ${v}…`,
    updatingPercent: (v: string, p: number) => `Téléchargement de la version ${v}… ${p} %`,
    ready: (v: string) => `La version ${v} est prête. Redémarrez OpenDoo pour l'utiliser.`,
    restart: "Redémarrer",
    restarting: "Redémarrage…",
    failed: "La mise à jour n'a pas marché.",
    retry: "Réessayer",
    unfinished: (v: string) => `La mise à jour vers la version ${v} n'a pas abouti.`,
    installer: "Télécharger l'installateur",
  },
  "zh-CN": {
    available: (v: string) => `OpenDoo ${v} 版已推出。`,
    update: "更新",
    whatsNew: "新功能",
    later: "下次再提醒",
    updating: (v: string) => `正在下载 ${v} 版…`,
    updatingPercent: (v: string, p: number) => `正在下载 ${v} 版… ${p}%`,
    ready: (v: string) => `${v} 版已就绪。重启 OpenDoo 即可使用。`,
    restart: "立即重启",
    restarting: "正在重启…",
    failed: "更新没有成功。",
    retry: "重试",
    unfinished: (v: string) => `更新到 ${v} 版没有完成。`,
    installer: "下载安装程序",
  },
  ja: {
    available: (v: string) => `OpenDooのバージョン${v}が利用できます。`,
    update: "更新",
    whatsNew: "新機能",
    later: "次回まで隠す",
    updating: (v: string) => `バージョン${v}をダウンロード中…`,
    updatingPercent: (v: string, p: number) => `バージョン${v}をダウンロード中… ${p}%`,
    ready: (v: string) => `バージョン${v}の準備ができました。使うにはOpenDooを再起動してください。`,
    restart: "今すぐ再起動",
    restarting: "再起動中…",
    failed: "更新に失敗しました。",
    retry: "もう一度",
    unfinished: (v: string) => `バージョン${v}への更新が完了しませんでした。`,
    installer: "インストーラーをダウンロード",
  },
});

const percent = (s: Extract<UpdateState, { status: "downloading" }>) => (s.total ? Math.min(100, Math.round((s.received / s.total) * 100)) : null);

/** Escondidos nesta sessão; "disponível" escondido volta quando ficar pronta para reiniciar. */
const hidden = new Set<string>();

export function UpdateBar() {
  const state = useUpdateState();
  const { version, updatedFrom, unfinished } = useAppVersion();
  const blocker = useInstallBlocker();
  const [, rerender] = useState(0);
  const [notesOpen, setNotesOpen] = useState(false);
  const s = t();

  const justUpdated = Boolean(version && updatedFrom);
  const installed = justUpdated ? releasesBetween(updatedFrom!, version!) : [];

  const key = "version" in state ? `${state.status}:${state.version}` : state.status;
  const hide = () => {
    hidden.add(key);
    rerender(n => n + 1);
  };
  const close = hidden.has(key) ? null : (
    <button type="button" className={styles.close} aria-label={s.later} title={s.later} onClick={hide}>
      <X size={14} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );

  let bar: React.ReactNode = null;
  let upcoming: { version: string; notes: string } | null = null;
  if (!hidden.has(key)) {
    switch (state.status) {
      case "available":
        upcoming = state.notes ? { version: state.version, notes: state.notes } : null;
        bar = (
          <div className={styles.bar} role="status">
            <Download size={16} strokeWidth={1.75} className={styles.icon} aria-hidden="true" />
            <span className={styles.text}>{s.available(state.version)}</span>
            <span className={styles.actions}>
              {upcoming && (
                <Button variant="ghost" size="sm" onClick={() => setNotesOpen(true)}>
                  <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />
                  {s.whatsNew}
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => void downloadUpdate()}>
                {s.update}
              </Button>
              {close}
            </span>
          </div>
        );
        break;
      case "downloading": {
        const p = percent(state);
        bar = (
          <div className={styles.bar} data-busy role="status" style={{ "--progress": `${p ?? 0}%` } as CSSProperties}>
            <KeyboardPattern mode="tap" className={styles.keys} />
            <RefreshCw size={16} strokeWidth={1.75} className={`${styles.icon} ${styles.spin}`} aria-hidden="true" />
            <span className={styles.text}>{p === null ? s.updating(state.version) : s.updatingPercent(state.version, p)}</span>
          </div>
        );
        break;
      }
      case "ready":
        bar = (
          <div className={styles.bar} data-ready role="status">
            <KeyboardPattern mode="still" className={styles.keys} />
            <RotateCcw size={16} strokeWidth={1.75} className={styles.icon} aria-hidden="true" />
            <span className={styles.text}>
              {s.ready(state.version)} {blocker && <span className={styles.detail}>{blocker}</span>}
            </span>
            <span className={styles.actions}>
              <Button variant="secondary" size="sm" disabled={Boolean(blocker)} onClick={() => void installUpdate()}>
                {s.restart}
              </Button>
              {close}
            </span>
          </div>
        );
        break;
      case "installing":
        bar = (
          <div className={styles.bar} data-busy role="status">
            <RefreshCw size={16} strokeWidth={1.75} className={`${styles.icon} ${styles.spin}`} aria-hidden="true" />
            <span className={styles.text}>{s.restarting}</span>
          </div>
        );
        break;
      case "error":
        if (state.during === "check") break;
        bar = (
          <div className={styles.bar} data-error role="status">
            <RotateCcw size={16} strokeWidth={1.75} className={styles.icon} aria-hidden="true" />
            <span className={styles.text} title={state.message}>
              {s.failed} <span className={styles.detail}>{state.message}</span>
            </span>
            <span className={styles.actions}>
              <Button variant="secondary" size="sm" onClick={() => void downloadUpdate()}>
                {s.retry}
              </Button>
              {close}
            </span>
          </div>
        );
        break;
    }
  }

  // A atualização de antes fechou o app e ele voltou na mesma versão: leva ao instalador.
  if (!bar && unfinished) {
    bar = (
      <div className={styles.bar} data-error role="status">
        <RotateCcw size={16} strokeWidth={1.75} className={styles.icon} aria-hidden="true" />
        <span className={styles.text}>{s.unfinished(unfinished)}</span>
        <span className={styles.actions}>
          <Button variant="secondary" size="sm" onClick={() => openLink(RELEASES_URL)}>
            {s.installer}
          </Button>
          <button type="button" className={styles.close} aria-label={s.later} title={s.later} onClick={dismissUnfinished}>
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </span>
      </div>
    );
  }

  return (
    <>
      {bar}
      {upcoming && (
        <WhatsNew
          open={notesOpen}
          onOpenChange={setNotesOpen}
          version={upcoming.version}
          releases={[upcoming]}
          action={{ label: s.update, onClick: () => void downloadUpdate() }}
        />
      )}
      {installed.length > 0 && (
        <WhatsNew
          open={justUpdated}
          onOpenChange={open => {
            if (!open) dismissUpdatedNotice();
          }}
          version={version!}
          from={updatedFrom!}
          releases={installed}
        />
      )}
    </>
  );
}
