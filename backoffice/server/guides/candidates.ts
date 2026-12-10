import type { IntentMatch } from '../../../shared/intents.ts'
import type { GuideGroup } from '../../src/data/guides.ts'
import type { GuideCandidate, GuideCandidatesResponse } from '../../src/types/guides.ts'

/**
 * Candidatos para una guía desde una idea: el mismo motor de búsqueda de la app (diccionario + interpretación con LLM +
 * embeddings), con el GET /api/search público que ya existe, llamado desde el servidor del backoffice. Nada de la
 * persona: sin cookies (ni ubicación, ni guardados), `loc=all`, `profile=off` y sin filtro de horario. El barrio (o toda
 * la ciudad) y el grupo de la guía van como filtro e intención; el barrio nunca se relaja en el motor.
 */
export type CandidateQuery = { idea: string; neighborhoodId: string | null; group: GuideGroup }

/** La URL de /api/search: q, intent = grupo, f = barrio (o nada: toda la ciudad), loc=all y profile=off. Nada más. */
export function searchUrl(appUrl: string, query: CandidateQuery): string {
  const params = new URLSearchParams({ q: query.idea.trim(), intent: query.group, loc: 'all', profile: 'off' })
  if (query.neighborhoodId) params.set('f', `neighborhood:${query.neighborhoodId}`)
  return `${appUrl.replace(/\/+$/, '')}/api/search?${params}`
}

/** Lo que se usa de un resultado de /api/search (SearchResult de la app). */
type SearchResultLike = {
  id: string
  name: string
  neighborhood: string
  categories: string[]
  iconCategory: string | null
  logoUrl: string | null
  logoBgColor: string | null
  reasons: string[]
}

type SearchResponseLike = { results?: SearchResultLike[]; relaxed?: { message: string }[] }

/**
 * El match de una intención (shared/intents.ts) como condición SQL sobre places, con parámetros desde `$<first>`:
 * alguna de sus categorías, alguno de sus tags, featured, o un par "alguna categoría y algún tag". Sin nada, false.
 */
export function intentMatchSql(match: IntentMatch, first = 1): { sql: string; params: string[][] } {
  const params: string[][] = []
  const param = (values: readonly string[]) => {
    params.push([...values])
    return `$${first + params.length - 1}::text[]`
  }
  const parts: string[] = []
  if (match.categories?.length) parts.push(`categories && ${param(match.categories)}`)
  if (match.tags?.length) parts.push(`tags && ${param(match.tags)}`)
  if (match.featured) parts.push('featured')
  for (const pair of match.all ?? []) parts.push(`(categories && ${param(pair.categories)} and tags && ${param(pair.tags)})`)
  return { sql: parts.length ? `(${parts.join(' or ')})` : 'false', params }
}

/** Cuántos lugares por nombre se suman arriba, como mucho. */
export const NAME_MATCHES_MAX = 8

/** Lo que la búsqueda no trae y sí la base del backoffice. */
export type CandidateExtra = { id: string; tags: string[]; descriptionEs: string | null; prominence: number | null }

export class CandidatesError extends Error {
  readonly status: 502 | 503
  constructor(status: 502 | 503, message: string) {
    super(message)
    this.status = status
  }
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>

/**
 * Busca en la app y suma tags y descripción de la base. /api/search no pagina: devuelve en `results` todos los que pasan
 * su corte por relevancia, así que alcanza con un pedido. Ese corte (y juntar sucursales) deja afuera lugares del barrio
 * y el tipo: `rest` trae todos los publicados del barrio (o la ciudad) y el grupo, y los que faltan van después, por
 * popularidad (`source: 'rest'`). Arriba de todo, los publicados cuyo nombre tiene todas las palabras escritas
 * (`byName`, de cualquier barrio y tipo: así se agrega uno puntual, "Facal"). Si `rest` o `byName` fallan, queda lo
 * demás con un aviso. "Cerca de <barrio>" (`nearby`, fuera del barrio) y "Para vos" no se usan.
 */
export async function findCandidates(
  query: CandidateQuery,
  deps: {
    appUrl: string | undefined
    extras: (ids: string[]) => Promise<CandidateExtra[]>
    /** Todos los publicados del barrio (null: la ciudad) y el grupo, por popularidad. */
    rest: (neighborhoodId: string | null, group: GuideGroup) => Promise<Omit<GuideCandidate, 'source'>[]>
    /** Publicados cuyo nombre tiene todas las palabras del texto, los que empiezan así primero y después por popularidad. */
    byName: (text: string, limit: number) => Promise<Omit<GuideCandidate, 'source'>[]>
    fetch?: Fetch
    timeoutMs?: number
  },
): Promise<GuideCandidatesResponse> {
  const appUrl = deps.appUrl?.trim()
  if (!appUrl) throw new CandidatesError(503, 'Falta configurar APP_URL en .env.local (la URL de la app, para usar su búsqueda).')
  const fetcher = deps.fetch ?? fetch
  let data: SearchResponseLike
  try {
    const response = await fetcher(searchUrl(appUrl, query), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(deps.timeoutMs ?? 30_000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    data = (await response.json()) as SearchResponseLike
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new CandidatesError(502, `No se pudo buscar en la app (¿está corriendo en ${appUrl}?): ${detail}`)
  }
  const results = data.results ?? []
  const notices = (data.relaxed ?? []).map((notice) => notice.message)
  const [extraRows, rest, byName] = await Promise.all([
    deps.extras(results.map((result) => result.id)),
    deps.rest(query.neighborhoodId, query.group).catch((error: unknown) => {
      console.error('guide_candidates_rest_error', error)
      notices.push('No se pudieron sumar los demás lugares del barrio y el tipo: se muestran sólo los de la idea.')
      return []
    }),
    deps.byName(query.idea.trim(), NAME_MATCHES_MAX).catch((error: unknown) => {
      console.error('guide_candidates_name_error', error)
      notices.push('No se pudo buscar por nombre.')
      return []
    }),
  ])
  const extras = new Map(extraRows.map((extra) => [extra.id, extra]))
  const fromName: GuideCandidate[] = byName.map((place) => ({ ...place, source: 'name' }))
  const seen = new Set(fromName.map((candidate) => candidate.id))
  const fromIdea: GuideCandidate[] = results.filter((result) => !seen.has(result.id)).map((result) => ({
    id: result.id,
    name: result.name,
    neighborhood: result.neighborhood,
    categories: result.categories,
    iconCategory: result.iconCategory,
    logoUrl: result.logoUrl,
    logoBgColor: result.logoBgColor,
    reasons: result.reasons ?? [],
    tags: extras.get(result.id)?.tags ?? [],
    description: extras.get(result.id)?.descriptionEs ?? null,
    prominence: extras.get(result.id)?.prominence ?? null,
    source: 'idea',
  }))
  for (const candidate of fromIdea) seen.add(candidate.id)
  const others: GuideCandidate[] = rest.filter((place) => !seen.has(place.id)).map((place) => ({ ...place, source: 'rest' }))
  const candidates = [...fromName, ...fromIdea, ...others]
  return { candidates, total: candidates.length, nameCount: fromName.length, ideaCount: fromIdea.length, notices }
}
