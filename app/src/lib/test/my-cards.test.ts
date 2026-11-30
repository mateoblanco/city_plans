import { describe, expect, it } from "vitest";
import { MAX_MY_CARDS, myCardsCookieValue, parseMyCardKeys, parseMyCardsCookie, providerFromKey } from "../my-cards";

describe("mis tarjetas: ids de banco", () => {
  it("lee el proveedor del catálogo (con guiones)", () => {
    expect(providerFromKey("itau")).toBe("itau");
    expect(providerFromKey("itau-personal-bank")).toBe("itau-personal-bank");
  });

  it("una clave vieja con el tipo (`itau.credit`) vale por su banco", () => {
    expect(providerFromKey("itau.credit")).toBe("itau");
    expect(providerFromKey("itau-personal-bank.debit")).toBe("itau-personal-bank");
  });

  it("descarta proveedores fuera del catálogo y sufijos desconocidos", () => {
    for (const raw of ["banco", "banco.credit", "itau.other", ".credit", "itau.", ""]) expect(providerFromKey(raw)).toBeNull();
  });

  it("sin repetidas (las viejas del mismo banco se juntan), sólo strings válidas, en orden y hasta el tope", () => {
    expect(parseMyCardKeys(["brou.debit", 3, "itau", "brou.credit", "brou", "x.y"])).toEqual(["brou", "itau"]);
    const many = Array.from({ length: 40 }, (_, n) => (n % 2 ? "brou" : `itau.${n % 4 ? "debit" : "credit"}`));
    expect(parseMyCardKeys(many)).toEqual(["itau", "brou"]);
    expect(MAX_MY_CARDS).toBeGreaterThanOrEqual(2);
  });
});

describe("cookie de mis tarjetas", () => {
  it("ida y vuelta, codificada", () => {
    const value = myCardsCookieValue(["itau", "brou"]);
    expect(value).toBe("itau%2Cbrou");
    expect(parseMyCardsCookie(value)).toEqual(["itau", "brou"]);
    // Next ya la entrega decodificada.
    expect(parseMyCardsCookie("itau,brou")).toEqual(["itau", "brou"]);
  });

  it("una cookie vieja se lee por banco", () => {
    expect(parseMyCardsCookie("itau.credit%2Cbrou.debit%2Cbrou.credit")).toEqual(["itau", "brou"]);
  });

  it("vacía o con basura: ninguna", () => {
    for (const raw of [null, undefined, "", "%E0%A4%A", "a,b,c", "itau;drop"]) expect(parseMyCardsCookie(raw)).toEqual([]);
    expect(myCardsCookieValue(["nada"])).toBe("");
  });
});
