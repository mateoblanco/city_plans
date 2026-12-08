/** Qué hace Escape en el buscador: primero cierra un desplegable abierto; con texto, lo borra (como el ×); si no, sale. */
export function escapeAction(state: { hasText: boolean; menuOpen: boolean }): "closeMenu" | "clear" | "blur" {
  if (state.menuOpen) return "closeMenu";
  return state.hasText ? "clear" : "blur";
}

type ClearerDeps = {
  /** La URL de la búsqueda sin texto (en /search); sin ella (la home), borrar sólo borra el texto. */
  href: () => PromiseLike<string> | undefined;
  /** Si el input sigue vacío cuando llega la URL: si se volvió a escribir, no se busca sin texto. */
  stillEmpty: () => boolean;
  navigate: (href: string) => void;
};

/**
 * Borrar el texto y, en /search, volver a buscar sin él. Una sola navegación por borrado: el × y Escape seguidos (o
 * un doble toque) mientras se espera la URL no vuelven a buscar.
 */
export function createClearer(deps: ClearerDeps) {
  let pending: Promise<void> | null = null;
  return (): Promise<void> => {
    if (pending) return pending;
    const href = deps.href();
    if (!href) return Promise.resolve();
    // La promesa que manda el servidor (RSC) es un thenable de React cuyo then no devuelve otra promesa: se envuelve.
    pending = Promise.resolve(href)
      .then((url) => {
        if (deps.stillEmpty()) deps.navigate(url);
      })
      .catch(() => {})
      .finally(() => {
        pending = null;
      });
    return pending;
  };
}

/**
 * Si borrar el texto vuelve a la home: sólo en mobile, en /search (hay URL de borrado) y con una URL que no tenía nada
 * más que el texto (sin filtros, intención ni ubicación). Lo que el texto prendió solo (una intención por "pizza",
 * "Cerca mío" por defecto) no cuenta: se borra con el texto. En la home el mismo mapa muestra el panel de inicio, en
 * lugar de una lista de todos los lugares. En desktop, la búsqueda sin texto (clearTextHref).
 */
export function clearsToHome(state: { mobile: boolean; filters?: string | null; loc?: string | null; intent?: string | null }): boolean {
  return state.mobile && !state.filters && !state.loc && !state.intent;
}
