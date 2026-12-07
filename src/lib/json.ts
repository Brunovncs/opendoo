/** Leitura defensiva do JSON que as ferramentas devolvem: um campo ausente ou com outro tipo vira o vazio do tipo. */

export const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Só os itens que são objetos. */
export const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object") : []);

export const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Como `num`, mas ausente continua ausente: "0 Mbps" e "não medido" são coisas diferentes. */
export const opt = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export const str = (v: unknown) => (typeof v === "string" ? v : "");

export const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
