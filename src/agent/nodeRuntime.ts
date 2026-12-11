import type { Mcp } from "@/data/types";
import { locale, texts } from "@/i18n";
import { uid } from "@/lib/uid";
import type { InstallEvent } from "./bridge";
import { alive, append, update, type Control } from "./control";
import { friendlyError } from "./errors";
import { installAmount, installLine, installProgress } from "./installProgress";
import { port } from "./port";

const t = texts({
  en: {
    preparing: "Preparing the tools",
    ready: "Tools ready",
    failed: "Couldn't prepare the tools",
    retry: (reason: string) => `${reason} OpenDoo tries again on the next action.`,
  },
  "pt-BR": {
    preparing: "Preparando as ferramentas",
    ready: "Ferramentas prontas",
    failed: "Não deu para preparar as ferramentas",
    retry: (reason: string) => `${reason} O OpenDoo tenta de novo na próxima ação.`,
  },
  es: {
    preparing: "Preparando las herramientas",
    ready: "Herramientas listas",
    failed: "No se pudieron preparar las herramientas",
    retry: (reason: string) => `${reason} OpenDoo lo intenta de nuevo en la próxima acción.`,
  },
  fr: {
    preparing: "Préparation des outils",
    ready: "Outils prêts",
    failed: "Impossible de préparer les outils",
    retry: (reason: string) => `${reason} OpenDoo réessaiera à la prochaine action.`,
  },
  "zh-CN": {
    preparing: "正在准备工具",
    ready: "工具已就绪",
    failed: "无法准备工具",
    retry: (reason: string) => `${reason} OpenDoo 会在下一个操作时重试。`,
  },
  ja: {
    preparing: "ツールを準備しています",
    ready: "ツールの準備ができました",
    failed: "ツールを準備できませんでした",
    retry: (reason: string) => `${reason} OpenDoo は次のアクションでもう一度試します。`,
  },
});

/** Os MCPs do npm rodam no Node.js que o OpenDoo baixa sozinho; os embutidos não precisam dele. */
export const needsNode = (mcp: Mcp) => mcp.runtime.kind === "npm";

/** Adianta o download para a primeira ação não esperar; uma falha aqui fica para a ação tentar de novo. */
export function prefetchNode(): void {
  port()
    .nodePrepare(() => undefined)
    .catch(() => undefined);
}

/**
 * Pronto, o caso comum, não mostra nada. Baixando, um passo mostra o andamento, e `onWait` deixa quem chamou
 * mostrar logo abaixo o que espera por ele. Falhou: um passo de erro só, com o motivo, e devolve false.
 */
export async function ensureNode(control: Control, onWait?: () => void): Promise<boolean> {
  let stepId: string | null = null;
  let started = 0;
  const show = (event: InstallEvent) => {
    if (!alive(control)) return;
    const fields = { detail: installAmount(event) ?? installLine(event, false), progress: installProgress(event) };
    if (stepId) {
      update(control.runId, stepId, { type: "stepUpdate", ...fields });
      return;
    }
    stepId = uid("step");
    started = Date.now();
    append(control.runId, { id: stepId, kind: "step", label: t().preparing, status: "running", ...fields });
    onWait?.();
  };
  try {
    await port().nodePrepare(show);
    if (stepId && alive(control)) update(control.runId, stepId, { type: "stepDone", label: t().ready, detail: seconds(Date.now() - started) });
    return true;
  } catch (error) {
    if (!alive(control)) return false;
    const detail = t().retry(withoutRetry(friendlyError(error)));
    if (stepId) update(control.runId, stepId, { type: "stepFailed", label: t().failed, detail });
    else append(control.runId, { id: uid("step"), kind: "step", label: t().failed, detail, status: "error" });
    return false;
  }
}

/** As mensagens do download pedem para tentar de novo, com o detalhe técnico no fim; aqui quem tenta é o OpenDoo. */
const withoutRetry = (reason: string) => reason.replace(/\s*(Try again|Tente de novo|Inténtalo de nuevo)\b[^.]*\.(\s*\([^)]*\))?\s*$/u, "");

const seconds = (ms: number) => `${(ms / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} s`;
