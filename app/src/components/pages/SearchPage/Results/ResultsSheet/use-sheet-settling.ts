"use client";

import { useEffect, useState } from "react";
import { SHEET_HIGH, SHEET_LOW, type SheetSnapPoint } from "../../utils/sheet";

/** Si Base UI no llega a medir (no debería pasar), el panel queda en manos de Base UI igual. */
const SETTLE_TIMEOUT_MS = 2000;

/**
 * El corrimiento que corresponde a la altura con el alto actual del popup: el alto menos lo que se ve (la media, la
 * mitad de la pantalla; la baja, SHEET_LOW). La alta, 0.
 */
export function expectedSnapOffset(snapPoint: SheetSnapPoint, popupHeight: number, viewportHeight: number): number {
  if (snapPoint === SHEET_HIGH) return 0;
  const visible = snapPoint === SHEET_LOW ? parseFloat(SHEET_LOW) : viewportHeight * snapPoint;
  return popupHeight - visible;
}

/**
 * Mientras el panel recién montado no tiene su altura de Base UI. Al montar, Base UI pone --drawer-snap-point-offset en
 * 0px (la alta) hasta medirse, y recién después lo corre a la altura pedida con la transición: el panel aparecía arriba
 * de todo y bajaba hasta la media (en la home, apenas hidrata, sobre el panel que ya se veía a media altura: un salto y
 * CLS). Mientras tanto, ResultsSheet.module.scss ubica el panel en su altura con CSS y sin transición
 * (`data-settling`) y suelta recién cuando el corrimiento de Base UI es el que corresponde al alto actual del popup: el
 * alto depende de la medida del header (HeaderOffset, --header-offset-collapsed en <html>), que puede llegar después de
 * que Base UI se midió, y con un corrimiento viejo el panel se corría y volvía animado: también espera esa medida.
 */
export function useSheetSettling(popup: HTMLElement | null, snapPoint: SheetSnapPoint): boolean {
  const [settling, setSettling] = useState(true);
  useEffect(() => {
    if (!popup || !settling) return;
    const root = document.documentElement;
    const check = () => {
      // Sin la medida del header todavía, el alto del popup va a cambiar: sigue el CSS.
      if (!root.style.getPropertyValue("--header-offset-collapsed")) return;
      const offset = parseFloat(popup.style.getPropertyValue("--drawer-snap-point-offset"));
      const expected = expectedSnapOffset(snapPoint, popup.offsetHeight, window.innerHeight);
      if (Number.isFinite(offset) && Math.abs(offset - expected) < 1) setSettling(false);
    };
    check();
    // Base UI escribe su corrimiento en el style del popup; HeaderOffset, la medida del header en el de <html>.
    const mutations = new MutationObserver(check);
    mutations.observe(popup, { attributes: true, attributeFilter: ["style"] });
    mutations.observe(root, { attributes: true, attributeFilter: ["style"] });
    const resize = new ResizeObserver(check);
    resize.observe(popup);
    const timeout = setTimeout(() => setSettling(false), SETTLE_TIMEOUT_MS);
    return () => {
      mutations.disconnect();
      resize.disconnect();
      clearTimeout(timeout);
    };
  }, [popup, settling, snapPoint]);
  return settling;
}
