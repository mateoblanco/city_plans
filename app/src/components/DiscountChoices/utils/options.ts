/** Un proveedor del panel (un chip). */
export type DiscountProvider = { id: string; name: string };

/**
 * Los chips del panel, en el orden de los proveedores, más los elegidos en la URL que ya no tienen beneficios (keep:
 * así se pueden sacar), al final.
 */
export function discountOptions(providers: DiscountProvider[], keep: string[] = []): DiscountProvider[] {
  const ids = new Set(providers.map((provider) => provider.id));
  return [...providers, ...keep.filter((id) => !ids.has(id)).map((id) => ({ id, name: id }))];
}

/** Las claves elegidas en el orden de las opciones (no en el de la URL ni en el de los clics). */
export const inOptionOrder = (options: DiscountProvider[], keys: string[]) => options.map((option) => option.id).filter((key) => keys.includes(key));
