"use client";

import dynamic from "next/dynamic";
import { useSelectedLayoutSegment } from "next/navigation";
import { Activity, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { preconnect } from "react-dom";
import MapColumn from "../MapColumn/MapColumn";
import { startMapsLoad } from "../SearchMap/maps-loader";
import ResultsAnnouncer from "../../ResultsAnnouncer/ResultsAnnouncer";
import ZoneButton from "../ZoneButton/ZoneButton";
import SelectedPlace from "../../SelectedPlace/SelectedPlace";
import { SHEET_HIGH, SHEET_LOW, SHEET_MID, type SheetSnapPoint } from "../../../utils/sheet";
import { cardId, createHoverStore, HoverContext } from "../../../utils/hover";
import { createSearchMapStore, INITIAL_SEARCH_MAP_STATE } from "../../../utils/search-map-store";
import { LOCATING_LABEL } from "../../../utils/results-count";
import { SearchMapContext } from "../../../utils/use-search-map";
import { ExploreSheetContext } from "../../../utils/explore-sheet";
import { useMobile } from "../../../utils/use-mobile";
import { resultRef } from "../../../utils/result-positions";
import { track } from "@/lib/product-analytics/track";

// El mapa (y la librería de Google) se cargan sólo en el cliente: no bloquean el HTML de los resultados. Mientras
// tanto se ve el fondo de MapColumn.
const SearchMap = dynamic(() => import("../SearchMap/SearchMap"), { ssr: false });

type Props = {
  /** La página de `(explore)`: la home o /search. */
  children: ReactNode;
};

/**
 * El mapa de `(explore)` (la home y /search) y el estado compartido con la lista. Vive en el layout: se monta una vez y
 * no se recrea al cambiar de búsqueda ni de página (dos mapas vivos serían dos cargas de Google). La lista publica sus
 * puntos en SearchMapContext; el panel de mobile de cada página (ExploreSheet) lee su altura de ExploreSheetContext,
 * que vive acá: no se pierde al cambiar un filtro ni al ir y volver de la home.
 *
 * Por ahora el mapa se ve sólo en /search. Fuera de /search, una vez montado queda oculto (Activity): volver no lo crea
 * de nuevo.
 */
const ExploreMapProvider = (props: Props) => {
  // null en la home, "search" en /search. Con pathnames estáticos se resuelve al prerenderizar (no abre un hueco).
  const segment = useSelectedLayoutSegment();
  const mapVisible = segment === "search";
  // Montado alguna vez: desde ahí queda en el árbol, oculto cuando no se ve.
  const [mapUsed, setMapUsed] = useState(mapVisible);
  if (mapVisible && !mapUsed) setMapUsed(true);

  const [hover] = useState(createHoverStore);
  const [store] = useState(createSearchMapStore);
  const state = useSyncExternalStore(store.subscribe, store.getState, () => INITIAL_SEARCH_MAP_STATE);
  const mobile = useMobile();
  const [snapPoint, setSnapPoint] = useState<SheetSnapPoint>(SHEET_MID);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Maps JS lo antes posible, sin esperar el chunk de SearchMap (no bloquea: es un script async). Sólo con el mapa a
  // la vista: la home no lo baja.
  if (mapVisible) {
    preconnect("https://maps.googleapis.com");
    preconnect("https://maps.gstatic.com", { crossOrigin: "anonymous" });
  }
  useEffect(() => {
    if (mapVisible) startMapsLoad();
  }, [mapVisible]);

  // Mobile: si el lugar ya no está entre los visibles (otra búsqueda u otra página), no hay card.
  const selected = mapVisible && mobile && selectedId ? state.results.find((place) => place.id === selectedId) : undefined;
  const selectedVisible = selected?.id ?? null;
  useEffect(() => {
    hover.setSelected(selectedVisible);
  }, [hover, selectedVisible]);

  // Los callbacks del mapa son estables (leen mobile con una ref): el mapa y sus marcadores no se re-renderizan
  // cuando el host lo hace (por ejemplo, al arrastrar el panel).
  const mobileRef = useRef(mobile);
  useEffect(() => {
    mobileRef.current = mobile;
  }, [mobile]);

  const select = useCallback(
    (id: string) => {
      // Analítica: el marcador tocado, con su puesto en el ranking (sin coordenadas).
      const ref = resultRef(id);
      if (ref) track("map_marker_clicked", { place_id: id, slug: ref.slug, position: ref.position });
      if (mobileRef.current) {
        // Mobile: la card flota sobre el mapa y el panel baja para dejarle lugar.
        setSelectedId(id);
        setSnapPoint(SHEET_LOW);
        return;
      }
      hover.setHovered(id);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(cardId(id))?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    },
    [hover],
  );
  const closeSelected = useCallback(() => setSelectedId(null), []);
  const changeSnapPoint = useCallback((next: SheetSnapPoint) => {
    // Subir el panel cierra la card flotante.
    if (next !== SHEET_LOW) setSelectedId(null);
    setSnapPoint(next);
  }, []);
  const sheetState = useMemo(() => ({ snapPoint, onSnapPointChange: changeSnapPoint }), [snapPoint, changeSnapPoint]);

  // El panel arranca a media pantalla: los marcadores se encuadran arriba de él (el mapa ya termina en la baja).
  const bottomInset = useMemo(() => (mobile ? Math.round(window.innerHeight * SHEET_MID - parseFloat(SHEET_LOW)) : 0), [mobile]);

  // Con el panel en la alta, el header esconde la barra de filtros (Header.module.scss, html[data-sheet-high]): la
  // lista gana ese alto (el popup mide siempre hasta el header sin esa barra: --header-offset-collapsed, HeaderOffset).
  // El panel (ExploreSheet) se monta con la primera búsqueda que llega: antes no hay nada que esconder.
  const sheetHigh = mapVisible && mobile && state.fitKey > 0 && snapPoint === SHEET_HIGH;
  useEffect(() => {
    if (!sheetHigh) return;
    const root = document.documentElement;
    root.dataset.sheetHigh = "";
    return () => {
      delete root.dataset.sheetHigh;
    };
  }, [sheetHigh]);

  // Esperando la ubicación de la persona (LocationGate).
  const pendingLabel = state.locating ? LOCATING_LABEL : undefined;

  // Cada cosa en su lugar fijo del árbol: el mapa nunca se vuelve a montar.
  return (
    <SearchMapContext value={store}>
      <HoverContext value={hover}>
        <ExploreSheetContext value={sheetState}>
          {mapVisible && (
            <ResultsAnnouncer pending={state.pending || state.locating} count={state.count} nearby={state.nearby} fitKey={state.fitKey} pendingLabel={pendingLabel} />
          )}
          {props.children}
          {mapUsed && (
            <Activity mode={mapVisible ? "visible" : "hidden"}>
              <MapColumn>
                <SearchMap
                  onHover={hover.setHovered}
                  onSelect={select}
                  onMapClick={closeSelected}
                  bottomInset={bottomInset}
                />
                {/* Arriba y centrado sobre el mapa, también en mobile: fuera del panel (dentro, el Drawer tomaba el toque
                    como arrastre). Con el panel en la alta el mapa no se ve: no va. */}
                {!(mobile && snapPoint === SHEET_HIGH) && <ZoneButton />}
              </MapColumn>
            </Activity>
          )}
          {selected && <SelectedPlace place={selected} />}
        </ExploreSheetContext>
      </HoverContext>
    </SearchMapContext>
  );
};

export default ExploreMapProvider;
