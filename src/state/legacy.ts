import { LEGACY_PREFIX } from "./storageKeys";

/** Importado antes de todos em main.tsx: as chaves `doable:` mudam de nome antes de qualquer leitura. */
const OLD = LEGACY_PREFIX;
const NEW = "opendoo:";

export function migrateLegacyStorage(storage: Storage) {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k): k is string => k?.startsWith(OLD) === true);
  for (const key of keys) {
    const value = storage.getItem(key);
    const target = NEW + key.slice(OLD.length);
    // No histórico, os passos do próprio app eram marcados com a origem "doable".
    if (value !== null && storage.getItem(target) === null) storage.setItem(target, value.replaceAll('"source":"doable"', '"source":"opendoo"'));
    storage.removeItem(key);
  }
}

try {
  migrateLegacyStorage(localStorage);
} catch {
  // Sem armazenamento (ou cheio): o app abre e avisa como sempre avisou.
}
