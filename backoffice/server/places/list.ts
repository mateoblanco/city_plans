import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or, sql, type SQL } from 'drizzle-orm'
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http'
import type * as schema from '../db/schema.ts'
import type { PlaceListItem, PlaceListMissing, PlaceListPage, PlaceListQuery, PlaceNeighborhoodCount } from '../../src/types/places.ts'
import { editedFields, parseManualOverrides } from '../../src/data/manual-overrides.ts'
import { places, priceSuggestions } from '../db/schema.ts'
import { logoUrl } from '../providers/logo-storage.ts'
import { brandSlug, instagramKey } from './brand-key.ts'
import { medianIgTerm } from './prominence.ts'
import type { InstagramOwners, ManualInstagramLookup } from '../providers/instagram-candidate-registry.ts'
import type { BrandSiblings, ManualCategoriesLookup } from '../providers/place-extraction-service.ts'
import type { MatchablePlace } from '../discounts/match.ts'

export type { PlaceListItem }

export type PlacesReader = {
  /** Una página del listado, con los filtros y el orden en la base. */
  list(query: PlaceListQuery): Promise<PlaceListPage>
  /** Barrios con algún lugar guardado, con la cantidad (para el filtro de barrio). */
  neighborhoods(): Promise<PlaceNeighborhoodCount[]>
  /** Cambia sólo featured (curaduría manual). false si el lugar no existe. */
  setFeatured(id: string, featured: boolean): Promise<boolean>
  /** Publica a mano un lugar en review. not_found si no existe; not_in_review si su status es otro. */
  publish(id: string): Promise<'published' | 'not_found' | 'not_in_review'>
  /** Descarta el precio sugerido del lugar (deja de mostrarse). false si no tiene sugerencia. */
  dismissPriceSuggestion(id: string): Promise<boolean>
}

