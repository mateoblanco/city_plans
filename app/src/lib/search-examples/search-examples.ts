import { searchHref } from "@/components/pages/SearchPage/utils/search-href";
import type { PlaceKindId } from "@/lib/product-analytics/events";

/**
 * Búsquedas de ejemplo ("¿Buscás otra cosa?", en la ficha y en la guía): frases armadas con los datos del lugar o de la
 * guía, para mostrar que en la app se puede buscar lo que quieras. Puro (sin React ni servidor). Cada frase la resuelve
 * el diccionario (`interpretWithDictionary`, sin modelo) y ninguna dice "cerca de acá" ni "cerca mío" (pediría la
 * ubicación): lo exige `test/search-examples.test.ts`. Si una frase falla, se cambia la frase, no el diccionario.
 */
export type ExampleKind = "attribute" | "moment" | "occasion" | "open";
export type SearchExample = { kind: ExampleKind; query: string; href: string };

type Gender = "m" | "f";
type Noun = { word: string; gender: Gender };

type Input = {
  /** placeKind del lugar, o el grupo de la guía. */
  kind: PlaceKindId;
  /** Para elegir el sustantivo (parrilla, pizzería…). */
  categories: readonly string[];
  /** Tags del lugar, o los que comparte al menos la mitad de los lugares de la guía (momentos incluidos). */
  tags: readonly string[];
  /** Nombre visible del barrio ("Cordón"); null en una guía de toda la ciudad. */
  neighborhood: string | null;
};

/**
 * Sustantivo por categoría, con su tipo y el género para "abierto/abierta". Se recorre en este orden (de lo más
 * específico a lo más general) y sólo cuentan las del tipo del lugar o la guía: un restaurante con grill es una
 * parrilla, pero uno con bar sigue siendo un restaurante.
 */
export const CATEGORY_NOUNS: Readonly<Record<string, Noun & { kind: PlaceKindId }>> = {
  grill: { word: "parrilla", gender: "f", kind: "eat" },
  pizzeria: { word: "pizzería", gender: "f", kind: "eat" },
  ice_cream_shop: { word: "heladería", gender: "f", kind: "desserts" },
  brewery: { word: "cervecería", gender: "f", kind: "bars" },
  wine_bar: { word: "vinoteca", gender: "f", kind: "bars" },
  bakery: { word: "panadería", gender: "f", kind: "cafes" },
  chiviteria: { word: "chivitería", gender: "f", kind: "eat" },
  bodegon: { word: "bodegón", gender: "m", kind: "eat" },
  cafe: { word: "café", gender: "m", kind: "cafes" },
  bar: { word: "bar", gender: "m", kind: "bars" },
  restaurant: { word: "restaurante", gender: "m", kind: "eat" },
};

/** Sin categoría de la tabla, por el tipo. */
export const KIND_NOUNS: Readonly<Record<PlaceKindId, Noun>> = {
  cafes: { word: "café", gender: "m" },
  bars: { word: "bar", gender: "m" },
  desserts: { word: "heladería", gender: "f" },
  eat: { word: "restaurante", gender: "m" },
};

/** Frases por tag, en orden de prioridad (es también el orden en que se eligen). Con género si concuerdan con el sustantivo. */
export const TAG_PHRASES: readonly { tag: string; phrase: string | Record<Gender, string> }[] = [
  { tag: "work", phrase: "para trabajar" },
  { tag: "date", phrase: "para una cita" },
  { tag: "groups", phrase: "para ir con amigos" },
  { tag: "kids_friendly", phrase: "para ir con niños" },
  { tag: "celebration", phrase: "para festejar" },
  { tag: "after_office", phrase: "para el after office" },
  { tag: "solo", phrase: "para ir solo" },
  { tag: "quiet", phrase: "para charlar" },
  { tag: "lively", phrase: "con onda" },
  { tag: "cozy", phrase: { m: "acogedor", f: "acogedora" } },
  { tag: "neighborhood_spot", phrase: "de barrio" },
  { tag: "outdoor", phrase: "al aire libre" },
  { tag: "wifi", phrase: "con wifi" },
  { tag: "pet_friendly", phrase: "pet friendly" },
  { tag: "happy_hour", phrase: "con happy hour" },
  { tag: "live_music", phrase: "con música en vivo" },
  { tag: "vegan", phrase: { m: "vegano", f: "vegana" } },
  { tag: "gluten_free", phrase: "sin TACC" },
];

