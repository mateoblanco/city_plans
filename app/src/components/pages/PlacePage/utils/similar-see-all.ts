import { searchHref } from "@/components/pages/SearchPage/utils/search-href";
import type { PlaceKindId } from "@/lib/product-analytics/events";
import { placeKind } from "@/server/search/personal";

export type SimilarSeeAll = {
  /** La búsqueda del mismo tipo en el mismo barrio: `/search?intent=cafes&f=neighborhood:CORDON`. */
  href: string;
  /** El nombre accesible de la flecha: "Cafés en Cordón". */
  label: string;
  /** El link de texto debajo de las cards: "Ver más cafés en Cordón". */
  text: string;
  intent: PlaceKindId;
};

/** Cómo se nombra cada tipo: en el nombre de la flecha y en el link de texto. */
const NOUNS: Record<PlaceKindId, { title: string; inline: string }> = {
  cafes: { title: "Cafés", inline: "cafés" },
  bars: { title: "Bares", inline: "bares" },
  desserts: { title: "Postres", inline: "postres" },
  eat: { title: "Dónde comer", inline: "lugares para comer" },
};

type Input = {
  iconCategory: string | null;
  categories: string[];
  neighborhoodId: string;
  /** El nombre visible del barrio. */
  neighborhood: string;
};

/**
 * "Ver más" de Lugares similares: la búsqueda del mismo tipo del lugar (`placeKind`, el de los perfiles; sus ids son los
 * de las intenciones) en su barrio, con el barrio en `f` y sin `loc`, como lo deja el filtro de barrios. Sin tipo, null:
 * la sección queda sin link.
 */
export function similarSeeAll(input: Input): SimilarSeeAll | null {
  const kind = placeKind({ iconCategory: input.iconCategory, categories: input.categories });
  if (!kind) return null;
  const noun = NOUNS[kind];
  return {
    href: searchHref({ q: "", intent: kind, f: `neighborhood:${input.neighborhoodId}` }),
    label: `${noun.title} en ${input.neighborhood}`,
    text: `Ver más ${noun.inline} en ${input.neighborhood}`,
    intent: kind,
  };
}
