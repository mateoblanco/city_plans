import type { ReactNode } from "react";
import ArrowRight from "@/assets/arrow_right.svg";
import Button from "@/components/base/Button/Button";
import styles from "./PlaceSection.module.scss";

type Props = {
  title: string;
  /**
   * Una flecha a la derecha del título que lleva a otra página (como las filas de la home). `label` es su nombre
   * accesible; `analytics`, los atributos de `trackAttrs`, que van en el encabezado.
   */
  action?: { href: string; label: string; analytics?: Record<`data-${string}`, string> };
  children: ReactNode;
};

/** Una sección de la columna izquierda de la ficha: título y contenido. */
const PlaceSection = (props: Props) => (
  <section className={styles.section}>
    {props.action ? (
      <header className={styles.header} {...props.action.analytics}>
        <h2 className={styles.title}>{props.title}</h2>
        <Button
          href={props.action.href}
          prefetch={false}
          variant="tertiary"
          size="sm"
          onlyIcon
          touchTarget
          label={props.action.label}
          icon={<ArrowRight aria-hidden width={12} height={12} />}
        />
      </header>
    ) : (
      <h2 className={styles.title}>{props.title}</h2>
    )}
    {props.children}
  </section>
);

export default PlaceSection;
