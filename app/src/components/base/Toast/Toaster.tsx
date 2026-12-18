"use client";

import { useEffect } from "react";
import { Toast } from "@base-ui/react/toast";
import Close from "@/assets/close.svg";
import { connectToaster } from "./toast-manager";
import styles from "./Toast.module.scss";

const manager = Toast.createToastManager();

/** Los toasts que hay ahora (de a uno: limit 1). */
const ToastList = () => {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => (
    <Toast.Root key={toast.id} toast={toast} className={styles.toast}>
      <Toast.Description className={styles.description} />
      <Toast.Close className={styles.close} aria-label="Cerrar">
        <Close width={12} height={12} aria-hidden />
      </Toast.Close>
    </Toast.Root>
  ));
};

/**
 * Los toasts de la app (Toast de Base UI): uno a la vez, 5 s (el valor por defecto). Abajo y centrado en mobile, abajo
 * a la derecha en desktop. Lo carga LazyToaster con el primer `showToast`. El efecto de este componente corre después
 * del de Toast.Provider (los hijos primero), así que el manager ya está suscripto cuando se vacía la cola.
 */
const Toaster = () => {
  useEffect(() => connectToaster((toast) => manager.add(toast)), []);
  return (
    <Toast.Provider toastManager={manager} limit={1}>
      <Toast.Portal>
        <Toast.Viewport className={styles.viewport} aria-label="Notificaciones">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
};

export default Toaster;
