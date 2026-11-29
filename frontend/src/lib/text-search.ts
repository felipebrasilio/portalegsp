/**
 * Helpers para busca textual insensível a maiúsculas e acentos em SQLite.
 */

export function foldQueryTerm(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

export function sqlAccentFold(colExpr: string): string {
  const pairs: Array<[string, string]> = [
    ["á", "A"], ["à", "A"], ["â", "A"], ["ã", "A"],
    ["Á", "A"], ["À", "A"], ["Â", "A"], ["Ã", "A"],
    ["é", "E"], ["ê", "E"], ["É", "E"], ["Ê", "E"],
    ["í", "I"], ["Í", "I"],
    ["ó", "O"], ["ô", "O"], ["õ", "O"],
    ["Ó", "O"], ["Ô", "O"], ["Õ", "O"],
    ["ú", "U"], ["ü", "U"], ["Ú", "U"], ["Ü", "U"],
    ["ç", "C"], ["Ç", "C"],
  ];
  let expr = colExpr;
  for (const [src, dst] of pairs) {
    expr = `REPLACE(${expr},'${src}','${dst}')`;
  }
  return `UPPER(${expr})`;
}

