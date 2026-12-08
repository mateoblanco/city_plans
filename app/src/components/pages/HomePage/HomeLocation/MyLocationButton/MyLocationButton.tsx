"use client";

import { use, useRef, useState } from "react";
import MyLocation from "@/assets/my_location.svg";
import Button from "@/components/base/Button/Button";
import { requestLocation } from "@/components/pages/SearchPage/utils/use-location";
import { ExploreSheetContext } from "@/components/pages/SearchPage/utils/explore-sheet";
import { SHEET_HIGH, SHEET_MID } from "@/components/pages/SearchPage/utils/sheet";
import styles from "./MyLocationButton.module.scss";
import { track } from "@/lib/product-analytics/track";

/** Cuánto queda a la vista el aviso de por qué no se pudo. */
const MESSAGE_MS = 4000;

const MESSAGES = {
  denied: "Activá la ubicación en tu navegador para ver dónde estás.",
  failed: "No pudimos obtener tu ubicación.",
} as const;

type Props = {
  /** La ubicación quedó en la cookie: centrar el mapa y actualizar "cerca tuyo". */
  onFound: () => void;
};

/**
 * "Mi ubicación" sobre el mapa de la home (mobile), abajo a la derecha y arriba del panel: pide la ubicación (con el
 * diálogo del navegador si hace falta) y centra el mapa en ella. Es la única forma de volver a pedirla después de un
 * `denied` (si el navegador ya la bloqueó, lo dice). Con el panel en la alta el mapa no se ve: no va.
 */
const MyLocationButton = (props: Props) => {
  const sheet = use(ExploreSheetContext);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  if (sheet.snapPoint === SHEET_HIGH) return null;

  const locate = () => {
    track("my_location_clicked", {});
    setBusy(true);
    setMessage("");
    void requestLocation("home_map").then((result) => {
      setBusy(false);
      if (result === "found") return props.onFound();
      setMessage(MESSAGES[result]);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setMessage(""), MESSAGE_MS);
    });
  };

  return (
    <div className={styles.locate} data-snap={sheet.snapPoint === SHEET_MID ? "mid" : "low"}>
      <span className={styles.status} role="status" aria-live="polite">
        {message}
      </span>
      <Button
        type="button"
        variant="secondary"
        size="md"
        onlyIcon
        touchTarget
        icon={<MyLocation aria-hidden />}
        label={busy ? "Buscando tu ubicación…" : "Mi ubicación"}
        disabled={busy}
        onClick={locate}
      />
    </div>
  );
};

export default MyLocationButton;
