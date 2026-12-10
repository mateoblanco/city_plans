import { useState } from 'react'
import { ExternalLink, Sparkles, Square, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { MIN_GUIDE_PLACES } from '@/data/guides'
import type { GenerateAllProgress, GuideAi } from '@/hooks/use-guide-ai'
import { formatAiCost } from '@/lib/guides-api'

type ButtonProps = {
  ai: GuideAi
  slotKey: string
  /** "Generar" si el campo está vacío; "Regenerar" si no. */
  hasValue: boolean
  what: string
  disabled?: boolean
  onClick: () => void
}

/** Botón de generar/regenerar un campo, con el costo de la última generación o el error. */
export function AiButton({ ai, slotKey, hasValue, what, disabled, onClick }: ButtonProps) {
  const slot = ai.slot(slotKey)
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" size="xs" variant="outline" onClick={onClick} disabled={disabled || slot.busy || ai.noCredit} aria-label={`${hasValue ? 'Regenerar' : 'Generar'} ${what} con IA`}>
        <Sparkles aria-hidden="true" />
        {slot.busy ? 'Generando…' : hasValue ? 'Regenerar' : 'Generar'}
      </Button>
      {slot.cost !== null && (!slot.error || slot.partial) && <span className="text-xs text-muted-foreground tabular-nums">{formatAiCost(slot.cost)}</span>}
      {slot.error && (
        <span role="alert" className="text-xs text-destructive">
          {slot.error}
          {slot.cost && !slot.partial ? ` (se cobró ${formatAiCost(slot.cost)})` : ''}
          {slot.creditUrl && (
            <>
              {' '}
              <a href={slot.creditUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">
                Cargar crédito
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </>
          )}
        </span>
      )}
    </span>
  )
}

/** El aviso de arriba del editor cuando el Gateway no tiene crédito (antes de generar). */
export function AiCreditNotice({ ai }: { ai: GuideAi }) {
  if (!ai.noCredit || !ai.status) return null
  return (
    <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      El AI Gateway no tiene crédito: los botones de IA están apagados.{' '}
      <a href={ai.status.creditUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium underline">
        Cargar crédito
        <ExternalLink className="size-3" aria-hidden="true" />
      </a>
    </p>
  )
}

type GenerateAllProps = {
  ai: GuideAi
  /** Cantidad de lugares de la guía. */
  places: number
  /** Algún campo que se pisa ya tiene texto: se pide confirmación. */
  hasText: boolean
  disabled?: boolean
  onStart: () => void
}

/**
 * "Generar todo con IA": con al menos MIN_GUIDE_PLACES lugares, escribe los textos de todos los lugares, la intro, el
 * título y lo de Google, y pisa lo que haya (con confirmación si algo tiene texto). Muestra el avance y se puede cortar.
 */
export function GenerateAll({ ai, places, hasText, disabled, onStart }: GenerateAllProps) {
  const [confirming, setConfirming] = useState(false)
  const enough = places >= MIN_GUIDE_PLACES
  const start = () => {
    setConfirming(false)
    onStart()
  }
  return (
    <section aria-label="Generar todo con IA" className="grid gap-3 rounded-xl border bg-background p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={() => (hasText ? setConfirming(true) : start())} disabled={disabled || !enough || ai.noCredit || ai.runningAll}>
          <Sparkles aria-hidden="true" />
          {ai.runningAll ? 'Generando…' : 'Generar todo con IA'}
        </Button>
        <span className="text-xs text-muted-foreground">
          {enough
            ? `Escribe los textos de los ${places} lugares, la introducción, el título y lo de Google. Pisa lo que haya; no se guarda solo.`
            : `Agregá al menos ${MIN_GUIDE_PLACES} lugares para generar todo.`}
        </span>
      </div>
      {ai.all && <GenerateAllStatus progress={ai.all} onCancel={ai.cancelAll} onDismiss={ai.dismissAll} />}
      <Dialog open={confirming} onOpenChange={(open) => { if (!open) setConfirming(false) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Generar todo de nuevo?</DialogTitle>
            <DialogDescription>
              Pisa el título, lo de Google, la introducción y {places === 1 ? 'el texto del lugar' : `los ${places} textos de lugares`}. No se guarda solo: revisalo y guardá.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)}>Cancelar</Button>
            <Button type="button" onClick={start}>Generar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

const stepText = (progress: GenerateAllProgress) =>
  progress.step === 'place' ? `Lugar ${progress.index} de ${progress.places}` : progress.step === 'intro' ? 'Introducción' : progress.step === 'title' ? 'Título' : 'Título y descripción para Google'

function GenerateAllStatus({ progress, onCancel, onDismiss }: { progress: GenerateAllProgress; onCancel: () => void; onDismiss: () => void }) {
  const running = progress.outcome === null
  // Los lugares y 3 pasos más (intro, título, Google).
  const total = progress.places + 3
  const done = progress.outcome === 'done' ? total : progress.step === 'place' ? progress.index - 1 : progress.places + ['intro', 'title', 'seo'].indexOf(progress.step)
  const failedPlaces = progress.failed.filter((item) => item.key.startsWith('place:'))
  return (
    <div className="grid gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <div className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Avance de Generar todo" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round((done / total) * 100)}%` }} />
        </div>
        <span className="tabular-nums" aria-live="polite">
          {running ? `${stepText(progress)}…` : progress.outcome === 'done' ? 'Listo' : progress.outcome === 'cancelled' ? 'Cortado' : 'Sin crédito'}
          {' · '}
          {formatAiCost(progress.cost)}
        </span>
        {running ? (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            <Square aria-hidden="true" />
            Cortar
          </Button>
        ) : (
          <Button type="button" size="sm" variant="ghost" onClick={onDismiss} aria-label="Cerrar el aviso de Generar todo">
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      {progress.outcome === 'cancelled' && <p className="text-xs text-muted-foreground">Lo ya generado quedó. El pedido que estaba en curso igual se cobra.</p>}
      {progress.outcome === 'no-credit' && (
        <p role="alert" className="text-xs text-destructive">
          El AI Gateway se quedó sin crédito: se cortó. Lo ya generado quedó.
          {progress.creditUrl && (
            <>
              {' '}
              <a href={progress.creditUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">
                Cargar crédito
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </>
          )}
        </p>
      )}
      {progress.failed.length > 0 && (
        <div role="alert" className="text-xs text-destructive">
          <p>
            {failedPlaces.length > 0 && (failedPlaces.length === 1 ? '1 lugar no se pudo generar' : `${failedPlaces.length} lugares no se pudieron generar`)}
            {failedPlaces.length > 0 && failedPlaces.length < progress.failed.length && ' y '}
            {failedPlaces.length < progress.failed.length && `falló: ${progress.failed.filter((item) => !item.key.startsWith('place:')).map((item) => item.name.toLowerCase()).join(', ')}`}
            . Reintentalos con su botón.
          </p>
          <ul className="mt-1 list-disc pl-5">
            {progress.failed.map((item) => <li key={item.key}>{item.name}: {item.message}</li>)}
          </ul>
        </div>
      )}
    </div>
  )
}
