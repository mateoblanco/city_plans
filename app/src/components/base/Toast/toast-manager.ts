import type { ToastManagerAddOptions } from "@base-ui/react/toast";

/**
 * Cola de toasts sin Base UI: el Toaster (Toast de Base UI, ~11 KB gzip) no viene en el JS de las páginas. `showToast`
 * guarda el toast y avisa a `LazyToaster` (layout), que recién ahí baja y monta el Toaster; al montarse, el Toaster
 * vacía la cola (`takePendingToasts`) y desde entonces recibe los nuevos directamente.
 */
type ToastOptions = Pick<ToastManagerAddOptions<object>, "description" | "title" | "timeout">;

let pending: ToastOptions[] = [];
// Si ya se pidió algún toast (queda en true: el Toaster, una vez montado, se queda).
let requested = false;
let deliver: ((toast: ToastOptions) => void) | null = null;
const listeners = new Set<() => void>();

/** Muestra un toast; si el Toaster todavía no está, lo pide y el toast espera en la cola. */
export function showToast(toast: ToastOptions) {
  if (deliver) {
    deliver(toast);
    return;
  }
  pending.push(toast);
  requested = true;
  listeners.forEach((listener) => listener());
}

/** LazyToaster: avisa cuando se pide el primer toast. */
export function onToastRequested(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const hasPendingToasts = () => pending.length > 0;

/** Si ya se pidió un toast (el snapshot de LazyToaster). */
export const toastRequested = () => requested;

/** El Toaster ya está montado: recibe los nuevos y se lleva los que esperaban. */
export function connectToaster(next: (toast: ToastOptions) => void): () => void {
  deliver = next;
  const waiting = pending;
  pending = [];
  waiting.forEach((toast) => next(toast));
  return () => {
    if (deliver === next) deliver = null;
  };
}
