import { describe, expect, it } from "vitest";
import { similarSeeAll } from "../similar-see-all";

const cordon = { neighborhoodId: "CORDON", neighborhood: "Cordón" };

const params = (href: string) => new URL(href, "https://x.test").searchParams;

describe("similarSeeAll", () => {
  it("un café: Cafés en el barrio, por la familia del ícono", () => {
    const seeAll = similarSeeAll({ iconCategory: "coffee", categories: ["cafe"], ...cordon });
    expect(seeAll).toEqual({
      href: "/search?intent=cafes&f=neighborhood%3ACORDON",
      label: "Cafés en Cordón",
      text: "Ver más cafés en Cordón",
      intent: "cafes",
    });
  });

  it("un bar", () => {
    const seeAll = similarSeeAll({ iconCategory: "cocktails", categories: ["bar"], ...cordon });
    expect(seeAll?.intent).toBe("bars");
    expect(seeAll?.label).toBe("Bares en Cordón");
    expect(seeAll?.text).toBe("Ver más bares en Cordón");
  });

  it("un restaurante: Dónde comer", () => {
    const seeAll = similarSeeAll({ iconCategory: "pasta", categories: ["restaurant"], ...cordon });
    expect(seeAll?.intent).toBe("eat");
    expect(seeAll?.label).toBe("Dónde comer en Cordón");
    expect(seeAll?.text).toBe("Ver más lugares para comer en Cordón");
  });

  it("una heladería sin ícono: Postres, por la categoría", () => {
    const seeAll = similarSeeAll({ iconCategory: null, categories: ["ice_cream_shop"], ...cordon });
    expect(seeAll?.intent).toBe("desserts");
    expect(seeAll?.label).toBe("Postres en Cordón");
  });

  it("sin tipo: sin link", () => {
    expect(similarSeeAll({ iconCategory: null, categories: [], ...cordon })).toBeNull();
  });

  it("un barrio con ñ y espacios: el id va tal cual en f", () => {
    const seeAll = similarSeeAll({ iconCategory: "beer", categories: ["brewery"], neighborhoodId: "PEÑAROL LAVALLEJA", neighborhood: "Peñarol Lavalleja" });
    expect(seeAll?.label).toBe("Bares en Peñarol Lavalleja");
    const search = params(seeAll!.href);
    expect(search.get("intent")).toBe("bars");
    expect(search.get("f")).toBe("neighborhood:PEÑAROL LAVALLEJA");
    expect(search.has("q")).toBe(false);
    expect(search.has("loc")).toBe(false);
  });
});
