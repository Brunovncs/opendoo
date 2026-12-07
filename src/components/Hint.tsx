import type { ReactElement } from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import tooltip from "@/components/arc/tooltip/tooltip.module.css";
import styles from "./Hint.module.css";

/**
 * A dica do Arc, com o visual dele, mas que aparece quase na hora: o Tooltip do Arc espera 250 ms e não deixa mudar.
 * Para rótulos curtos, como os ícones da barra lateral recolhida.
 */
export function Hint({ content, side = "top", children }: { content: string; side?: "top" | "bottom" | "left" | "right"; children: ReactElement }) {
  return (
    <TooltipPrimitive.Provider delayDuration={60} skipDelayDuration={300}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content className={`${tooltip.tooltip} ${styles.hint}`} side={side} sideOffset={8} collisionPadding={12}>
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
