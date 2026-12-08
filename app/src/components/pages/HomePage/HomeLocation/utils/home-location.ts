import type { SearchResult } from "@/server/search";
import { MONTEVIDEO_BOUNDS, type LatLng, type UserLocation } from "@/lib/location";
import type { SearchMapPublish } from "@/components/pages/SearchPage/utils/search-map-store";

/** Siempre el mismo array: publicar de nuevo lo mismo no avisa al mapa. */
const NO_RESULTS: SearchResult[] = [];
/** "Buscar en esta zona" desde la home: /search sin texto ni filtros, en el área visible (zoneHref). */
const HOME_BASE = { state: { q: "" }, chips: [] };

/** Lo que la home le publica al mapa: ningún lugar (el mapa de la home no tiene marcadores) y la ubicación, si hay. */
export const homeMapPublish = (near: LatLng | null): SearchMapPublish => ({ results: NO_RESULTS, near, count: 0, base: HOME_BASE });

export type EntryAsk = {
  /** Debajo de md: la home con el mapa de fondo. En desktop la home no tiene mapa y nunca pide el permiso. */
  mobile: boolean;
  /** isBot(navigator.userAgent): un bot nunca ve el pedido. */
  bot: boolean;
  /** La cookie `here` (readLocationCookie). */
  cookie: UserLocation | null;
  /** La bienvenida se va a mostrar (shouldShowWelcome): no se pide encima del diálogo. */
  welcome: boolean;
};

/**
 * Cuándo pide la home la ubicación al entrar (con el diálogo del navegador si hace falta):
 * - `now`: apenas hidrata.
 * - `after-welcome`: cuando se cierra la bienvenida.
 * - `never`: desktop, un bot, o la cookie ya dice algo (coordenadas: ya está; `denied`: no se vuelve a pedir solo;
 *   `skip`: falló o tardó en esta sesión). Con `never` la home igual renueva sin diálogo la que ya hay
 *   (refreshGrantedLocation), como siempre.
 */
export function entryAsk(input: EntryAsk): "now" | "after-welcome" | "never" {
  if (!input.mobile || input.bot || input.cookie) return "never";
  return input.welcome ? "after-welcome" : "now";
}

/** El punto "Tu ubicación" en el mapa de la home: sólo dentro de Montevideo (fuera, el mapa queda en la ciudad). */
export function homeMapNear(cookie: UserLocation | null): LatLng | null {
  if (cookie?.kind !== "coords") return null;
  const { south, west, north, east } = MONTEVIDEO_BOUNDS;
  const inside = cookie.lat >= south && cookie.lat <= north && cookie.lng >= west && cookie.lng <= east;
  return inside ? { lat: cookie.lat, lng: cookie.lng } : null;
}
