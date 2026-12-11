import { RefreshCw } from "@keyline-icons/react";
import { desktop } from "@/agent/bridge";
import { Button } from "@/components/arc/button/button";
import { Switch } from "@/components/arc/switch/switch";
import { TitleWithInfo } from "@/components/InfoTip";
import { texts } from "@/i18n";
import { useDispatch, useStoreSelector } from "@/state/context";
import page from "@/components/layout/page.module.css";
import rows from "@/components/layout/rows.module.css";
import { canCheck, checkForUpdate, downloadUpdate, installUpdate, useAppVersion, useUpdateState, type UpdateState } from "./updater";
import styles from "./UpdateSettings.module.css";

const t = texts({
  en: {
    checking: "Checking…",
    latestNamed: (v: string) => `${v} is the latest version.`,
    latest: "You're on the latest version.",
    available: (v: string) => `Version ${v} is available.`,
    downloading: (v: string) => `Downloading version ${v}…`,
    ready: (v: string) => `Version ${v} is ready. Restart OpenDoo to use it.`,
    installing: "Restarting to update…",
    checkFailed: (m: string) => `Couldn't check: ${m}`,
    updateFailed: (m: string) => `Couldn't update: ${m}`,
    using: (v: string) => `You're using OpenDoo ${v}.`,
    title: "Updates",
    info: "OpenDoo looks for a new version when it opens and every 30 minutes, without sending anything about you. It only installs updates signed by OpenDoo.",
    check: "Check for updates",
    updateTo: (v: string) => `Update to ${v}`,
    restart: "Restart and update",
    retry: "Try again",
    checkNow: "Check now",
  },
  "pt-BR": {
    checking: "Verificando…",
    latestNamed: (v: string) => `A ${v} é a versão mais recente.`,
    latest: "Você está na versão mais recente.",
    available: (v: string) => `A versão ${v} está disponível.`,
    downloading: (v: string) => `Baixando a versão ${v}…`,
    ready: (v: string) => `A versão ${v} está pronta. Reinicie o OpenDoo para usar.`,
    installing: "Reiniciando para atualizar…",
    checkFailed: (m: string) => `Não foi possível verificar: ${m}`,
    updateFailed: (m: string) => `Não foi possível atualizar: ${m}`,
    using: (v: string) => `Você está usando o OpenDoo ${v}.`,
    title: "Atualizações",
    info: "O OpenDoo procura versão nova ao abrir e a cada 30 minutos, sem enviar nada sobre você. Só instala atualizações assinadas pelo OpenDoo.",
    check: "Procurar atualizações",
    updateTo: (v: string) => `Atualizar para a ${v}`,
    restart: "Reiniciar e atualizar",
    retry: "Tentar de novo",
    checkNow: "Verificar agora",
  },
  es: {
    checking: "Buscando…",
    latestNamed: (v: string) => `La ${v} es la versión más reciente.`,
    latest: "Tienes la versión más reciente.",
    available: (v: string) => `La versión ${v} está disponible.`,
    downloading: (v: string) => `Descargando la versión ${v}…`,
    ready: (v: string) => `La versión ${v} está lista. Reinicia OpenDoo para usarla.`,
    installing: "Reiniciando para actualizar…",
    checkFailed: (m: string) => `No se pudo buscar: ${m}`,
    updateFailed: (m: string) => `No se pudo actualizar: ${m}`,
    using: (v: string) => `Estás usando OpenDoo ${v}.`,
    title: "Actualizaciones",
    info: "OpenDoo busca una versión nueva al abrir y cada 30 minutos, sin enviar nada sobre ti. Solo instala actualizaciones firmadas por OpenDoo.",
    check: "Buscar actualizaciones",
    updateTo: (v: string) => `Actualizar a la ${v}`,
    restart: "Reiniciar y actualizar",
    retry: "Intentar de nuevo",
    checkNow: "Buscar ahora",
  },
  fr: {
    checking: "Vérification…",
    latestNamed: (v: string) => `${v} est la dernière version.`,
    latest: "Vous avez la dernière version.",
    available: (v: string) => `La version ${v} est disponible.`,
    downloading: (v: string) => `Téléchargement de la version ${v}…`,
    ready: (v: string) => `La version ${v} est prête. Redémarrez OpenDoo pour l'utiliser.`,
    installing: "Redémarrage pour la mise à jour…",
    checkFailed: (m: string) => `Vérification impossible : ${m}`,
    updateFailed: (m: string) => `Mise à jour impossible : ${m}`,
    using: (v: string) => `Vous utilisez OpenDoo ${v}.`,
    title: "Mises à jour",
    info: "OpenDoo cherche une nouvelle version à l'ouverture et toutes les 30 minutes, sans rien envoyer sur vous. Il n'installe que les mises à jour signées par OpenDoo.",
    check: "Rechercher des mises à jour",
    updateTo: (v: string) => `Passer à la ${v}`,
    restart: "Redémarrer et mettre à jour",
    retry: "Réessayer",
    checkNow: "Vérifier",
  },
  "zh-CN": {
    checking: "正在检查…",
    latestNamed: (v: string) => `${v} 是最新版本。`,
    latest: "你用的是最新版本。",
    available: (v: string) => `${v} 版已推出。`,
    downloading: (v: string) => `正在下载 ${v} 版…`,
    ready: (v: string) => `${v} 版已就绪。重启 OpenDoo 即可使用。`,
    installing: "正在重启以完成更新…",
    checkFailed: (m: string) => `无法检查：${m}`,
    updateFailed: (m: string) => `无法更新：${m}`,
    using: (v: string) => `你正在使用 OpenDoo ${v}。`,
    title: "更新",
    info: "OpenDoo 会在打开时以及每 30 分钟检查一次新版本，不会发送任何关于你的信息。它只安装由 OpenDoo 签名的更新。",
    check: "检查更新",
    updateTo: (v: string) => `更新到 ${v}`,
    restart: "重启并更新",
    retry: "重试",
    checkNow: "立即检查",
  },
  ja: {
    checking: "確認中…",
    latestNamed: (v: string) => `${v}が最新バージョンです。`,
    latest: "最新バージョンを使っています。",
    available: (v: string) => `バージョン${v}が利用できます。`,
    downloading: (v: string) => `バージョン${v}をダウンロード中…`,
    ready: (v: string) => `バージョン${v}の準備ができました。使うにはOpenDooを再起動してください。`,
    installing: "更新のために再起動しています…",
    checkFailed: (m: string) => `確認できませんでした：${m}`,
    updateFailed: (m: string) => `更新できませんでした：${m}`,
    using: (v: string) => `OpenDoo ${v}を使っています。`,
    title: "更新",
    info: "OpenDooは起動時と30分ごとに新しいバージョンを確認します。あなたについての情報は何も送りません。OpenDooが署名した更新だけをインストールします。",
    check: "更新を確認",
    updateTo: (v: string) => `${v}に更新`,
    restart: "再起動して更新",
    retry: "もう一度",
    checkNow: "今すぐ確認",
  },
});

