/**
 * Si hubo una navegación dentro de la app en esta carga de la página. Vive en memoria del módulo: una carga completa (URL
 * abierta directo, recarga, otra pestaña) empieza sin historial propio, así "← Volver" va a la home y no a otro sitio.
 */
let lastPath: string | null = null;
let navigated = false;

/** Lo llama NavigationTracker con cada pathname: un pathname distinto del anterior es una navegación dentro de la app. */
export function recordPath(path: string) {
  if (lastPath !== null && lastPath !== path) navigated = true;
  lastPath = path;
}

export function hasInAppHistory() {
  return navigated;
}

/**
 * La página actual es la primera de esta carga: no hubo otra antes (o la única registrada es ella misma). En el servidor
 * y al hidratar una carga completa `lastPath` es null (recordPath corre en un efecto del cliente), así que el HTML ya
 * sale con el mismo texto. No alcanza con `hasInAppHistory()`: en una navegación interna (home → ficha) el destino se
 * renderiza antes de que NavigationTracker lo registre, con `navigated` todavía en false.
 */
export function isEntryPage(pathname: string) {
  return !navigated && (lastPath === null || lastPath === pathname);
}

/** Volver: la página anterior si se llegó desde la app; si no (URL abierta directo), la home. */
export function goBack(router: { back: () => void; push: (href: string) => void }) {
  if (hasInAppHistory()) router.back();
  else router.push("/");
}

/** Sólo para tests. */
export function resetNavigation() {
  lastPath = null;
  navigated = false;
}
