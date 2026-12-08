import { useId, useState } from "react";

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
