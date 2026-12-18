"use client";

import { use, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import clsx from "clsx";
import { SKIP_TARGETS } from "@/components/SkipLinks/utils/skip-targets";
import type { LatLng, SearchResponse } from "@/server/search";
import type { CardDebug } from "../PlaceCard/PlaceCard";
import PlacesGrid from "../PlacesGrid/PlacesGrid";
import ResultSections from "../ResultSections/ResultSections";
import LoadMore from "../LoadMore/LoadMore";
import EndOfResults from "../EndOfResults/EndOfResults";
import styles from "./ResultsView.module.scss";
import { allPlaces, pagesToShow, visiblePage } from "../../utils/pagination";
import type { NearbyCount } from "../../utils/results-count";
import { EAGER_SEARCH_CARDS } from "../../utils/eager-images";
import type { Bounds } from "@/lib/location";
import type { ChipRef, SearchUrl } from "../../utils/search-href";
import { SearchMapContext, usePublishSearchResults } from "../../utils/use-search-map";
import { cardId } from "../../utils/hover";
import { useRefreshLocation } from "../../utils/use-location";
import type { SearchSummary } from "../../utils/search-analytics";
import { useTrackSearch } from "../../utils/use-track-search";
import { setResultPositions } from "../../utils/result-positions";
import { track } from "@/lib/product-analytics/track";

type Props = {
  results: SearchResponse["results"];
  sections: SearchResponse["sections"];
  forYou: SearchResponse["forYou"];
  /** "Cerca de <barrio>": el grupo del final. */
  nearby?: SearchResponse["nearby"];
  /** El "Ver todos" de "Cerca de": la lista va bajo su título. */
  nearbyOnly?: SearchResponse["nearbyOnly"];
  /** Avisos de relajación, en lenguaje de usuario. */
  notices: string[];
  scores: Map<string, CardDebug> | null;
  near: LatLng | null;
  /** "Zona del mapa": el área con la que se buscó (el mapa no se reencuadra). */
  zone?: Bounds | null;
  state: SearchUrl;
  /** Los chips de barrio de la búsqueda: "Buscar en esta zona" quita los del texto. */
  neighborhoodChips?: ChipRef[];
  /** Para la analítica de producto (search_submitted): lo arma el server con la respuesta. */
  analytics?: SearchSummary;
  /** "¿Buscás otra cosa?" (renderizado en el server): debajo de "No hay más resultados" y con cero resultados. */
  examples?: ReactNode;
  /** El panel de debug, renderizado en el server. */
  children?: ReactNode;
};

/**
 * La lista de una búsqueda. La respuesta trae todos los resultados: el scroll infinito suma la página siguiente sin
 * volver a buscar. El mapa muestra todos (la lista y el mapa son dos formas de ver los mismos resultados) y encuadra la
 * primera página. Al llegar al final, el aviso de que no hay más.
 * El mapa (en el layout: ExploreMapProvider) y el panel de mobile (ExploreSheet) están afuera: se vuelve a montar sólo
 * esta lista con cada búsqueda o filtro, y le publica al mapa sus resultados.
 */
/**
 * Desktop: click en un marcador cuya card todavía no se cargó (está detrás del scroll infinito). Suma las páginas
 * necesarias y, ya dibujada, la lleva a la vista (como el click en un marcador de una card visible).
 */
const useRevealCard = (response: Parameters<typeof visiblePage>[0], pages: number, setPages: (pages: number) => void) => {
  const store = use(SearchMapContext);
  const reveal = useSyncExternalStore(store.subscribe, () => store.getState().reveal, () => null);
  const pending = useRef<string | null>(null);
  // Sólo los pedidos que llegan con esta lista montada (no uno viejo de otra búsqueda).
  const [seen] = useState(() => store.getState().reveal?.seq ?? 0);
  const latest = useRef({ response, pages });
  useEffect(() => {
    latest.current = { response, pages };
  });
  useEffect(() => {
    if (!reveal || reveal.seq <= seen) return;
    const needed = pagesToShow(latest.current.response, reveal.id, latest.current.pages);
    if (needed === null) return;
    pending.current = reveal.id;
    if (needed > latest.current.pages) setPages(needed);
  }, [reveal, seen, setPages]);
  useEffect(() => {
    const id = pending.current;
    if (!id) return;
    const card = document.getElementById(cardId(id));
    if (!card) return;
    pending.current = null;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  });
};

const ResultsView = (props: Props) => {
  const [pages, setPages] = useState(1);
  const { results, sections, forYou, nearby = null, nearbyOnly = null } = props;
  const page = useMemo(() => visiblePage({ results, sections, forYou, nearby }, pages), [results, sections, forYou, nearby, pages]);
  const nearbyCount = useMemo((): NearbyCount | null => {
    if (nearbyOnly) return { label: nearbyOnly.label, count: results.length, only: true };
    return nearby ? { label: nearby.label, count: nearby.total, only: false } : null;
  }, [nearby, nearbyOnly, results.length]);
  const { state, neighborhoodChips } = props;
  const base = useMemo(() => ({ state, chips: neighborhoodChips ?? [] }), [state, neighborhoodChips]);
  const all = useMemo(() => allPlaces({ results, sections, forYou, nearby }), [results, sections, forYou, nearby]);
  const first = useMemo(() => visiblePage({ results, sections, forYou, nearby }, 1).places, [results, sections, forYou, nearby]);
  usePublishSearchResults(all, props.near, props.results.length, nearbyCount, { zone: props.zone ?? null, base, focus: first });
  useRevealCard({ results, sections, forYou, nearby }, pages, setPages);
  // Cerca mío desde la cookie: si la persona se movió (y el permiso sigue), se actualiza en segundo plano.
  useRefreshLocation(props.near);
  useEffect(() => setResultPositions([...results, ...(nearby?.results ?? [])]), [results, nearby]);
  useTrackSearch(props.analytics);
  const anyResults = props.results.length > 0 || nearby !== null;
  // Con grupos, el StickyHeader pone el aire de arriba; sin ellos lo pone el contenedor.
  const grouped = props.results.length > 0 && Boolean(page.sections ?? page.forYou ?? nearbyOnly);

  return (
    <div id={SKIP_TARGETS.results} className={clsx(styles.results, !grouped && styles.ungrouped)} data-skip-target>
      {props.notices.length > 0 && (
        <div className={styles.notices}>
          {props.notices.map((message) => (
            <p key={message} className={styles.notice} role="status">
              {message}
            </p>
          ))}
        </div>
      )}

      {props.results.length === 0 ? (
        <div className={styles.empty}>
          {props.notices.length === 0 && !nearby && <p>No encontramos lugares para esta búsqueda.</p>}
          {/* Sin "Cerca de": los chips van acá. Con "Cerca de", al final, debajo de "No hay más resultados". */}
          {!nearby && props.examples && <div className={styles.examples}>{props.examples}</div>}
        </div>
      ) : nearbyOnly ? (
        // "Ver todos" de "Cerca de": la lista bajo su título, de a 12 con "Ver más".
        <ResultSections
          sections={[{ id: "nearby-all", title: nearbyOnly.title, places: page.list ?? [], total: null }]}
          scores={props.scores}
          state={props.state}
          eagerCount={EAGER_SEARCH_CARDS}
        />
      ) : page.sections ? (
        // Búsqueda amplia: grupos con título y "Más opciones", que es lo único que pagina.
        <ResultSections sections={page.sections} scores={props.scores} state={props.state} eagerCount={EAGER_SEARCH_CARDS} />
      ) : (
        // Una sola grilla: los que tienen el plato ya vienen primero, y los "maybe" lo dicen en la card
        // ("Puede que tengan pizza", en sus motivos). Con perfil, la fila "Para vos" arriba, sin repetirse abajo.
        <>
          {/* El primer grupo es "Para vos" si está; si no, la grilla. */}
          {page.forYou && <ResultSections sections={[page.forYou]} scores={props.scores} state={props.state} eagerCount={EAGER_SEARCH_CARDS} />}
          {/* Las cards tienen h3: sin un h2 arriba saltaban del h1 (oculto) al h3 (orden de títulos, WCAG 1.3.1). */}
          <h2 className={styles.visuallyHidden}>{page.forYou ? "Más lugares" : "Resultados"}</h2>
          <PlacesGrid places={page.list ?? []} scores={props.scores} eagerCount={page.forYou ? undefined : EAGER_SEARCH_CARDS} />
        </>
      )}

      {/* "Cerca de <barrio>": al final de todo (visiblePage lo da recién sin más páginas), después de "Más opciones". */}
      {page.nearby && <ResultSections sections={[page.nearby]} scores={props.scores} state={props.state} eagerCount={props.results.length === 0 ? EAGER_SEARCH_CARDS : undefined} />}

      {page.hasMore ? (
        <LoadMore
          key={pages}
          onReach={() => {
            // Scroll infinito: cuántas cards ya se veían antes de sumar la página siguiente.
            track("results_load_more", { visible_count: page.places.length, total_count: props.results.length, page: pages + 1 });
            setPages((current) => current + 1);
          }}
        />
      ) : (
        anyResults && (
          <>
            <EndOfResults />
            {props.examples && <div className={styles.examples}>{props.examples}</div>}
          </>
        )
      )}

      {props.children}
    </div>
  );
};

export default ResultsView;
