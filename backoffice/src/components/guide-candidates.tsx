import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Check, Plus, Search } from 'lucide-react'
import { PlaceIcon } from '@/components/place-icon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { GuideGroup } from '@/data/guides'
import type { IconCategory } from '@/data/icon-categories'
import { neighborhoodDisplayName } from '@/data/neighborhood-names'
import { label } from '@/data/tags'
import { CANDIDATES_PAGE, sortCandidates, type CandidateOrder as Order } from '@/lib/guide-candidates'
import { searchGuideCandidates } from '@/lib/guides-api'
import type { CandidateSource, GuideCandidate } from '@/types/guides'

const TAGS_SHOWN = 6
const DESCRIPTION_MAX = 160

const short = (text: string | null) => (!text ? null : text.length <= DESCRIPTION_MAX ? text : `${text.slice(0, DESCRIPTION_MAX - 1).replace(/\s+\S*$/, '')}…`)

type State = { status: 'idle' } | { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; candidates: GuideCandidate[]; total: number; nameCount: number; ideaCount: number; notices: string[]; scope: string }

/** Lo recomendado para una guía de barrio. */
export const RECOMMENDED_NEIGHBORHOOD_PLACES = '15 a 20'

/** Un pedido de búsqueda desde afuera (al elegir barrio y grupo en una guía nueva): cada `n` nuevo busca de nuevo. */
export type CandidateSearchRequest = { idea: string; n: number }

type Props = {
  idea: string
  onIdea: (idea: string) => void
  neighborhoodId: string | null
  group: GuideGroup
  /** Los ids que ya están en la guía (se marcan y no se pueden agregar de nuevo). */
  added: ReadonlySet<string>
  onAdd: (candidate: GuideCandidate) => void
  /** Agrega varios de una vez, en el orden en que se muestran. */
  onAddMany: (candidates: GuideCandidate[]) => void
  searchRequest?: CandidateSearchRequest | null
  /** Ocupar menos: sin el campo de idea (en una guía nueva la idea va en "Empezar"). */
  hideIdea?: boolean
}

/** El título de cada grupo en el orden por relevancia. */
const SOURCE_TITLE: Record<CandidateSource, (scope: string) => string> = {
  name: () => 'Por nombre (de cualquier barrio y tipo)',
  idea: (scope) => `Por la idea, en ${scope}`,
  rest: (scope) => `Otros en ${scope} que no coinciden tanto con la idea, por popularidad`,
}

/**
 * "Buscar lugares", el único buscador del editor: el texto puede ser una idea o un nombre. Arriba, los publicados cuyo
 * nombre tiene todas las palabras (de cualquier barrio); después, lo que trae la búsqueda de la app con el barrio (o toda
 * la ciudad) y el grupo de la guía; al final, los demás de ese barrio y grupo. De a 30, con logo, tipo, tags, descripción
 * y por qué aparecieron; "Agregar" lo suma al final de la guía. Se pueden ordenar por popularidad y esconder los que ya
 * están en la guía.
 */
