import { describe, expect, it } from "vitest";
import { discountViewAllHref } from "../discount-sections";
import { setDiscountsHref } from "../search-href";

const read = (href: string) => Object.fromEntries(new URL(href, "http://x").searchParams);

describe("setDiscountsHref", () => {
  it("reemplaza los discount: de f y conserva el resto de f, q y near", () => {
    const state = { q: "pizza", f: "open:now,discount:bbva,diet:vegan", loc: "near" };
    expect(read(setDiscountsHref(state, ["itau", "santander"]))).toEqual({
      q: "pizza",
      f: "open:now,diet:vegan,discount:itau,discount:santander",
      loc: "near",
    });
    expect(read(setDiscountsHref(state, []))).toEqual({ q: "pizza", f: "open:now,diet:vegan", loc: "near" });
  });
});

describe("discountViewAllHref", () => {
  const state = { q: "", f: "discount:itau,discount:itau-personal-bank,open:now" };

  it("'Ver todos' de un grupo por proveedor: sólo ese proveedor (sin confundir itau con itau-personal-bank)", () => {
    expect(read(discountViewAllHref(state, "discount:itau")!)).toEqual({ f: "open:now,discount:itau" });
    expect(read(discountViewAllHref(state, "discount:itau-personal-bank")!)).toEqual({ f: "open:now,discount:itau-personal-bank" });
  });

  it("con un link viejo (`banco.tipo`), el 'Ver todos' queda con el formato nuevo", () => {
    const old = { q: "", f: "discount:itau.credit,discount:itau-personal-bank.debit,discount:itau-personal-bank.credit" };
    expect(read(discountViewAllHref(old, "discount:itau-personal-bank")!)).toEqual({ f: "discount:itau-personal-bank" });
  });

  it("null en los grupos que no son de descuento", () => {
    expect(discountViewAllHref(state, "outdoor")).toBeNull();
  });
});
