import type { GuideGroup } from './guides.ts'
import { neighborhoodDisplayName } from './neighborhood-names.ts'

/** Cómo busca la gente cada grupo en Google: la base de la idea de una guía de barrio ("dónde comer en Pocitos"). */
export const GROUP_SEARCH: Record<GuideGroup, string> = {
  eat: 'dónde comer',
  bars: 'dónde tomar algo',
  cafes: 'cafés',
  desserts: 'postres y helados',
}

/** La búsqueda objetivo de una guía de barrio: "dónde comer en Pocitos". Toda la ciudad: "dónde comer en Montevideo". */
export function targetSearch(group: GuideGroup, neighborhoodId: string | null): string {
  const place = neighborhoodId ? (neighborhoodDisplayName(neighborhoodId) ?? neighborhoodId) : 'Montevideo'
  return `${GROUP_SEARCH[group]} en ${place}`
}