export function GuideCandidates({ idea, onIdea, neighborhoodId, group, added, onAdd, onAddMany, searchRequest, hideIdea }: Props) {
  const [state, setState] = useState<State>({ status: 'idle' })
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const controller = useRef<AbortController | null>(null)
  const [shownCount, setShownCount] = useState(CANDIDATES_PAGE)
  const [hideAdded, setHideAdded] = useState(true)
  const [order, setOrder] = useState<Order>('relevance')
  const scope = neighborhoodId ? (neighborhoodDisplayName(neighborhoodId) ?? neighborhoodId) : 'toda la ciudad'

  /** Busca (cortando la búsqueda anterior si seguía): la última que se pidió es la que queda. */
  async function search(text: string) {
    if (text.trim().length < 2) return
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    setState({ status: 'loading' })
    setShownCount(CANDIDATES_PAGE)
    setSelected(new Set())
    try {
      const { candidates, total, nameCount, ideaCount, notices } = await searchGuideCandidates(text.trim(), neighborhoodId, group, current.signal)
      if (!current.signal.aborted) setState({ status: 'ready', candidates, total, nameCount, ideaCount, notices, scope })
    } catch (error) {
      if (!current.signal.aborted) setState({ status: 'error', message: error instanceof Error ? error.message : 'No se pudo buscar.' })
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void search(idea)
  }

  // Un pedido de afuera (barrio y grupo elegidos en "Empezar"): busca solo. Sólo depende del número del pedido.
  const requested = searchRequest?.n
  useEffect(() => {
    if (requested === undefined || !searchRequest) return
    void search(searchRequest.idea)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requested])

  useEffect(() => () => controller.current?.abort(), [])

  const all = state.status === 'ready' ? state.candidates : null
  const visible = useMemo(() => (all ? sortCandidates(all, order).filter((candidate) => !hideAdded || !added.has(candidate.id)) : []), [all, order, hideAdded, added])
  const hiddenAdded = all ? all.filter((candidate) => added.has(candidate.id)).length : 0
  const page = visible.slice(0, shownCount)
  // En el orden por relevancia van por grupo (nombre, idea, el resto): un título al empezar cada uno, si hay más de uno.
  const groups = new Set(all?.map((candidate) => candidate.source))
  const groupTitle = (index: number) => {
    if (order !== 'relevance' || groups.size < 2 || state.status !== 'ready') return null
    const source = page[index].source
    return index === 0 || page[index - 1].source !== source ? SOURCE_TITLE[source](state.scope) : null
  }
  // Los elegidos que todavía no están en la guía, en el orden en que se muestran.
  const toAdd = visible.filter((candidate) => selected.has(candidate.id) && !added.has(candidate.id))
  const selectable = page.filter((candidate) => !added.has(candidate.id))
  const allShownSelected = selectable.length > 0 && selectable.every((candidate) => selected.has(candidate.id))

  const toggle = (id: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  const toggleShown = () =>
    setSelected((current) => {
      const next = new Set(current)
      for (const candidate of selectable) {
        if (allShownSelected) next.delete(candidate.id)
        else next.add(candidate.id)
      }
      return next
    })
  const addSelected = () => {
    onAddMany(toAdd)
    setSelected(new Set())
  }

  return (
    <section aria-labelledby="guide-candidates-title" className="grid gap-4 rounded-xl border bg-background p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 id="guide-candidates-title" className="font-semibold">Buscar lugares</h4>
        <span className="text-xs text-muted-foreground">Una idea o un nombre. Primero los que se llaman así; después, lo que encuentra la búsqueda de la app y todos los demás en {scope} del grupo de la guía.</span>
      </div>
      <form className={hideIdea ? 'hidden' : 'flex flex-wrap gap-2'} onSubmit={submit}>
        <label className="min-w-64 flex-1">
          <span className="sr-only">Idea o nombre</span>
          <Input value={idea} onChange={(event) => onIdea(event.target.value)} placeholder="Idea o nombre: cafés tranquilos para trabajar, Facal" maxLength={200} />
        </label>
        <Button type="submit" disabled={idea.trim().length < 2 || state.status === 'loading'}>
          <Search aria-hidden="true" />
          {state.status === 'loading' ? 'Buscando…' : 'Buscar lugares'}
        </Button>
      </form>

      {state.status === 'loading' && <p className="text-sm text-muted-foreground" aria-live="polite">Buscando en la app…</p>}
      {state.status === 'error' && <p className="text-sm text-destructive" role="alert">{state.message}</p>}
      {state.status === 'ready' && state.notices.map((notice) => <p key={notice} className="text-xs text-muted-foreground">{notice}</p>)}
      {state.status === 'ready' && state.candidates.length === 0 && <p className="text-sm text-muted-foreground">Ningún lugar publicado de ese grupo en {state.scope}.</p>}
      {state.status === 'ready' && state.candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <p className="font-medium" aria-live="polite">
            {state.total === 1 ? '1 lugar' : `${state.total} lugares`}
            <span className="font-normal text-muted-foreground">
              {state.nameCount > 0 ? ` · ${state.nameCount} por nombre` : ''} · {state.ideaCount} por la idea
            </span>
          </p>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" className="size-4 accent-primary" checked={hideAdded} onChange={(event) => setHideAdded(event.target.checked)} />
            Ocultar los que ya agregué{hiddenAdded > 0 ? ` (${hiddenAdded})` : ''}
          </label>
          <label className="inline-flex items-center gap-1.5">
            Ordenar:
            <select className="h-8 rounded-lg border bg-background px-2 text-sm" value={order} onChange={(event) => setOrder(event.target.value as Order)}>
              <option value="relevance">relevancia</option>
              <option value="prominence">popularidad</option>
            </select>
          </label>
          {neighborhoodId && (
            <span className="text-muted-foreground tabular-nums">
              Elegidos: {added.size} · recomendado {RECOMMENDED_NEIGHBORHOOD_PLACES}
            </span>
          )}
        </div>
      )}
      {state.status === 'ready' && selectable.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={toggleShown}>
            {allShownSelected ? 'Ninguno de los mostrados' : 'Elegir todos los mostrados'}
          </Button>
          <Button type="button" size="sm" onClick={addSelected} disabled={toAdd.length === 0}>
            <Plus aria-hidden="true" />
            Agregar seleccionados ({toAdd.length})
          </Button>
        </div>
      )}
      {state.status === 'ready' && state.candidates.length > 0 && visible.length === 0 && <p className="text-sm text-muted-foreground">Ya agregaste todos.</p>}
      {state.status === 'ready' && visible.length > 0 && (
        <ul aria-label="Candidatos" className="grid gap-2 md:grid-cols-2">
          {page.map((candidate, index) => {
            const inGuide = added.has(candidate.id)
            return (
              <Fragment key={candidate.id}>
              {groupTitle(index) && (
                <li role="presentation" className="pt-2 text-xs font-medium text-muted-foreground md:col-span-2">
                  {groupTitle(index)}
                </li>
              )}
              <li className={`flex gap-3 rounded-lg border p-3 ${inGuide ? 'bg-muted/50' : ''}`}>
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-primary"
                  checked={inGuide || selected.has(candidate.id)}
                  disabled={inGuide}
                  onChange={(event) => toggle(candidate.id, event.target.checked)}
                  aria-label={inGuide ? `${candidate.name} ya está en la guía` : `Elegir ${candidate.name}`}
                />
                <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white text-xl" style={candidate.logoBgColor ? { backgroundColor: candidate.logoBgColor } : undefined}>
                  {candidate.logoUrl ? <img src={candidate.logoUrl} alt="" className="size-full object-contain" loading="lazy" /> : <PlaceIcon category={candidate.iconCategory as IconCategory | null} />}
                </div>
                <div className="grid min-w-0 flex-1 gap-1 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0">
                      <span className="font-medium">{candidate.name}</span>
                      <span className="text-muted-foreground">
                        {' · '}
                        {neighborhoodDisplayName(candidate.neighborhood) ?? candidate.neighborhood}
                        {candidate.categories[0] ? ` · ${label(candidate.categories[0], 'es')}` : ''}
                      </span>
                    </p>
                    {inGuide ? (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-800">
                        <Check className="size-3.5" aria-hidden="true" />
                        En la guía
                      </span>
                    ) : (
                      <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={() => onAdd(candidate)} aria-label={`Agregar ${candidate.name} a la guía`}>
                        <Plus aria-hidden="true" />
                        Agregar
                      </Button>
                    )}
                  </div>
                  {candidate.tags.length > 0 && (
                    <p className="flex flex-wrap gap-1">
                      {candidate.tags.slice(0, TAGS_SHOWN).map((tag) => (
                        <span key={tag} className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{label(tag, 'es')}</span>
                      ))}
                    </p>
                  )}
                  {short(candidate.description) && <p className="text-xs text-muted-foreground">{short(candidate.description)}</p>}
                  {candidate.reasons.length > 0 && <p className="text-xs"><span className="font-medium">Por qué apareció:</span> {candidate.reasons.join(' · ')}</p>}
                </div>
              </li>
              </Fragment>
            )
          })}
        </ul>
      )}
      {state.status === 'ready' && visible.length > shownCount && (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setShownCount((count) => count + CANDIDATES_PAGE)}>
          Mostrar más ({visible.length - shownCount})
        </Button>
      )}
    </section>
  )
}
