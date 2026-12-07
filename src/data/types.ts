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

/** Os grupos de ferramentas que o próprio OpenDoo serve como MCP (`opendoo --mcp <grupo>`, em src-tauri). */
type BuiltinGroup = "pc" | "net" | "files" | "docs" | "printers" | "link" | "calendar" | "guide" | "find" | "organize" | "backup";

/**
 * Como o OpenDoo roda o MCP no app desktop. `npm`: um pacote público com `npx -y <package>`, numa versão fixada.
 * `builtin`: um grupo de ferramentas do próprio OpenDoo, sem baixar nada. Argumentos e variáveis aceitam {data},
 * {home}, {downloads}, {documents} e {desktop}.
 */
type McpRuntime =
  | {
      kind: "npm";
      package: string;
      /** Versão principal mínima do Node.js, a que o pacote declara em `engines` na versão fixada. Abaixo dela o OpenDoo não roda o MCP. */
      node: number;
      args?: string[];
      env?: Record<string, string>;
      /** As únicas ferramentas entregues ao modelo. Sem isto, todas as que o MCP anunciar. */
      offer?: string[];
    }
  | { kind: "builtin"; group: BuiltinGroup; args?: string[]; offer?: string[] };

/** Um servidor MCP que uma ação usa. Todos rodam de verdade no app desktop. */
export interface Mcp {
  id: string;
  name: string;
  publisher: string;
  verified: boolean;
  description: string;
  tools: string[];
  runtime: McpRuntime;
  /** Ferramentas que só leem, para MCPs que não informam `readOnlyHint`. As outras pedem confirmação. */
  readOnly?: string[];
  /** O que aparece na conversa enquanto cada ferramenta roda, no lugar do nome técnico dela. */
  labels?: Record<string, string>;
}

export type Tone = "success" | "warning" | "danger" | "neutral";

/**
 * Um bloco visual na conversa, no lugar de mais uma linha de "usei a ferramenta tal": montado do resultado de uma
 * ferramenta. Ou só se lê (`ReadVisual`), ou a pessoa usa (`UseVisual`: passos, próxima ação, arquivos, escolha).
 */
export type Visual = ReadVisual | UseVisual;

/** Blocos de leitura: medidores, a divisão do disco, uma lista curta, um veredito... */
export type ReadVisual =
  | { type: "meters"; title: string; items: { label: string; percent: number; caption: string; tone?: Tone }[] }
  | { type: "breakdown"; title: string; caption?: string; unit: string; segments: { label: string; value: number; tone?: Tone | "accent" | "free" }[] }
  | { type: "list"; title: string; caption?: string; items: { label: string; meta?: string; badge?: string; tone?: Tone }[] }
  | { type: "verdict"; tone: Tone; title: string; detail: string }
  /** Colunas para contagens no tempo (telas azuis por mês) ou comparações curtas. */
  | { type: "bars"; title: string; caption?: string; items: { label: string; value: number; display?: string; tone?: Tone }[] }
  /** Previsão por dia: máxima e mínima, chance de chuva e o tempo em uma palavra. */
  | { type: "forecast"; title: string; caption?: string; days: { label: string; max: number; min: number; rain?: number; rainMm?: number; sky: Sky }[] }
  /** Números soltos em blocos pequenos, cada um com o rótulo embaixo: o resumo do PC, o placar da segurança, o Wi-Fi. */
  | { type: "facts"; title: string; caption?: string; items: { label: string; value: string; detail?: string; tone?: Tone }[] }
  /** Tabela curta (códigos de erro, DNS, drivers). O selo, se houver, fecha a linha. */
  | { type: "table"; title: string; caption?: string; columns: string[]; rows: { cells: string[]; badge?: string; tone?: Tone }[] }
  /** Uma marca por ocorrência nos últimos `days` dias até `end` (AAAA-MM-DD), uma faixa por tipo de evento. */
  | { type: "timeline"; title: string; caption?: string; days: number; end: string; series: { label: string; tone: Tone; dates: string[] }[] }
  /** O caminho até a internet: cada ligação entre dois pontos respondeu, demorou, falhou ou nem foi testada. */
  | { type: "path"; title: string; caption?: string; nodes: { label: string; meta?: string }[]; links: ("ok" | "slow" | "bad" | "unknown")[] }
  /** Barras deitadas na mesma escala, para comparar (contratado, ligação do Wi-Fi, medido). */
  | { type: "scale"; title: string; caption?: string; items: { label: string; value: number; display: string; tone?: Tone }[] };

/** Blocos de usar: ficam com a conversa por perto (o passo que os montou e se dá para clicar agora). */
export type UseVisual = GuideVisual | ChoiceVisual;

