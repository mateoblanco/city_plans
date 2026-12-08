import { neighborhoodDisplayName } from "@shared/neighborhood-names.ts";
import type { Chip, IntentBar, SearchLocation } from "@/server/search";
import { choiceKey } from "@/server/discounts/selection";
import { parseFilters } from "@/server/search/filters";
import { PRICES, type DietKey } from "@/server/search/interpretation";
import { dietLabel, PRICE_FILTER_LABELS, showsInBar } from "@/server/search/labels";
import FilterChip from "./FilterChip/FilterChip";
import LocationSelect from "./LocationSelect/LocationSelect";
import PriceSelect from "./PriceSelect/PriceSelect";
import DietSelect from "./DietSelect/DietSelect";
import DiscountFilter from "./DiscountFilter/DiscountFilter";
import ScrollFade from "../ScrollFade/ScrollFade";
import ChipSkeletons from "./ChipSkeletons/ChipSkeletons";
import { DIET_OPTIONS } from "./DietSelect/utils/diet-selection";
import type { FilterBarData } from "./utils/filter-bar-data";
import { addFilterHref, extraHref, removeChipHref, subHref, type SearchUrl } from "@/components/pages/SearchPage/utils/search-href";
import styles from "./FilterBar.module.scss";

type ToggleProps = {
  state: SearchUrl;
  chips: Chip[];
  kind: Chip["kind"];
  id: string;
  text: string;
};

const Toggle = (props: ToggleProps) => {
  const chip = props.chips.find((item) => item.kind === props.kind && item.id === props.id);
  return chip ? (
    <FilterChip
      active
      href={removeChipHref(props.state, chip)}
      text={props.text}
      analytics={{ filter: "open", id: props.id, fromText: chip.fromText ?? false }}
    />
  ) : (
    <FilterChip href={addFilterHref(props.state, { kind: props.kind, id: props.id })} text={props.text} analytics={{ filter: "open", id: props.id }} />
  );
};

type Props = {
  state: SearchUrl;
  /** Chips de la búsqueda: la barra es otra vista de ellos (activo = hay chip, venga del texto o de la barra). */
  chips: Chip[];
  /** Intención, sub-filtros y extras del texto. */
  bar: IntentBar;
  /** Dónde buscó (cerca mío, todo Montevideo, barrio o zona): lo activo del filtro "Dónde". */
  location: SearchLocation;
  /** Barrios publicados y proveedores de descuento (loadFilterBarData), pedidos en paralelo con la búsqueda. */
  data: FilterBarData;
  /** La home: "Cerca mío" sin ubicación no la pide, lleva a /search (que la pide ahí). */
  deferLocation?: boolean;
  /** La barra provisoria (SearchBar, mientras llega la búsqueda): el texto puede traer sub-filtros; van skeletons. */
  pendingSubs?: boolean;
};

const FilterBar = (props: Props) => {
  const neighborhoodChips = props.chips
    .filter((chip) => chip.kind === "neighborhood")
    .map(({ kind, id, fromText, fromFilter }) => ({ kind, id, fromText, fromFilter }));
  // Los barrios con lugares publicados, más los activos aunque no tengan ninguno ("cafés en Pocitos"): si no, el
  // select mostraría "Todos" con un barrio aplicado.
  const neighborhoods = [...new Set([...props.data.publishedNeighborhoods, ...neighborhoodChips.map((chip) => chip.id)])]
    .map((id) => ({ id, label: neighborhoodDisplayName(id) ?? id }))
    .sort((a, b) => a.label.localeCompare(b.label, "es"));
  const priceChips = props.chips
    .filter((chip) => chip.kind === "price")
    .map(({ kind, id, fromText, fromFilter }) => ({ kind, id, fromText, fromFilter }));
  const prices = PRICES.map((id) => ({ id, label: PRICE_FILTER_LABELS[id] }));
  const dietChips = props.chips
    .filter((chip) => chip.kind === "diet")
    .map(({ kind, id, fromText, fromFilter }) => ({ kind, id, fromText, fromFilter }));
  const diets = DIET_OPTIONS.map((id) => ({ id, label: dietLabel(id as DietKey, "es") }));
  // Descuentos: no vienen del texto, así que lo activo sale de `f` y no de los chips.
  const discountProviders = props.data.discountProviders;
  const activeDiscounts = parseFilters(props.state.f).discounts.map(choiceKey);
  const toggle = { state: props.state, chips: props.chips };
  // Después de los filtros: las opciones de la intención activa y los extras que no repiten el buscador (showsInBar).
  const extras = props.bar.extras.filter(showsInBar);
  const showSubs = props.bar.subs.length > 0 || extras.length > 0;

  return (
    <nav className={styles.filterBar} aria-label="Filtros">
      {/* Una sola línea, en mobile y desktop: filtros | sub-filtros | extras (las intenciones son las pestañas de arriba
          del buscador, IntentTabs). Si no entra, scroll horizontal con degradado (ScrollFade). */}
      <ScrollFade className={styles.line} desktop>
        <LocationSelect options={neighborhoods} chips={neighborhoodChips} state={props.state} location={props.location} deferLocation={props.deferLocation} />
        {/* Dónde y cuándo primero: "Abierto ahora" va pegado al lugar. */}
        <Toggle {...toggle} kind="openAt" id="now" text="Abierto ahora" />
        <PriceSelect options={prices} chips={priceChips} state={props.state} />
        <DietSelect options={diets} chips={dietChips} state={props.state} />
        {discountProviders.length > 0 && <DiscountFilter providers={discountProviders} active={activeDiscounts} state={props.state} />}
        {showSubs && (
          <>
            <hr className={styles.divider} />
            {/* Sin caja propia (display: contents): sus chips son parte de la línea. */}
            <div className={styles.subs} role="group" aria-label="Sub-filtros">
              {props.bar.subs.map((sub) => (
                <FilterChip
                  key={sub.id}
                  active={sub.active}
                  href={subHref(props.state, sub.id, props.bar)}
                  text={sub.label}
                  analytics={{ filter: "sub", id: sub.id, fromText: sub.fromText }}
                />
              ))}
              {props.bar.subs.length > 0 && extras.length > 0 && <hr className={styles.divider} />}
              {extras.map((chip) => (
                <FilterChip
                  key={`${chip.kind}:${chip.id}`}
                  active
                  href={extraHref(props.state, chip, props.bar)}
                  text={chip.label}
                  analytics={{ filter: "extra", id: `${chip.kind}:${chip.id}`, fromText: chip.fromText ?? false }}
                />
              ))}
            </div>
          </>
        )}
        {props.pendingSubs && !showSubs && (
          <>
            <hr className={styles.divider} aria-hidden="true" />
            <ChipSkeletons kind="subs" />
          </>
        )}
      </ScrollFade>
    </nav>
  );
};

export default FilterBar;
