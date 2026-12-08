"use client";

import { useRef, useState, type ReactNode } from "react";
import { Button } from "@base-ui/react/button";
import { Drawer } from "@base-ui/react/drawer";
import styles from "./ResultsSheet.module.scss";
import { resultsCountLabel, type NearbyCount } from "../../utils/results-count";
import { isTap, nextSnapPoint, SHEET_HIGH, SHEET_LOW, SHEET_MID, SHEET_SNAP_POINTS, toSnapPoint, type SheetSnapPoint } from "../../utils/sheet";
import { useScrollExpand } from "./use-scroll-expand";
import { useSheetSettling } from "./use-sheet-settling";

type Props = {
  /** Cuántos lugares trajo la búsqueda: el título del panel ("N lugares"). Mientras busca, null ("Buscando…"). */
  count: number | null;
  /** "Cerca de <barrio>": "18 lugares en Palermo · 6 cerca". */
  nearby: NearbyCount | null;
  /** Mientras busca: el título ("Buscando…" o "Buscando cerca tuyo…"). */
  pendingLabel?: string;
  /** Otro título en lugar de "N lugares" (fuera de /search). */
  title?: string;
  /** El título sólo para lectores de pantalla (la home: sólo la manija). */
  hideTitle?: boolean;
  /**
   * En la baja, un título visible en lugar del oculto (la home: "Ver recomendaciones"; sin él, en la baja se vería sólo
   * la manija). Tocarlo sube el panel a la media.
   */
  lowTitle?: string;
  /**
   * El nombre de la región con scroll ("Resultados"). null: sin región, para un contenido que trae sus propios landmarks
   * (la home: <main> y el footer no pueden ir dentro de otro landmark).
   */
  region?: string | null;
  /** Sin el padding de los costados: el contenido va de borde a borde (las filas con scroll horizontal de la home). */
  bleed?: boolean;
  snapPoint: SheetSnapPoint;
  onSnapPointChange: (snapPoint: SheetSnapPoint) => void;
  children: ReactNode;
};

/** La altura para `data-settling` (ResultsSheet.module.scss). */
const SNAP_NAMES: Record<string, string> = { [SHEET_LOW]: "low", [String(SHEET_MID)]: "mid", [String(SHEET_HIGH)]: "high" };

/** Después de un intento de cierre, Base UI vuelve a avisar la altura anterior (~30 ms): se ignora en este lapso. */
const DISMISS_SETTLE_MS = 300;


/**
 * Los resultados de /search en mobile: un Drawer de Base UI siempre abierto y no modal (sin backdrop ni cierre al tocar
 * afuera), así el mapa de fondo se sigue usando. Tres alturas (utils/sheet): bajar del todo lo deja en la baja.
 * Drawer.Content es el área con scroll: Base UI decide entre scrollearla y arrastrar el panel (con el scroll arriba de
 * todo, arrastrar hacia abajo baja el panel). Desde la media, scrollear la lista hacia arriba sube el panel a la alta y
 * sigue scrolleando en el mismo gesto (useScrollExpand: Base UI no lo trae). Un carrusel horizontal adentro llevaría
 * data-base-ui-swipe-ignore.
 */
