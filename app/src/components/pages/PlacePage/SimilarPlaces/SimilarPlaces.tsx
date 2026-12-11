import Link from "next/link";
import ArrowRight from "@/assets/arrow_right.svg";
import { trackAttrs } from "@/lib/product-analytics/track";
import type { SearchResult } from "@/server/search";
import PlaceSection from "../PlaceSection/PlaceSection";
import type { SimilarSeeAll } from "../utils/similar-see-all";
import PlaceCardMini from "./PlaceCardMini/PlaceCardMini";
import styles from "./SimilarPlaces.module.scss";

type Props = {
  name: string;
  /** Llega después de lo de la base (PlacePage lo pone en su propio Suspense). */
  places: Promise<SearchResult[]>;
  /** "Ver más": la búsqueda del mismo tipo en el mismo barrio. null: el lugar no tiene tipo y no hay link. */
  seeAll: SimilarSeeAll | null;
  place: { id: string; slug: string };
  neighborhoodId: string;
};

/**
 * "Lugares similares" con cards mini: una columna en mobile, dos desde sm. Sin ninguno, no se muestra. Con `seeAll`, una
 * flecha al lado del título y un link "Ver más cafés en Cordón" debajo de las cards, los dos a esa búsqueda (sin
 * prefetch: es dinámica y pesada).
 */
const SimilarPlaces = async (props: Props) => {
  const places = await props.places;
  if (places.length === 0) return null;

  const analytics = props.seeAll
    ? trackAttrs("similar_see_all_clicked", { place_id: props.place.id, slug: props.place.slug, intent: props.seeAll.intent, neighborhood: props.neighborhoodId })
    : undefined;

  return (
    <PlaceSection title="Lugares similares" action={props.seeAll ? { href: props.seeAll.href, label: props.seeAll.label, analytics } : undefined}>
      <div className={styles.grid}>
        {places.map((place) => (
          <PlaceCardMini key={place.id} place={place} />
        ))}
      </div>
      {props.seeAll && (
        <Link className={styles.seeAll} href={props.seeAll.href} prefetch={false} {...analytics}>
          {props.seeAll.text}
          <ArrowRight aria-hidden width={12} height={12} />
        </Link>
      )}
    </PlaceSection>
  );
};

export default SimilarPlaces;
