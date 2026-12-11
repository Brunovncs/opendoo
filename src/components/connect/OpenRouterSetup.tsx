import { LogIn } from "@keyline-icons/react";
import { cloudKeyDelete, openRouterCredits, openRouterSignIn, openRouterSignInCancel } from "@/agent/bridge";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Select } from "@/components/arc/select/select";
import { useAsync } from "@/hooks/useAsync";
import { useBrowserSignIn } from "@/hooks/useBrowserSignIn";
import { formatUsd } from "@/lib/format";
import { texts } from "@/i18n";
import { useDispatch, useStoreSelector } from "@/state/context";
import { monthSpend } from "@/state/metering";
import { CloudModelPicker } from "./CloudModelPicker";
import { ActiveNote, SetupTitle } from "./SetupParts";
import { SignInWaiting } from "./SignInWaiting";
import { useActivateMode } from "./useActivateMode";
import setup from "./setup.module.css";

const t = texts({
  en: {
    openRouterTitle: "My OpenRouter account",
    openRouterInfo: "You sign in with your own account, and each conversation is paid from your OpenRouter credits. The key stays in Windows Credential Manager.",
    connected: (last4: string | null | undefined) => `Connected${last4 ? `, key ending in ${last4}` : ""}.`,
    capLabel: "Monthly spending cap in OpenDoo",
    capDetail: "OpenDoo adds up the cost OpenRouter reports on each answer and stops running when it reaches the cap.",
    noCap: "No cap",
    useOpenRouter: "Use OpenRouter",
    disconnect: "Disconnect",
    continueInBrowser: "Continue in your browser and authorize OpenDoo…",
    signInFailed: "Couldn't sign in",
    signIn: "Sign in with OpenRouter",
    spentMonth: (usd: string) => `${usd} spent by OpenDoo this month`,
    accountCredit: (usd: string) => `${usd} of credit in the account`,
    keyRemaining: (usd: string) => `${usd} left in this key's limit`,
  },
  "pt-BR": {
    openRouterTitle: "Minha conta OpenRouter",
    openRouterInfo: "Você entra com a sua conta, e cada conversa sai dos seus créditos no OpenRouter. A chave fica no cofre de senhas do Windows.",
    connected: (last4: string | null | undefined) => `Conectada${last4 ? `, chave terminada em ${last4}` : ""}.`,
    capLabel: "Teto de gasto por mês no OpenDoo",
    capDetail: "O OpenDoo soma o custo que o OpenRouter informa em cada resposta e para de rodar quando chegar no teto.",
    noCap: "Sem teto",
    useOpenRouter: "Usar o OpenRouter",
    disconnect: "Desconectar",
    continueInBrowser: "Continue no navegador e autorize o OpenDoo…",
    signInFailed: "Não deu para entrar",
    signIn: "Entrar com o OpenRouter",
    spentMonth: (usd: string) => `${usd} gastos pelo OpenDoo este mês`,
    accountCredit: (usd: string) => `${usd} de crédito na conta`,
    keyRemaining: (usd: string) => `${usd} restantes no limite desta chave`,
  },
  es: {
    openRouterTitle: "Mi cuenta de OpenRouter",
    openRouterInfo: "Entras con tu propia cuenta, y cada conversación se paga con tus créditos de OpenRouter. La clave queda en el Administrador de credenciales de Windows.",
    connected: (last4: string | null | undefined) => `Conectada${last4 ? `, clave terminada en ${last4}` : ""}.`,
    capLabel: "Tope de gasto mensual en OpenDoo",
    capDetail: "OpenDoo suma el costo que OpenRouter informa en cada respuesta y deja de ejecutar cuando llega al tope.",
    noCap: "Sin tope",
    useOpenRouter: "Usar OpenRouter",
    disconnect: "Desconectar",
    continueInBrowser: "Continúa en el navegador y autoriza a OpenDoo…",
    signInFailed: "No se pudo entrar",
    signIn: "Entrar con OpenRouter",
    spentMonth: (usd: string) => `${usd} gastados por OpenDoo este mes`,
    accountCredit: (usd: string) => `${usd} de crédito en la cuenta`,
    keyRemaining: (usd: string) => `${usd} restantes en el límite de esta clave`,
  },
  fr: {
    openRouterTitle: "Mon compte OpenRouter",
    openRouterInfo: "Vous vous connectez avec votre propre compte, et chaque conversation est payée avec vos crédits OpenRouter. La clé reste dans le Gestionnaire d'identification de Windows.",
    connected: (last4: string | null | undefined) => `Connecté${last4 ? `, clé se terminant par ${last4}` : ""}.`,
    capLabel: "Plafond de dépenses mensuel dans OpenDoo",
    capDetail: "OpenDoo additionne le coût qu'OpenRouter indique à chaque réponse et s'arrête quand il atteint le plafond.",
    noCap: "Sans plafond",
    useOpenRouter: "Utiliser OpenRouter",
    disconnect: "Déconnecter",
    continueInBrowser: "Continuez dans le navigateur et autorisez OpenDoo…",
    signInFailed: "Connexion impossible",
    signIn: "Se connecter avec OpenRouter",
    spentMonth: (usd: string) => `${usd} dépensés par OpenDoo ce mois-ci`,
    accountCredit: (usd: string) => `${usd} de crédit sur le compte`,
    keyRemaining: (usd: string) => `${usd} restants dans la limite de cette clé`,
  },
  "zh-CN": {
    openRouterTitle: "我的 OpenRouter 账号",
    openRouterInfo: "你用自己的账号登录，每次对话都从你的 OpenRouter 额度中扣费。密钥保存在 Windows 凭据管理器里。",
    connected: (last4: string | null | undefined) => `已连接${last4 ? `，密钥尾号 ${last4}` : ""}。`,
    capLabel: "OpenDoo 每月花费上限",
    capDetail: "OpenDoo 会累加 OpenRouter 在每次回答中报告的费用，达到上限后就停止运行。",
    noCap: "不设上限",
    useOpenRouter: "使用 OpenRouter",
    disconnect: "断开连接",
    continueInBrowser: "请在浏览器中继续并授权 OpenDoo…",
    signInFailed: "无法登录",
    signIn: "用 OpenRouter 登录",
    spentMonth: (usd: string) => `OpenDoo 本月已花费 ${usd}`,
    accountCredit: (usd: string) => `账号余额 ${usd}`,
    keyRemaining: (usd: string) => `此密钥的限额还剩 ${usd}`,
  },
  ja: {
    openRouterTitle: "自分のOpenRouterアカウント",
    openRouterInfo: "自分のアカウントでサインインし、会話ごとの料金はOpenRouterのクレジットから支払われます。キーはWindowsの資格情報マネージャーに保存されます。",
    connected: (last4: string | null | undefined) => `接続済み${last4 ? `（末尾が${last4}のキー）` : ""}。`,
    capLabel: "OpenDooでの月間支出上限",
    capDetail: "OpenDooは、OpenRouterが回答ごとに報告する費用を合計し、上限に達すると実行を止めます。",
    noCap: "上限なし",
    useOpenRouter: "OpenRouterを使う",
    disconnect: "接続を解除",
    continueInBrowser: "ブラウザーで続けて、OpenDooを承認してください…",
    signInFailed: "サインインできませんでした",
    signIn: "OpenRouterでサインイン",
    spentMonth: (usd: string) => `今月OpenDooが使った額：${usd}`,
    accountCredit: (usd: string) => `アカウントのクレジット：${usd}`,
    keyRemaining: (usd: string) => `このキーの上限の残り：${usd}`,
  },
});

