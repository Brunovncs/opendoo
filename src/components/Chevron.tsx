import { ChevronDown } from "@keyline-icons/react";
import styles from "./Chevron.module.css";

/**
 * A seta de abrir e fechar: aberta, aponta para cima. `speed="fast"` gira na duração curta. A cor e o hover ficam
 * com quem usa, pela `className`.
 */
export function Chevron({ open, size = 16, speed, className }: { open: boolean; size?: number; speed?: "fast"; className?: string }) {
  return (
    <ChevronDown
      size={size}
      strokeWidth={1.75}
      className={className ? `${styles.chevron} ${className}` : styles.chevron}
      data-open={open}
      data-speed={speed}
      aria-hidden="true"
    />
  );
}
