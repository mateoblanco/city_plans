"use client";

import { createContext } from "react";
import { SHEET_MID, type SheetSnapPoint } from "./sheet";

export type ExploreSheetState = {
  /** La altura del panel de mobile: la guarda el layout (ExploreMapProvider), así no se pierde al cambiar de página. */
  snapPoint: SheetSnapPoint;
  onSnapPointChange: (snapPoint: SheetSnapPoint) => void;
};

/**
 * La altura del panel de mobile, compartida entre el layout de `(explore)` (dueño del estado y del mapa) y el panel de
 * cada página (ExploreSheet).
 */
export const ExploreSheetContext = createContext<ExploreSheetState>({ snapPoint: SHEET_MID, onSnapPointChange: () => {} });

/**
 * Si el contenido va en el panel (ResultsSheet): sólo en mobile y desde la primera búsqueda que llega (fitKey > 0).
 * Antes, la lista ya se dibuja como el panel con CSS (ResultsView, ResultsSkeleton): el Drawer, montado antes, mediría el
 * header sin la barra de filtros y saltaría.
 */
export const usesSheet = (mobile: boolean, fitKey: number) => mobile && fitKey > 0;
