export type CategoryId =
  | "computador"
  | "internet"
  | "arquivos"
  | "seguranca"
  | "financas"
  | "trabalho"
  | "casa"
  | "viagem"
  | "compras";

export interface Category {
  id: CategoryId;
  name: string;
}

type BuiltinGroup = "pc" | "net" | "files" | "docs" | "printers" | "link" | "calendar" | "guide" | "find" | "organize" | "backup" | "web" | "weather";

/** Argumentos e variáveis aceitam {data}, {home}, {downloads}, {documents} e {desktop}. */
type McpRuntime =
  | {
      kind: "npm";
      package: string;
      /** Versão principal mínima do Node.js (`engines` do pacote na versão fixada). */
      node: number;
      args?: string[];
      env?: Record<string, string>;
      /** Sem isto, o modelo recebe todas as ferramentas do MCP. */
      offer?: string[];
    }
  | { kind: "builtin"; group: BuiltinGroup; args?: string[]; offer?: string[] };

export interface Mcp {
  id: string;
  name: string;
  publisher: string;
  verified: boolean;
  description: string;
  tools: string[];
  runtime: McpRuntime;
  /** Para MCPs sem `readOnlyHint`; as outras ferramentas pedem confirmação. */
  readOnly?: string[];
  /**
   * Só leem, mas contatam um endereço que a IA escolhe: um cartão com o endereço a cada chamada, sem "permitir tudo".
   * Nunca em `readOnly`: o endereço pode levar para fora o que a IA leu.
   */
  asks?: string[];
  labels?: Record<string, string>;
}

export type Tone = "success" | "warning" | "danger" | "neutral";

export type Visual = ReadVisual | UseVisual;

export type ReadVisual =
  | { type: "meters"; title: string; items: { label: string; percent: number; caption: string; tone?: Tone }[] }
  | { type: "breakdown"; title: string; caption?: string; unit: string; segments: { label: string; value: number; tone?: Tone | "accent" | "free" }[] }
  | { type: "list"; title: string; caption?: string; items: { label: string; meta?: string; badge?: string; tone?: Tone }[] }
  | { type: "verdict"; tone: Tone; title: string; detail: string }
  | { type: "bars"; title: string; caption?: string; items: { label: string; value: number; display?: string; tone?: Tone }[] }
  | { type: "forecast"; title: string; caption?: string; days: { label: string; max: number; min: number; rain?: number; rainMm?: number; sky: Sky }[] }
  | { type: "facts"; title: string; caption?: string; items: { label: string; value: string; detail?: string; tone?: Tone }[] }
  | { type: "table"; title: string; caption?: string; columns: string[]; rows: { cells: string[]; badge?: string; tone?: Tone }[] }
  /** `end` em AAAA-MM-DD. */
  | { type: "timeline"; title: string; caption?: string; days: number; end: string; series: { label: string; tone: Tone; dates: string[] }[] }
  | { type: "path"; title: string; caption?: string; nodes: { label: string; meta?: string }[]; links: ("ok" | "slow" | "bad" | "unknown")[] }
  | { type: "scale"; title: string; caption?: string; items: { label: string; value: number; display: string; tone?: Tone }[] };

export type UseVisual = GuideVisual | ChoiceVisual;

export type GuideVisual =
  | { type: "steps"; title: string; items: { label: string; detail?: string }[]; question?: string }
  | { type: "next"; items: { actionId: string; reason: string }[] }
  | { type: "found"; title: string; caption?: string; items: FoundItem[] };

export interface FoundItem {
  path: string;
  name: string;
  place: string;
  meta: string;
  recycled?: boolean;
  badge?: string;
}

/** `mcpId`: o MCP que montou o bloco (file-scout ou um estreito, que nunca sobe a Lixeira). */
type ChoiceSource = { source: "agenticdisk"; planId: string } | { source: "files"; kind: ChoiceFilesKind; mcpId: string };

export type ChoiceFilesKind = "recycle" | "organize" | "backup";

export type ChoiceVisual = ChoiceSource & ChoiceBody;

export interface ChoiceBody {
  type: "choice";
  goal: string;
  layout: "tiles" | "list";
  groups: ChoiceGroup[];
  /** O botão só copia se couber no espaço livre e o destino não for o disco do Windows. */
  destination?: { path: string; exists: boolean; freeGb?: number; note?: string; windowsDisk?: boolean };
}

export interface ChoiceGroup {
  title: string;
  hint?: string;
  tone: "success" | "warning" | "accent" | "neutral";
  /** Arquivos da pessoa: cada um se marca sozinho, sem "Marcar todos". */
  personal?: boolean;
  items: ChoiceItem[];
  info?: { label: string; meta?: string; gb?: number }[];
}

export interface ChoiceItem {
  id: string;
  label: string;
  meta?: string;
  gb?: number;
  upTo?: boolean;
  script?: boolean;
  admin?: boolean;
  checked: boolean;
  badge?: string;
  badgeTone?: Tone;
  place?: string;
  stays?: string;
  files?: string[];
  to?: string;
}

export type Sky = "sun" | "partly" | "cloud" | "fog" | "drizzle" | "rain" | "storm" | "snow";

/** `secret` fica só na memória da tela: nunca vai para o estado nem para o modelo. */
export interface InputField {
  kind: "secret" | "message";
  title: string;
  detail: string;
  label: string;
  placeholder?: string;
  submitLabel: string;
  note: string;
}

export interface Action {
  id: string;
  name: string;
  summary: string;
  description: string;
  category: CategoryId;
  icon: string;
  publisher: string;
  verified: boolean;
  mcps: string[];
  steps: string[];
  can: string[];
  never: string[];
  tags: string[];
  input?: InputField;
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  actionIds: string[];
}
