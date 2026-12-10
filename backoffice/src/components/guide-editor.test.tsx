import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GuideDetail } from '@/types/guides'
import { GuideEditor } from './guide-editor'

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const place = (n: number) => ({ placeId: id(n), text: '', name: `Lugar ${n}`, slug: `lugar-${n}`, neighborhoodId: 'CORDON', status: 'published' })

const detail = (patch: Partial<GuideDetail> = {}): GuideDetail => ({
  id: 'g1', slug: 'cafes', city: 'montevideo', neighborhoodId: 'CORDON', group: 'cafes', title: 'Cafés', seoTitle: '', seoDescription: '', intro: '',
  status: 'draft', featured: false, color: '#FF8E00', publishedAt: null, contentUpdatedAt: '2026-11-19T12:00:00Z', aiCostUsd: 0.1, places: [place(1), place(2)], ...patch,
})

type Route = (url: string, init?: RequestInit) => Promise<Response> | undefined

function stub(route: Route) {
  const fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url === '/api/guides/ai-status') return json({ model: 'anthropic/claude-opus-5.5', balanceUsd: 12.5, creditUrl: 'https://vercel.com/credit' })
    if (url === '/api/guides/neighborhood-counts') return json({ min: 3, counts: { CORDON: 2, POCITOS: 4 } })
    return route(url, init) ?? json({ error: { code: 'X', message: `sin ruta ${url}` } }, 404)
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

