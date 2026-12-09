import { metersBetween, type LatLng } from "@/lib/location";

/**
 * Encuadre de una búsqueda: el núcleo de los mejores, no todos los resultados. clusterRadiusM, el radio para contar
 * vecinos; frameRadiusM, hasta dónde del centro entra un punto al encuadre; con menos de minPoints puntos, todos.
 */
// En mobile el mapa a la vista (entre el header y el panel a media altura) tiene ~160 px de alto: con más radio, el
// encuadre se aleja hasta la ciudad entera.
export const MAP_FRAMING = { clusterRadiusM: 1000, frameRadiusM: 1500, minPoints: 4 };

/**
 * Qué puntos encuadrar, de los primeros resultados en orden de ranking: el centro es el que tiene más vecinos a
 * clusterRadiusM (a igual cantidad, el mejor rankeado) y entran los que están a frameRadiusM de él. Así un resultado en
 * la otra punta de la ciudad no abre el mapa a toda Montevideo: sigue en el mapa y aparece al moverlo o alejarlo.
 */
export function framingPoints<T extends LatLng>(points: T[]): T[] {
  if (points.length < MAP_FRAMING.minPoints) return points;
  let center = points[0];
  let most = 0;
  for (const point of points) {
    const neighbors = points.filter((other) => metersBetween(point, other) <= MAP_FRAMING.clusterRadiusM).length;
    if (neighbors > most) {
      most = neighbors;
      center = point;
    }
  }
  return points.filter((point) => metersBetween(center, point) <= MAP_FRAMING.frameRadiusM);
}

/**
 * Lo más lejos que encuadra una búsqueda sin cerca mío ni zona. En mobile, con el panel a media altura, a la vista
 * quedan ~100 px de mapa: encuadrar aunque sea 2 km pedía zoom 12 (casi toda la ciudad). Más lejos de esto, se centra
 * en el núcleo con este zoom y lo que no entra queda alrededor.
 */
export const MIN_FRAMING_ZOOM = 13;

type Box = { north: number; south: number; east: number; west: number };

const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** El zoom (con decimales) con el que `box` entra justo en `width` × `height` px (Web Mercator, tiles de 256 px). */
export function zoomToFit(box: Box, width: number, height: number): number {
  const lngFraction = Math.max(box.east - box.west, 1e-9) / 360;
  const latFraction = Math.max(mercatorY(box.north) - mercatorY(box.south), 1e-9) / (2 * Math.PI);
  return Math.min(Math.log2(width / 256 / lngFraction), Math.log2(height / 256 / latFraction));
}

export const boxOf = (points: LatLng[]): Box => ({
  north: Math.max(...points.map((point) => point.lat)),
  south: Math.min(...points.map((point) => point.lat)),
  east: Math.max(...points.map((point) => point.lng)),
  west: Math.min(...points.map((point) => point.lng)),
});