/** % y _ de LIKE, escapados: la búsqueda por nombre es literal. */
export const likeLiteral = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`)

/** Las palabras de la búsqueda por nombre, sin repetir. */
export const queryWords = (q: string | undefined) => [...new Set((q ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean))]

/** Filtros del listado salvo el status, que va aparte para contar las pestañas. */
export function filtersOf(query: Omit<PlaceListQuery, 'page' | 'pageSize'>): SQL[] {
  const conditions: SQL[] = []
  // Cada palabra por separado (AND), en cualquier orden: "facal 18 de julio" encuentra "Facal". Contra
  // f_unaccent(lower(name)): así Postgres usa places_name_trgm_idx.
  for (const word of queryWords(query.q)) conditions.push(sql`f_unaccent(lower(${places.name})) like '%' || f_unaccent(lower(${likeLiteral(word)})) || '%'`)
  if (query.neighborhood) conditions.push(eq(places.neighborhoodId, query.neighborhood))
  if (query.category) conditions.push(sql`${places.categories} @> array[${query.category}]::text[]`)
  // Publicar y los motivos de revisión son decisiones de status, no edición (editedFields).
  if (query.edited) conditions.push(sql`(${places.manualOverrides} - 'status' - 'review_reasons') <> '{}'::jsonb`)
  if (query.hasWebsite) conditions.push(isNotNull(places.website))
  // Le falta alguno de los elegidos. El horario, con el mismo status que la tabla muestra como "Sin horario".
  if (query.missing?.length) {
    const missing: Record<PlaceListMissing, SQL> = {
      price: sql`${places.price} = 'unknown'`,
      hours: sql`${places.hours}->>'status' = 'none'`,
      logo: sql`${places.logoKey} is null`,
      instagram: sql`${places.instagram} is null`,
      website: sql`${places.website} is null`,
    }
    conditions.push(or(...query.missing.map((field) => missing[field]))!)
  }
  if (query.price) conditions.push(eq(places.price, query.price))
  if (query.reason) conditions.push(sql`${places.reviewReasons} @> array[${query.reason}]::text[]`)
  // Una sugerencia nunca es unknown: distinta del precio actual incluye a los que no tienen precio. Las descartadas no.
  if (query.priceSuggestion) {
    conditions.push(sql`exists (select 1 from ${priceSuggestions} where ${priceSuggestions.placeId} = ${places.id} and ${priceSuggestions.price} <> ${places.price} and ${priceSuggestions.dismissedAt} is null)`)
  }
  return conditions
}

/** Con una búsqueda por nombre y orden por popularidad, primero los que empiezan con lo escrito. */
export function orderOf(sort: PlaceListQuery['sort'], q?: string): SQL[] {
  const typed = q?.trim()
  if (sort === 'prominence' && typed) {
    const startsWith = sql`case when f_unaccent(lower(${places.name})) like f_unaccent(lower(${likeLiteral(typed)})) || '%' then 0 else 1 end`
    return [asc(startsWith), desc(places.prominence), desc(places.updatedAt)]
  }
  if (sort === 'prominence') return [desc(places.prominence), desc(places.updatedAt)]
  if (sort === 'name') return [asc(sql`f_unaccent(lower(${places.name}))`), asc(places.id)]
  return [desc(places.updatedAt), asc(places.id)]
}

const idArray = (ids: string[]) => sql`array[${sql.join(ids.map((id) => sql`${id}`), sql`, `)}]::uuid[]`

/** Listado liviano para el backoffice: no trae embedding (1536 números) ni los textos de búsqueda. */
export function drizzlePlacesReader(db: NeonHttpDatabase<typeof schema>): PlacesReader {
  return {
    async list(query) {
      const filters = filtersOf(query)
      // ids va aparte de los filtros: los conteos de las pestañas son del conjunto filtrado, no de la página.
      const where = and(...filters, ...(query.status ? [eq(places.status, query.status)] : []), ...(query.ids ? [inArray(places.id, query.ids)] : []))
      const order = query.ids
        ? [asc(sql`array_position(${idArray(query.ids)}, ${places.id})`)]
        : orderOf(query.sort, query.q)
      const [rows, [counts]] = await Promise.all([
        db
          .select({
            id: places.id,
            name: places.name,
            googlePlaceId: places.googlePlaceId,
            neighborhoodId: places.neighborhoodId,
            categories: places.categories,
            tags: places.tags,
            status: places.status,
            reviewReasons: places.reviewReasons,
            hoursStatus: sql<string>`${places.hours}->>'status'`,
            price: places.price,
            updatedAt: places.updatedAt,
            hasEmbedding: sql<boolean>`${places.embedding} is not null`,
            prominence: places.prominence,
            igFollowers: places.igFollowers,
            brandKey: places.brandKey,
            instagram: places.instagram,
            website: places.website,
            featured: places.featured,
            logoKey: places.logoKey,
            logoKind: places.logoKind,
            logoBgColor: places.logoBgColor,
            logoColor: places.logoColor,
            iconCategory: places.iconCategory,
            style: places.style,
            manualOverrides: places.manualOverrides,
            suggestion: {
              price: priceSuggestions.price,
              signal: priceSuggestions.signal,
              reason: priceSuggestions.reason,
              snippet: priceSuggestions.snippet,
              sourceUrl: priceSuggestions.sourceUrl,
            },
            total: sql<number>`(count(*) over())::int`,
          })
          .from(places)
          .leftJoin(priceSuggestions, and(eq(priceSuggestions.placeId, places.id), ne(priceSuggestions.price, places.price), isNull(priceSuggestions.dismissedAt)))
          .where(where)
          .orderBy(...order)
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize),
        db
          .select({
            all: sql<number>`count(*)::int`,
            published: sql<number>`(count(*) filter (where ${places.status} = 'published'))::int`,
            review: sql<number>`(count(*) filter (where ${places.status} = 'review'))::int`,
          })
          .from(places)
          .where(and(...filters)),
      ])
      return {
        places: rows.map(({ logoKey, manualOverrides, suggestion, total: _total, ...row }) => ({
          ...row,
          instagram: instagramKey(row.instagram),
          updatedAt: row.updatedAt.toISOString(),
          logoUrl: logoUrl(logoKey),
          editedFields: editedFields(parseManualOverrides(manualOverrides)),
          priceSuggestion: suggestion?.price && suggestion.price !== 'unknown' ? { ...suggestion, price: suggestion.price } : null,
        })),
        // Una página vacía (más allá del final) no trae el total por la ventana: se toma de los conteos.
        total: rows[0]?.total ?? (query.status ? counts[query.status] : counts.all),
        counts,
      }
    },
    async neighborhoods() {
      return db.select({ id: places.neighborhoodId, count: sql<number>`count(*)::int` }).from(places).groupBy(places.neighborhoodId)
    },
    async setFeatured(id, featured) {
      // Curaduría, no contenido: updatedAt no cambia y el lugar no sube en "más reciente".
      const updated = await db.update(places).set({ featured, updatedAt: places.updatedAt }).where(eq(places.id, id)).returning({ id: places.id })
      return updated.length > 0
    },
    async publish(id) {
      // Decisión manual: status va a manual_overrides para que otra extracción no lo vuelva a mandar a revisión, y los
      // motivos quedan vacíos (y bloqueados) porque ya se revisaron. Como el destacado, no cambia updatedAt.
      const updated = await db.update(places)
        .set({
          status: 'published',
          reviewReasons: [],
          manualOverrides: sql`${places.manualOverrides} || '{"status":"published","review_reasons":[]}'::jsonb`,
          updatedAt: places.updatedAt,
        })
        .where(and(eq(places.id, id), eq(places.status, 'review')))
        .returning({ id: places.id })
      if (updated.length > 0) return 'published'
      const found = await db.select({ id: places.id }).from(places).where(eq(places.id, id))
      return found.length > 0 ? 'not_in_review' : 'not_found'
    },
    async dismissPriceSuggestion(id) {
      const updated = await db.update(priceSuggestions).set({ dismissedAt: new Date() })
        .where(eq(priceSuggestions.placeId, id))
        .returning({ placeId: priceSuggestions.placeId })
      return updated.length > 0
    },
  }
}

export type PlaceIdsReader = {
  /** Todos los ids con los filtros y el status del listado, en el orden de sort, sin paginar. */
  filtered(query: Omit<PlaceListQuery, 'page' | 'pageSize' | 'ids'>): Promise<{ id: string; googlePlaceId: string | null }[]>
  /** El googlePlaceId de cada id guardado; los que no existen no vienen. */
  googleIds(ids: string[]): Promise<{ id: string; googlePlaceId: string | null }[]>
}

/** Ids para pedir el puntaje de Google y ordenar por él en el cliente. Una consulta cada uno. */
export function drizzlePlaceIds(db: NeonHttpDatabase<typeof schema>): PlaceIdsReader {
  return {
    async filtered(query) {
      return db.select({ id: places.id, googlePlaceId: places.googlePlaceId })
        .from(places)
        .where(and(...filtersOf(query), ...(query.status ? [eq(places.status, query.status)] : [])))
        .orderBy(...orderOf(query.sort, query.q))
    },
    async googleIds(ids) {
      if (ids.length === 0) return []
      return db.select({ id: places.id, googlePlaceId: places.googlePlaceId }).from(places).where(inArray(places.id, ids))
    },
  }
}

/** Lugares guardados con alguno de los handles de Instagram (sin @ ni mayúsculas), salvo el que se está procesando. */
export function drizzleInstagramOwners(db: NeonHttpDatabase<typeof schema>): InstagramOwners {
  return async (handles, exceptPlaceId) => {
    if (handles.length === 0) return []
    const handle = sql<string>`lower(regexp_replace(${places.instagram}, '^@', ''))`
    const rows = await db
      .select({ handle, googlePlaceId: places.googlePlaceId, name: places.name })
      .from(places)
      .where(and(inArray(handle, handles.map((item) => item.toLowerCase())), ne(places.googlePlaceId, exceptPlaceId)))
    return rows.flatMap((row) => row.googlePlaceId ? [{ handle: row.handle, googlePlaceId: row.googlePlaceId, name: row.name }] : [])
  }
}

/** Mediana del término de Instagram entre los publicados con seguidores: lo que vale un lugar sin dato. Una consulta. */
export async function drizzleIgMedian(db: NeonHttpDatabase<typeof schema>): Promise<number> {
  const rows = await db.select({ igFollowers: places.igFollowers }).from(places)
    .where(and(eq(places.status, 'published'), isNotNull(places.igFollowers)))
  return medianIgTerm(rows.map((row) => row.igFollowers))
}

/**
 * ¿Hay otro lugar guardado de la misma marca? Mismo Instagram, la brand_key guardada de este lugar o el slug de la
 * marca como brand_key.
 */
export function drizzleBrandSiblings(db: NeonHttpDatabase<typeof schema>): BrandSiblings {
  return async ({ googlePlaceId, instagram, brand }) => {
    const [self] = await db.select({ brandKey: places.brandKey }).from(places).where(eq(places.googlePlaceId, googlePlaceId)).limit(1)
    const handle = instagramKey(instagram)
    const keys = [...new Set([self?.brandKey, brandSlug(brand)].flatMap((key) => key ?? []))]
    const conditions: SQL[] = [
      ...(handle ? [eq(sql`lower(regexp_replace(${places.instagram}, '^@', ''))`, handle)] : []),
      ...(keys.length ? [inArray(places.brandKey, keys)] : []),
    ]
    if (conditions.length === 0) return false
    const rows = await db.select({ id: places.id }).from(places)
      .where(and(or(...conditions), ne(places.googlePlaceId, googlePlaceId)))
      .limit(1)
    return rows.length > 0
  }
}

/** El Instagram cargado a mano del lugar (manual_overrides.instagram): el handle, o null si no tiene. */
export function drizzleManualInstagram(db: NeonHttpDatabase<typeof schema>): ManualInstagramLookup {
  return async (googlePlaceId) => {
    const [row] = await db
      .select({ manualOverrides: places.manualOverrides })
      .from(places)
      .where(eq(places.googlePlaceId, googlePlaceId))
      .limit(1)
    const overrides = parseManualOverrides(row?.manualOverrides)
    if (!Object.hasOwn(overrides, 'instagram')) return null
    return { handle: overrides.instagram ?? null }
  }
}

/** Las categorías editadas a mano del lugar (manual_overrides.categories), o null si no tiene el override. */
export function drizzleManualCategories(db: NeonHttpDatabase<typeof schema>): ManualCategoriesLookup {
  return async (googlePlaceId) => {
    const [row] = await db
      .select({ manualOverrides: places.manualOverrides })
      .from(places)
      .where(eq(places.googlePlaceId, googlePlaceId))
      .limit(1)
    return parseManualOverrides(row?.manualOverrides).categories ?? null
  }
}

/** Lo que lee el cruce de descuentos (server/discounts/match.ts), de todos los lugares. Sólo lectura, una consulta. */
export function drizzleDiscountCandidates(db: NeonHttpDatabase<typeof schema>): () => Promise<MatchablePlace[]> {
  return () => db
    .select({ id: places.id, name: places.name, neighborhoodId: places.neighborhoodId, brandKey: places.brandKey, instagram: places.instagram, location: places.location })
    .from(places)
}
