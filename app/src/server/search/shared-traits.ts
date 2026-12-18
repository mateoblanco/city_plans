import { sharedAtLeast } from '@/lib/search-examples/search-examples'
import type { MatchLevel } from './fuse'
import { placeKind, type PlaceKind } from './personal'

/** Lo que comparten los primeros resultados, para "¿Buscás otra cosa?" de /search (sin datos de cada card). */
export type SharedTraits = { tags: string[]; kind: PlaceKind | null }

/** Cuántos de los primeros resultados se miran y qué parte tiene que compartir un tag. */
const SHARED_TOP = 12
const TAG_SHARE = 1 / 3

type Item = { matchLevel: MatchLevel; row: { tags: string[]; categories: string[]; iconCategory: string | null } }

export const emptyTraits = (): SharedTraits => ({ tags: [], kind: null })

/**
 * Los tags de al menos un tercio de los primeros 12 resultados "has" (sin ninguno "has", los primeros 12) y el tipo
 * (`placeKind`) más frecuente entre ellos. Sin resultados, vacío. El sustantivo de las frases no sale de acá sino de
 * lo que pidió la búsqueda ("bares en Pocitos" es "bar", aunque la mitad sean cervecerías).
 */
export function sharedTraits(items: readonly Item[]): SharedTraits {
  const has = items.filter((item) => item.matchLevel === 'has')
  const top = (has.length > 0 ? has : items).slice(0, SHARED_TOP)
  if (top.length === 0) return emptyTraits()
  const kinds = new Map<PlaceKind, number>()
  for (const { row } of top) {
    const kind = placeKind({ iconCategory: row.iconCategory, categories: row.categories })
    if (kind) kinds.set(kind, (kinds.get(kind) ?? 0) + 1)
  }
  const kind = [...kinds].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  return {
    tags: sharedAtLeast(top.map(({ row }) => row.tags), TAG_SHARE),
    kind,
  }
}
