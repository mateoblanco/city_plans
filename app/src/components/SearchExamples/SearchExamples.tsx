import Link from "next/link";
import SearchIcon from "@/assets/search.svg";
import type { ExamplesPage } from "@/lib/product-analytics/events";
import { trackAttrs } from "@/lib/product-analytics/track";
import type { SearchExample } from "@/lib/search-examples/search-examples";
import ExamplesViewed from "./ExamplesViewed/ExamplesViewed";
import styles from "./SearchExamples.module.scss";

/** El texto del chip con mayúscula inicial ("Café abierto ahora"); la búsqueda y la analítica llevan la frase tal cual. */
const chipText = (query: string) => query.charAt(0).toLocaleUpperCase("es") + query.slice(1);

type Props = {
  /** De `searchExamples` (2 a 4) o `searchResultExamples` (2 a 6); [] no se muestra. */
  examples: SearchExample[];
  pageType: ExamplesPage;
  /** El slug de la ficha o de la guía (analítica); null en /search. */
  slug: string | null;
  /**
   * En /search, la búsqueda (su URL): search_examples_viewed sale una vez por búsqueda, aunque la lista no se vuelva a
   * montar. En la ficha y la guía, una vez por página vista.
   */
  viewKey?: string;
};

/**
 * "¿Buscás otra cosa?": búsquedas de ejemplo armadas con los datos del lugar, de la guía o de los resultados de una
 * búsqueda, para mostrar que se puede buscar lo que quieras. Cada chip es un link a /search sin prefetch (la búsqueda es dinámica y pesada). Server
 * component: sólo ExamplesViewed (search_examples_viewed al entrar en pantalla) es de cliente.
 */
const SearchExamples = (props: Props) => {
  if (props.examples.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby={`search-examples-${props.pageType}`}>
      <div className={styles.heading}>
        <h2 id={`search-examples-${props.pageType}`} className={styles.title}>
          ¿Buscás otra cosa?
        </h2>
        <p className={styles.description}>Escribí lo que tenés ganas, como se lo dirías a un amigo.</p>
      </div>
      <ul className={styles.list}>
        {props.examples.map((example, index) => (
          <li key={example.query}>
            <Link
              href={example.href}
              prefetch={false}
              className={styles.chip}
              {...trackAttrs("search_example_clicked", {
                page_type: props.pageType,
                slug: props.slug,
                kind: example.kind,
                position: index + 1,
                query: example.query,
              })}
            >
              <SearchIcon className={styles.icon} width={14} height={14} aria-hidden />
              {chipText(example.query)}
            </Link>
          </li>
        ))}
      </ul>
      <ExamplesViewed key={props.viewKey} pageType={props.pageType} slug={props.slug} count={props.examples.length} />
    </section>
  );
};

export default SearchExamples;
