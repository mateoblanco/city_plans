import { describe, expect, it } from "vitest";
import { interpretWithDictionary } from "@/server/search/dictionary";
import { mentionsNearMe } from "@/server/search/interpretation";
import { normalizeQuery } from "@/server/search/normalize";
import {
  CATEGORY_NOUNS,
  EXPLORE_PHRASES,
  KIND_NOUNS,
  MOMENT_PHRASES,
  TAG_PHRASES,
  openPhrase,
  searchExamples,
  searchResultExamples,
  sharedAtLeast,
  tagPhrase,
} from "../search-examples";

const nouns = [...new Map([...Object.values(CATEGORY_NOUNS), ...Object.values(KIND_NOUNS)].map((noun) => [noun.word, noun])).values()];

/** Todas las frases que puede armar searchExamples (con y sin barrio). */
const allPhrases = [
  ...nouns.flatMap((noun) =>
    TAG_PHRASES.flatMap(({ phrase }) => {
      const text = `${noun.word} ${tagPhrase(phrase, noun.gender)}`;
      return [text, `${text} en Cordón`];
    }),
  ),
  ...MOMENT_PHRASES.flatMap(({ phrase }) => [phrase, `${phrase} en Cordón`]),
  ...nouns.map(openPhrase),
  ...Object.values(EXPLORE_PHRASES),
];

describe("searchExamples: frases", () => {
  it.each(allPhrases)("el diccionario resuelve \"%s\" sin pedir la ubicación", (phrase) => {
    expect(interpretWithDictionary(normalizeQuery(phrase))).not.toBeNull();
    expect(mentionsNearMe(phrase)).toBe(false);
  });
});

describe("searchExamples", () => {
  it("un café de Cordón: los 4 chips en orden", () => {
    const examples = searchExamples({ kind: "cafes", categories: ["cafe"], tags: ["quiet", "afternoon_snack", "work"], neighborhood: "Cordón" });
    expect(examples.map((example) => [example.kind, example.query])).toEqual([
      ["attribute", "café para trabajar en Cordón"],
      ["moment", "merienda en Cordón"],
      ["occasion", "café para charlar"],
      ["open", "café abierto ahora"],
    ]);
    expect(examples[0].href).toBe("/search?q=caf%C3%A9+para+trabajar+en+Cord%C3%B3n");
  });

  it("sin tags ni momentos sale un solo chip: no se muestra", () => {
    expect(searchExamples({ kind: "eat", categories: ["restaurant"], tags: [], neighborhood: "Cordón" })).toEqual([]);
  });

  it("una guía de toda la ciudad no lleva barrio", () => {
    const examples = searchExamples({ kind: "bars", categories: [], tags: ["date", "lively", "drinks", "late_night"], neighborhood: null });
    expect(examples.length).toBeGreaterThanOrEqual(2);
    for (const example of examples) expect(example.query).not.toMatch(/ en /);
    // "tomar algo" no va con bar: el momento es el siguiente.
    expect(examples.find((example) => example.kind === "moment")?.query).toBe("abierto hasta tarde");
  });

  it("el momento sale según el tipo: un bar con desayuno y cena da cena", () => {
    const bar = searchExamples({ kind: "bars", categories: ["bar"], tags: ["breakfast", "lunch", "dinner"], neighborhood: "Cordón" });
    expect(bar.find((example) => example.kind === "moment")?.query).toBe("cena en Cordón");
    const cafe = searchExamples({ kind: "cafes", categories: ["cafe"], tags: ["lunch", "breakfast"], neighborhood: "Cordón" });
    expect(cafe.find((example) => example.kind === "moment")?.query).toBe("desayuno en Cordón");
  });

  it("el sustantivo es del mismo tipo: un lugar para comer con bar es un restaurante", () => {
    const examples = searchExamples({ kind: "eat", categories: ["restaurant", "bar"], tags: ["dinner"], neighborhood: "Cordón" });
    expect(examples.map((example) => example.query)).toEqual(["cena en Cordón", "restaurante abierto ahora"]);
  });

  it("el sustantivo sale de la categoría y concuerda en género", () => {
    const examples = searchExamples({ kind: "eat", categories: ["restaurant"], tags: ["cozy"], neighborhood: "Pocitos" });
    expect(examples.map((example) => example.query)).toEqual(["restaurante acogedor en Pocitos", "restaurante abierto ahora"]);
    const grill = searchExamples({ kind: "eat", categories: ["restaurant", "grill"], tags: ["cozy", "vegan"], neighborhood: null });
    expect(grill.map((example) => example.query)).toEqual(["parrilla acogedora", "parrilla vegana", "parrilla abierta ahora"]);
  });

  it("sin repetidos y como mucho 4", () => {
    const tags = [...TAG_PHRASES.map((entry) => entry.tag), ...MOMENT_PHRASES.map((entry) => entry.tag)];
    for (const neighborhood of ["Cordón", null]) {
      const examples = searchExamples({ kind: "cafes", categories: ["cafe"], tags, neighborhood });
      expect(examples.length).toBeLessThanOrEqual(4);
      expect(new Set(examples.map((example) => example.query)).size).toBe(examples.length);
    }
  });
});

