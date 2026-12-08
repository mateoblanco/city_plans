"use client";

import { useMemo } from "react";
import type { LatLng } from "@/lib/location";
import { usePublishSearchResults } from "@/components/pages/SearchPage/utils/use-search-map";
import { homeMapPublish } from "../utils/home-location";

type Props = {
  /** El punto "Tu ubicación" (dentro de Montevideo): el mapa se centra ahí; sin él, en Montevideo. */
  near: LatLng | null;
};

/**
 * No dibuja nada: la home le publica al mapa del layout que no hay lugares (homeMapPublish), y la ubicación de la
 * persona si la hay. El mapa (mobile, de fondo) queda sin marcadores, centrado en ella o en Montevideo, y el panel
 * (ExploreSheet) se monta con esta publicación. Cada montaje es un encuadre nuevo (HomeLocation le cambia la key al
 * encontrar la ubicación). Al volver de /search (Next muestra de nuevo la home guardada) vuelve a publicar: los
 * marcadores se van y se recentra.
 */
const HomeMapPublisher = (props: Props) => {
  const publish = useMemo(() => homeMapPublish(props.near), [props.near]);
  usePublishSearchResults(publish.results, publish.near, publish.count, null, { base: publish.base });
  return null;
};

export default HomeMapPublisher;
