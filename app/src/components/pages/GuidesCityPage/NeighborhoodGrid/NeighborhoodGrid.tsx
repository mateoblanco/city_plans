import type { CityNeighborhood } from "@/server/guides/city";
import RowScroller from "@/components/pages/HomePage/HomeSections/RowScroller/RowScroller";
import NeighborhoodChip from "./NeighborhoodChip/NeighborhoodChip";
import styles from "./NeighborhoodGrid.module.scss";

type Props = {
  neighborhoods: CityNeighborhood[];
};

/**
 * Sección "Barrios": un chip por barrio con guías (nombre y cantidad), en orden alfabético (ya viene ordenado). En mobile, una línea con
 * scroll horizontal y el degradado de las filas (RowScroller); desde md, en varias líneas.
 */
const NeighborhoodGrid = (props: Props) => (
  <section className={styles.section} aria-labelledby="guides-neighborhoods">
    <h2 className={styles.title} id="guides-neighborhoods">
      Barrios
    </h2>
    <RowScroller className={styles.list}>
      {props.neighborhoods.map((neighborhood) => (
        <li key={neighborhood.id} className={styles.item}>
          <NeighborhoodChip name={neighborhood.name} href={neighborhood.href} count={neighborhood.count} />
        </li>
      ))}
    </RowScroller>
  </section>
);

export default NeighborhoodGrid;
