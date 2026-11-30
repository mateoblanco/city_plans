import { DISCOUNT_PROVIDERS } from "@shared/discounts.ts";

/**
 * "Mis tarjetas": los bancos de los que la persona dice tener tarjeta (bienvenida de la home o el último filtro de
 * Descuentos aplicado). Se guardan en localStorage y en una cookie espejo para que el servidor arme las filas
 * "Descuentos con <Banco>" de la home en ese pedido (el servidor no guarda nada). Cada una es el id del proveedor
 * (`itau`), la misma clave que el filtro (`f=discount:itau`, sin el `discount:`). Sin hooks ni zod: lo importan el
 * cliente, server components y rutas.
 */
export const MY_CARDS_KEY = "cityPlans.cards";
export const MY_CARDS_COOKIE = "cards";

/** Como mucho una por proveedor. */
export const MAX_MY_CARDS = DISCOUNT_PROVIDERS.length;

const SEPARATOR = ",";
const PROVIDER_IDS = new Set<string>(DISCOUNT_PROVIDERS.map((provider) => provider.id));

/** Antes se elegía también el tipo (`itau.credit`): las claves viejas (links, cookies, localStorage) valen por su banco. */
const LEGACY_CARD_SUFFIX = /\.(?:debit|credit)$/;

/** `itau` (o `itau.credit`, del formato viejo) → `itau`; null si el proveedor no está en el catálogo. */
export function providerFromKey(raw: string): string | null {
  const provider = raw.trim().replace(LEGACY_CARD_SUFFIX, "");
  return PROVIDER_IDS.has(provider) ? provider : null;
}

/** Claves válidas del catálogo (las viejas, pasadas a su banco), sin repetidas, en el orden en que vienen, hasta MAX_MY_CARDS. */
export function parseMyCardKeys(values: unknown[]): string[] {
  const keys = values.flatMap((value) => (typeof value === "string" ? (providerFromKey(value) ?? []) : []));
  return [...new Set(keys)].slice(0, MAX_MY_CARDS);
}

/** Las tarjetas de la cookie (lo que lee el servidor en cada pedido). Acepta el valor codificado o ya decodificado. */
export function parseMyCardsCookie(raw: string | null | undefined): string[] {
  if (!raw) return [];
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    // Un % suelto: se lee tal cual (y lo inválido se descarta).
  }
  return parseMyCardKeys(value.split(SEPARATOR));
}

/** Valor de la cookie (codificado: la coma no va cruda en una cookie). */
export const myCardsCookieValue = (keys: string[]) => encodeURIComponent(parseMyCardKeys(keys).join(SEPARATOR));
