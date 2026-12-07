import { useId, useState } from "react";

/**
 * Um botão que abre e fecha um painel logo abaixo: o estado e os atributos que ligam um ao outro para o leitor de tela
 * (`aria-expanded`, `aria-controls`). `buttonProps` vai no botão; `panelProps`, no painel.
 */
export function useDisclosure(initial: boolean | (() => boolean) = false) {
  const [open, setOpen] = useState(initial);
  const panelId = useId();
  return {
    open,
    setOpen,
    buttonProps: { "aria-expanded": open, "aria-controls": panelId, onClick: () => setOpen(v => !v) },
    panelProps: { id: panelId },
  };
}
