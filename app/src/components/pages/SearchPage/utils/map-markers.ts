import type { LatLng } from "@/lib/location";

/**
 * Marcadores completos (con ícono) o puntos. Más lejos que dotsBelowZoom (la persona alejó el mapa: el encuadre nunca
 * queda tan lejos, MIN_FRAMING_ZOOM), todos son puntos. Más cerca, un lugar es marcador si no se pisa con uno mejor
 * rankeado: sus anclas a menos de sizePx en horizontal y en vertical (el globo mide 30 px). Al acercar hay más lugar y
 * los puntos pasan a ser marcadores.
 */
export const MAP_MARKERS = { dotsBelowZoom: 13, sizePx: 28 };

const TILE = 256;

/** La posición en píxeles del mundo a ese zoom (Web Mercator). */
const worldPixel = (point: LatLng, zoom: number) => {
  const scale = TILE * 2 ** zoom;
  const sin = Math.min(Math.max(Math.sin((point.lat * Math.PI) / 180), -0.9999), 0.9999);
  return {
    x: ((point.lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
};

/**
 * Los ids que van como marcador completo a ese zoom; `places` en orden de ranking (el primero gana). Una grilla de celdas
 * de sizePx: cada lugar sólo se compara con los ya puestos de las 9 celdas de alrededor.
 */
export function fullMarkerIds(places: (LatLng & { id: string })[], zoom: number): Set<string> {
  const full = new Set<string>();
  if (zoom < MAP_MARKERS.dotsBelowZoom) return full;
  const size = MAP_MARKERS.sizePx;
  const grid = new Map<string, { x: number; y: number }[]>();
  for (const place of places) {
    const { x, y } = worldPixel(place, zoom);
    const cx = Math.floor(x / size);
    const cy = Math.floor(y / size);
    let blocked = false;
    for (let dx = -1; dx <= 1 && !blocked; dx++) {
      for (let dy = -1; dy <= 1 && !blocked; dy++) {
        blocked = (grid.get(`${cx + dx},${cy + dy}`) ?? []).some((other) => Math.abs(other.x - x) < size && Math.abs(other.y - y) < size);
      }
    }
    if (blocked) continue;
    full.add(place.id);
    const key = `${cx},${cy}`;
    grid.set(key, [...(grid.get(key) ?? []), { x, y }]);
  }
  return full;
}
