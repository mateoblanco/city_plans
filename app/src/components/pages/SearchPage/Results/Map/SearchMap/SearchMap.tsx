"use client";

import { AdvancedMarker, APIProvider, Map, useMap } from "@vis.gl/react-google-maps";
import { memo, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { MONTEVIDEO_CENTER as MONTEVIDEO, type Bounds } from "@/lib/location";
import type { IconCategory } from "@shared/icon-categories.ts";
import MapMarker from "@/components/MapMarker/MapMarker";
import { useIsActiveMarker } from "../../../utils/hover";
import { SearchMapContext } from "../../../utils/use-search-map";
import { inView, movedEnough } from "../../../utils/viewport";
import { fullMarkerIds } from "../../../utils/map-markers";
import { boxOf, framingPoints, MIN_FRAMING_ZOOM, zoomToFit } from "../../../utils/map-framing";
import { MAPS_API_KEY, MAPS_LANGUAGE, MAPS_REGION } from "./maps-loader";
import styles from "./SearchMap.module.scss";

export type LatLng = { lat: number; lng: number };
/** cardId: la card del lugar; las sucursales de una marca comparten la card y se resaltan juntas. */
export type MapPlace = LatLng & { id: string; cardId: string; name: string; iconCategory: IconCategory | null };

const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID;

/** Arriba de cualquier puesto (zIndex de los marcadores): el resaltado; el punto de la persona, uno más. */
const MAX_Z = 100000;

/** Desktop: 64px de aire a cada lado al encuadrar. */
const FIT_PADDING = 64;

type FitBoundsProps = {
  places: LatLng[];
  /** Cambia con cada búsqueda nueva: sólo entonces (o cuando el mapa queda listo) se encuadra. */
  fitKey: number;
  bottomInset: number;
  /** "Zona del mapa": no se reencuadra (salvo la primera vez: un link compartido encuadra la zona). */
  zone: Bounds | null;
  camera: RefObject<CameraState>;
  /** Lo más lejos que puede quedar el encuadre: si los puntos piden más, se centra en ellos con este zoom. */
  minZoom?: number;
};

/**
 * Lo que hizo el programa con la cámara, para distinguirlo de lo que hizo la persona: programmatic mientras dura un
 * encuadre (hasta el próximo idle o un tope de tiempo) y reference, la vista después del último encuadre o búsqueda.
 */
type CameraState = {
  programmatic: boolean;
  reference: Bounds | null;
  fitted: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  /** El último encuadre: en qué mapa y por qué búsqueda (fitKey). */
  last: { map: GoogleMap; fitKey: number } | null;
};

type GoogleMap = NonNullable<ReturnType<typeof useMap>>;

const sameBounds = (a: Bounds, b: Bounds) => a.south === b.south && a.west === b.west && a.north === b.north && a.east === b.east;

/** Lo que se ve cuando el mapa queda quieto. */
type MapView = { bounds: Bounds; zoom: number };

const boundsOf = (map: GoogleMap): Bounds | null => {
  const bounds = map.getBounds();
  if (!bounds) return null;
  const ne = bounds.getNorthEast();
  const sw = bounds.getSouthWest();
  return { south: sw.lat(), west: sw.lng(), north: ne.lat(), east: ne.lng() };
};

/** Marca el encuadre que viene como del programa; si la cámara no cambia (no hay idle), lo suelta igual. */
const startProgrammatic = (map: GoogleMap, camera: CameraState) => {
  camera.programmatic = true;
  if (camera.timer) clearTimeout(camera.timer);
  camera.timer = setTimeout(() => {
    camera.programmatic = false;
    camera.reference = boundsOf(map);
  }, 1500);
};

/**
 * Cuánto del mapa tapa el header, medido al encuadrar. En mobile el mapa arranca arriba de todo, debajo del header (así
 * no baja cuando el header crece con la barra de filtros: MapColumn); en desktop arranca debajo y es 0.
 */
const coveredByHeader = (map: NonNullable<ReturnType<typeof useMap>>) => {
  const header = document.querySelector("header");
  if (!header) return 0;
  return Math.max(0, Math.round(header.getBoundingClientRect().bottom - map.getDiv().getBoundingClientRect().top));
};

/**
 * Encuadra al llegar una búsqueda nueva: el núcleo de los primeros resultados (framingPoints; todos, con la ubicación de
 * la persona, en cerca mío) o, sin nada, Montevideo. Los demás marcadores siguen en el mapa, alrededor. Con
 * bottomInset (mobile: lo que tapa el panel de resultados) y lo que tapa el header, encuadra en la parte del mapa que
 * queda a la vista. El panel que sube o baja no vuelve a encuadrar.
 */
const FitBounds = (props: FitBoundsProps) => {
  const map = useMap();
  // Los puntos y el inset más recientes, sin que sean dependencias del efecto.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    if (!map) return;
    const { places, bottomInset, zone, camera, fitKey, minZoom } = latest.current;
    // El mismo mapa vuelve a aparecer (oculto y vuelto a mostrar: la página o el mapa salen de un Activity, con
    // reuseMaps) sin una búsqueda nueva: queda la vista que dejó la persona.
    const last = camera.current.last;
    if (last && last.map === map && last.fitKey === fitKey) return;
    camera.current.last = { map, fitKey };
    const fitted = camera.current.fitted;
    camera.current.fitted = true;
    // Buscar en una zona no mueve el mapa: la persona ya eligió la vista. Esa vista pasa a ser la referencia.
    if (zone && fitted) {
      camera.current.reference = boundsOf(map);
      return;
    }
    startProgrammatic(map, camera.current);
    const topInset = coveredByHeader(map);
    if (zone) {
      map.fitBounds({ north: zone.north, south: zone.south, east: zone.east, west: zone.west }, 0);
    } else if (places.length === 0) {
      map.setCenter(MONTEVIDEO);
      map.setZoom(13);
    } else if (places.length === 1) {
      map.setCenter(places[0]);
      map.setZoom(15);
      // El punto, en el centro de lo que se ve entre el header y el panel.
      if (bottomInset !== topInset) map.panBy(0, (bottomInset - topInset) / 2);
    } else {
      // Límites como literal: no depende del global `google` (ni de sus tipos en el editor).
      const bounds = boxOf(places);
      const padding =
        bottomInset > 0
          ? { top: topInset + 32, right: 24, left: 24, bottom: bottomInset + 24 }
          : { top: topInset + FIT_PADDING, right: FIT_PADDING, left: FIT_PADDING, bottom: FIT_PADDING };
      const div = map.getDiv().getBoundingClientRect();
      const width = div.width - padding.left - padding.right;
      const height = div.height - padding.top - padding.bottom;
      if (minZoom !== undefined && width > 0 && height > 0 && zoomToFit(bounds, width, height) < minZoom) {
        // No entran sin alejarse de más: el centro de los puntos, en el centro de lo que queda a la vista.
        map.setCenter({ lat: (bounds.north + bounds.south) / 2, lng: (bounds.east + bounds.west) / 2 });
        map.setZoom(minZoom);
        map.panBy(0, (padding.bottom - padding.top) / 2);
      } else {
        map.fitBounds(bounds, padding);
      }
    }
  }, [map, props.fitKey]);

  return null;
};

