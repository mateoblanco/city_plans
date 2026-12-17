import { neighborhoodDisplayName } from '@shared/neighborhood-names.ts'
import { activeNeighborhoods, GUIDE_GROUPS, liveGuides, neighborhoodPath } from './catalog'
import { groupLabel } from './groups'
import { guideCard, type GuideGroupRow } from './neighborhood'
import type { GuidePlaceRow } from './places'
import type { Guide } from './types'

type LogoUrl = (key: string | null) => string | null

/**
 * Las guías de un grupo para la página de la ciudad (de barrio y de ciudad, mezcladas), todas: primero las destacadas
 * (`featured`) en el orden del archivo y después las demás, las más recientes primero (`updatedAt`; a igual fecha, el
 * orden del archivo).
 */
export function pickGroupGuides(guides: readonly Guide[]): Guide[] {
  const featured = guides.filter((guide) => guide.featured)
  const rest = guides.filter((guide) => !guide.featured).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return [...featured, ...rest]
}

/**
 * Las filas de la página de la ciudad, en el orden de la app (Comer, Tomar algo, Cafés, Postres). Las guías sin lugares
 * publicados no cuentan (ni para elegir); un grupo sin guías no se muestra.
 */
export function pickCityGroups(guides: readonly Guide[], rows: readonly GuidePlaceRow[], logoUrl: LogoUrl): GuideGroupRow[] {
  return GUIDE_GROUPS.flatMap((group) => {
    const withPlaces = guides.filter((guide) => guide.group === group && guideCard(guide, rows, logoUrl))
    const cards = pickGroupGuides(withPlaces).flatMap((guide) => guideCard(guide, rows, logoUrl) ?? [])
    return cards.length > 0 ? [{ group, title: groupLabel(group), guides: cards }] : []
  })
}

/** `count`: sus guías con página (publicadas con algún lugar publicado), lo mismo que cuenta para que exista su página. */
export type CityNeighborhood = { id: string; name: string; href: string; count: number }

const collator = new Intl.Collator('es', { sensitivity: 'base' })

/**
 * Los barrios de la sección "Barrios": sólo los que tienen página (MIN_NEIGHBORHOOD_GUIDES guías con página,
 * activeNeighborhoods), con cuántas guías con página tiene cada uno, en orden alfabético por el nombre que se muestra.
 * Vacío: la sección no se muestra.
 */
export function cityNeighborhoods(guides: readonly Guide[]): CityNeighborhood[] {
  const live = liveGuides(guides)
  return [...activeNeighborhoods(guides)]
    .map((id) => ({
      id,
      name: neighborhoodDisplayName(id) ?? id,
      href: neighborhoodPath('montevideo', id),
      count: live.filter((guide) => guide.neighborhood === id).length,
    }))
    .sort((a, b) => collator.compare(a.name, b.name))
}
