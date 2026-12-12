import { historyFilesFailed, runIdOf, runKey, savedRunIds, setHistoryStore, type KeyValueStore } from "@/state/storage";
import { historyLoad, historyWrite } from "./bridge";

interface HistoryIo {
  load: () => Promise<Record<string, string>>;
  write: (put: Record<string, string>, remove: string[]) => Promise<void>;
}

const isQuota = (error: unknown) => error instanceof DOMException && (error.name === "QuotaExceededError" || error.code === 22);

/**
 * As conversas em arquivos (src-tauri/src/history.rs), o resto no `localStorage` (decisão 41). Lê da memória, que o
 * disco espelha; cada gravação vai para o Rust na mesma ordem, e uma que falhou volta na próxima.
 */
export class RunFiles implements KeyValueStore {
  private readonly dirty = new Map<string, string | null>();
  private chain: Promise<void> = Promise.resolve();
  private queued = false;

  private readonly files: Map<string, string>;
  private readonly base: KeyValueStore;
  private readonly io: HistoryIo;

  constructor(files: Map<string, string>, base: KeyValueStore, io: HistoryIo) {
    this.files = files;
    this.base = base;
    this.io = io;
  }

  private keys(): string[] {
    const keys: string[] = [];
    for (let i = 0; i < this.base.length; i++) {
      const key = this.base.key(i);
      if (key !== null && runIdOf(key) === null) keys.push(key);
    }
    for (const id of this.files.keys()) keys.push(runKey(id));
    return keys;
  }

  get length() {
    return this.keys().length;
  }

  key(index: number) {
    return this.keys()[index] ?? null;
  }

  getItem(key: string) {
    const id = runIdOf(key);
    return id === null ? this.base.getItem(key) : (this.files.get(id) ?? null);
  }

  setItem(key: string, value: string) {
    const id = runIdOf(key);
    if (id === null) return this.setBase(key, value);
    this.files.set(id, value);
    this.dirty.set(id, value);
    this.schedule();
  }

  /** A cópia antiga no `localStorage` sai junto: senão a conversa apagada voltaria na próxima abertura. */
  removeItem(key: string) {
    const id = runIdOf(key);
    if (id !== null) {
      this.files.delete(id);
      this.dirty.set(id, null);
      this.schedule();
    }
    this.base.removeItem(key);
  }

  /** As cópias antigas das conversas, já conferidas nos arquivos, saem antes de faltar espaço para o resto. */
  private setBase(key: string, value: string) {
    try {
      this.base.setItem(key, value);
    } catch (error) {
      const copies = savedRunIds(this.base).filter(id => this.files.has(id));
      if (!isQuota(error) || !copies.length) throw error;
      for (const id of copies) this.base.removeItem(runKey(id));
      this.base.setItem(key, value);
    }
  }

  private schedule() {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      void this.flush();
    });
  }

  flush(): Promise<void> {
    this.chain = this.chain.then(() => this.send());
    return this.chain;
  }

  private async send() {
    if (!this.dirty.size) return;
    const batch = new Map(this.dirty);
    this.dirty.clear();
    const put: Record<string, string> = {};
    const remove: string[] = [];
    for (const [id, text] of batch) {
      if (text === null) remove.push(id);
      else put[id] = text;
    }
    try {
      await this.io.write(put, remove);
    } catch {
      for (const [id, text] of batch) if (!this.dirty.has(id)) this.dirty.set(id, text);
      historyFilesFailed();
    }
  }
}

/**
 * Antes da primeira leitura do estado. As conversas que estão só no `localStorage` (a primeira abertura desta versão,
 * ou uma volta a uma versão anterior) vão para os arquivos e são lidas de volta; com qualquer diferença ou erro, o app
 * fica no `localStorage`, como antes. A cópia antiga fica, para quem voltar à versão anterior.
 */
export async function openHistory(io: HistoryIo = { load: historyLoad, write: historyWrite }, base: KeyValueStore = localStorage): Promise<RunFiles | null> {
  try {
    let files = await io.load();
    const pending: Record<string, string> = {};
    for (const id of savedRunIds(base)) {
      const text = base.getItem(runKey(id));
      if (text !== null && files[id] === undefined) pending[id] = text;
    }
    if (Object.keys(pending).length) {
      await io.write(pending, []);
      files = await io.load();
      if (Object.entries(pending).some(([id, text]) => files[id] !== text)) return null;
    }
    const store = new RunFiles(new Map(Object.entries(files)), base, io);
    setHistoryStore(store, () => store.flush());
    return store;
  } catch {
    return null;
  }
}
