import { useEffect, useState } from "react";
import { prefetchNode } from "@/agent/nodeRuntime";
import { startNotifications } from "@/agent/notify";
import { Shell } from "@/components/Shell";
import { useRoute } from "@/lib/router";
import { ActionDetail } from "@/pages/ActionDetail";
import { CollectionDetail } from "@/pages/CollectionDetail";
import { Connect } from "@/pages/Connect";
import { History } from "@/pages/History";
import { Home } from "@/pages/Home";
import { Library } from "@/pages/Library";
import { Marketplace } from "@/pages/Marketplace";
import { PcPage } from "@/pages/PcPage";
import { RunPage } from "@/pages/RunPage";
import { Settings } from "@/pages/Settings";
import { Welcome } from "@/pages/Welcome";
import { modeStatus } from "@/state/connection";
import { useStoreSelector } from "@/state/context";
import { useAutoUpdate } from "@/update/updater";

export function App() {
  const route = useRoute();
  const checkUpdates = useStoreSelector(s => s.settings.checkUpdates);
  const onboarded = useStoreSelector(s => s.onboarded);
  const noMode = useStoreSelector(s => s.connection.mode === null);
  const aiReady = useStoreSelector(s => modeStatus(s.connection) === "ready");
  useAutoUpdate(checkUpdates);
  useEffect(() => startNotifications(), []);
  // Ao abrir e quando a IA fica pronta: a primeira ação já encontra as ferramentas prontas.
  useEffect(() => {
    if (aiReady) prefetchNode();
  }, [aiReady]);

  // Decidido uma vez ao abrir: uma conta que caiu no meio do uso não tira a pessoa de onde está.
  const [setup, setSetup] = useState(() => noMode || !onboarded);
  if (setup || !onboarded) return <Welcome onDone={() => setSetup(false)} />;

  return (
    <Shell route={route}>
      {route.name === "home" && <Home />}
      {route.name === "marketplace" && <Marketplace tab={route.tab} />}
      {route.name === "action" && <ActionDetail key={route.id} id={route.id} />}
      {route.name === "collection" && <CollectionDetail key={route.id} id={route.id} />}
      {route.name === "run" && <RunPage key={route.id} id={route.id} />}
      {route.name === "library" && <Library />}
      {route.name === "history" && <History />}
      {route.name === "settings" && <Settings />}
      {route.name === "connect" && <Connect />}
      {route.name === "pc" && <PcPage />}
    </Shell>
  );
}
