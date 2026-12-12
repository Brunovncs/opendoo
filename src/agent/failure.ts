import { failureOf as commandFailure, type ChatEvent, type CmdFailure, type FailCause } from "./bridge";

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
  "blocked",
  "nodeMissing",
  "storage",
  "permission",
  "unknown",
]);

const isFailCause = (value: unknown): value is FailCause =>
  typeof value === "object" && value !== null && typeof (value as { kind?: unknown }).kind === "string" && KINDS.has((value as { kind: string }).kind);

export function causeOf(value: object): FailCause | null {
  const cause = (value as { cause?: unknown }).cause;
  return isFailCause(cause) ? cause : null;
}

export type Failure = CmdFailure;

/** Uma variante de causa que este app ainda não conhece vale como sem causa. */
export function failureOf(error: unknown): Failure {
  const failure = commandFailure(error);
  return { ...failure, cause: isFailCause(failure.cause) ? failure.cause : null };
}

export type RetryingEvent = Extract<ChatEvent, { type: "retrying" }>;
