import type { Bounds } from "@/lib/location";

/** Movió el mapa: el centro se corrió más de un 10 % del alto o del ancho, o el tamaño cambió más de un 10 % (zoom). */
export const movedEnough = (from: Bounds, to: Bounds) => {
  const height = from.north - from.south;
  const width = from.east - from.west;
  const shiftLat = Math.abs((to.north + to.south) / 2 - (from.north + from.south) / 2);
  const shiftLng = Math.abs((to.east + to.west) / 2 - (from.east + from.west) / 2);
  const scale = (to.north - to.south) / height;
  return shiftLat > height * 0.1 || shiftLng > width * 0.1 || Math.abs(scale - 1) > 0.1;
};

/**
 * Los marcadores que se montan: los que caen en el área visible agrandada `margin` veces su alto y su ancho a cada lado
 * (al mover un poco el mapa ya están). Sin área todavía (el mapa recién creado), todos.
 */
export const inView = <T extends { lat: number; lng: number }>(points: T[], bounds: Bounds | null, margin = 0.2): T[] => {
  if (!bounds) return points;
  const padLat = (bounds.north - bounds.south) * margin;
  const padLng = (bounds.east - bounds.west) * margin;
  const south = bounds.south - padLat;
  const north = bounds.north + padLat;
  const west = bounds.west - padLng;
  const east = bounds.east + padLng;
  return points.filter((point) => point.lat >= south && point.lat <= north && point.lng >= west && point.lng <= east);
};