function statusLine(state: UpdateState, version: string | null): string {
  const s = t();
  switch (state.status) {
    case "checking":
      return s.checking;
    case "upToDate":
      return version ? s.latestNamed(version) : s.latest;
    case "available":
      return s.available(state.version);
    case "downloading":
      return s.downloading(state.version);
    case "ready":
      return s.ready(state.version);
    case "installing":
      return s.installing;
    case "error":
      return state.during === "check" ? s.checkFailed(state.message) : s.updateFailed(state.message);
    default:
      return version ? s.using(version) : "";
  }
}

export function UpdateSettings() {
  const checkUpdates = useStoreSelector(s => s.settings.checkUpdates);
  const dispatch = useDispatch();
  const state = useUpdateState();
  const { version } = useAppVersion();
  const s = t();
  if (!desktop) return null;

  return (
    <section className={page.section} aria-labelledby="updates">
      <TitleWithInfo
        id="updates"
        className={page.sectionTitle}
        title={s.title}
        info={s.info}
      />
      <div className={rows.group}>
        <div className={rows.row}>
          <div className={rows.rowMain}>
            <span className={rows.rowTitle}>{s.check}</span>
            <span className={rows.rowDetail}>{statusLine(state, version)}</span>
          </div>
          <Switch checked={checkUpdates} onCheckedChange={on => dispatch({ type: "updateSettings", settings: { checkUpdates: on } })} aria-label={s.check} />
        </div>
        {state.status === "available" && state.notes && (
          <div className={rows.row}>
            <p className={styles.notes}>{state.notes}</p>
          </div>
        )}
      </div>
      <div className={styles.actions}>
        {state.status === "available" && <Button onClick={() => void downloadUpdate()}>{s.updateTo(state.version)}</Button>}
        {state.status === "ready" && <Button onClick={() => void installUpdate()}>{s.restart}</Button>}
        {state.status === "error" && state.during !== "check" && <Button onClick={() => void downloadUpdate()}>{s.retry}</Button>}
        <Button variant="secondary" loading={state.status === "checking"} disabled={!canCheck(state) && state.status !== "checking"} onClick={() => void checkForUpdate(true)}>
          <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
          {s.checkNow}
        </Button>
      </div>
    </section>
  );
}