type ViewportWatcherProps = {
  camera: RefObject<CameraState>;
  onMoved: (bounds: Bounds) => void;
  /** El área visible y el zoom cada vez que el mapa queda quieto: qué marcadores montar y cuáles van como punto. */
  onIdle: (view: MapView) => void;
};

/**
 * Cuando el mapa queda quieto (idle): si fue un encuadre del programa, esa vista es la referencia; si lo movió la
 * persona (arrastre o zoom) lo suficiente, avisa el área visible ("Buscar en esta zona"). Mover el mapa no busca.
 */
const ViewportWatcher = (props: ViewportWatcherProps) => {
  const map = useMap();
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  useEffect(() => {
    if (!map) return;
    // El mismo mapa que vuelve (reuseMaps) puede no moverse más: su área ya está.
    const current = boundsOf(map);
    const currentZoom = map.getZoom();
    if (current && currentZoom !== undefined) latest.current.onIdle({ bounds: current, zoom: currentZoom });
    const listener = map.addListener("idle", () => {
      const camera = latest.current.camera.current;
      const bounds = boundsOf(map);
      if (!bounds) return;
      const zoom = map.getZoom();
      if (zoom !== undefined) latest.current.onIdle({ bounds, zoom });
      if (camera.programmatic || !camera.reference) {
        if (camera.timer) clearTimeout(camera.timer);
        camera.programmatic = false;
        camera.reference = bounds;
        return;
      }
      if (movedEnough(camera.reference, bounds)) latest.current.onMoved(bounds);
    });
    return () => listener.remove();
  }, [map]);
  return null;
};

type PlaceMarkerProps = {
  place: MapPlace;
  /** Más alto cuanto mejor el puesto: donde se pisan, quedan arriba los mejores (el resaltado, arriba de todos). */
  zIndex: number;
  /** Un punto en lugar del globo (se pisa con uno mejor rankeado o el mapa está lejos); resaltado, el globo. */
  point: boolean;
  onHover: (cardId: string | null) => void;
  onSelect: (cardId: string) => void;
};

/**
 * Un marcador por lugar, memoizado: `place` es el mismo objeto mientras no cambie y los callbacks son estables, así que
 * sólo se re-renderiza cuando su card entra o sale del resaltado (se suscribe a eso solo).
 */
const PlaceMarker = memo(function PlaceMarker(props: PlaceMarkerProps) {
  const active = useIsActiveMarker(props.place.cardId);
  const { place, onHover, onSelect } = props;
  return (
    <AdvancedMarker
      position={place}
      title={place.name}
      zIndex={active ? MAX_Z : props.zIndex}
      onClick={() => onSelect(place.cardId)}
      onMouseEnter={() => onHover(place.cardId)}
      onMouseLeave={() => onHover(null)}
    >
      <MapMarker category={place.iconCategory} active={active} point={props.point && !active} />
    </AdvancedMarker>
  );
});

