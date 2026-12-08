"use client";

import { useEffect, useMemo, useState } from "react";
import type { LatLng } from "@/lib/location";
import type { SearchResult } from "@/server/search";
import { usePublishSearchResults } from "@/components/pages/SearchPage/utils/use-search-map";
import { setResultPositions } from "@/components/pages/SearchPage/utils/result-positions";
import { fetchHomeMapPlaces, homeMapPublish } from "../utils/home-location";

type Props = {
  /** El punto "Tu ubicación" (dentro de Montevideo): los lugares son los cercanos a él; sin él, los del centro. */
  near: LatLng | null;
  /** Pedir los lugares cercanos: sólo mobile (en desktop la home no tiene mapa) y nunca para un bot. */
  places: boolean;
};

type PublishProps = { near: LatLng | null; results?: SearchResult[] };

/** Una publicación: montarla es un encuadre nuevo (begin), así el mapa encuadra de nuevo cuando llegan los lugares. */
const Publish = (props: PublishProps) => {
  const publish = useMemo(() => homeMapPublish(props.near, props.results), [props.near, props.results]);
  usePublishSearchResults(publish.results, publish.near, publish.count, null, { base: publish.base });
  return null;
};

/**
 * No dibuja nada: le publica al mapa del layout (mobile, de fondo) la ubicación de la persona y, cuando llegan, los
 * lugares cercanos ("cerca tuyo" en Todo, hasta 30: /api/search/nearby), con un encuadre nuevo que los muestra
 * alrededor de ella. El panel (ExploreSheet) se monta con la primera publicación y sigue siendo la home. Cada montaje
 * vuelve a pedirlos (HomeLocation le cambia la key al encontrar la ubicación). Al volver de /search (Next muestra de
 * nuevo la home guardada) vuelve a publicar: se van los marcadores de la búsqueda y vuelven los de la home.
 */
const HomeMapPublisher = (props: Props) => {
  const [results, setResults] = useState<SearchResult[] | null>(null);

  useEffect(() => {
    if (!props.places) return;
    const controller = new AbortController();
    fetchHomeMapPlaces(controller.signal).then(setResults, () => {
      // Sin lugares el mapa queda como estaba (la ubicación o Montevideo).
    });
    return () => controller.abort();
  }, [props.places]);

  // Analítica del marcador tocado (map_marker_clicked): su puesto entre los de la home.
  useEffect(() => {
    if (results) setResultPositions(results);
  }, [results]);

  return <Publish key={results ? "places" : "empty"} near={props.near} results={results ?? undefined} />;
};

export default HomeMapPublisher;
