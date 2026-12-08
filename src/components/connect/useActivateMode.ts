import type { ExecMode } from "@/data/connections";
import { useDispatch, useStoreSelector } from "@/state/context";
import type { ConnectionPatch } from "@/state/reducer";

export function useActivateMode(mode: ExecMode, onDone?: () => void) {
  const active = useStoreSelector(s => s.connection.mode === mode);
  const dispatch = useDispatch();
  const activate = (connection?: ConnectionPatch) => {
    dispatch({ type: "activateMode", mode, ...(connection ? { connection } : {}) });
    onDone?.();
  };
  return { active, activate };
}
