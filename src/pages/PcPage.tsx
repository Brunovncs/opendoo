import { PcNowView } from "@/components/PcNowView";
import { navigate } from "@/lib/router";
import { useCommands } from "@/state/commands";
import { modeStatus } from "@/state/connection";
import { useStoreSelector } from "@/state/context";
import page from "@/components/layout/page.module.css";

export function PcPage() {
  const aiReady = useStoreSelector(s => modeStatus(s.connection) === "ready");
  const { runAction } = useCommands();
  return (
    <div className={page.stack}>
      <PcNowView aiReady={aiReady} onConnect={() => navigate({ name: "connect" })} onAnalyze={() => runAction("analisar-pc")} onNotNow={() => navigate({ name: "home" })} />
    </div>
  );
}
