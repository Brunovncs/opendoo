import { failureOf as commandFailure, type ChatEvent, type CmdFailure, type FailCause } from "./bridge";

/** Por que um comando, uma resposta ou uma execução falhou, como o Rust classifica (`src/bindings/FailCause.ts`). */
export type { FailCause };

export type FailKind = FailCause["kind"];

const KINDS: ReadonlySet<string> = new Set<FailKind>([
  "auth",
  "credits",
  "rateLimit",
  "usageLimit",
  "down",
  "network",
  "timeout",
  "stalled",
  "contextTooLong",
  "noModel",
  "noTools",
  "moderation",
  "cutOff",
  "interrupted",
  "emptyAnswer",
  "notInstalled",
  "nodeMissing",
  "storage",
  "permission",
  "unknown",
]);

const isFailCause = (value: unknown): value is FailCause =>
  typeof value === "object" && value !== null && typeof (value as { kind?: unknown }).kind === "string" && KINDS.has((value as { kind: string }).kind);

/** A causa que veio junto de um resultado (`ChatOutcome`, `RunOutcome`), se o Rust já a manda. */
export function causeOf(value: object): FailCause | null {
  const cause = (value as { cause?: unknown }).cause;
  return isFailCause(cause) ? cause : null;
}

/** Uma falha de comando já desmontada: o texto, a causa e a referência curta (`http/429`, `os/2`). */
export type Failure = CmdFailure;

/** O `failureOf` do bridge, com a causa conferida: uma variante que este app ainda não conhece vale como sem causa. */
export function failureOf(error: unknown): Failure {
  const failure = commandFailure(error);
  return { ...failure, cause: isFailCause(failure.cause) ? failure.cause : null };
}

/** O evento que o Rust manda antes de tentar de novo um pedido que falhou (`ChatEvent::Retrying`). */
export type RetryingEvent = Extract<ChatEvent, { type: "retrying" }>;
