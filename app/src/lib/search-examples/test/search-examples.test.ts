import { describe, expect, it } from "vitest";
import { interpretWithDictionary } from "@/server/search/dictionary";
import { mentionsNearMe } from "@/server/search/interpretation";
import { normalizeQuery } from "@/server/search/normalize";
import { CATEGORY_NOUNS, KIND_NOUNS, MOMENT_PHRASES, TAG_PHRASES, openPhrase, searchExamples, tagPhrase } from "../search-examples";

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
