import type { InstallEvent } from "@/agent/bridge";
import { formatSize } from "@/lib/format";
import { texts } from "@/i18n";

const t = texts({
  en: {
    resolving: "Looking for the latest version…",
    downloading: "Downloading…",
    amount: (received: string, total: string) => `${received} of ${total}`,
    verifying: "Checking the download…",
    extracting: "Installing…",
    checking: "Testing the program…",
    stopping: "Stopping…",
  },
  "pt-BR": {
    resolving: "Procurando a versão mais nova…",
    downloading: "Baixando…",
    amount: (received: string, total: string) => `${received} de ${total}`,
    verifying: "Conferindo o download…",
    extracting: "Instalando…",
    checking: "Testando o programa…",
    stopping: "Parando…",
  },
  es: {
    resolving: "Buscando la versión más reciente…",
    downloading: "Descargando…",
    amount: (received: string, total: string) => `${received} de ${total}`,
    verifying: "Comprobando la descarga…",
    extracting: "Instalando…",
    checking: "Probando el programa…",
    stopping: "Deteniendo…",
  },
});

/** Nunca chega a 100: a barra cheia só vem com o programa testado, e aí a janela já fechou. */
export function installProgress(event: InstallEvent | null): number {
  switch (event?.phase) {
    case undefined:
    case "resolving":
      return 0;
    case "downloading":
      return event.total ? Math.min(event.received / event.total, 1) * 90 : 45;
    case "verifying":
    case "extracting":
      return 95;
    case "checking":
      return 99;
  }
}

/** A fase muda poucas vezes; os bytes, a cada 150 ms, por isso ficam fora do rótulo animado da barra. */
export function installLine(event: InstallEvent | null, cancelling: boolean): string {
  const s = t();
  if (cancelling) return s.stopping;
  switch (event?.phase) {
    case undefined:
    case "resolving":
      return s.resolving;
    case "downloading":
      return s.downloading;
    case "verifying":
      return s.verifying;
    case "extracting":
      return s.extracting;
    case "checking":
      return s.checking;
  }
}

export function installAmount(event: InstallEvent | null): string | null {
  if (event?.phase !== "downloading") return null;
  const received = formatSize(event.received);
  return event.total ? t().amount(received, formatSize(event.total)) : received;
}
