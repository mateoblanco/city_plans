import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { getDb } from '../db'
import { groupBenefits, type PlaceDiscountProvider } from './benefits'
import { discountProvidersQuery, placeBenefitsQuery, type BenefitRow } from './queries'
import { byProviderOrder, isDiscountProvider, providerName } from './selection'

/** Un chip del panel "Descuentos": el proveedor. */
export type DiscountProviderOption = { id: string; name: string }

export type { PlaceBenefit, PlaceDiscountProvider } from './benefits'

/**
 * Proveedores con algún beneficio que cuenta, en el orden de la config: los chips del panel "Descuentos" de la barra y
 * de la bienvenida. Cambian sólo con una corrida del backoffice.
 */
export async function activeDiscountProviders(): Promise<DiscountProviderOption[]> {
  'use cache: remote'
  cacheLife('hours')
  cacheTag('discount-providers')
  const { rows } = await getDb().execute(discountProvidersQuery())
  const ids = (rows as { id: string }[]).map((row) => row.id).filter(isDiscountProvider)
  return byProviderOrder(ids, (id) => id).map((id) => ({ id, name: providerName(id) }))
}

/** Los descuentos de un lugar para su ficha, por proveedor. */
export async function placeDiscounts(placeId: string): Promise<PlaceDiscountProvider[]> {
  const { rows } = await getDb().execute(placeBenefitsQuery(placeId))
  return groupBenefits(rows as BenefitRow[])
}
