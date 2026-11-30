import { discountSectionProvider, isDiscountSectionId } from "@/lib/discount-section-ids";
import { providerFromKey } from "@/lib/my-cards";
import { setDiscountsHref, type SearchUrl } from "./search-href";

/**
 * "Ver todos" de un grupo por proveedor de descuento (`discount:itau`): la misma búsqueda con sólo ese
 * proveedor (así ya no se agrupa). null si no es un grupo de descuento.
 */
export function discountViewAllHref(state: SearchUrl, sectionId: string): string | null {
  if (!isDiscountSectionId(sectionId)) return null;
  const provider = discountSectionProvider(sectionId);
  // `discount:itau` o, de un link viejo, `discount:itau.credit`: los dos son ese banco.
  const chosen = (state.f ?? "")
    .split(",")
    .map((item) => item.trim())
    .some((item) => item.startsWith("discount:") && providerFromKey(item.slice("discount:".length)) === provider);
  return setDiscountsHref(state, chosen ? [provider] : []);
}
