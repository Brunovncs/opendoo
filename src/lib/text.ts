/** Sem acento e em minúsculas: "Atenção" e "atencao" viram a mesma coisa nas buscas e nas palavras de situação. */
export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** A busca da pessoa aparece em algum dos campos, sem ligar para acento nem maiúsculas. Busca vazia acha tudo. */
export function matchesQuery(query: string, ...fields: (string | undefined)[]): boolean {
  const q = fold(query.trim());
  return !q || fold(fields.join(" ")).includes(q);
}

/** A primeira letra em maiúscula; texto vazio fica vazio. */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
