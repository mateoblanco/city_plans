import { describe, expect, it } from "vitest";
import { entryAsk, homeMapNear } from "../home-location";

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
