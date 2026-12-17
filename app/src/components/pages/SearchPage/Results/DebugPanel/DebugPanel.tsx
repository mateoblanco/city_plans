import type { Chip, IntentBar, SearchDebug, SearchResponse } from "@/server/search";
import { formatUsd } from "@/server/search/cost";
import { DAY_NAMES } from "@/server/search/labels";
import ClearSaved from "./ClearSaved/ClearSaved";
import CopyResponse from "./CopyResponse/CopyResponse";
import styles from "./DebugPanel.module.scss";

const SOURCE_LABELS: Record<SearchDebug["source"], string> = {
  shortcut: "atajo del diccionario",
  name: "nombre",
  llm: "modelo",
  fallback: "respaldo sin modelo",
  filters: "sólo filtros",
};

const join = (values: string[]) => (values.length ? values.join(", ") : "—");

const origin = ({ fromText, fromFilter }: Chip) => (fromText && fromFilter ? "texto + barra" : fromFilter ? "barra" : fromText ? "texto" : "—");

/** Grupos elegidos (de dónde, cuántos lugares y su puntaje promedio) y los descartados por chicos; o por qué no se agrupó. */
const sectionsSummary = (sections: SearchDebug["sections"]) => {
  const dropped =
    (sections.dropped.length ? ` · descartados: ${sections.dropped.map((group) => `${group.id} (${group.count})`).join(", ")}` : "") +
    (sections.displaced.length ? ` · desplazados por los personales: ${sections.displaced.join(", ")}` : "") +
    (sections.diet ? ` · 100 % ${sections.diet.key}: ${sections.diet.count}${sections.diet.placedIn ? ` (primero en ${sections.diet.placedIn})` : sections.diet.shown ? "" : " (sin grupo)"}` : "");
  if (sections.notGrouped) return `sin agrupar: ${sections.notGrouped}${sections.source ? ` · ${sections.source === "llm" ? "modelo" : "reglas"}: ${join(sections.requested)}` : ""}${dropped}`;
  const chosen = sections.chosen.map((group) => `${group.id} (${group.count}, ${group.avgScore.toFixed(4)})`).join(", ");
  return `${sections.source === "llm" ? "modelo" : "reglas"}: ${join(sections.requested)} · elegidos: ${chosen}${dropped}`;
};

type InterpretedProps = {
  debug: SearchDebug;
  chips: Chip[];
  bar: IntentBar;
};

/** Lo que interpretó la búsqueda en limpio: lo que no se ve en la barra (platos, preferencias, vibe…) incluido. */
const Interpreted = (props: InterpretedProps) => {
  const { interpretation: value, semanticText, source } = props.debug;
  const at = value.must.openAt;
  const openAt = at === null ? "—" : at === "now" ? "abierto ahora" : at === "today" ? "hoy" : at === "tonight" ? "esta noche" : at === "midday" ? "hoy al mediodía" : `${at.day === null ? "hoy" : DAY_NAMES.es[at.day]}${at.time ? ` ${at.time}` : ""}`;
  const rows: [string, string][] = [
    ["Fuente", SOURCE_LABELS[source]],
    ["Intención", props.bar.intent ? `${props.bar.intent.id} (${props.bar.intent.fromText ? "texto" : "URL"})` : "—"],
    ["Intención del texto", props.bar.textIntent ?? "—"],
    ["Lo exigido", props.debug.must.ok ? join(props.debug.must.trace.map((entry) => `${entry.item} → ${entry.detail}`)) : `PERDIDO: ${props.debug.must.violations.join(", ")}`],
    ["Descartado", join(props.debug.discarded.map((entry) => `${entry.value} (${entry.reason})`))],
    ["Votos", join(Object.entries(props.debug.intentVotes).map(([id, votes]) => `${id}: ${votes}`))],
    ["Sub-filtros", join(props.bar.subs.filter((sub) => sub.active).map((sub) => `${sub.id} (${sub.fromText ? `texto: ${sub.removeKeys.join(", ")}` : "URL"})`))],
    ["Extras", join(props.bar.extras.map((chip) => `${chip.kind}:${chip.id}`))],
    ["Platos", join(value.dishes.map((dish) => `${dish.name}${dish.relatedTags.length + dish.relatedCategories.length ? ` (relacionados: ${[...dish.relatedTags, ...dish.relatedCategories].join(", ")})` : ""}`))],
    ["Preferencias", join([...value.prefer.categories, ...value.prefer.tags, ...(value.prefer.style ? [`style:${value.prefer.style}`] : [])])],
    ["Vibe", value.vibe ?? "—"],
    ["Texto semántico", semanticText ?? "—"],
    ["Keywords", join(props.debug.keywords)],
    ["Tags obligatorios", join(value.must.tags)],
    ["Categorías", join(value.must.categories)],
    ["Dieta", join(Object.entries(value.must.diet).filter(([, on]) => on).map(([key]) => key))],
    ["Barrios", join(value.must.neighborhoods)],
    ["Horario", openAt],
    ["Precio", join(value.must.price)],
    ["Excluye", join([...value.exclude.categories, ...value.exclude.tags])],
    ["Nombre", value.nameQuery ?? "—"],
    ["Lo mejor", value.wantsBest ? "sí" : "no"],
    ["Sin reconocer", join(value.unrecognized)],
    ["Chips", join(props.chips.map((chip) => `${chip.kind}:${chip.label} (${origin(chip)})`))],
    ["Secciones", sectionsSummary(props.debug.sections)],
  ];
  return (
    <dl className={styles.debugSummary}>
      {rows.map(([term, detail]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{detail}</dd>
        </div>
      ))}
    </dl>
  );
};

