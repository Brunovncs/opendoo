import { useRef, useSyncExternalStore, type Dispatch } from "react";
import type { StoreAction } from "./reducer";
import { onStoreChange, store } from "./storeRef";
import type { AppState } from "./types";

export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every(key => Object.prototype.hasOwnProperty.call(b, key) && Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

/** Um seletor que monta um objeto novo a cada chamada passa `isEqual` (`shallowEqual`). */
export function useStoreSelector<T>(select: (state: AppState) => T, isEqual: (a: T, b: T) => boolean = Object.is): T {
  const last = useRef<{ value: T } | null>(null);
  const read = () => {
    const value = select(store().get());
    if (last.current && isEqual(last.current.value, value)) return last.current.value;
    last.current = { value };
    return value;
  };
  return useSyncExternalStore(onStoreChange, read);
}

export function useDispatch(): Dispatch<StoreAction> {
  return store().dispatch;
}
