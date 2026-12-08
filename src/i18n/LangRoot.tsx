import { Fragment, type ReactNode } from "react";
import { useLang } from "./index";

/** Remonta a árvore ao trocar o idioma: as telas com estado local também voltam no idioma novo. */
export function LangRoot({ children }: { children: ReactNode }) {
  const lang = useLang();
  return <Fragment key={lang}>{children}</Fragment>;
}
