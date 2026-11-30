import { describe, expect, it } from "vitest";
import { discountOptions, inOptionOrder } from "@/components/DiscountChoices/utils/options";
import { initialDiscountSelection, shouldSaveCards } from "../initial";

const providers = [
  { id: "brou", name: "BROU" },
  { id: "itau", name: "Itaú" },
  { id: "santander", name: "Santander" },
];
const keys = discountOptions(providers).map((option) => option.id);

describe("panel de Descuentos con mis tarjetas", () => {
  it("sin descuentos en la URL, aparecen marcadas mis tarjetas (sólo las que tienen chip)", () => {
    expect(initialDiscountSelection([], ["itau", "bbva", "santander"], keys)).toEqual(["itau", "santander"]);
  });

  it("con descuentos en la URL, manda la URL", () => {
    expect(initialDiscountSelection(["brou"], ["itau"], keys)).toEqual(["brou"]);
  });

  it("sin tarjetas guardadas, nada marcado", () => {
    expect(initialDiscountSelection([], [], keys)).toEqual([]);
  });

  it("al aplicar se guardan; sacar todos los descuentos no borra mis tarjetas", () => {
    expect(shouldSaveCards(["itau"])).toBe(true);
    expect(shouldSaveCards([])).toBe(false);
  });
});

describe("opciones del panel", () => {
  it("un chip por banco; lo de la URL conserva su chip aunque ya no tenga beneficios", () => {
    expect(keys).toEqual(["brou", "itau", "santander"]);
    expect(discountOptions(providers, ["bbva", "itau"]).map((option) => option.id)).toEqual(["brou", "itau", "santander", "bbva"]);
  });

  it("ordena lo elegido como las opciones", () => {
    expect(inOptionOrder(discountOptions(providers), ["santander", "brou"])).toEqual(["brou", "santander"]);
  });
});
