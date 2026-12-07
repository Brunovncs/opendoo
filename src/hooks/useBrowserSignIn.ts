import { useState } from "react";
import { errorText, isCancelled } from "@/agent/bridge";
import { friendlyError } from "@/agent/errors";

export type SignInState = { phase: "idle" } | { phase: "waiting"; url?: string } | { phase: "failed"; error: string };

/**
 * Entrar pelo navegador (um agente, o OpenRouter): espera com o endereço para abrir de novo, e cancelar não vira erro.
 * `start` recebe quem avisa o endereço; `onSignedIn` roda quando deu certo, já sem a espera. `resetOnCancel` volta
 * ao começo logo ao cancelar, sem esperar o programa confirmar.
 */
export function useBrowserSignIn<A extends unknown[], T>({
  start,
  cancel,
  onSignedIn,
  resetOnCancel = false,
}: {
  start: (onUrl: (url: string) => void, ...args: A) => Promise<T>;
  cancel: () => Promise<unknown>;
  onSignedIn?: (result: T) => unknown;
  resetOnCancel?: boolean;
}) {
  const [state, setState] = useState<SignInState>({ phase: "idle" });

  /** `true` quando o login terminou. */
  const signIn = async (...args: A): Promise<boolean> => {
    setState({ phase: "waiting" });
    try {
      const result = await start(url => setState({ phase: "waiting", url }), ...args);
      setState({ phase: "idle" });
      await onSignedIn?.(result);
      return true;
    } catch (error) {
      const text = errorText(error);
      setState(isCancelled(text) ? { phase: "idle" } : { phase: "failed", error: friendlyError(text) });
      return false;
    }
  };

  const stop = () => {
    void cancel().catch(() => undefined);
    if (resetOnCancel) setState({ phase: "idle" });
  };

  return { state, signIn, cancel: stop };
}
