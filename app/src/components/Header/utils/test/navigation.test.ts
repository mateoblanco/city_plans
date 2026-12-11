import { beforeEach, describe, expect, it } from "vitest";
import { hasInAppHistory, isEntryPage, recordPath, resetNavigation } from "../navigation";

describe("navegación dentro de la app", () => {
  beforeEach(resetNavigation);

  it("la primera página no cuenta como historial", () => {
    recordPath("/place/marlon");
    expect(hasInAppHistory()).toBe(false);
  });

  it("el mismo pathname otra vez (re-render, cambio de query) no cuenta", () => {
    recordPath("/search");
    recordPath("/search");
    expect(hasInAppHistory()).toBe(false);
  });

  it("pasar a otra página sí", () => {
    recordPath("/search");
    recordPath("/place/marlon");
    expect(hasInAppHistory()).toBe(true);
  });

  describe("isEntryPage", () => {
    it("carga completa: antes de registrar nada (servidor e hidratación) es la de entrada", () => {
      expect(isEntryPage("/place/marlon")).toBe(true);
    });

    it("carga completa: ya registrada ella misma, sigue siendo la de entrada", () => {
      recordPath("/place/marlon");
      expect(isEntryPage("/place/marlon")).toBe(true);
    });

    it("home → ficha: al renderizar la ficha la registrada es la home", () => {
      recordPath("/");
      expect(isEntryPage("/place/marlon")).toBe(false);
    });

    it("después de navegar ya no hay página de entrada", () => {
      recordPath("/");
      recordPath("/place/marlon");
      expect(isEntryPage("/place/marlon")).toBe(false);
      expect(isEntryPage("/place/otro")).toBe(false);
    });

    it("resetNavigation vuelve al estado de una carga nueva", () => {
      recordPath("/");
      recordPath("/place/marlon");
      resetNavigation();
      expect(isEntryPage("/place/marlon")).toBe(true);
    });
  });
});
