export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function matchesQuery(query: string, ...fields: (string | undefined)[]): boolean {
  const q = fold(query.trim());
  return !q || fold(fields.join(" ")).includes(q);
}

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
