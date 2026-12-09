"use client";

import { createContext, use, useLayoutEffect } from "react";
import type { SearchResult } from "@/server/search";
import type { LatLng } from "../Results/Map/SearchMap/SearchMap";
import type { NearbyCount } from "./results-count";
import { createSearchMapStore, type SearchMapPublish, type SearchMapStore } from "./search-map-store";

/** El store que la lista usa para pasarle lo visible al mapa persistente (lo provee ExploreMapProvider, en el layout de `(explore)`). */
export const SearchMapContext = createContext<SearchMapStore>(createSearchMapStore());

/**
 * La lista de una búsqueda publica sus resultados en el mapa: al montar avisa que es una búsqueda nueva (el mapa va a
 * encuadrar `focus`, la primera página), publica todos los resultados y al desmontar deja el mapa esperando la siguiente.
 */
export function usePublishSearchResults(
  results: SearchResult[],
  near: LatLng | null,
  count: number,
  nearby: NearbyCount | null = null,
  extra: Pick<SearchMapPublish, "zone" | "base" | "focus"> = {},
) {
  const store = use(SearchMapContext);
  const { zone = null, base = null, focus } = extra;
  useLayoutEffect(() => {
    store.begin();
    return () => store.end();
  }, [store]);
  useLayoutEffect(() => {
    store.publish({ results, focus, near, count, nearby, zone, base });
  }, [store, results, focus, near, count, nearby, zone, base]);
}