describe("sharedAtLeast", () => {
  it("lo que tiene al menos esa parte de las listas, en el orden en que aparece", () => {
    const lists = [["work", "quiet"], ["work"], ["quiet", "outdoor"], ["work"]];
    expect(sharedAtLeast(lists, 0.5)).toEqual(["work", "quiet"]);
    expect(sharedAtLeast(lists, 1 / 3)).toEqual(["work", "quiet"]);
    expect(sharedAtLeast(lists, 0.25)).toEqual(["work", "quiet", "outdoor"]);
    expect(sharedAtLeast([], 0.5)).toEqual([]);
  });
});

describe("searchResultExamples (final de /search)", () => {
  const base = { kind: "cafes" as const, categories: ["cafe"], neighborhood: "Cordón", query: "café en Cordón", openNow: false };

  it("relacionados en el barrio y dos de otros tipos", () => {
    const examples = searchResultExamples({ ...base, tags: ["work", "outdoor", "wifi", "breakfast"] });
    expect(examples.map((example) => [example.kind, example.query])).toEqual([
      ["attribute", "café para trabajar en Cordón"],
      ["moment", "desayuno en Cordón"],
      ["occasion", "café al aire libre"],
      ["attribute", "café con wifi en Cordón"],
      ["explore", "parrilla para ir con amigos"],
      ["explore", "bar con música en vivo"],
    ]);
  });

  it("no repite la búsqueda actual (aunque cambien mayúsculas o tildes)", () => {
    const examples = searchResultExamples({ ...base, kind: "bars", categories: ["bar"], tags: [], query: "Bar con musica en vivo", neighborhood: null });
    expect(examples.map((example) => example.query)).toEqual(["parrilla para ir con amigos", "café para trabajar", "heladería abierta ahora", "bar abierto ahora"]);
  });

  it("sin barrio (cerca mío, zona) ninguna frase lleva \"en …\"", () => {
    const examples = searchResultExamples({ ...base, neighborhood: null, tags: ["work", "quiet", "afternoon_snack"] });
    expect(examples.length).toBe(5);
    for (const example of examples) expect(example.query).not.toMatch(/ en (?!vivo)/);
  });

  it("con pocos relacionados completa con abierto ahora, salvo que la búsqueda ya lo pida", () => {
    // Sin relacionados, 3 de otros tipos.
    expect(searchResultExamples({ ...base, tags: [] }).map((example) => example.kind)).toEqual(["explore", "explore", "explore", "open"]);
    expect(searchResultExamples({ ...base, tags: [], openNow: true }).map((example) => example.kind)).toEqual(["explore", "explore", "explore"]);
  });
});
