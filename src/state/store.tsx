import { useEffect, type ReactNode } from "react";
import { useStoreSelector } from "./context";
import { startPersisting } from "./persist";

/**
 * Não assina o estado inteiro: cada tela lê só o que usa com `useStoreSelector`. Aqui ficam os efeitos do app todo, a
 * gravação no armazenamento e o tema.
 */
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
