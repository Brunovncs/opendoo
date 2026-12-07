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
});

/** A chave de API da pessoa num provedor: conferida e guardada no cofre do Windows, depois o modelo. */
export function ByokSetup({ onDone }: { onDone?: () => void }) {
  const saved = useStoreSelector(s => s.connection.byok);
  const dispatch = useDispatch();
  const { active, activate } = useActivateMode("byok", onDone);
  const [provider, setProvider] = useState<ByokProvider>(saved?.provider ?? "anthropic");
  const [key, setKey] = useState("");
  // Ou a pessoa está digitando (talvez com a chave recusada), ou a chave está sendo conferida com o provedor.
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
