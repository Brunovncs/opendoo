import type { CSSProperties } from "react";
import type { AgentInfo } from "@/data/agents";
import styles from "./AgentLogo.module.css";

/** Ladrilho claro: logos de uma cor só são pretos e somem no tema escuro. */
export function AgentLogo({ agent, size, live = false, busy = false }: { agent: AgentInfo; size?: number; live?: boolean; busy?: boolean }) {
  const style = { "--tint": agent.tint, ...(size !== undefined && { "--size": `${size}px` }) } as CSSProperties;
  return (
    <span className={styles.logo} data-live={live} data-busy={busy} style={style} aria-hidden="true">
      <img src={agent.logo} alt="" draggable={false} />
      {agent.programLogo && (size === undefined || size >= 32) && (
        <span className={styles.program}>
          <img src={agent.programLogo} alt="" draggable={false} />
        </span>
      )}
    </span>
  );
}
