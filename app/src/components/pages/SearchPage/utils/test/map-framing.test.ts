import { describe, expect, it } from "vitest";
import { boxOf, framingPoints, MIN_FRAMING_ZOOM, zoomToFit } from "../map-framing";

// ~1 km por 0,009 de latitud.
const at = (id: string, lat: number, lng = -56.16) => ({ id, lat, lng });

describe("el encuadre de una búsqueda", () => {
  it("con pocos puntos los encuadra todos", () => {
    const points = [at("a", -34.9), at("b", -34.75), at("c", -34.85)];
    expect(framingPoints(points)).toEqual(points);
  });

  it("deja afuera el resultado de la otra punta de la ciudad", () => {
    const pocitos = [at("a", -34.91), at("b", -34.912), at("c", -34.908), at("d", -34.915)];
    const lejos = at("far", -34.83, -56.25);
    expect(framingPoints([lejos, ...pocitos]).map((point) => point.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("a igual cantidad de vecinos, centra en el mejor rankeado", () => {
    // Dos grupos de dos, a ~15 km: gana el del primero.
    const points = [at("a", -34.9), at("b", -34.901), at("c", -34.77), at("d", -34.771)];
    expect(framingPoints(points).map((point) => point.id)).toEqual(["a", "b"]);
  });

  it("todos juntos: ninguno afuera", () => {
    const points = Array.from({ length: 12 }, (_, index) => at(`p${index}`, -34.9 - index * 0.001));
    expect(framingPoints(points)).toHaveLength(12);
  });
});

describe("el zoom para encuadrar", () => {
  it("2 km en una franja de 106 px de alto pide alejarse más que el mínimo", () => {
    const box = { north: -34.9047, south: -34.9245, east: -56.14, west: -56.163 };
    expect(zoomToFit(box, 390 - 48, 106)).toBeLessThan(MIN_FRAMING_ZOOM);
  });

  it("el mismo recuadro en un mapa grande entra con más zoom", () => {
    const box = { north: -34.9047, south: -34.9245, east: -56.14, west: -56.163 };
    expect(zoomToFit(box, 500, 600)).toBeGreaterThan(MIN_FRAMING_ZOOM);
  });

  it("boxOf: los extremos", () => {
    expect(boxOf([at("a", -34.9, -56.1), at("b", -34.8, -56.2)])).toEqual({ north: -34.8, south: -34.9, east: -56.1, west: -56.2 });
  });
});