/** Frases por momento. */
export const MOMENT_PHRASES: readonly { tag: string; phrase: string }[] = [
  { tag: "breakfast", phrase: "desayuno" },
  { tag: "brunch", phrase: "brunch" },
  { tag: "lunch", phrase: "almuerzo" },
  { tag: "afternoon_snack", phrase: "merienda" },
  { tag: "dinner", phrase: "cena" },
  { tag: "drinks", phrase: "tomar algo" },
  { tag: "late_night", phrase: "abierto hasta tarde" },
];

/** El orden en que se eligen los momentos, por tipo: a un bar no le va "desayuno" si también tiene "cena". */
const MOMENT_ORDER: Readonly<Record<PlaceKindId, readonly string[]>> = {
  cafes: ["breakfast", "afternoon_snack", "brunch", "lunch", "dinner", "drinks", "late_night"],
  desserts: ["afternoon_snack", "breakfast", "brunch", "late_night", "dinner", "lunch", "drinks"],
  bars: ["drinks", "late_night", "dinner", "lunch", "afternoon_snack", "brunch", "breakfast"],
  eat: ["dinner", "lunch", "brunch", "late_night", "breakfast", "afternoon_snack", "drinks"],
};

const MAX_EXAMPLES = 4;
const MIN_EXAMPLES = 2;

export function nounFor(kind: PlaceKindId, categories: readonly string[]): Noun {
  const category = Object.keys(CATEGORY_NOUNS).find((id) => CATEGORY_NOUNS[id].kind === kind && categories.includes(id));
  if (!category) return KIND_NOUNS[kind];
  const { word, gender } = CATEGORY_NOUNS[category];
  return { word, gender };
}

export const tagPhrase = (phrase: string | Record<Gender, string>, gender: Gender) => (typeof phrase === "string" ? phrase : phrase[gender]);

export const openPhrase = (noun: Noun) => `${noun.word} ${noun.gender === "f" ? "abierta" : "abierto"} ahora`;

/**
 * De 2 a 4 búsquedas, en este orden y sin repetir tag ni frase: el sustantivo con el 1.er tag en el barrio ("café para
 * trabajar en Cordón"), un momento en el barrio (el primero según el tipo: "merienda en Cordón"), el sustantivo con el 2.º tag en toda la ciudad
 * ("café para charlar": no hace falta poner barrio) y "abierto ahora" en toda la ciudad (el HTML está cacheado: a la
 * noche un barrio puede no tener nada abierto). Las tres primeras usan tags del propio lugar (o de la mitad de la
 * guía), así que no quedan vacías. Con menos de 2, [] (el bloque no se muestra).
 */
export function searchExamples(input: Input): SearchExample[] {
  const noun = nounFor(input.kind, input.categories);
  const where = input.neighborhood ? ` en ${input.neighborhood}` : "";
  const tags = new Set(input.tags);
  const phrases = TAG_PHRASES.filter((entry) => tags.has(entry.tag)).map((entry) => tagPhrase(entry.phrase, noun.gender));
  const momentTag = MOMENT_ORDER[input.kind].find((tag) => tags.has(tag) && !(tag === "drinks" && noun.word === "bar"));
  const moment = MOMENT_PHRASES.find((entry) => entry.tag === momentTag);

  const candidates: { kind: ExampleKind; query: string | null }[] = [
    { kind: "attribute", query: phrases[0] ? `${noun.word} ${phrases[0]}${where}` : null },
    { kind: "moment", query: moment ? `${moment.phrase}${where}` : null },
    { kind: "occasion", query: phrases[1] ? `${noun.word} ${phrases[1]}` : null },
    { kind: "open", query: openPhrase(noun) },
  ];

  const seen = new Set<string>();
  const examples: SearchExample[] = [];
  for (const { kind, query } of candidates) {
    if (!query || seen.has(query) || examples.length >= MAX_EXAMPLES) continue;
    seen.add(query);
    examples.push({ kind, query, href: searchHref({ q: query }) });
  }
  return examples.length >= MIN_EXAMPLES ? examples : [];
}
