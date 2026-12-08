"use client";

import { use, useSyncExternalStore, type ReactNode } from "react";
import ResultsSheet from "../../ResultsSheet/ResultsSheet";
import { ExploreSheetContext, usesSheet } from "../../../utils/explore-sheet";
import { INITIAL_SEARCH_MAP_STATE } from "../../../utils/search-map-store";
import { LOCATING_LABEL } from "../../../utils/results-count";
import { SearchMapContext } from "../../../utils/use-search-map";
import { useMobile } from "../../../utils/use-mobile";

type Props = {
  /** Lo que va en el panel: en /search, el Suspense de la búsqueda (con su key), renderizado en el server. */
  children: ReactNode;
  /** El título del panel en lugar de "N lugares". */
  title?: string;
  /** Ver ResultsSheet. */
  hideTitle?: boolean;
  lowTitle?: string;
  region?: string | null;
  bleed?: boolean;
};

/**
 * El panel de mobile de una página de `(explore)`: en mobile, el contenido va en ResultsSheet, con la altura que guarda
 * el layout (ExploreMapProvider); en desktop pasa tal cual.
 *
 * El panel (Drawer) se monta con la primera búsqueda que llega y después queda montado para las siguientes. Antes, la
 * lista y su skeleton ya se ven como el panel a media altura (CSS de ResultsView y ResultsSkeleton). Si el Drawer se
 * montara de entrada, mediría su alto con el header todavía sin la barra de filtros (llega con la búsqueda) y el panel
 * saltaría.
 */
const ExploreSheet = (props: Props) => {
  const store = use(SearchMapContext);
  const state = useSyncExternalStore(store.subscribe, store.getState, () => INITIAL_SEARCH_MAP_STATE);
  const sheet = use(ExploreSheetContext);
  const mobile = useMobile();

  if (!usesSheet(mobile, state.fitKey)) return props.children;

  return (
    <ResultsSheet
      count={state.pending || state.locating ? null : state.count}
      nearby={state.nearby}
      pendingLabel={state.locating ? LOCATING_LABEL : undefined}
      title={props.title}
      hideTitle={props.hideTitle}
      lowTitle={props.lowTitle}
      region={props.region}
      bleed={props.bleed}
      snapPoint={sheet.snapPoint}
      onSnapPointChange={sheet.onSnapPointChange}
    >
      {props.children}
    </ResultsSheet>
  );
};

export default ExploreSheet;
