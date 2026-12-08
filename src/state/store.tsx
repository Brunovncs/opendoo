import { useEffect, type ReactNode } from "react";
import { useStoreSelector } from "./context";
import { startPersisting } from "./persist";

export function StoreProvider({ children }: { children: ReactNode }) {
  const theme = useStoreSelector(s => s.settings.theme);
  const accent = useStoreSelector(s => s.settings.accent);

  useEffect(startPersisting, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.accent = accent;
  }, [theme, accent]);

  return children;
}
