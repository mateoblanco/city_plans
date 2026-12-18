import type { SearchResponse } from "@/server/search";
import { searchResultExamples, type SearchExample } from "@/lib/search-examples/search-examples";

/** Los chips cuyo id es un tag que la búsqueda ya pidió (no se ofrecen de nuevo). */
const REQUESTED_KINDS = new Set(["tag", "prefer", "diet"]);

type Input = Pick<SearchResponse, "interpreted" | "bar" | "shared">;

/**
 * "¿Buscás otra cosa?" de /search: con lo que comparten los resultados (`shared`), sin los tags que la búsqueda ya
 * pidió (chips y sub-filtros activos). El tipo es la intención o, sin ella, el más frecuente de los resultados; el
 * sustantivo, la categoría pedida ("parrilla") o el del tipo ("bares en Pocitos" es "bar", aunque haya cervecerías); el
 * barrio, el del texto o la barra si hay uno solo (con varios, cerca mío o una zona, sin barrio).
 */
export function resultExamples(response: Input, query: string): SearchExample[] {
  const chips = response.interpreted.chips;
  const requested = new Set([
    ...chips.filter((chip) => REQUESTED_KINDS.has(chip.kind)).map((chip) => chip.id),
    ...response.bar.subs.filter((sub) => sub.active).map((sub) => sub.id),
  ]);
  const neighborhoods = chips.filter((chip) => chip.kind === "neighborhood");
  return searchResultExamples({
    kind: response.bar.intent?.id ?? response.shared.kind ?? "eat",
    categories: chips.filter((chip) => chip.kind === "category").map((chip) => chip.id),
    tags: response.shared.tags.filter((tag) => !requested.has(tag)),
    neighborhood: neighborhoods.length === 1 ? neighborhoods[0].label : null,
    query,
    openNow: chips.some((chip) => chip.kind === "openAt" && chip.id === "now"),
  });
}