/**
 * Blocos que a pessoa usa, e não só lê: passos para marcar e responder se resolveu, a próxima ação para começar e
 * arquivos encontrados para mostrar na pasta ou abrir.
 */
export type GuideVisual =
  | { type: "steps"; title: string; items: { label: string; detail?: string }[]; question?: string }
  | { type: "next"; items: { actionId: string; reason: string }[] }
  | { type: "found"; title: string; caption?: string; items: FoundItem[] };

export interface FoundItem {
  path: string;
  name: string;
  place: string;
  meta: string;
  /** Na Lixeira: só dá para restaurar por lá. */
  recycled?: boolean;
  badge?: string;
}

/**
 * De onde vem o bloco de escolha e o que o botão faz: no agenticdisk, aplicar o plano `planId`; nas ferramentas de
 * arquivos, mandar para a Lixeira, arrumar Downloads ou copiar o backup, no MCP que montou o bloco (`mcpId`: o
 * file-scout ou um MCP estreito, que nunca sobe a Lixeira).
 */
type ChoiceSource = { source: "agenticdisk"; planId: string } | { source: "files"; kind: ChoiceFilesKind; mcpId: string };

export type ChoiceFilesKind = "recycle" | "organize" | "backup";

/**
 * Um plano em que a pessoa marca o que fazer: marcar é responder as perguntas do plano e aprovar a lista. `tiles`
 * desenha cada item do tamanho do espaço que ocupa (planos de espaço); `list`, uma linha por item, para o que não tem
 * tamanho e precisa de explicação (ajustes, programas, drivers).
 */
export type ChoiceVisual = ChoiceSource & ChoiceBody;

export interface ChoiceBody {
  type: "choice";
  goal: string;
  layout: "tiles" | "list";
  groups: ChoiceGroup[];
  /**
   * Para onde vai a cópia do backup (files_backup_plan): o botão só copia se o marcado couber no espaço livre. Sem
   * destino que exista, ou no próprio disco do Windows (que a formatação apaga), o bloco não copia.
   */
  destination?: { path: string; exists: boolean; freeGb?: number; note?: string; windowsDisk?: boolean };
}

export interface ChoiceGroup {
  title: string;
  hint?: string;
  tone: "success" | "warning" | "accent" | "neutral";
  /** Arquivos da pessoa: cada um se marca sozinho, sem "Marcar todos". */
  personal?: boolean;
  items: ChoiceItem[];
  /** O que só a pessoa resolve fora do OpenDoo (a pasta Downloads): aparece, mas não se marca. */
  info?: { label: string; meta?: string; gb?: number }[];
}

export interface ChoiceItem {
  id: string;
  label: string;
  meta?: string;
  gb?: number;
  /** O tamanho é do disco virtual inteiro: quanto volta só se sabe depois. */
  upTo?: boolean;
  /** O agenticdisk não roda: vira um script para a pessoa rodar (comando externo ou administrador). */
  script?: boolean;
  admin?: boolean;
  checked: boolean;
  badge?: string;
  badgeTone?: Tone;
  /** Onde o item está, quando o nome sozinho não basta ("Documentos › TCC"). Aparece embaixo do nome no bloco. */
  place?: string;
  /** Arrumar Downloads: os arquivos do grupo e a pasta para onde eles vão (files_move). */
  files?: string[];
  to?: string;
}

export type Sky = "sun" | "partly" | "cloud" | "fog" | "drizzle" | "rain" | "storm" | "snow";

/**
 * Algo que a ação precisa pedir à pessoa no meio da execução. `secret` é uma senha: fica só na memória da tela,
 * nunca vai para o estado nem para o modelo, e é conferida no Have I Been Pwned por k-anonimato (só os 5 primeiros
 * caracteres do SHA-1 saem do computador). `message` é um texto para escrever ou colar: uma mensagem suspeita, um
 * link, uma pergunta.
 */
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
  /** Passos específicos que o prompt pede ao agente, além da instalação e das regras de segurança. */
  steps: string[];
  /** O que a ação pode ver e fazer, em linguagem simples, como as permissões de um app de celular. */
  can: string[];
  /**
   * O que ela nunca faz, além de mudar algo sem confirmação (que vale para todas e a tela já mostra). Só o que o
   * OpenDoo garante: a pasta do MCP, o modo só leitura, o que é enviado.
   */
  never: string[];
  tags: string[];
  /**
   * Pedido feito antes de a IA começar. Um texto (`message`: um link, uma mensagem suspeita, um caminho) entra no
   * prompt como dado. Uma senha (`secret`) é pedida pela ferramenta password_check e nunca chega à IA.
   */
  input?: InputField;
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  actionIds: string[];
}
