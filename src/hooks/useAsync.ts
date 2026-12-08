import { useEffect, useState, type DependencyList } from "react";

export type AsyncState<T> = { status: "loading" } | { status: "ok"; value: T } | { status: "failed"; error: unknown };

export function useAsync<T>(run: () => Promise<T>, deps: DependencyList, initial?: T): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>(() => (initial === undefined ? { status: "loading" } : { status: "ok", value: initial }));
  useEffect(() => {
    let current = true;
    run().then(
      value => current && setState({ status: "ok", value }),
      error => current && setState({ status: "failed", error }),
    );
    return () => {
      current = false;
    };
    // Quem chama diz do que a pergunta depende, como num useEffect.
    // oxlint-disable-next-line react/exhaustive-deps
  }, deps);
  return state;
}
