"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { onToastRequested, toastRequested } from "./toast-manager";

const Toaster = dynamic(() => import("./Toaster"), { ssr: false });

/**
 * En el layout: no baja nada hasta el primer `showToast` (la mayoría de las visitas no ve ninguno). Ahí monta el
 * Toaster, que muestra lo que esperaba en la cola.
 */
const LazyToaster = () => {
  const needed = useSyncExternalStore(onToastRequested, toastRequested, () => false);
  return needed ? <Toaster /> : null;
};

export default LazyToaster;
