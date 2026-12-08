import { describe, expect, it } from "vitest";
import { createSearchMapStore } from "@/components/pages/SearchPage/utils/search-map-store";
import type { SearchResult } from "@/server/search";
import { entryAsk, homeMapNear, homeMapPublish } from "../home-location";

const base = { mobile: true, bot: false, cookie: null, welcome: false };

describe("entryAsk (cuándo pide la home la ubicación)", () => {
  it("mobile, sin cookie ni bienvenida: apenas hidrata", () => {
    expect(entryAsk(base)).toBe("now");
  });

  it("con la bienvenida: cuando se cierra", () => {
    expect(entryAsk({ ...base, welcome: true })).toBe("after-welcome");
  });

  it("denied o skip en la cookie: no se pide solo", () => {
    expect(entryAsk({ ...base, cookie: { kind: "denied" } })).toBe("never");
    expect(entryAsk({ ...base, cookie: { kind: "skip" } })).toBe("never");
  });

  it("con coordenadas en la cookie: ya está", () => {
    expect(entryAsk({ ...base, cookie: { kind: "coords", lat: -34.9, lng: -56.16 } })).toBe("never");
  });

  it("un bot nunca", () => {
    expect(entryAsk({ ...base, bot: true })).toBe("never");
    expect(entryAsk({ ...base, bot: true, welcome: true })).toBe("never");
  });

  it("desktop nunca (la home no tiene mapa)", () => {
    expect(entryAsk({ ...base, mobile: false })).toBe("never");
  });
});

describe("homeMapNear", () => {
  it("coordenadas en Montevideo: el punto", () => {
    expect(homeMapNear({ kind: "coords", lat: -34.906, lng: -56.191 })).toEqual({ lat: -34.906, lng: -56.191 });
  });

  it("fuera de Montevideo (Buenos Aires): sin punto, el mapa queda en la ciudad", () => {
    expect(homeMapNear({ kind: "coords", lat: -34.603, lng: -58.381 })).toBeNull();
  });

  it("sin coordenadas: sin punto", () => {
    expect(homeMapNear(null)).toBeNull();
    expect(homeMapNear({ kind: "denied" })).toBeNull();
  });
});

describe("el mapa de la home no publica lugares", () => {
  const result = { id: "p1", lat: -34.9, lng: -56.16, name: "Uno", iconCategory: null, branches: [] } as unknown as SearchResult;

  it("al volver de una búsqueda: sin marcadores, con un encuadre nuevo y en la ubicación", () => {
    const store = createSearchMapStore();
    store.begin();
    store.publish({ results: [result], near: null, count: 1 });
    expect(store.getState().places.length).toBeGreaterThan(0);
    const searchFit = store.getState().fitKey;

    // La home vuelve a mostrarse (HomeMapPublisher se monta: begin y publica).
    store.end();
    store.begin();
    store.publish(homeMapPublish({ lat: -34.906, lng: -56.191 }));
    const home = store.getState();
    expect(home.places).toEqual([]);
    expect(home.results).toEqual([]);
    expect(home.count).toBe(0);
    expect(home.near).toEqual({ lat: -34.906, lng: -56.191 });
    expect(home.fitKey).toBe(searchFit + 1);
    // "Buscar en esta zona" desde la home: /search sin texto.
    expect(home.base).toEqual({ state: { q: "" }, chips: [] });
  });

  it("sin ubicación: sin punto (el mapa queda en Montevideo)", () => {
    expect(homeMapPublish(null)).toMatchObject({ results: [], near: null, count: 0 });
  });
});
