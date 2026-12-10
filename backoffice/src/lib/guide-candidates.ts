import type { GuideCandidate } from '@/types/guides'

/** De a cuántos se muestran los candidatos (la app no pagina: llegan todos y se cortan en el cliente). */
export const CANDIDATES_PAGE = 30

export type CandidateOrder = 'relevance' | 'prominence'

/** Por popularidad: la más alta primero, sin popularidad al final; el empate queda en el orden de la búsqueda. */
export function sortCandidates(candidates: readonly GuideCandidate[], order: CandidateOrder): GuideCandidate[] {
  if (order === 'relevance') return [...candidates]
  return [...candidates].sort((a, b) => (b.prominence ?? -1) - (a.prominence ?? -1))
}
