import { describe, expect, it } from "vitest";
import { SHEET_HIGH, SHEET_LOW, SHEET_MID } from "../../../utils/sheet";
import { expectedSnapOffset } from "../use-sheet-settling";

describe("corrimiento esperado del panel recién montado", () => {
  it("la media deja ver la mitad de la pantalla; la baja, SHEET_LOW; la alta no se corre", () => {
    // Popup de 691px (pantalla de 823 menos un header de 132).
    expect(expectedSnapOffset(SHEET_MID, 691, 823)).toBeCloseTo(279.5);
    expect(expectedSnapOffset(SHEET_LOW, 691, 823)).toBe(691 - parseFloat(SHEET_LOW));
    expect(expectedSnapOffset(SHEET_HIGH, 691, 823)).toBe(0);
  });
});
