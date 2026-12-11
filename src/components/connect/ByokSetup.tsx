import { useState } from "react";
import { KeyRound } from "@keyline-icons/react";
import { cloudKeyDelete, cloudKeySave } from "@/agent/bridge";
import { friendlyError } from "@/agent/errors";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { PasswordField } from "@/components/arc/password-field/password-field";
import { Select } from "@/components/arc/select/select";
import { byokProviders, type ByokProvider } from "@/data/connections";
import { texts } from "@/i18n";
import { useDispatch, useStoreSelector } from "@/state/context";
import { CloudModelPicker } from "./CloudModelPicker";
import { ActiveNote, SetupTitle } from "./SetupParts";
import { useActivateMode } from "./useActivateMode";
import setup from "./setup.module.css";

const t = texts({
  en: {
    byokTitle: "My API key",
    byokInfo: "Billing goes straight to your account with the provider. The key stays in Windows Credential Manager, never in OpenDoo.",
    byokSaved: (provider: string, last4: string) => `${provider} API, key ending in ${last4}.`,
    useMyKey: "Use my key",
    removeKey: "Remove key",
    provider: "Provider",
    apiKey: "API key",
    showKey: "Show key",
    hideKey: "Hide key",
    keyRejected: "Key not accepted",
    checkAndSave: "Check and save",
  },
  "pt-BR": {
    byokTitle: "Minha chave de API",
    byokInfo: "A cobrança vai direto para a sua conta no provedor. A chave fica no cofre de senhas do Windows, nunca no OpenDoo.",
    byokSaved: (provider: string, last4: string) => `API ${provider}, chave terminada em ${last4}.`,
    useMyKey: "Usar minha chave",
    removeKey: "Remover chave",
    provider: "Provedor",
    apiKey: "Chave de API",
    showKey: "Mostrar chave",
    hideKey: "Esconder chave",
    keyRejected: "Chave não aceita",
    checkAndSave: "Conferir e salvar",
  },
  es: {
    byokTitle: "Mi clave de API",
    byokInfo: "El cobro va directo a tu cuenta con el proveedor. La clave queda en el Administrador de credenciales de Windows, nunca en OpenDoo.",
    byokSaved: (provider: string, last4: string) => `API de ${provider}, clave terminada en ${last4}.`,
    useMyKey: "Usar mi clave",
    removeKey: "Quitar clave",
    provider: "Proveedor",
    apiKey: "Clave de API",
    showKey: "Mostrar clave",
    hideKey: "Ocultar clave",
    keyRejected: "Clave no aceptada",
    checkAndSave: "Verificar y guardar",
  },
  fr: {
    byokTitle: "Ma clé d'API",
    byokInfo: "La facturation va directement sur votre compte chez le fournisseur. La clé reste dans le Gestionnaire d'identification de Windows, jamais dans OpenDoo.",
    byokSaved: (provider: string, last4: string) => `API ${provider}, clé se terminant par ${last4}.`,
    useMyKey: "Utiliser ma clé",
    removeKey: "Supprimer la clé",
    provider: "Fournisseur",
    apiKey: "Clé d'API",
    showKey: "Afficher la clé",
    hideKey: "Masquer la clé",
    keyRejected: "Clé refusée",
    checkAndSave: "Vérifier et enregistrer",
  },
  "zh-CN": {
    byokTitle: "我的 API 密钥",
    byokInfo: "费用直接记到你在服务商的账号上。密钥保存在 Windows 凭据管理器里，绝不会存在 OpenDoo 里。",
    byokSaved: (provider: string, last4: string) => `${provider} API，密钥尾号 ${last4}。`,
    useMyKey: "使用我的密钥",
    removeKey: "移除密钥",
    provider: "服务商",
    apiKey: "API 密钥",
    showKey: "显示密钥",
    hideKey: "隐藏密钥",
    keyRejected: "密钥未被接受",
    checkAndSave: "检查并保存",
  },
  ja: {
    byokTitle: "自分のAPIキー",
    byokInfo: "料金はプロバイダーのあなたのアカウントに直接請求されます。キーはWindowsの資格情報マネージャーに保存され、OpenDooには保存されません。",
    byokSaved: (provider: string, last4: string) => `${provider} API、末尾が${last4}のキー。`,
    useMyKey: "自分のキーを使う",
    removeKey: "キーを削除",
    provider: "プロバイダー",
    apiKey: "APIキー",
    showKey: "キーを表示",
    hideKey: "キーを隠す",
    keyRejected: "キーが受け付けられませんでした",
    checkAndSave: "確認して保存",
  },
});

export function ByokSetup({ onDone }: { onDone?: () => void }) {
  const saved = useStoreSelector(s => s.connection.byok);
  const dispatch = useDispatch();
  const { active, activate } = useActivateMode("byok", onDone);
  const [provider, setProvider] = useState<ByokProvider>(saved?.provider ?? "anthropic");
  const [key, setKey] = useState("");
  const [form, setForm] = useState<{ status: "editing"; error?: string } | { status: "checking" }>({ status: "editing" });
  const expected = byokProviders.find(p => p.value === provider)!;
  const error = form.status === "editing" ? form.error : undefined;

  async function save() {
    if (form.status === "checking") return;
    const trimmed = key.trim();
    if (!trimmed) return;
    setForm({ status: "checking" });
    try {
      const { last4 } = await cloudKeySave(provider, trimmed);
      dispatch({ type: "updateConnection", connection: { byok: { provider, last4, model: null } } });
      setKey("");
      setForm({ status: "editing" });
    } catch (reason) {
      setForm({ status: "editing", error: friendlyError(reason) });
    }
  }

  const s = t();

  const remove = () => {
    if (saved) void cloudKeyDelete(saved.provider).catch(() => undefined);
    dispatch({ type: "disconnectMode", mode: "byok" });
  };

  return (
    <div className={setup.panel}>
      <SetupTitle title={s.byokTitle} info={s.byokInfo} />
      {saved ? (
        <>
          <ActiveNote>{s.byokSaved(byokProviders.find(p => p.value === saved.provider)?.label ?? saved.provider, saved.last4)}</ActiveNote>
          <div className={setup.field}>
            <CloudModelPicker
              provider={saved.provider}
              value={saved.model}
              onChange={model => dispatch({ type: "updateConnection", connection: { byok: { ...saved, model } } })}
            />
          </div>
          <div className={setup.actions}>
            {!active && (
              <Button disabled={!saved.model} onClick={() => activate()}>
                {s.useMyKey}
              </Button>
            )}
            <Button variant="ghost" onClick={remove}>
              {s.removeKey}
            </Button>
          </div>
        </>
      ) : (
        <div className={setup.form}>
          <Select label={s.provider} options={byokProviders.map(p => ({ value: p.value, label: p.label }))} value={provider} onValueChange={v => setProvider(v as ByokProvider)} />
          <PasswordField
            label={s.apiKey}
            placeholder={`${expected.prefix}...`}
            value={key}
            autoComplete="off"
            messages={{ showPassword: s.showKey, hidePassword: s.hideKey }}
            disabled={form.status === "checking"}
            onChange={event => {
              setKey(event.target.value);
              setForm({ status: "editing" });
            }}
          />
          {error && (
            <Alert tone="danger" title={s.keyRejected}>
              {error}
            </Alert>
          )}
          <div className={setup.actions}>
            <Button loading={form.status === "checking"} disabled={!key.trim()} onClick={() => void save()}>
              <KeyRound size={16} strokeWidth={1.75} aria-hidden="true" />
              {s.checkAndSave}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