type JsonProps = {
  title: string;
  value: unknown;
};

const Json = (props: JsonProps) => (
  <details>
    <summary>{props.title}</summary>
    <pre>{JSON.stringify(props.value, null, 2)}</pre>
  </details>
);

const decimal = (value: number | null) => (value === null ? "—" : value.toLocaleString("es-UY", { minimumFractionDigits: 3, maximumFractionDigits: 3 }));

type RelevanceProps = {
  debug: SearchDebug;
};

/** Corte por relevancia: el umbral y lo que se sacó, con el motivo. */
const Relevance = (props: RelevanceProps) => {
  const cut = props.debug.results.flatMap((result) => ("cut" in result.relevance ? [{ ...result, reason: result.relevance.reason }] : []));
  if (!props.debug.relevance) return <p>Corte por relevancia: sin embedding, no se corta.</p>;
  return (
    <div>
      <p>
        Corte por relevancia: mejor similitud {decimal(props.debug.relevance.best)}, se corta debajo de {decimal(props.debug.relevance.threshold)} sin coincidencia
        explícita. {cut.length === 0 ? "No se cortó nada." : `Cortados (${cut.length}):`}
      </p>
      {cut.length > 0 && (
        <ul>
          {cut.map((result) => (
            <li key={result.id}>
              {result.name}: {result.reason}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

type ProfileProps = {
  personal: SearchDebug["personal"];
};

/**
 * Perfil: los perfiles por tipo y sus rasgos, cuál se usó y por qué, el lugar de "Parecido a" y, por bloque, el puntaje
 * de cada lugar y los que no entraron.
 */
const Profile = (props: ProfileProps) => {
  const { skipped, likes, ignored, profiles, active, similarTo, thresholds, groups, savedFirst = [] } = props.personal;
  return (
    <div>
      <p>
        Perfil: {skipped ? `no se usó (${skipped})` : `${likes.length} guardados`} · umbrales: perfil sim + {decimal(thresholds.beta)}·afinidad ≥ {decimal(thresholds.profile)} (sim ≥{" "}
        {decimal(thresholds.simFloor)}) entre los primeros {thresholds.profileMaxPosition}; parecido a un lugar, entre los primeros {thresholds.similarMaxPosition}, misma
        familia, style y precio y su top {Math.round(thresholds.similarTopShare * 100)} % de la base con piso {decimal(thresholds.similarFloor)}
      </p>
      <ClearSaved />
      {likes.length > 0 && (
        <p>
          Guardados usados: {likes.map((like) => `${like.name} [${like.kind ?? "sin tipo"}] (${like.position === null ? "no salió" : `#${like.position}`})`).join(", ")}
        </p>
      )}
      {ignored.length > 0 && <p>Ignorados (no publicados o sin embedding): {ignored.join(", ")}</p>}
      {savedFirst.length > 0 && (
        <p>Guardados primero (en la lista, su grupo o «Cerca de»): {savedFirst.map((id) => likes.find((like) => like.id === id)?.name ?? id).join(", ")}</p>
      )}
      {profiles.length > 0 && (
        <ul>
          {profiles.map((profile) => (
            <li key={profile.kind}>
              Perfil {profile.kind}: {profile.likes.join(", ")}
              {profile.enough ? "" : " (no alcanza)"}
              {profile.traits.length > 0 &&
                ` · rasgos: ${profile.traits.map((trait) => `${trait.key} ${decimal(trait.weight)} (${decimal(trait.share)}·${decimal(trait.idf)}·${decimal(trait.k)})`).join(", ")}`}
            </li>
          ))}
        </ul>
      )}
      {!skipped && <p>Tipo de la búsqueda: {active.kind ?? "ninguno"} ({active.reason})</p>}
      {!skipped && (
        <p>
          Parecido a:{" "}
          {similarTo
            ? `${similarTo.name} (#${similarTo.position}, el mejor ubicado de los likes del tipo entre los primeros ${thresholds.similarMaxPosition}) · top ${Math.round(thresholds.similarTopShare * 100)} % desde ${decimal(similarTo.topCut)} → umbral ${decimal(similarTo.threshold)}`
            : `ningún like del tipo entre los primeros ${thresholds.similarMaxPosition}`}
        </p>
      )}
      {similarTo && similarTo.filtered.length > 0 && (
        <p>Sobre el umbral pero no parecidos: {similarTo.filtered.map((place) => `${place.name} ${decimal(place.similarity)} (${place.reason})`).join(", ")}</p>
      )}
      {groups.length > 0 && (
        <ul>
          {groups.map((group) => (
            <li key={group.id}>
              {group.title}: {group.shown ? "sí" : `no (${group.reason})`}
              {group.rule && ` · variedad por ${group.rule}`}
              {group.titleTraits.length > 0 && ` · motivo: ${group.titleTraits.join(", ")}`}
              {group.places.length > 0 &&
                ` · ${group.places
                  .map((place) =>
                    place.score === null
                      ? `${place.name} ${decimal(place.similarity)}`
                      : `${place.name} ${decimal(place.score)} (sim ${decimal(place.similarity)}, afinidad ${decimal(place.affinity)}${place.traits.length ? `: ${place.traits.join(", ")}` : ""})`,
                  )
                  .join(", ")}`}
              {group.skipped.length > 0 && ` · no entraron: ${group.skipped.map((place) => `${place.name} (${place.reason})`).join(", ")}`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

type Props = {
  debug: SearchDebug;
  /** Todos los chips de la búsqueda (la UI sólo muestra los de la barra). */
  chips: Chip[];
  bar: IntentBar;
  /** La respuesta entera, para "Copiar respuesta". */
  response: SearchResponse;
};

const DebugPanel = (props: Props) => {
  const { source, model, llmError, discarded, original, interpretation, nameMatches, semanticText, keywords } = props.debug;

  return (
    <details className={styles.debug}>
      <summary>Debug · {formatUsd(props.debug.cost.totalUsd)}</summary>
      <CopyResponse json={JSON.stringify(props.response)} />
      <p>
        Costo:{" "}
        {props.debug.cost.calls.length === 0
          ? "sin llamadas pagas"
          : props.debug.cost.calls
              .map((call) => `${call.step} (${call.model}) ${call.cached ? "cache" : call.usd === null ? "sin dato" : formatUsd(call.usd)}${call.discarded ? ", descartado" : ""}`)
              .join(" · ")}
      </p>
      <Interpreted debug={props.debug} chips={props.chips} bar={props.bar} />
      <Relevance debug={props.debug} />
      <Profile personal={props.debug.personal} />
      <Json title="Interpretación" value={{ source, model, llmError, discarded, original, interpretation, nameMatches, semanticText, keywords }} />
      <Json title="Intentos" value={props.debug.attempts} />
      <Json title="Rankings" value={props.debug.rankings} />
      <Json title="Resultados y empujones" value={props.debug.results} />
      <Json title="Tiempos (ms)" value={props.debug.timings} />
    </details>
  );
};

export default DebugPanel;
