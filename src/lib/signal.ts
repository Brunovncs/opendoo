import { useSyncExternalStore } from "react";

/**
 * Um valor do app inteiro fora do React, com quem escuta: o idioma, a operação da IA local, o aviso de gravação. As
 * telas leem com `use()`; o resto, com `get()` e `subscribe()`. `set` com o mesmo valor não avisa ninguém.
 */
export interface Signal<T> {
  get: () => T;
  set: (next: T) => void;
  subscribe: (listener: () => void) => () => void;
  use: () => T;
}

export function createSignal<T>(initial: T): Signal<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  const get = () => value;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return {
    get,
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, get),
  };
}