const ResultsSheet = (props: Props) => {
  const dismissing = useRef(false);
  // Dónde se apoyó el dedo (o el mouse) en la manija: si al soltar se movió, fue un arrastre del Drawer, no un toque.
  const pointerDown = useRef<{ x: number; y: number } | null>(null);
  const titleDown = useRef<{ x: number; y: number } | null>(null);
  const lowTitle = props.snapPoint === SHEET_LOW ? props.lowTitle : undefined;
  const expanded = props.snapPoint === SHEET_HIGH;
  const region = props.region === undefined ? "Resultados" : props.region;
  // Lo que sube y baja la manija: los resultados o, sin región (la home), el panel.
  const noun = region === "Resultados" ? "resultados" : "el panel";
  const [popup, setPopup] = useState<HTMLDivElement | null>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  useScrollExpand({ popup, content, snapPoint: props.snapPoint, onSnapPointChange: props.onSnapPointChange });
  const settling = useSheetSettling(popup, props.snapPoint);

  return (
    <Drawer.Root
      open
      modal={false}
      disablePointerDismissal
      // Nunca se cierra. Un swipe que lo cerraría (largo o rápido hacia abajo) avisa null y, unos milisegundos después,
      // al cancelarse el cierre, la altura de antes: lo deja en la baja e ignora lo que llega en ese lapso.
      // Desde la media, el panel sube arrastrando la manija, el título o la lista (useScrollExpand); en la alta la lista
      // scrollea y, con ella arriba de todo, arrastrar hacia abajo lo baja.
      onOpenChange={() => {}}
      snapPoints={SHEET_SNAP_POINTS}
      snapPoint={props.snapPoint}
      onSnapPointChange={(value) => {
        if (value === null) {
          dismissing.current = true;
          setTimeout(() => {
            dismissing.current = false;
          }, DISMISS_SETTLE_MS);
          props.onSnapPointChange(SHEET_LOW);
        } else if (!dismissing.current) {
          props.onSnapPointChange(toSnapPoint(value));
        }
      }}
    >
      <Drawer.Portal>
        <Drawer.Viewport className={styles.viewport}>
          <Drawer.Popup
            ref={setPopup}
            className={styles.popup}
            initialFocus={false}
            finalFocus={false}
            data-low={props.snapPoint === SHEET_LOW || undefined}
            data-settling={settling ? SNAP_NAMES[String(props.snapPoint)] : undefined}
          >
            {/* La manija: se arrastra (Drawer) o se toca, con el dedo o con Enter/Espacio, para alternar entre la media y la
                alta (desde la baja, a la media). Lo que se ve es el ::after; el botón es más ancho y su ::before agranda
                el área táctil a 44px de alto sin mover nada. */}
            <Button
              className={styles.handle}
              aria-label={expanded ? `Contraer ${noun}` : `Expandir ${noun}`}
              aria-expanded={expanded}
              onPointerDown={(event) => {
                pointerDown.current = { x: event.clientX, y: event.clientY };
              }}
              onClick={(event) => {
                const tap = isTap(pointerDown.current, { x: event.clientX, y: event.clientY, detail: event.detail });
                pointerDown.current = null;
                if (tap) props.onSnapPointChange(nextSnapPoint(props.snapPoint));
              }}
            />
            {lowTitle ? (
              // Con el dedo o el mouse (el teclado tiene la manija): un toque, no un arrastre, sube el panel.
              <Drawer.Title
                className={`${styles.title} ${styles.lowTitle}`}
                onPointerDown={(event) => {
                  titleDown.current = { x: event.clientX, y: event.clientY };
                }}
                onClick={(event) => {
                  const tap = isTap(titleDown.current, { x: event.clientX, y: event.clientY, detail: event.detail });
                  titleDown.current = null;
                  if (tap) props.onSnapPointChange(SHEET_MID);
                }}
              >
                {lowTitle}
              </Drawer.Title>
            ) : (
              <Drawer.Title className={props.hideTitle ? styles.hiddenTitle : styles.title}>{props.title ?? resultsCountLabel(props.count, props.nearby, props.pendingLabel)}</Drawer.Title>
            )}
            {/* Si el foco entra a la lista con el panel en la baja (Tab, "Ir a los resultados"), sube a la media: si no, se
                enfocaría algo invisible. */}
            <Drawer.Content
              ref={setContent}
              className={styles.content}
              role={region ? "region" : undefined}
              aria-label={region ?? undefined}
              data-bleed={props.bleed || undefined}
              onFocus={() => {
                if (props.snapPoint === SHEET_LOW) props.onSnapPointChange(SHEET_MID);
              }}
            >
              {props.children}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
};

export default ResultsSheet;