const caps = [null, 1, 2, 5, 10, 20, 50];

export function OpenRouterSetup({ onDone }: { onDone?: () => void }) {
  const connection = useStoreSelector(s => s.connection);
  const dispatch = useDispatch();
  const { active, activate } = useActivateMode("openrouter", onDone);
  const account = connection.openrouter;
  const patch = (change: Partial<typeof account>) => dispatch({ type: "updateConnection", connection: { openrouter: { ...account, ...change } } });
  const login = useBrowserSignIn({
    start: onUrl =>
      openRouterSignIn(event => {
        if (event.type === "url") onUrl(event.url);
      }),
    cancel: openRouterSignInCancel,
    onSignedIn: ({ last4 }) => patch({ connected: true, last4 }),
  });

  const s = t();

  const disconnect = () => {
    void cloudKeyDelete("openrouter").catch(() => undefined);
    dispatch({ type: "disconnectMode", mode: "openrouter" });
  };

  return (
    <div className={setup.panel}>
      <SetupTitle title={s.openRouterTitle} info={s.openRouterInfo} />
      {account.connected ? (
        <>
          <ActiveNote>{s.connected(account.last4)}</ActiveNote>
          <Credits spent={monthSpend(connection)} />
          <div className={setup.field}>
            <CloudModelPicker provider="openrouter" value={account.model} onChange={model => patch({ model })} />
          </div>
          <div className={setup.field}>
            <Select
              label={s.capLabel}
              description={s.capDetail}
              options={caps.map(cap => ({ value: String(cap), label: cap === null ? s.noCap : formatUsd(cap) }))}
              value={String(account.monthlyCap)}
              onValueChange={v => patch({ monthlyCap: v === "null" ? null : Number(v) })}
            />
          </div>
          <div className={setup.actions}>
            {!active && (
              <Button disabled={!account.model} onClick={() => activate()}>
                {s.useOpenRouter}
              </Button>
            )}
            <Button variant="ghost" onClick={disconnect}>
              {s.disconnect}
            </Button>
          </div>
        </>
      ) : login.state.phase === "waiting" ? (
        <SignInWaiting className={setup.form} text={s.continueInBrowser} url={login.state.url} onCancel={login.cancel} />
      ) : (
        <div className={setup.form}>
          {login.state.phase === "failed" && (
            <Alert tone="danger" title={s.signInFailed}>
              {login.state.error}
            </Alert>
          )}
          <div className={setup.actions}>
            <Button onClick={() => void login.signIn()}>
              <LogIn size={16} strokeWidth={1.75} aria-hidden="true" />
              {s.signIn}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Credits({ spent }: { spent: number }) {
  const credits = useAsync(openRouterCredits, []);
  const s = t();
  const parts = [s.spentMonth(formatUsd(spent))];
  if (credits.status === "ok") {
    const { scope, remaining } = credits.value;
    if (scope === "account" && remaining !== null) parts.push(s.accountCredit(formatUsd(remaining)));
    else if (remaining !== null) parts.push(s.keyRemaining(formatUsd(remaining)));
  }
  return <p className={setup.note}>{parts.join(" · ")}</p>;
}