type Props = {
  onHover: (cardId: string | null) => void;
  onSelect: (cardId: string) => void;
  /** Un toque en el mapa, fuera de un marcador (mobile: cierra la card flotante). */
  onMapClick?: () => void;
  /** Mobile: cuánto del mapa tapa el panel de resultados, para encuadrar en lo que queda a la vista. */
  bottomInset?: number;
};

/**
 * El mapa y sus marcadores. Lee los puntos de la búsqueda del store (SearchMapContext, lo que publica la lista): así
 * APIProvider no se vuelve a renderizar con cada búsqueda o "Ver más" (si lo hiciera, cambiaría su contexto y se
 * re-renderizarían todos los marcadores).
 */
const MapContent = (props: Props) => {
  const store = use(SearchMapContext);
  const { places, focus, near, fitKey, zone } = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  // Con cerca mío los resultados ya están alrededor de la persona: se encuadran todos con ella. Si no, el núcleo.
  const framed = useMemo(() => (near ? [...focus, near] : framingPoints(focus)), [focus, near]);
  // Todos los resultados están en el mapa, pero se montan sólo los de alrededor de lo que se ve (con cientos de
  // marcadores, el mapa se trababa): al mover el mapa, cuando queda quieto, aparecen los nuevos.
  const [view, setView] = useState<MapView | null>(null);
  // Antes de que el mapa tenga área (recién creado: llega con el primer idle), ninguno.
  const shown = useMemo(() => (view ? inView(places, view.bounds) : []), [places, view]);
  const onIdle = useCallback(
    (next: MapView) => setView((previous) => (previous && previous.zoom === next.zoom && sameBounds(previous.bounds, next.bounds) ? previous : next)),
    [],
  );
  // Con ícono, los que no se pisan con uno mejor rankeado a este zoom (de lejos, ninguno). Sobre todos los lugares, no
  // sólo los montados: mover el mapa no cambia quién es punto, sólo acercar o alejar.
  const zoom = view?.zoom ?? null;
  const full = useMemo(() => (zoom === null ? new Set<string>() : fullMarkerIds(places, zoom)), [places, zoom]);
  // Puestos como zIndex: el primero arriba. places viene en el orden de la lista.
  const ranks = useMemo(() => new globalThis.Map(places.map((place, index) => [place.id, places.length - index])), [places]);
  const camera = useRef<CameraState>({ programmatic: false, reference: null, fitted: false, timer: null, last: null });
  // El mapa se crea con la primera búsqueda (Maps JS ya se viene bajando desde antes: maps-loader). Creado antes,
  // bajaría los tiles de Montevideo y después, al encuadrar, todos de nuevo.
  if (fitKey === 0) return null;

  return (
    <Map
      className={styles.map}
      mapId={MAP_ID}
      defaultCenter={MONTEVIDEO}
      defaultZoom={13}
      disableDefaultUI
      clickableIcons={false}
      gestureHandling="greedy"
      // Ocultarlo (Activity: la página que Next guarda al navegar, o el mapa fuera de /search) desmonta sus efectos; sin
      // esto, al volver se crearía otro google.maps.Map (otra carga cobrada). Así vuelve el mismo, con su vista.
      reuseMaps
      onClick={props.onMapClick}
    >
      {shown.map((place) => (
        <PlaceMarker key={place.id} place={place} zIndex={ranks.get(place.id) ?? 0} point={!full.has(place.id)} onHover={props.onHover} onSelect={props.onSelect} />
      ))}
      {near && (
        <AdvancedMarker position={near} title="Tu ubicación" zIndex={MAX_Z + 1}>
          <div className={styles.userMarker} />
        </AdvancedMarker>
      )}
      <FitBounds
        places={framed}
        fitKey={fitKey}
        bottomInset={props.bottomInset ?? 0}
        zone={zone}
        camera={camera}
        // Con cerca mío entran todos con la persona (los radios ya los acotan).
        minZoom={near ? undefined : MIN_FRAMING_ZOOM}
      />
      <ViewportWatcher camera={camera} onMoved={store.setViewport} onIdle={onIdle} />
    </Map>
  );
};

/**
 * Memoizado y con props estables: ni el host (ExploreMapProvider, que se re-renderiza al arrastrar el panel) ni una búsqueda nueva
 * lo vuelven a renderizar; lo que cambia lo lee MapContent.
 */
const SearchMap = memo(function SearchMap(props: Props) {
  if (!MAPS_API_KEY) return <p className={styles.mapMessage}>Mapa no disponible</p>;

  return (
    <APIProvider apiKey={MAPS_API_KEY} language={MAPS_LANGUAGE} region={MAPS_REGION}>
      <MapContent {...props} />
    </APIProvider>
  );
});

export default SearchMap;
