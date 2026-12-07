import { allLangs, texts } from "@/i18n";

const t = texts({
  en: { heading: "## Proposed changes" },
  "pt-BR": { heading: "## Mudanças propostas" },
  es: { heading: "## Cambios propuestos" },
});

/**
 * O título da seção em que o agente lista o que quer mudar, no idioma do app. O OpenDoo transforma a lista num pedido
 * de confirmação.
 */
export const proposalHeading = () => t().heading;

/** Os títulos nos três idiomas: uma conversa começada em outro idioma continua reconhecida. */
const headings = () => allLangs(t).map(x => x.heading.toLowerCase());

const ITEM = /^([-*•+]|\d+[.)])\s+/;
const RULE = /^([-*_])(\s*\1){2,}\s*$/;

/**
 * As mudanças que o agente propôs, uma por item. No Claude Code, aprovar esta lista libera escrita, então só entra o
 * que está diretamente sob o cabeçalho da proposta: a lista acaba no primeiro título, linha divisória ou parágrafo
 * depois dela, e um texto entre o cabeçalho e o primeiro item anula a lista inteira (melhor não pedir nada do que
 * pedir o que o agente não propôs). Linhas recuadas logo depois de um item continuam esse item.
 *
 * Casos (entrada -> saída):
 * - "## Mudanças propostas\n- A\n- B" -> ["A", "B"]
 * - "## Mudanças propostas\n\n1. A\n2) B\n" -> ["A", "B"]
 * - "## Mudanças propostas\n- A\n\n## Observações\n- C" -> ["A"]
 * - "## Mudanças propostas\n- A\nObservações:\n- C" -> ["A"]
 * - "## Mudanças propostas\n- A\n\nDepois disso, rode:\n- C" -> ["A"]
 * - "## Mudanças propostas\n- A\n\n- B" -> ["A", "B"] (lista com linha em branco entre os itens)
 * - "## Mudanças propostas\n- A\n  continua aqui\n- B" -> ["A continua aqui", "B"]
 * - "## Mudanças propostas\n- A\n---\n- C" -> ["A"]
 * - "## Mudanças propostas\nNenhuma por enquanto.\n\n- C" -> []
 * - "Veja a seção ## Mudanças propostas abaixo\n- C" -> [] (o cabeçalho precisa começar a linha)
 * - "## Mudanças propostas\n- **Apagar** a pasta X" -> ["Apagar a pasta X"]
 * - "## Proposed Changes\n- A" ou "## Cambios propuestos\n- A" -> ["A"] (os três idiomas, sem diferenciar maiúsculas)
 * - duas seções de proposta -> só os itens da última
 * - sem a seção -> []
 */
export function parseProposal(text: string): string[] {
  return proposalSection(text.split(/\r?\n/))?.items ?? [];
}

/**
 * O texto sem a seção da proposta, quando ela tem itens: o cartão de confirmação já mostra a lista, e repetir no
 * balão só alonga a leitura. O que vem depois da lista continua.
 */
export function withoutProposal(text: string): string {
  const lines = text.split(/\r?\n/);
  const section = proposalSection(lines);
  if (!section?.items.length) return text;
  return [...lines.slice(0, section.start), ...lines.slice(section.end)].join("\n").trimEnd();
}

function proposalSection(lines: string[]): { items: string[]; start: number; end: number } | null {
  const known = headings();
  const at = lines.findLastIndex(raw => {
    const line = raw.trim().toLowerCase();
    return known.some(h => line.startsWith(h));
  });
  if (at < 0) return null;

  const items: string[] = [];
  let blankSinceItem = false;
  // O recuo do primeiro item é o da lista; mais recuado que ele é continuação.
  let base = -1;
  let end = lines.length;
  for (const [i, raw] of lines.entries()) {
    if (i <= at) continue;
    const line = raw.trim();
    if (!line) {
      blankSinceItem = true;
      continue;
    }
    if (line.startsWith("#") || RULE.test(line)) {
      end = i;
      break;
    }
    const indent = raw.length - raw.trimStart().length;
    if (ITEM.test(line) && (base < 0 || indent <= base)) {
      if (base < 0) base = indent;
      items.push(clean(line.replace(ITEM, "")));
      blankSinceItem = false;
      continue;
    }
    // Recuada e colada no item anterior: é a continuação dele (inclusive um subitem).
    if (items.length && !blankSinceItem && indent > base) {
      items[items.length - 1] = `${items[items.length - 1]} ${clean(line.replace(ITEM, ""))}`.trim();
      continue;
    }
    // Um parágrafo: antes do primeiro item anula a lista; depois dela, encerra.
    if (!items.length) return { items: [], start: at, end: at + 1 };
    end = i;
    break;
  }
  return { items: items.filter(Boolean).slice(0, 20), start: at, end };
}

const clean = (item: string) => item.replace(/\*\*/g, "").trim();
