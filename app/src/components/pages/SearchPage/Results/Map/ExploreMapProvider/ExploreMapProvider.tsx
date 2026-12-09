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
import PageScrollLock from "../../../PageScrollLock/PageScrollLock";
import { SHEET_HIGH, SHEET_LOW, SHEET_MID, type SheetSnapPoint } from "../../../utils/sheet";
import { cardId, createHoverStore, HoverContext } from "../../../utils/hover";
import { createSearchMapStore, INITIAL_SEARCH_MAP_STATE } from "../../../utils/search-map-store";
import { LOCATING_LABEL } from "../../../utils/results-count";
import { SearchMapContext } from "../../../utils/use-search-map";
import { ExploreSheetContext } from "../../../utils/explore-sheet";
import { useMobile } from "../../../utils/use-mobile";
import { resultRef } from "../../../utils/result-positions";
import { track } from "@/lib/product-analytics/track";
import { isBot } from "@/lib/bots";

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
 * El mapa se ve en /search y, en mobile, también en la home (de fondo, detrás del panel, desde que carga la página y
 * con el panel abajo de la alta; antes, el fondo liso de MapColumn). En la home de desktop no hay mapa: una vez montado
 * queda oculto (Activity), así volver no lo crea de nuevo. Un bot nunca tiene mapa.
 */
