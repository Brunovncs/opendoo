import type { ReactNode } from "react";
import { Server } from "@keyline-icons/react";
import type { Mcp } from "@/data/types";
import { installLine } from "@/lib/catalogFormat";
import rows from "./layout/rows.module.css";
import { TechDetails } from "./TechDetails";

/**
 * Uma ferramenta (MCP) numa lista: o ícone, o nome, a descrição e, nos detalhes técnicos, o comando que a instala.
 * `title` troca a linha do nome (com quem publica, o selo de verificada); `trailing` vem por último, à direita.
 */
export function McpRow({ mcp, title, trailing }: { mcp: Mcp; title?: ReactNode; trailing?: ReactNode }) {
  return (
    <div className={rows.row}>
      <Server size={20} strokeWidth={1.75} className={rows.rowIcon} aria-hidden="true" />
      <div className={rows.rowMain}>
        {title ?? <span className={rows.rowTitle}>{mcp.name}</span>}
        <span className={rows.rowDetail}>{mcp.description}</span>
        <TechDetails>
          <code>{installLine(mcp)}</code>
        </TechDetails>
      </div>
      {trailing}
    </div>
  );
}
