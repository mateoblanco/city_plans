import type { MatchLevel } from './fuse'

/** Lo mínimo de un resultado ya juntado por marca (Collapsed) que mira este paso. */
type Item = { row: { id: string }; pinned: boolean; matchLevel: MatchLevel; branches: { row: { id: string } }[] }

/**
 * Guardados primero: los resultados "has" que la persona guardó (el lugar o una sucursal escondida en su card) suben,
 * en orden estable; el fijado por nombre sigue primero. No cambia puntajes, cortes ni grupos: sólo el orden final de
 * la lista, de cada grupo y de "Cerca de". Devuelve los ids de los resultados que cuentan como guardados.
 */
export function savedIdsIn(items: Item[], likes: string[]): Set<string> {
  if (likes.length === 0) return new Set()
  const liked = new Set(likes)
  return new Set(
    items
      .filter((item) => item.matchLevel === 'has' && (liked.has(item.row.id) || item.branches.some((branch) => liked.has(branch.row.id))))
      .map((item) => item.row.id),
  )
}

/** Orden estable: el fijado, los guardados y el resto, cada parte en su orden de antes. */
export function savedFirst<T>(items: T[], idOf: (item: T) => string, saved: Set<string>, pinnedOf: (item: T) => boolean = () => false): T[] {
  if (saved.size === 0) return items
  const rank = (item: T) => (pinnedOf(item) ? 0 : saved.has(idOf(item)) ? 1 : 2)
  return items.map((item, index) => ({ item, index })).sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index).map(({ item }) => item)
}
