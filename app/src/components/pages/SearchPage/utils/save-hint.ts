import { showToast } from "@/components/base/Toast/toast-manager";
import type { PlaceOrigin } from "@/lib/product-analytics/events";
import { track } from "@/lib/product-analytics/track";
import type { PlaceListStorage } from "./place-list";
import { readSaved } from "./saved";

/** Marca del toast del primer guardado ya mostrado (o que no hacía falta): con ella, no vuelve a salir. */
export const SAVE_HINT_KEY = "cityPlans.saveHint";

export const SAVE_HINT_TEXT = "Guardado. Lo tenés en la home y te recomendamos lugares parecidos.";

function browserStorage(): PlaceListStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Deja la marca (la bienvenida terminada con lugares elegidos: ya leyó para qué sirve guardar). */
export function markSaveHintDone(storage: PlaceListStorage | null = browserStorage()) {
  try {
    storage?.setItem(SAVE_HINT_KEY, "1");
  } catch {
    // Sin localStorage tampoco se muestra.
  }
}

/**
 * Después de tocar un corazón (el de la card o el de la ficha), con el estado nuevo: la primera vez que se guarda,
 * muestra el toast que explica para qué sirve y deja la marca. No al sacar, no si ya está la marca y no sin
 * localStorage (si algo falla, nada). Si ya tenía otros guardados (de antes de este toast), sabe para qué sirve: pone
 * la marca sin mostrarlo, como la bienvenida (shouldShowWelcome).
 */
export function maybeShowSaveHint(nowSaved: boolean, origin: PlaceOrigin, storage: PlaceListStorage | null = browserStorage()): void {
  if (!nowSaved || !storage) return;
  try {
    if (storage.getItem(SAVE_HINT_KEY) !== null) return;
    const saved = readSaved(storage);
    if (saved === null) return;
    storage.setItem(SAVE_HINT_KEY, "1");
    if (saved.length > 1) return;
  } catch {
    return;
  }
  showToast({ description: SAVE_HINT_TEXT });
  track("save_hint_shown", { origin });
}
