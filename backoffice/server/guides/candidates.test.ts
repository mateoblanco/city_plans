import { describe, expect, it, vi } from 'vitest'
import { INTENTS } from '../../../shared/intents.ts'
import { CandidatesError, findCandidates, intentMatchSql, NAME_MATCHES_MAX, searchUrl } from './candidates.ts'

const result = (n: number) => ({
  id: `p${n}`, name: `Lugar ${n}`, neighborhood: 'CORDON', categories: ['cafe'], iconCategory: 'coffee', logoUrl: null, logoBgColor: null, reasons: [`Motivo ${n}`],
})
const place = (n: number) => ({
  id: `p${n}`, name: `Lugar ${n}`, neighborhood: 'CORDON', categories: ['cafe'], iconCategory: 'coffee', logoUrl: null, logoBgColor: null, reasons: [],
  tags: [], description: null, prominence: 1 - n / 1000,
})
const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
const noRest = async () => []
const none = async () => []

describe('candidatos desde una idea', () => {
  it('la búsqueda lleva el barrio y el grupo, todo Montevideo como ubicación y sin perfil ni horario', () => {
    const url = new URL(searchUrl('http://localhost:3000/', { idea: ' cafés tranquilos para trabajar ', neighborhoodId: 'CORDON', group: 'cafes' }))
    expect(url.origin + url.pathname).toBe('http://localhost:3000/api/search')
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'cafés tranquilos para trabajar', intent: 'cafes', loc: 'all', profile: 'off', f: 'neighborhood:CORDON' })
    expect(url.search).not.toMatch(/open|remove|sub=|debug|near/)
  })

  it('toda la ciudad: sin filtro de barrio', () => {
    const url = new URL(searchUrl('https://app.example', { idea: 'sushi para una cita', neighborhoodId: null, group: 'eat' }))
    expect(url.searchParams.has('f')).toBe(false)
    expect(url.searchParams.get('intent')).toBe('eat')
    expect(url.searchParams.get('loc')).toBe('all')
  })

  it('todos los resultados (sin el viejo tope de 30), con el total, los motivos y tags, descripción y popularidad de la base; sin cookies', async () => {
    const fetch = vi.fn(() => ok({ results: Array.from({ length: 62 }, (_, i) => result(i + 1)), relaxed: [{ message: 'Había pocos.' }], nearby: { results: [result(99)] } }))
    const extras = vi.fn(async (ids: string[]) => ids.map((id) => ({ id, tags: ['work'], descriptionEs: `Descripción de ${id}`, prominence: 0.5 })))
    const response = await findCandidates({ idea: 'cafés', neighborhoodId: 'CORDON', group: 'cafes' }, { appUrl: 'http://app', extras, rest: noRest, byName: none, fetch })
    expect(response.candidates).toHaveLength(62)
    expect(response.total).toBe(62)
    expect(response.ideaCount).toBe(62)
    expect(response.candidates[0]).toMatchObject({ id: 'p1', reasons: ['Motivo 1'], tags: ['work'], description: 'Descripción de p1', neighborhood: 'CORDON', prominence: 0.5, source: 'idea' })
    expect(response.candidates.some((candidate) => candidate.id === 'p99')).toBe(false)
    expect(response.notices).toEqual(['Había pocos.'])
    expect(extras).toHaveBeenCalledWith(Array.from({ length: 62 }, (_, i) => `p${i + 1}`))
    const init = (fetch.mock.calls[0] as unknown[])[1] as RequestInit
    expect(new Headers(init.headers).has('cookie')).toBe(false)
  })

  it('suma después los demás del barrio y el tipo que la búsqueda dejó afuera, sin repetir y en el orden de la base', async () => {
    const fetch = vi.fn(() => ok({ results: [result(3), result(1)] }))
    const extras = async (ids: string[]) => ids.map((id) => ({ id, tags: [], descriptionEs: null, prominence: null }))
    const rest = vi.fn(async () => [place(1), place(2), place(3), place(4)])
    const response = await findCandidates({ idea: 'cafés tranquilos', neighborhoodId: 'CORDON', group: 'cafes' }, { appUrl: 'http://app', extras, rest, byName: none, fetch })
    expect(rest).toHaveBeenCalledWith('CORDON', 'cafes')
    expect(response.candidates.map((candidate) => [candidate.id, candidate.source])).toEqual([['p3', 'idea'], ['p1', 'idea'], ['p2', 'rest'], ['p4', 'rest']])
    expect(response.total).toBe(4)
    expect(response.ideaCount).toBe(2)
    expect(response.candidates[2]).toMatchObject({ reasons: [], prominence: 0.998 })
  })

  it('sin tope: una idea amplia en toda la ciudad trae todos', async () => {
    const fetch = vi.fn(() => ok({ results: Array.from({ length: 320 }, (_, i) => result(i + 1)) }))
    const extras = async (ids: string[]) => ids.map((id) => ({ id, tags: [], descriptionEs: null, prominence: null }))
    const rest = async () => Array.from({ length: 400 }, (_, i) => place(i + 1))
    const response = await findCandidates({ idea: 'comer', neighborhoodId: null, group: 'eat' }, { appUrl: 'http://app', extras, rest, byName: none, fetch })
    expect(response.candidates).toHaveLength(400)
    expect(response.ideaCount).toBe(320)
  })

  it('si fallan los demás del barrio, quedan los de la idea con un aviso', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetch = vi.fn(() => ok({ results: [result(1)] }))
    const extras = async (ids: string[]) => ids.map((id) => ({ id, tags: [], descriptionEs: null, prominence: null }))
    const response = await findCandidates({ idea: 'cafés', neighborhoodId: 'CORDON', group: 'cafes' }, { appUrl: 'http://app', extras, rest: () => Promise.reject(new Error('db')), byName: none, fetch })
    expect(response.candidates.map((candidate) => candidate.id)).toEqual(['p1'])
    expect(response.notices).toEqual(['No se pudieron sumar los demás lugares del barrio y el tipo: se muestran sólo los de la idea.'])
    error.mockRestore()
  })

  it('los que se llaman como el texto van arriba (de cualquier barrio), sin repetirse en la idea ni en el resto', async () => {
    const fetch = vi.fn(() => ok({ results: [result(1), result(2)] }))
    const extras = async (ids: string[]) => ids.map((id) => ({ id, tags: [], descriptionEs: null, prominence: null }))
    const byName = vi.fn(async () => [{ ...place(2), name: 'Facal' }, { ...place(50), neighborhood: 'CENTRO' }])
    const response = await findCandidates({ idea: 'facal', neighborhoodId: 'CORDON', group: 'cafes' }, { appUrl: 'http://app', extras, rest: async () => [place(2), place(3)], byName, fetch })
    expect(byName).toHaveBeenCalledWith('facal', NAME_MATCHES_MAX)
    expect(response.candidates.map((candidate) => [candidate.id, candidate.source])).toEqual([['p2', 'name'], ['p50', 'name'], ['p1', 'idea'], ['p3', 'rest']])
    expect(response).toMatchObject({ total: 4, nameCount: 2, ideaCount: 1 })
  })

  it('si falla la búsqueda por nombre, queda lo demás con un aviso', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetch = vi.fn(() => ok({ results: [result(1)] }))
    const extras = async (ids: string[]) => ids.map((id) => ({ id, tags: [], descriptionEs: null, prominence: null }))
    const response = await findCandidates({ idea: 'cafés', neighborhoodId: 'CORDON', group: 'cafes' }, { appUrl: 'http://app', extras, rest: noRest, byName: () => Promise.reject(new Error('db')), fetch })
    expect(response.candidates.map((candidate) => candidate.id)).toEqual(['p1'])
    expect(response.notices).toEqual(['No se pudo buscar por nombre.'])
    error.mockRestore()
  })

  it('sin APP_URL: 503; la app caída o con error: 502', async () => {
    const extras = async () => []
    await expect(findCandidates({ idea: 'x y', neighborhoodId: null, group: 'eat' }, { appUrl: undefined, extras, rest: noRest, byName: none })).rejects.toMatchObject({ status: 503 })
    await expect(findCandidates({ idea: 'x y', neighborhoodId: null, group: 'eat' }, { appUrl: 'http://app', extras, rest: noRest, byName: none, fetch: () => Promise.reject(new Error('ECONNREFUSED')) })).rejects.toBeInstanceOf(CandidatesError)
    await expect(findCandidates({ idea: 'x y', neighborhoodId: null, group: 'eat' }, { appUrl: 'http://app', extras, rest: noRest, byName: none, fetch: () => Promise.resolve(new Response('{}', { status: 500 })) })).rejects.toMatchObject({ status: 502 })
  })
})

describe('match de la intención en SQL', () => {
  it('Comer: sus categorías o un bar con algún tag de comida, con parámetros', () => {
    const { sql, params } = intentMatchSql(INTENTS.eat.match, 2)
    expect(sql).toBe('(categories && $2::text[] or (categories && $3::text[] and tags && $4::text[]))')
    expect(params[0]).toEqual(['restaurant', 'grill', 'pizzeria', 'chiviteria', 'bodegon'])
    expect(params[1]).toEqual(['bar', 'brewery', 'wine_bar'])
    expect(params[2]).toContain('pizza')
  })

  it('tags, featured y nada', () => {
    expect(intentMatchSql({ tags: ['pizza'], featured: true })).toEqual({ sql: '(tags && $1::text[] or featured)', params: [['pizza']] })
    expect(intentMatchSql({})).toEqual({ sql: 'false', params: [] })
  })
})
