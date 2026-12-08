"use client";

import type { SearchResult } from "@/server/search";
import type { LatLng } from "@/lib/location";
import { usePublishSearchResults } from "@/components/pages/SearchPage/utils/use-search-map";

/** Siempre el mismo array: publicar de nuevo lo mismo no avisa al mapa. */
const NO_RESULTS: SearchResult[] = [];
/** "Buscar en esta zona" desde la home: /search sin texto ni filtros, en el área visible (zoneHref). */
const HOME_BASE = { state: { q: "" }, chips: [] };
const EXTRA = { base: HOME_BASE };

type Props = {
  /** El punto "Tu ubicación" (dentro de Montevideo): el mapa se centra ahí; sin él, en Montevideo. */
  near: LatLng | null;
};

/**
 * No dibuja nada: la home le publica al mapa del layout que no hay lugares, y la ubicación de la persona si la hay. El
 * mapa (mobile, de fondo) queda sin marcadores, centrado en ella o en Montevideo, y el panel (ExploreSheet) se monta con
 * esta publicación. Cada montaje es un encuadre nuevo (HomeLocation le cambia la key al encontrar la ubicación). Al
 * volver de /search (Next muestra de nuevo la home guardada) vuelve a publicar: los marcadores se van y se recentra.
 */
const HomeMapPublisher = (props: Props) => {
  usePublishSearchResults(NO_RESULTS, props.near, 0, null, EXTRA);
  return null;
};

export default HomeMapPublisher;