const bodyOf = (fetch: ReturnType<typeof stub>, url: string) => JSON.parse(String((fetch.mock.calls.find(([input]) => String(input) === url)![1] as RequestInit).body))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('GuideEditor › candidatos desde una idea', () => {
  const candidate = (n: number, prominence: number | null = null, fromIdea = true) => ({ id: id(n), name: `Lugar ${n}`, neighborhood: 'CORDON', categories: ['cafe'], iconCategory: 'coffee', logoUrl: null, logoBgColor: null, reasons: ['Para trabajar'], tags: ['work'], description: 'Un café tranquilo.', prominence, source: fromIdea ? 'idea' : 'rest' })
  const names = (list: HTMLElement) => within(list).getAllByRole('listitem').map((item) => item.querySelector('.font-medium')?.textContent)

  it('busca con el barrio y el grupo de la guía, esconde los que ya están (o los marca) y agregar suma al final', async () => {
    const fetch = stub((url) => {
      if (url === '/api/guides/g1') return json({ guide: detail() })
      if (url === '/api/guides/candidates') return json({ candidates: [candidate(2), candidate(3), candidate(4)], total: 3, nameCount: 0, ideaCount: 3, notices: [] })
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.type(await screen.findByPlaceholderText(/Idea o nombre/), 'cafés tranquilos para trabajar')
    await userEvent.click(screen.getByRole('button', { name: 'Buscar lugares' }))
    const list = await screen.findByRole('list', { name: 'Candidatos' })
    expect(bodyOf(fetch, '/api/guides/candidates')).toEqual({ idea: 'cafés tranquilos para trabajar', neighborhoodId: 'CORDON', group: 'cafes' })
    expect(screen.getByText('3 lugares')).toBeInTheDocument()
    expect(names(list)).toEqual(['Lugar 3', 'Lugar 4'])
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('Por qué apareció: Para trabajar')
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('Un café tranquilo.')
    await userEvent.click(within(list).getByRole('button', { name: 'Agregar Lugar 3 a la guía' }))
    const places = screen.getByRole('list', { name: 'Lugares de la guía' })
    expect(names(places)).toEqual(['Lugar 1', 'Lugar 2', 'Lugar 3'])
    expect(names(screen.getByRole('list', { name: 'Candidatos' }))).toEqual(['Lugar 4'])
    await userEvent.click(screen.getByRole('checkbox', { name: /Ocultar los que ya agregué/ }))
    const all = screen.getByRole('list', { name: 'Candidatos' })
    expect(names(all)).toEqual(['Lugar 2', 'Lugar 3', 'Lugar 4'])
    expect(within(all).getAllByText('En la guía')).toHaveLength(2)
  })

  it('los de la idea y después los demás del barrio, de a 30 con "Mostrar más", y ordenados por popularidad si se elige', async () => {
    const many = Array.from({ length: 45 }, (_, i) => candidate(i + 3, i === 40 ? 0.9 : 0.1, i < 20))
    stub((url) => {
      if (url === '/api/guides/g1') return json({ guide: detail() })
      if (url === '/api/guides/candidates') return json({ candidates: many, total: 45, nameCount: 0, ideaCount: 20, notices: [] })
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.type(await screen.findByPlaceholderText(/Idea o nombre/), 'cafés')
    await userEvent.click(screen.getByRole('button', { name: 'Buscar lugares' }))
    const list = await screen.findByRole('list', { name: 'Candidatos' })
    expect(screen.getByText('45 lugares')).toBeInTheDocument()
    expect(screen.getByText('· 20 por la idea')).toBeInTheDocument()
    expect(within(list).getAllByRole('listitem')).toHaveLength(30)
    expect(names(list)[20]).toBe('Lugar 23')
    expect(within(list).getByText('Otros en Cordón que no coinciden tanto con la idea, por popularidad')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar más (15)' }))
    expect(within(screen.getByRole('list', { name: 'Candidatos' })).getAllByRole('listitem')).toHaveLength(45)
    expect(screen.queryByRole('button', { name: /Mostrar más/ })).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /Ordenar/ }), 'prominence')
    expect(names(screen.getByRole('list', { name: 'Candidatos' }))[0]).toBe('Lugar 43')
    expect(screen.queryByText(/no coinciden tanto con la idea/)).not.toBeInTheDocument()
  })
})

describe('GuideEditor › un solo buscador (idea o nombre)', () => {
  const candidate = (n: number, source: 'name' | 'idea' | 'rest', neighborhood = 'CORDON') => ({ id: id(n), name: `Lugar ${n}`, neighborhood, categories: ['cafe'], iconCategory: 'coffee', logoUrl: null, logoBgColor: null, reasons: [], tags: [], description: null, prominence: null, source })

  it('los que se llaman así van arriba (de cualquier barrio), después los de la idea y el resto; no hay otro buscador por nombre', async () => {
    stub((url) => {
      if (url === '/api/guides/g1') return json({ guide: detail() })
      if (url === '/api/guides/candidates') return json({ candidates: [candidate(7, 'name', 'CENTRO'), candidate(8, 'idea'), candidate(9, 'rest')], total: 3, nameCount: 1, ideaCount: 1, notices: [] })
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    expect(screen.queryByPlaceholderText('Buscar lugares publicados por nombre')).not.toBeInTheDocument()
    await userEvent.type(await screen.findByPlaceholderText(/Idea o nombre/), 'facal')
    await userEvent.click(screen.getByRole('button', { name: 'Buscar lugares' }))
    const list = await screen.findByRole('list', { name: 'Candidatos' })
    expect(within(list).getAllByRole('listitem').map((item) => item.querySelector('.font-medium')?.textContent)).toEqual(['Lugar 7', 'Lugar 8', 'Lugar 9'])
    expect(within(list).getByText('Por nombre (de cualquier barrio y tipo)')).toBeInTheDocument()
    expect(within(list).getByText('Por la idea, en Cordón')).toBeInTheDocument()
    expect(within(list).getByText('Otros en Cordón que no coinciden tanto con la idea, por popularidad')).toBeInTheDocument()
    expect(screen.getByText('· 1 por nombre · 1 por la idea')).toBeInTheDocument()
    await userEvent.click(within(list).getByRole('button', { name: 'Agregar Lugar 7 a la guía' }))
    expect(within(screen.getByRole('list', { name: 'Lugares de la guía' })).getByText('Lugar 7')).toBeInTheDocument()
  })
})

describe('GuideEditor › página del barrio', () => {
  it('al lado del barrio, cuántas guías publicadas tiene y el mínimo para que aparezca su página', async () => {
    stub((url) => (url === '/api/guides/g1' ? json({ guide: detail() }) : undefined))
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    expect(await screen.findByText('La página de este barrio aparece cuando tiene 3 guías publicadas (hoy: 2).')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Barrio'), 'POCITOS')
    expect(screen.getByText('La página de este barrio ya aparece: tiene 4 guías publicadas (mínimo 3).')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Barrio'), 'BUCEO')
    expect(screen.getByText('La página de este barrio aparece cuando tiene 3 guías publicadas (hoy: 0).')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Barrio'), '')
    expect(screen.queryByText(/La página de este barrio/)).not.toBeInTheDocument()
  })
})

describe('GuideEditor › slug sin IA', () => {
  it('en un borrador sigue al título (sin tildes ni ñ); editado a mano deja de seguirlo', async () => {
    stub((url) => (url === '/api/guides/g1' ? json({ guide: detail() }) : undefined))
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    const title = await screen.findByLabelText('Título')
    await userEvent.clear(title)
    await userEvent.type(title, 'Cafés con ñandú en Peñarol')
    const slug = screen.getByDisplayValue('cafes-con-nandu-en-penarol')
    await userEvent.clear(slug)
    await userEvent.type(slug, 'mi-slug')
    await userEvent.type(title, ' y más')
    expect(screen.getByDisplayValue('mi-slug')).toBeInTheDocument()
  })

  it('una guía ya publicada: el slug queda fijo aunque cambie el título', async () => {
    stub((url) => (url === '/api/guides/g1' ? json({ guide: detail({ status: 'published', publishedAt: '2026-11-01T12:00:00Z' }) }) : undefined))
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    const title = await screen.findByLabelText('Título')
    await userEvent.type(title, ' de Cordón')
    expect(screen.getByDisplayValue('cafes')).toBeInTheDocument()
    expect(screen.getByText(/Fijo: la guía ya se publicó/)).toBeInTheDocument()
  })
})

describe('GuideEditor › color de la tarjeta', () => {
  it('marca el de la guía y guardar manda el elegido', async () => {
    const fetch = stub((url, init) => {
      if (url === '/api/guides/g1' && init?.method === 'PUT') return json({ guide: detail({ color: '#6C12DD' }) })
      if (url === '/api/guides/g1') return json({ guide: detail() })
      return undefined
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    expect(await screen.findByRole('radio', { name: 'Naranja 1' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Violeta 2' }))
    expect(screen.getByRole('radio', { name: 'Violeta 2' })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(fetch.mock.calls.some(([url, init]) => String(url) === '/api/guides/g1' && (init as RequestInit | undefined)?.method === 'PUT')).toBe(true))
    const put = fetch.mock.calls.find(([url, init]) => String(url) === '/api/guides/g1' && (init as RequestInit | undefined)?.method === 'PUT')!
    expect(JSON.parse(String((put[1] as RequestInit).body)).guide.color).toBe('#6C12DD')
  })
})

describe('GuideEditor › textos con IA', () => {
  it('lo generado se carga en el campo como borrador (sin guardar), con su costo y el total de la guía', async () => {
    const fetch = stub((url) => {
      if (url === '/api/guides/g1') return json({ guide: detail() })
      if (url === '/api/guides/generate') return json({ value: { kind: 'intro', intro: 'Cafés para quedarse.\n\nCon mesa y enchufe.' }, costUsd: 0.021, guideCostUsd: 0.121 })
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Generar la introducción con IA' }))
    await waitFor(() => expect(screen.getByLabelText('Introducción')).toHaveValue('Cafés para quedarse.\n\nCon mesa y enchufe.'))
    expect(bodyOf(fetch, '/api/guides/generate')).toMatchObject({ kind: 'intro', guideId: 'g1', draft: { group: 'cafes', neighborhoodId: 'CORDON', places: [{ placeId: id(1) }, { placeId: id(2) }] } })
    expect(screen.getByText('US$ 0,021')).toBeInTheDocument()
    expect(screen.getByText(/Gastado en IA en esta guía: US\$ 0,121/)).toBeInTheDocument()
    expect(screen.getByText('Cambios sin guardar')).toBeInTheDocument()
    // Nunca se guarda solo.
    expect(fetch.mock.calls.some(([url, init]) => String(url) === '/api/guides/g1' && (init as RequestInit | undefined)?.method === 'PUT')).toBe(false)
    expect(screen.getByRole('button', { name: 'Regenerar la introducción con IA' })).toBeInTheDocument()
  })

  it('generar el título también mueve el slug de un borrador', async () => {
    stub((url) => {
      if (url === '/api/guides/g1') return json({ guide: detail() })
      if (url === '/api/guides/generate') return json({ value: { kind: 'title', title: 'Cafés para laburar tranquilo' }, costUsd: 0.01, guideCostUsd: 0.11 })
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Regenerar el título con IA' }))
    await waitFor(() => expect(screen.getByLabelText('Título')).toHaveValue('Cafés para laburar tranquilo'))
    expect(screen.getByDisplayValue('cafes-para-laburar-tranquilo')).toBeInTheDocument()
  })

  it('respuesta inválida: error claro y no carga nada', async () => {
    stub((url) => {
      if (url === '/api/guides/g1') return json({ guide: detail({ seoTitle: 'Antes' }) })
      if (url === '/api/guides/generate') return json({ error: { code: 'AI_INVALID_OUTPUT', message: 'El texto generado menciona un precio que no está en los datos. Volvé a generar.' }, costUsd: 0.02, guideCostUsd: 0.12 }, 422)
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: /el título y la descripción para Google con IA/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/menciona un precio/)
    expect(screen.getByLabelText('Título para Google')).toHaveValue('Antes')
    expect(screen.getByText(/Gastado en IA en esta guía: US\$ 0,120/)).toBeInTheDocument()
  })

  it('sin crédito (402): mensaje con el link para cargar y los botones se apagan', async () => {
    stub((url) => {
      if (url === '/api/guides/g1') return json({ guide: detail() })
      if (url === '/api/guides/generate') return json({ error: { code: 'AI_NO_CREDIT', message: 'El AI Gateway no tiene crédito: cargá crédito y volvé a intentar.' }, creditUrl: 'https://vercel.com/credit', costUsd: 0, guideCostUsd: null }, 402)
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Generar el texto de Lugar 1 con IA' }))
    const alerts = await screen.findAllByRole('alert')
    expect(alerts.some((alert) => /no tiene crédito/.test(alert.textContent ?? ''))).toBe(true)
    expect(screen.getAllByRole('link', { name: /Cargar crédito/ })[0]).toHaveAttribute('href', 'https://vercel.com/credit')
    expect(screen.getByRole('button', { name: 'Generar la introducción con IA' })).toBeDisabled()
  })

  it('generar los vacíos: completa sólo los vacíos y avisa los que fallaron', async () => {
    stub((url) => {
      if (url === '/api/guides/g1') return json({ guide: detail({ places: [{ ...place(1), text: 'Escrito a mano.' }, place(2), place(3)] }) })
      if (url === '/api/guides/generate') return json({ value: { kind: 'places-empty', texts: [{ placeId: id(2), text: 'Generado 2.' }], errors: [{ placeId: id(3), message: 'El texto generado menciona un horario.' }] }, costUsd: 0.04, guideCostUsd: 0.14 })
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Generar los textos vacíos (2) con IA' }))
    await waitFor(() => expect(screen.getByLabelText('Texto de Lugar 2')).toHaveValue('Generado 2.'))
    expect(screen.getByLabelText('Texto de Lugar 1')).toHaveValue('Escrito a mano.')
    expect(screen.getByLabelText('Texto de Lugar 3')).toHaveValue('')
    expect(screen.getByRole('alert')).toHaveTextContent(/1 no se pudo generar/)
  })

  it('con saldo 0 antes de generar: el aviso con el link y los botones apagados', async () => {
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/guides/ai-status') return json({ model: 'anthropic/claude-opus-5.5', balanceUsd: 0, creditUrl: 'https://vercel.com/credit' })
      if (url === '/api/guides/g1') return json({ guide: detail() })
      return json({}, 404)
    }))
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    expect(await screen.findByText(/El AI Gateway no tiene crédito: los botones de IA están apagados/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Regenerar el título con IA' })).toBeDisabled()
  })
})

describe('GuideEditor › Generar todo', () => {
  const full = () => detail({ title: 'Título viejo', intro: 'Intro vieja.', seoTitle: 'SEO viejo', places: [1, 2, 3, 4].map((n) => ({ ...place(n), text: `Viejo ${n}.` })) })
  type Body = { kind: string; placeId?: string; draft: { title: string; intro: string; places: { placeId: string; text: string }[] } }
  const bodies = (fetch: ReturnType<typeof stub>) =>
    fetch.mock.calls.filter(([url]) => String(url) === '/api/guides/generate').map(([, init]) => JSON.parse(String((init as RequestInit).body)) as Body)

  /** Responde cada pedido como lo haría el servidor; `fail`: los lugares que fallan. */
  const generator = (fail: number[] = []) => (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init!.body)) as Body
    if (body.kind === 'place') {
      const n = Number(body.placeId!.slice(-1))
      if (fail.includes(n)) return json({ error: { code: 'AI_INVALID_OUTPUT', message: 'El texto generado menciona un horario.' }, costUsd: 0.01, guideCostUsd: null }, 422)
      return json({ value: { kind: 'place', placeId: body.placeId, text: `Nuevo ${n}.` }, costUsd: 0.01, guideCostUsd: null })
    }
    if (body.kind === 'intro') return json({ value: { kind: 'intro', intro: 'Intro nueva.' }, costUsd: 0.02, guideCostUsd: null })
    if (body.kind === 'title') return json({ value: { kind: 'title', title: 'Gancho: título nuevo' }, costUsd: 0.01, guideCostUsd: null })
    return json({ value: { kind: 'seo', seoTitle: 'SEO nuevo', seoDescription: 'Descripción nueva.' }, costUsd: 0.01, guideCostUsd: null })
  }

  it('con confirmación: los lugares en orden (cada uno ve sólo los textos nuevos), después intro, título y Google; no guarda', async () => {
    const generate = generator()
    const fetch = stub((url, init) => {
      if (url === '/api/guides/g1') return json({ guide: full() })
      if (url === '/api/guides/generate') return generate(url, init)
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Generar todo con IA' }))
    expect(screen.getByText(/Pisa el título, lo de Google, la introducción y los 4 textos de lugares/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Generar' }))
    await waitFor(() => expect(screen.getByLabelText('Título para Google')).toHaveValue('SEO nuevo'))

    const sent = bodies(fetch)
    expect(sent.map((body) => body.kind === 'place' ? `place:${body.placeId!.slice(-1)}` : body.kind)).toEqual(['place:1', 'place:2', 'place:3', 'place:4', 'intro', 'title', 'seo'])
    // Los textos viejos no van: cada lugar ve sólo los nuevos de antes.
    expect(sent[0].draft.places.map((item) => item.text)).toEqual(['', '', '', ''])
    expect(sent[2].draft.places.map((item) => item.text)).toEqual(['Nuevo 1.', 'Nuevo 2.', '', ''])
    // Intro y título sin el título viejo; Google con el nuevo.
    expect(sent[4].draft).toMatchObject({ title: '', intro: '' })
    expect(sent[5].draft).toMatchObject({ title: '', intro: 'Intro nueva.' })
    expect(sent[6].draft).toMatchObject({ title: 'Gancho: título nuevo' })

    expect(screen.getByLabelText('Texto de Lugar 4')).toHaveValue('Nuevo 4.')
    expect(screen.getByLabelText('Introducción')).toHaveValue('Intro nueva.')
    expect(screen.getByLabelText('Título')).toHaveValue('Gancho: título nuevo')
    expect(screen.getByText(/Listo · US\$ 0,08/)).toBeInTheDocument()
    expect(fetch.mock.calls.some(([url, init]) => String(url) === '/api/guides/g1' && (init as RequestInit | undefined)?.method === 'PUT')).toBe(false)
  })

  it('un lugar que falla no frena el resto: se avisa con su nombre', async () => {
    const generate = generator([2])
    const fetch = stub((url, init) => {
      if (url === '/api/guides/g1') return json({ guide: full() })
      if (url === '/api/guides/generate') return generate(url, init)
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Generar todo con IA' }))
    await userEvent.click(screen.getByRole('button', { name: 'Generar' }))
    await waitFor(() => expect(screen.getByText(/^Listo/)).toBeInTheDocument())
    expect(bodies(fetch)).toHaveLength(7)
    expect(screen.getByLabelText('Texto de Lugar 3')).toHaveValue('Nuevo 3.')
    // El que falló queda con su texto (el viejo) y su botón para reintentar.
    expect(screen.getByLabelText('Texto de Lugar 2')).toHaveValue('Viejo 2.')
    expect(screen.getByText(/1 lugar no se pudo generar/)).toBeInTheDocument()
    expect(screen.getByText('Lugar 2: El texto generado menciona un horario.')).toBeInTheDocument()
  })

  it('"Cortar" frena la cola: lo generado queda y no se piden más; mientras corre no se puede guardar', async () => {
    const generate = generator()
    let release: () => void = () => {}
    const fetch = stub((url, init) => {
      if (url === '/api/guides/g1') return json({ guide: full() })
      if (url === '/api/guides/generate') {
        const body = JSON.parse(String(init!.body)) as Body
        // El segundo lugar queda colgado hasta que se corta.
        if (body.placeId === id(2)) {
          return new Promise<Response>((_resolve, reject) => {
            release = () => reject(new DOMException('Aborted', 'AbortError'))
            init!.signal?.addEventListener('abort', () => release())
          })
        }
        return generate(url, init)
      }
    })
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Generar todo con IA' }))
    await userEvent.click(screen.getByRole('button', { name: 'Generar' }))
    await waitFor(() => expect(screen.getByText(/Lugar 2 de 4…/)).toBeInTheDocument())
    expect(screen.getByLabelText('Texto de Lugar 1')).toHaveValue('Nuevo 1.')
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Regenerar el título con IA' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Cortar' }))
    await waitFor(() => expect(screen.getByText(/^Cortado/)).toBeInTheDocument())
    expect(bodies(fetch)).toHaveLength(2)
    expect(screen.getByLabelText('Texto de Lugar 1')).toHaveValue('Nuevo 1.')
    expect(screen.getByLabelText('Texto de Lugar 2')).toHaveValue('Viejo 2.')
    expect(screen.getByLabelText('Título')).toHaveValue('Título viejo')
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled()
  })

  it('con menos de 4 lugares no se puede', async () => {
    stub((url) => (url === '/api/guides/g1' ? json({ guide: detail() }) : undefined))
    render(<GuideEditor guideId="g1" onBack={() => {}} />)
    expect(await screen.findByRole('button', { name: 'Generar todo con IA' })).toBeDisabled()
    expect(screen.getByText('Agregá al menos 4 lugares para generar todo.')).toBeInTheDocument()
  })
})

describe('GuideEditor › guía nueva desde barrio + tipo', () => {
  const candidate = (n: number) => ({ id: id(n), name: `Lugar ${n}`, neighborhood: 'POCITOS', categories: ['restaurant'], iconCategory: null, logoUrl: null, logoBgColor: null, reasons: [], tags: [], description: null, prominence: null })
  const names = (list: HTMLElement) => within(list).getAllByRole('listitem').map((item) => item.querySelector('.font-medium')?.textContent)
  const others = [
    { id: 'a', slug: 'a', city: 'montevideo', neighborhoodId: 'POCITOS', group: 'cafes', title: 'Cafés', status: 'published', featured: false, color: '#FF8E00', placeCount: 5, publishedAt: null, contentUpdatedAt: '2026-11-19T00:00:00Z', warnings: [] },
    { id: 'b', slug: 'b', city: 'montevideo', neighborhoodId: 'CORDON', group: 'bars', title: 'Bares', status: 'published', featured: false, color: '#FF5C00', placeCount: 5, publishedAt: null, contentUpdatedAt: '2026-11-19T00:00:00Z', warnings: [] },
  ]

  it('elegir el barrio carga la idea, elige un color que no usa el barrio y busca solo; se agregan varios de una vez', async () => {
    const fetch = stub((url) => {
      if (url === '/api/guides') return json({ guides: others, neighborhoods: ['POCITOS', 'CORDON'] })
      if (url === '/api/guides/candidates') return json({ candidates: [1, 2, 3, 4, 5].map(candidate), total: 5, nameCount: 0, ideaCount: 5, notices: [] })
    })
    render(<GuideEditor guideId={null} onBack={() => {}} />)
    const start = await screen.findByRole('region', { name: 'Empezar' })
    // Barrio y grupo van arriba, no en el formulario.
    expect(within(screen.getByRole('region', { name: 'Datos de la guía' })).queryByLabelText('Barrio')).not.toBeInTheDocument()
    await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url) === '/api/guides')).toBe(true))
    await userEvent.selectOptions(within(start).getByLabelText('Barrio'), 'POCITOS')

    expect(within(start).getByLabelText('Idea (opcional)')).toHaveValue('dónde comer en Pocitos')
    const list = await within(start).findByRole('list', { name: 'Candidatos' })
    expect(bodyOf(fetch, '/api/guides/candidates')).toEqual({ idea: 'dónde comer en Pocitos', neighborhoodId: 'POCITOS', group: 'eat' })
    // Pocitos ya usa naranja: el de la nueva es de otra familia.
    expect(screen.getByRole('radio', { name: 'Naranja rojizo 1' })).toBeChecked()
    expect(within(start).getByText('Elegidos: 0 · recomendado 15 a 20')).toBeInTheDocument()

    await userEvent.click(within(list).getByRole('checkbox', { name: 'Elegir Lugar 3' }))
    await userEvent.click(within(list).getByRole('checkbox', { name: 'Elegir Lugar 1' }))
    await userEvent.click(within(start).getByRole('button', { name: 'Agregar seleccionados (2)' }))
    expect(names(screen.getByRole('list', { name: 'Lugares de la guía' }))).toEqual(['Lugar 1', 'Lugar 3'])
    expect(within(start).getByText('Elegidos: 2 · recomendado 15 a 20')).toBeInTheDocument()

    await userEvent.click(within(start).getByRole('button', { name: 'Elegir todos los mostrados' }))
    await userEvent.click(within(start).getByRole('button', { name: 'Agregar seleccionados (3)' }))
    expect(names(screen.getByRole('list', { name: 'Lugares de la guía' }))).toEqual(['Lugar 1', 'Lugar 3', 'Lugar 2', 'Lugar 4', 'Lugar 5'])
  })

  it('cambiar el grupo cambia la idea automática; una idea escrita a mano se respeta', async () => {
    const fetch = stub((url) => {
      if (url === '/api/guides') return json({ guides: [], neighborhoods: [] })
      if (url === '/api/guides/candidates') return json({ candidates: [], total: 0, nameCount: 0, ideaCount: 0, notices: [] })
    })
    render(<GuideEditor guideId={null} onBack={() => {}} />)
    const start = await screen.findByRole('region', { name: 'Empezar' })
    await userEvent.selectOptions(within(start).getByLabelText('Barrio'), 'POCITOS')
    await userEvent.selectOptions(within(start).getByLabelText('Grupo'), 'bars')
    expect(within(start).getByLabelText('Idea (opcional)')).toHaveValue('dónde tomar algo en Pocitos')
    const idea = within(start).getByLabelText('Idea (opcional)')
    await userEvent.clear(idea)
    await userEvent.type(idea, 'bares con terraza')
    await userEvent.selectOptions(within(start).getByLabelText('Barrio'), 'CORDON')
    expect(idea).toHaveValue('bares con terraza')
    await waitFor(() => {
      const last = fetch.mock.calls.filter(([url]) => String(url) === '/api/guides/candidates').at(-1)!
      expect(JSON.parse(String((last[1] as RequestInit).body))).toEqual({ idea: 'bares con terraza', neighborhoodId: 'CORDON', group: 'bars' })
    })
  })

  it('un color elegido a mano no se cambia al cambiar de barrio', async () => {
    stub((url) => {
      if (url === '/api/guides') return json({ guides: others, neighborhoods: [] })
      if (url === '/api/guides/candidates') return json({ candidates: [], total: 0, nameCount: 0, ideaCount: 0, notices: [] })
    })
    render(<GuideEditor guideId={null} onBack={() => {}} />)
    const start = await screen.findByRole('region', { name: 'Empezar' })
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Naranja 1' })).toBeChecked())
    await userEvent.click(screen.getByRole('radio', { name: 'Violeta 1' }))
    await userEvent.selectOptions(within(start).getByLabelText('Barrio'), 'POCITOS')
    expect(screen.getByRole('radio', { name: 'Violeta 1' })).toBeChecked()
  })
})
