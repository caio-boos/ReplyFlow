/** Utilitários de [[wiki-links]] compartilhados entre cliente e servidor. */

export const WIKILINK_RE = /\[\[([^[\]\n]+?)\]\]/g;

/** "Alvo#seção|apelido" → { target: "Alvo", alias: "apelido" } */
export function parseWikiLink(inner: string): { target: string; alias: string | null } {
  const [left, ...aliasParts] = inner.split("|");
  const alias = aliasParts.join("|").trim();
  return { target: left.split("#")[0].trim(), alias: alias || null };
}

/** Alvos (em minúsculas) de todos os links da nota. */
export function linkTargets(content: string): Set<string> {
  const out = new Set<string>();
  for (const m of content.matchAll(WIKILINK_RE)) {
    const { target } = parseWikiLink(m[1]);
    if (target) out.add(target.toLocaleLowerCase());
  }
  return out;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Reescreve [[Antigo]], [[Antigo|alias]] e [[Antigo#seção]] para o novo título.
 * Retorna `null` quando o conteúdo não contém links para a nota renomeada.
 */
export function rewriteLinks(content: string, oldTitle: string, newTitle: string): string | null {
  const re = new RegExp(`\\[\\[\\s*${escapeRegExp(oldTitle)}\\s*(?=[\\]|#])`, "gi");
  const next = content.replace(re, `[[${newTitle}`);
  return next === content ? null : next;
}
