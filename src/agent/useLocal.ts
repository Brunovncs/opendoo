import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalRuntimeId } from "@/data/connections";
import { hardware, probe, type Hardware, type Probe } from "./bridge";
import { friendlyError } from "./errors";

export type ProbeState = { status: "loading" } | { status: "ok"; probe: Probe } | { status: "error"; error: string };

const loading: ProbeState = { status: "loading" };

/** Cada resultado fica com o endereço que o pediu: uma busca atrasada nunca aparece como do atual. */
export function useLocalProbe(runtime: LocalRuntimeId, baseUrl: string) {
  const key = `${runtime}|${baseUrl}`;
  const [entry, setEntry] = useState<{ key: string; state: ProbeState }>({ key: "", state: loading });
  const target = useRef({ runtime, baseUrl, key });
  const latest = useRef<Record<string, number>>({});

  useEffect(() => {
    target.current = { runtime, baseUrl, key };
  }, [runtime, baseUrl, key]);

  const refresh = useCallback(async (): Promise<Probe | null> => {
    const { runtime: r, baseUrl: url, key: k } = target.current;
    const mine = (latest.current[k] ?? 0) + 1;
    latest.current[k] = mine;
    setEntry(e => (e.key === k && e.state.status === "ok" ? e : { key: k, state: loading }));
    const current = () => latest.current[k] === mine && target.current.key === k;
    try {
      const found = await probe(r, url);
      if (current()) setEntry({ key: k, state: { status: "ok", probe: found } });
      return found;
    } catch (error) {
      if (current()) setEntry({ key: k, state: { status: "error", error: friendlyError(error) } });
      return null;
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [key, refresh]);

  return { state: entry.key === key ? entry.state : loading, refresh };
}

export function useHardware() {
  const [info, setInfo] = useState<Hardware | null>(null);
  useEffect(() => {
    let alive = true;
    hardware()
      .then(h => alive && setInfo(h))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return info;
}
