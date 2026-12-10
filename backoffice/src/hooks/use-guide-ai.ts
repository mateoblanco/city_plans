import { useEffect, useRef, useState } from 'react'
import { generateGuideText, getGuideAiStatus, GuideGenerateError } from '@/lib/guides-api'
import type { GuideAiStatusResponse, GuideGenerateDraft, GuideGenerateRequest, GuideGeneratedValue } from '@/types/guides'

/** Cómo quedó la última generación de un campo: el costo y, si falló, el error (con el link si es por crédito). */
export type AiSlot = { busy: boolean; cost: number | null; error: string | null; creditUrl: string | null; partial?: boolean }

const IDLE: AiSlot = { busy: false, cost: null, error: null, creditUrl: null }

/** En qué va "Generar todo": los lugares de a uno, después la intro, el título y lo de Google. */
export type GenerateAllStep = 'place' | 'intro' | 'title' | 'seo'

/**
 * El avance de "Generar todo". Queda después de terminar (con lo que falló) hasta que se cierra o se vuelve a correr.
 * `index`: el lugar en curso (1 a `places`). `outcome`: null mientras corre.
 */
export type GenerateAllProgress = {
  step: GenerateAllStep
  index: number
  places: number
  cost: number
  failed: { key: string; name: string; message: string }[]
  outcome: null | 'done' | 'cancelled' | 'no-credit'
  creditUrl: string | null
}

/** Un lugar de la guía para "Generar todo": el id y el nombre (para avisar si falla). */
export type GenerateAllPlace = { placeId: string; name: string }

const STEP_NAMES: Record<Exclude<GenerateAllStep, 'place'>, string> = { intro: 'Introducción', title: 'Título', seo: 'Google' }

/**
 * Estado de la IA en un editor: el crédito del Gateway (antes de generar), el estado de cada botón y el total gastado.
 * `run` pide el texto y lo entrega a `apply`; con un error no entrega nada. Lo generado nunca se guarda solo.
 */