const ExploreMapProvider = (props: Props) => {
  // null en la home, "search" en /search. Con pathnames estáticos se resuelve al prerenderizar (no abre un hueco).
  const segment = useSelectedLayoutSegment();
  const onSearch = segment === "search";
  const mobile = useMobile();
  // Un bot (Googlebot renderiza como mobile y corre JS) nunca ve el mapa ni baja nada de Google.
  const bot = useSyncExternalStore(noSubscribe, clientIsBot, serverIsBot);
  // La home de mobile muestra el mapa de entrada (si no, el fondo liso no se entiende como mapa), pero recién con la
  // página cargada (evento load): no compite con el HTML, las fotos y el JS de la página.
  const loaded = useSyncExternalStore(subscribeReadyState, pageLoaded, serverPageLoaded);
  const [snapPoint, setSnapPoint] = useState<SheetSnapPoint>(SHEET_MID);
  // Costo: en la home, con el panel en la alta el mapa no se ve. Se crea recién con el panel abajo un momento
  // (HOME_MAP_DELAY_MS: si la persona lo sube enseguida, no se paga). Ya creado, queda.
  const homeReady = useSettled(mobile && loaded && snapPoint !== SHEET_HIGH, HOME_MAP_DELAY_MS);
  const mapVisible = !bot && (onSearch || homeReady);
  // Montado alguna vez: desde ahí queda en el árbol (oculto fuera de /search y de la home de mobile).
  const [mapUsed, setMapUsed] = useState(mapVisible);
  if (mapVisible && !mapUsed) setMapUsed(true);
  const mapShown = !bot && (onSearch || mobile);

  const [hover] = useState(createHoverStore);
  const [store] = useState(createSearchMapStore);
  const state = useSyncExternalStore(store.subscribe, store.getState, () => INITIAL_SEARCH_MAP_STATE);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // /search: Maps JS lo antes posible, sin esperar el chunk de SearchMap (no bloquea: es un script async). La home,
  // recién cuando muestra el mapa (mobile, con la primera interacción); en desktop no lo baja.
  if (onSearch && !bot) {
    preconnect("https://maps.googleapis.com");
    preconnect("https://maps.gstatic.com", { crossOrigin: "anonymous" });
  }
  useEffect(() => {
    // Al hidratar, `bot` todavía es el valor del servidor: se vuelve a mirar acá.
    if (mapVisible && !clientIsBot()) startMapsLoad();
  }, [mapVisible]);

  // Mobile: si el lugar ya no está entre los resultados (otra búsqueda), no hay card. En /search y en la
  // home (sus lugares cercanos).
  const selected = mobile && selectedId ? state.results.find((place) => place.id === selectedId) : undefined;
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
      const card = document.getElementById(cardId(id));
      // El mapa muestra todos los resultados: si la card todavía no se cargó, la lista suma páginas y la trae.
      if (!card) {
        store.reveal(id);
        return;
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    },
    [hover, store],
  );
  const closeSelected = useCallback(() => setSelectedId(null), []);
  // La altura y la página actuales, para la analítica del cambio de altura (el callback es estable).
  const snapRef = useRef({ snapPoint, onSearch });
  useEffect(() => {
    snapRef.current = { snapPoint, onSearch };
  }, [snapPoint, onSearch]);
  const changeSnapPoint = useCallback((next: SheetSnapPoint) => {
    // Subir el panel cierra la card flotante.
    if (next !== SHEET_LOW) setSelectedId(null);
    // Analítica: sólo lo que hizo la persona (tocar un marcador baja el panel sin pasar por acá).
    if (next !== snapRef.current.snapPoint) {
      track("sheet_snap_changed", { snap: SNAP_NAMES.get(next) ?? "low", page: snapRef.current.onSearch ? "search" : "home" });
    }
    setSnapPoint(next);
  }, []);
  const sheetState = useMemo(() => ({ snapPoint, onSnapPointChange: changeSnapPoint }), [snapPoint, changeSnapPoint]);

  // El panel arranca a media pantalla: los marcadores se encuadran arriba de él (el mapa ya termina en la baja).
  const bottomInset = useMemo(() => (mobile ? Math.round(window.innerHeight * SHEET_MID - parseFloat(SHEET_LOW)) : 0), [mobile]);

  // Con el panel en la alta, el header esconde la barra de filtros (Header.module.scss, html[data-sheet-high]): la
  // lista gana ese alto (el popup mide siempre hasta el header sin esa barra: --header-offset-collapsed, HeaderOffset).
  // El panel (ExploreSheet) se monta con lo primero que publica la página: antes no hay nada que esconder.
  const sheetHigh = mobile && state.fitKey > 0 && snapPoint === SHEET_HIGH;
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
          <PageScrollLock />
          {onSearch && (
            <ResultsAnnouncer pending={state.pending || state.locating} count={state.count} nearby={state.nearby} fitKey={state.fitKey} pendingLabel={pendingLabel} />
          )}
          {props.children}
          {/* La columna (su fondo liso) va siempre, también en el HTML del servidor: en la home de mobile es el fondo
              del panel antes de hidratar. En la home, desde md no se ve. */}
          <MapColumn mobileOnly={!onSearch}>
            {mapUsed && !bot && (
              <Activity mode={mapShown ? "visible" : "hidden"}>
                <SearchMap
                  onHover={hover.setHovered}
                  onSelect={select}
                  onMapClick={closeSelected}
                  bottomInset={bottomInset}
                />
                {/* Arriba y centrado sobre el mapa, también en mobile: fuera del panel (dentro, el Drawer tomaba el toque
                    como arrastre). Con el panel en la alta el mapa no se ve: no va. */}
                {!(mobile && snapPoint === SHEET_HIGH) && <ZoneButton />}
              </Activity>
            )}
          </MapColumn>
          {selected && <SelectedPlace place={selected} />}
        </ExploreSheetContext>
      </HoverContext>
    </SearchMapContext>
  );
};

/** Cuánto tiene que quedar el panel abajo (no en la alta), con la página cargada, para crear el mapa de la home. */
const HOME_MAP_DELAY_MS = 400;

const SNAP_NAMES = new Map<SheetSnapPoint, "low" | "mid" | "high">([
  [SHEET_LOW, "low"],
  [SHEET_MID, "mid"],
  [SHEET_HIGH, "high"],
]);

const noSubscribe = () => () => {};
const clientIsBot = () => isBot(navigator.userAgent);
const serverIsBot = () => false;

/** true cuando `value` lleva `ms` en true; vuelve a false apenas deja de serlo. Con 0, al mismo tiempo. */
const useSettled = (value: boolean, ms: number) => {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!value) return;
    const timer = setTimeout(() => setSettled(true), ms);
    return () => {
      clearTimeout(timer);
      setSettled(false);
    };
  }, [value, ms]);
  return value && settled;
};

/** La página terminó de cargar (document.readyState "complete", el evento load). En el servidor, no. */
const subscribeReadyState = (onChange: () => void) => {
  document.addEventListener("readystatechange", onChange);
  return () => document.removeEventListener("readystatechange", onChange);
};
const pageLoaded = () => document.readyState === "complete";
const serverPageLoaded = () => false;

export default ExploreMapProvider;
