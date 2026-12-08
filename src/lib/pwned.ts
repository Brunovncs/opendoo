import { locale, texts } from "@/i18n";

const t = texts({
  en: {
    serviceError: (status: number) => `The breach service responded ${status}.`,
    clean: "It didn't show up in any known breach.",
    found: (count: string, n: number) => `It showed up ${count} ${n === 1 ? "time" : "times"} in breaches.`,
  },
  "pt-BR": {
    serviceError: (status: number) => `O serviço de vazamentos respondeu ${status}.`,
    clean: "Não apareceu em nenhum vazamento conhecido.",
    found: (count: string, n: number) => `Apareceu ${count} ${n === 1 ? "vez" : "vezes"} em vazamentos.`,
  },
  es: {
    serviceError: (status: number) => `El servicio de filtraciones respondió ${status}.`,
    clean: "No apareció en ninguna filtración conocida.",
    found: (count: string, n: number) => `Apareció ${count} ${n === 1 ? "vez" : "veces"} en filtraciones.`,
  },
});

/** k-anonimato: só os 5 primeiros caracteres do SHA-1 saem do computador. */
export async function pwnedCount(password: string, signal?: AbortSignal): Promise<number> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
  const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  const prefix = hex.slice(0, 5);
  const suffix = hex.slice(5);
  const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, { signal });
  if (!response.ok) throw new Error(t().serviceError(response.status));
  for (const line of (await response.text()).split("\n")) {
    const [hash, count] = line.trim().split(":");
    if (hash === suffix) return Number(count) || 0;
  }
  return 0;
}

export function pwnedOutcome(count: number): { tone: "success" | "danger"; text: string } {
  if (count === 0) return { tone: "success", text: t().clean };
  return { tone: "danger", text: t().found(count.toLocaleString(locale()), count) };
}
