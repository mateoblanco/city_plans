import { describe, expect, it } from "vitest";
import { fullMarkerIds, MAP_MARKERS } from "../map-markers";

const at = (id: string, lat: number, lng = -56.16) => ({ id, lat, lng });

describe("marcadores o puntos", () => {
  it("de lejos, todos puntos", () => {
    expect(fullMarkerIds([at("a", -34.9), at("b", -34.8)], MAP_MARKERS.dotsBelowZoom - 0.5).size).toBe(0);
  });

  it("separados, todos marcadores", () => {
    expect(fullMarkerIds([at("a", -34.9), at("b", -34.85), at("c", -34.8)], 14)).toEqual(new Set(["a", "b", "c"]));
  });

  it("si se pisan, gana el mejor rankeado y el otro es punto", () => {
    // ~20 m: a zoom 14 son ~2 px.
    expect(fullMarkerIds([at("b", -34.9), at("a", -34.9002)], 14)).toEqual(new Set(["b"]));
  });

  it("al acercar, el punto pasa a ser marcador", () => {
    // ~110 m: a zoom 14 son ~12 px (se pisan); a zoom 17, ~100 px.
    const places = [at("a", -34.9), at("b", -34.901)];
    expect(fullMarkerIds(places, 14)).toEqual(new Set(["a"]));
    expect(fullMarkerIds(places, 17)).toEqual(new Set(["a", "b"]));
  });

  it("un punto no bloquea: sólo los marcadores puestos", () => {
    // A zoom 16, ~2 m por px: b está a ~17 px de a (punto); c, a ~17 px de b y ~34 px de a (marcador).
    const places = [at("a", -34.9), at("b", -34.9003), at("c", -34.9006)];
    expect(fullMarkerIds(places, 16)).toEqual(new Set(["a", "c"]));
  });
});