export function useGuideAi(options: { initialTotal: number; onTotal?: (total: number) => void } = { initialTotal: 0 }) {
  const [status, setStatus] = useState<GuideAiStatusResponse | null>(null)
  const [slots, setSlots] = useState<Record<string, AiSlot>>({})
  const [total, setTotal] = useState(options.initialTotal)
  // Lo gastado mientras la guía no está guardada: se suma al crearla.
  const [pending, setPending] = useState(0)
  const [all, setAll] = useState<GenerateAllProgress | null>(null)
  const allController = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getGuideAiStatus(controller.signal).then(setStatus).catch(() => {})
    return () => controller.abort()
  }, [])

  // Al salir del editor, "Generar todo" no sigue gastando.
  useEffect(() => () => allController.current?.abort(), [])

  const noCredit = status?.balanceUsd === 0

  const account = (costUsd: number, guideCostUsd: number | null) => {
    if (guideCostUsd !== null) {
      setTotal(guideCostUsd)
      options.onTotal?.(guideCostUsd)
    } else if (costUsd > 0) {
      setTotal((current) => current + costUsd)
      setPending((current) => current + costUsd)
    }
  }

  async function run(key: string, request: GuideGenerateRequest, apply: (value: GuideGeneratedValue) => void) {
    setSlots((current) => ({ ...current, [key]: { ...IDLE, busy: true } }))
    try {
      const { value, costUsd, guideCostUsd } = await generateGuideText(request)
      account(costUsd, guideCostUsd)
      apply(value)
      // Generar los vacíos: los que salieron se cargan; los que fallaron se avisan (el costo es el de todos).
      const failed = value.kind === 'places-empty' ? value.errors.length : 0
      const errors = failed > 0 && value.kind === 'places-empty' ? `${failed === 1 ? '1 no se pudo generar' : `${failed} no se pudieron generar`}: ${value.errors[0].message}` : null
      setSlots((current) => ({ ...current, [key]: { busy: false, cost: costUsd, error: errors, creditUrl: null, partial: failed > 0 } }))
    } catch (error) {
      const failure = error instanceof GuideGenerateError ? error : new GuideGenerateError('UNKNOWN_ERROR', error instanceof Error ? error.message : 'No se pudo generar.')
      account(failure.costUsd, failure.guideCostUsd)
      if (failure.code === 'AI_NO_CREDIT') setStatus((current) => (current ? { ...current, balanceUsd: 0 } : current))
      setSlots((current) => ({ ...current, [key]: { busy: false, cost: failure.costUsd || null, error: failure.message, creditUrl: failure.creditUrl } }))
    }
  }

  /**
   * "Generar todo": pisa los textos de los lugares, la intro, el título y lo de Google, con los endpoints de siempre.
   * Trabaja sobre una copia del borrador con todo eso vacío: cada texto de lugar ve sólo los nuevos de antes (no los
   * viejos, que se van), la intro y el título no se anclan al título viejo, y lo de Google usa el título nuevo. Cada
   * valor se entrega a `apply` apenas llega. Si un paso falla se sigue con el siguiente; sin crédito o con "Cortar",
   * se termina (lo ya generado queda). Nada se guarda solo.
   */
  async function runAll(guideId: string | null, draft: GuideGenerateDraft, places: readonly GenerateAllPlace[], apply: (value: GuideGeneratedValue) => void) {
    allController.current?.abort()
    const controller = new AbortController()
    allController.current = controller
    const copy: GuideGenerateDraft = { ...draft, title: '', intro: '', places: draft.places.map((place) => ({ ...place, text: '' })) }
    let progress: GenerateAllProgress = { step: 'place', index: 0, places: places.length, cost: 0, failed: [], outcome: null, creditUrl: null }
    const update = (patch: Partial<GenerateAllProgress>) => {
      progress = { ...progress, ...patch }
      setAll(progress)
    }
    update({})

    /** Un pedido. true si salió; false si falló (y ya quedó anotado); 'stop' si hay que cortar todo. */
    const step = async (key: string, name: string, request: GuideGenerateRequest): Promise<GuideGeneratedValue | false | 'stop'> => {
      try {
        const { value, costUsd, guideCostUsd } = await generateGuideText({ guideId, ...request }, controller.signal)
        account(costUsd, guideCostUsd)
        update({ cost: progress.cost + costUsd })
        if (controller.signal.aborted) return 'stop'
        apply(value)
        return value
      } catch (error) {
        if (controller.signal.aborted) return 'stop'
        const failure = error instanceof GuideGenerateError ? error : new GuideGenerateError('UNKNOWN_ERROR', error instanceof Error ? error.message : 'No se pudo generar.')
        account(failure.costUsd, failure.guideCostUsd)
        update({ cost: progress.cost + failure.costUsd })
        if (failure.code === 'AI_NO_CREDIT') {
          setStatus((current) => (current ? { ...current, balanceUsd: 0 } : current))
          update({ outcome: 'no-credit', creditUrl: failure.creditUrl })
          return 'stop'
        }
        update({ failed: [...progress.failed, { key, name, message: failure.message }] })
        return false
      }
    }

    const finish = (outcome: GenerateAllProgress['outcome']) => {
      if (progress.outcome === null) update({ outcome })
      if (allController.current === controller) allController.current = null
    }

    for (const [index, place] of places.entries()) {
      update({ step: 'place', index: index + 1 })
      const value = await step(`place:${place.placeId}`, place.name, { kind: 'place', draft: copy, placeId: place.placeId })
      if (value === 'stop') return finish(controller.signal.aborted ? 'cancelled' : 'no-credit')
      if (value && value.kind === 'place') copy.places = copy.places.map((item) => (item.placeId === value.placeId ? { ...item, text: value.text } : item))
    }
    for (const kind of ['intro', 'title', 'seo'] as const) {
      update({ step: kind })
      const value = await step(kind, STEP_NAMES[kind], { kind, draft: copy })
      if (value === 'stop') return finish(controller.signal.aborted ? 'cancelled' : 'no-credit')
      if (value && value.kind === 'intro') copy.intro = value.intro
      if (value && value.kind === 'title') copy.title = value.title
    }
    finish('done')
  }

  return {
    status,
    noCredit,
    total,
    pending,
    /** Después de crear la guía: lo pendiente ya quedó sumado en la base. */
    clearPending: () => setPending(0),
    setTotal,
    slot: (key: string) => slots[key] ?? IDLE,
    run,
    /** El avance de "Generar todo" (null si nunca corrió o se cerró). */
    all,
    /** "Generar todo" está corriendo. */
    runningAll: all !== null && all.outcome === null,
    runAll,
    /** "Cortar": termina el pedido en curso (en el servidor igual se cobra) y no sigue. */
    cancelAll: () => allController.current?.abort(),
    dismissAll: () => setAll(null),
  }
}

export type GuideAi = ReturnType<typeof useGuideAi>
