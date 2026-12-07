import { ChevronRight } from "@keyline-icons/react";
import { actionById } from "@/data/catalog";
import { formatWhen } from "@/lib/format";
import { href } from "@/lib/router";
import rows from "@/components/layout/rows.module.css";
import { ActionIcon } from "./ActionIcon";
import { RunStatusBadge } from "./RunStatusBadge";
import type { RunSummary } from "./runSummary";

/** Execuções em linhas que levam à conversa, no histórico. Os recentes da home têm a própria linha do tempo. */
export function RunList({ runs, now }: { runs: RunSummary[]; now: number }) {
  return (
    <div className={rows.group}>
      {runs.map(run => {
        const action = run.actionId ? actionById.get(run.actionId) : undefined;
        return (
          <a key={run.id} className={`${rows.row} ${rows.rowLink}`} href={href({ name: "run", id: run.id })}>
            <ActionIcon name={action?.icon ?? "chat"} className={rows.rowIcon} />
            <span className={rows.rowMain}>
              <span className={rows.rowTitle}>{run.title}</span>
              <span className={rows.rowDetail}>{formatWhen(run.startedAt, now)}</span>
            </span>
            <RunStatusBadge status={run.status} />
            <ChevronRight size={16} strokeWidth={1.75} className={rows.rowIcon} aria-hidden="true" />
          </a>
        );
      })}
    </div>
  );
}
