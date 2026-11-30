import { DISCOUNT_PROVIDERS, type CardType, type DiscountProviderId } from '@shared/discounts.ts'
import { providerFromKey } from '@/lib/my-cards'
import { DISCOUNTS_CONFIG } from './config'

/**
 * Una elección del filtro: `f=discount:itau`. Sólo el banco: cualquier beneficio suyo cuenta (débito, crédito o sin
 * especificar); la diferencia de porcentaje entre tipos la muestra la ficha.
 */
export type DiscountChoice = { provider: DiscountProviderId }

/** Lo que tiene un lugar: un par proveedor y tipo de tarjeta por cada beneficio que cuenta (sin repetir). */
export type PlaceDiscount = { provider: string; cardType: CardType }

const PROVIDER_IDS = new Set<string>(DISCOUNT_PROVIDERS.map((provider) => provider.id))

export const isDiscountProvider = (id: string): id is DiscountProviderId => PROVIDER_IDS.has(id)

/** El id de una elección en `f` (sin el `discount:`): el del proveedor. */
export const choiceKey = (choice: DiscountChoice) => choice.provider

/** `itau` (o el formato viejo `itau.credit`, de links y cookies anteriores) → elección; null si no está en el catálogo. */
export function parseChoice(raw: string): DiscountChoice | null {
  const provider = providerFromKey(raw)
  return provider && isDiscountProvider(provider) ? { provider } : null
}

export const matchesChoice = (discount: PlaceDiscount, choice: DiscountChoice) => discount.provider === choice.provider

/** Posición del proveedor en el orden fijo de la config (los que no están, al final). */
export function providerRank(id: string): number {
  const index = DISCOUNTS_CONFIG.order.indexOf(id as DiscountProviderId)
  return index === -1 ? DISCOUNTS_CONFIG.order.length : index
}

export const byProviderOrder = <T>(items: T[], idOf: (item: T) => string) =>
  [...items].sort((a, b) => providerRank(idOf(a)) - providerRank(idOf(b)))

export function providerName(id: string): string {
  return DISCOUNT_PROVIDERS.find((provider) => provider.id === id)?.name ?? id
}

/** Los proveedores elegidos, sin repetir y en el orden de la config. */
export function selectedProviders(choices: DiscountChoice[]): DiscountProviderId[] {
  return byProviderOrder([...new Set(choices.map((choice) => choice.provider))], (id) => id)
}

/**
 * Los proveedores que muestra la card (los chips de "Descuento"), con id y nombre, en el orden de la config. Sin filtro, todos los del
 * lugar; con el filtro, sólo los que cumplen alguna elección.
 */
export function cardProviders(discounts: PlaceDiscount[], choices: DiscountChoice[]): { id: string; name: string }[] {
  const ids = new Set(
    discounts
      .filter((discount) => choices.length === 0 || choices.some((choice) => matchesChoice(discount, choice)))
      .map((discount) => discount.provider),
  )
  return byProviderOrder([...ids], (id) => id).map((id) => ({ id, name: providerName(id) }))
}
