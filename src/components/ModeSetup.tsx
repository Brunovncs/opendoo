import type { ExecMode } from "@/data/connections";
import { AgentSetup } from "./agents/AgentSetup";
import { ProviderSetup } from "./connect/ProviderSetup";

export function ModeSetup({ mode, onDone }: { mode: ExecMode; onDone?: () => void }) {
  return mode === "external" ? <AgentSetup onDone={onDone} /> : <ProviderSetup mode={mode} onDone={onDone} />;
}
