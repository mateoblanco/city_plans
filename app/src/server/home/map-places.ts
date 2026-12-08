import { inMontevideo, locationCookieValue, MONTEVIDEO_CENTER, parseLocationCookie } from '@/lib/location'

/** Cuántos lugares muestra el mapa de la home (mobile). */
export const HOME_MAP_PLACES = 30

/**
 * Desde dónde busca el mapa de la home: la ubicación de la cookie `here` si está en Montevideo; si no (sin ubicación,
 * negada o fuera de la ciudad), el centro. Es el valor de cookie que recibe searchPlaces como `userLocation`.
 */
export function homeMapOrigin(cookie: string | null | undefined): string {
  const location = parseLocationCookie(cookie)
  const point = location?.kind === 'coords' && inMontevideo(location) ? location : MONTEVIDEO_CENTER
  return locationCookieValue(point.lat, point.lng)
}
