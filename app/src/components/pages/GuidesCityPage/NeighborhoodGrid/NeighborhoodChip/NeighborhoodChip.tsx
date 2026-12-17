import Link from "next/link";
import styles from "./NeighborhoodChip.module.scss";

type Props = {
  /** "Cordón". */
  name: string;
  /** /guides/montevideo/cordon. */
  href: string;
  /** Cuántas guías con página tiene. */
  count: number;
};

/**
 * Chip de un barrio en la página de la ciudad: el nombre y cuántas guías tiene, en un círculo ("Cordón ③"); todo el chip es el link a
 * sus guías. Después del número, " guías" sólo para lectores de pantalla: el nombre accesible ("Cordón 3 guías")
 * empieza con el texto visible.
 */
const NeighborhoodChip = (props: Props) => (
  <Link href={props.href} className={styles.chip}>
    {props.name}
    <span className={styles.count}>
      <span className={styles.digits}>{props.count}</span>
    </span>
    <span className={styles.visuallyHidden}>{props.count === 1 ? " guía" : " guías"}</span>
  </Link>
);

export default NeighborhoodChip;
