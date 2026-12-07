import type { ExecMode } from "@/data/connections";
import { LocalSetup } from "../local/LocalSetup";
import { ByokSetup } from "./ByokSetup";
import { OpenRouterSetup } from "./OpenRouterSetup";

/** Os modos em que o OpenDoo fala direto com o modelo, sem um agente no meio. */
export type ProviderMode = Exclude<ExecMode, "external">;

/** Configuração de um modo sem agente (IA local, OpenRouter, chave de API). Chama `onDone` quando o modo fica ativo. */
export function ProviderSetup({ mode, onDone }: { mode: ProviderMode; onDone?: () => void }) {
  switch (mode) {
    case "local":
      return <LocalSetup onDone={onDone} />;
    case "openrouter":
      return <OpenRouterSetup onDone={onDone} />;
    case "byok":
      return <ByokSetup onDone={onDone} />;
  }
}
