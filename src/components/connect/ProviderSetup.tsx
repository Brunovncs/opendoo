import type { ExecMode } from "@/data/connections";
import { LocalSetup } from "../local/LocalSetup";
import { ByokSetup } from "./ByokSetup";
import { OpenRouterSetup } from "./OpenRouterSetup";

export type ProviderMode = Exclude<ExecMode, "external">;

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
