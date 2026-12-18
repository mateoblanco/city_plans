import { describe, expect, it } from "vitest";
import type { SearchResponse } from "@/server/search";
import { resultExamples } from "../result-examples";

type Input = Pick<SearchResponse, "interpreted" | "bar" | "shared">;

const response = (overrides: Partial<{ chips: Input["interpreted"]["chips"]; intent: "cafes" | "bars" | null; subs: Input["bar"]["subs"]; shared: Partial<Input["shared"]> }>): Input => ({
  interpreted: { chips: overrides.chips ?? [] },
  bar: { intent: overrides.intent ? { id: overrides.intent, fromText: true } : null, textIntent: null, subs: overrides.subs ?? [], extras: [] },
  shared: { tags: [], kind: null, ...overrides.shared },
});

describe("resultExamples", () => {
  it("con la intención, el barrio y los tags compartidos que la búsqueda no pidió", () => {
    const examples = resultExamples(
      response({
        intent: "cafes",
        chips: [
          { kind: "neighborhood", id: "CORDON", label: "Cordón", fromText: true },
          { kind: "tag", id: "work", label: "Para trabajar", fromText: true },
        ],
        shared: { tags: ["work", "outdoor", "afternoon_snack"], kind: "cafes" },
      }),
      "café para trabajar en Cordón",
    );
    expect(examples.map((example) => example.query)).toEqual([
      "café al aire libre en Cordón",
      "merienda en Cordón",
      "parrilla para ir con amigos",
      "bar con música en vivo",
    ]);
  });

  it("los sub-filtros activos cuentan como pedidos; sin intención, el tipo de los resultados; varios barrios, sin barrio", () => {
    const examples = resultExamples(
      response({
        subs: [{ id: "live_music", label: "Música en vivo", active: true, fromText: false, removeKeys: [] }],
        chips: [
          { kind: "neighborhood", id: "CORDON", label: "Cordón" },
          { kind: "neighborhood", id: "POCITOS", label: "Pocitos" },
        ],
        shared: { tags: ["live_music", "lively"], kind: "bars" },
      }),
      "bares",
    );
    expect(examples.map((example) => example.query)).toEqual(["bar con onda", "parrilla para ir con amigos", "café para trabajar", "heladería abierta ahora"]);
  });

  it("el sustantivo es la categoría pedida", () => {
    const examples = resultExamples(
      response({ chips: [{ kind: "category", id: "grill", label: "Parrilla", fromText: true }], shared: { tags: ["groups"], kind: "eat" } }),
      "parrilla",
    );
    expect(examples[0].query).toBe("parrilla para ir con amigos");
  });

  it("con \"abierto ahora\" pedido no lo ofrece", () => {
    const examples = resultExamples(response({ chips: [{ kind: "openAt", id: "now", label: "Abierto ahora" }], shared: { kind: "eat" } }), "abierto ahora");
    expect(examples.map((example) => example.kind)).toEqual(["explore", "explore", "explore"]);
  });
});
