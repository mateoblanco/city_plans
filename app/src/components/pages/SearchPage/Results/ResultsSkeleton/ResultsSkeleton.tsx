import styles from "./ResultsSkeleton.module.scss";

/** Las cards mientras busca, sin texto visible ("Buscando cerca tuyo…" lo anuncia ResultsAnnouncer). El mapa no: es el del layout (ExploreMapProvider), que queda montado (con los puntos anteriores) entre búsquedas. */
const ResultsSkeleton = () => {
  return (
    <div className={styles.results} aria-busy="true">
      <span className={styles.visuallyHidden}>Buscando…</span>
      <div className={styles.grid}>
        {Array.from({ length: 12 }, (_, index) => (
          <div key={index} className={styles.skeletonCard} />
        ))}
      </div>
    </div>
  );
};

export default ResultsSkeleton;
