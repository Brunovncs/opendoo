import type { ExecMode } from "@/data/connections";
import { AgentSetup } from "./agents/AgentSetup";
import { ProviderSetup } from "./connect/ProviderSetup";

/** Passo de configuração de um modo de execução. Chama `onDone` quando o modo fica ativo. */
export function ModeSetup({ mode, onDone }: { mode: ExecMode; onDone?: () => void }) {
  return mode === "external" ? <AgentSetup onDone={onDone} /> : <ProviderSetup mode={mode} onDone={onDone} />;
}
