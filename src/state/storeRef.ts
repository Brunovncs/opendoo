import { load, reducer, type Loaded, type StoreAction } from "./reducer";
import type { AppState } from "./types";

/** Os motores leem daqui entre renderizações: o loop precisa do estado atual a cada volta. */
let state: AppState | null = null;
let damaged: Loaded["damaged"] = null;
let newer: number | null = null;
const listeners = new Set<(state: AppState) => void>();

function init(): AppState {
  const loaded = load();
  damaged = loaded.damaged;
  newer = loaded.newer ?? null;
  return loaded.state;
}

const get = () => (state ??= init());

export function loadDamage() {
  get();
  return damaged;
}

export function loadedNewer(): number | null {
  get();
  return newer;
}

export function clearLoadDamage() {
  damaged = null;
}

function dispatch(action: StoreAction) {
  const next = reducer(get(), action);
  if (next === state) return;
  state = next;
  for (const listener of listeners) listener(next);
}

const handle = { get, dispatch };

export const store = () => handle;

export function onStoreChange(listener: (state: AppState) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
