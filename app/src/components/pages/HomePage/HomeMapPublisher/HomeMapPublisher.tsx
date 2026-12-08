"use client";

import type { SearchResult } from "@/server/search";
import { usePublishSearchResults } from "@/components/pages/SearchPage/utils/use-search-map";

/** Siempre el mismo array: publicar de nuevo lo mismo no avisa al mapa. */
const NO_RESULTS: SearchResult[] = [];

/**
 * No dibuja nada: la home le publica al mapa del layout que no hay lugares. El mapa (mobile, de fondo) queda sin
 * marcadores, centrado en Montevideo, y el panel (ExploreSheet) se monta con esta publicación. Al volver de /search
 * (Next muestra de nuevo la home guardada) vuelve a publicar: los marcadores de la búsqueda se van.
 */
const HomeMapPublisher = () => {
  usePublishSearchResults(NO_RESULTS, null, 0);
  return null;
};

export default HomeMapPublisher;
