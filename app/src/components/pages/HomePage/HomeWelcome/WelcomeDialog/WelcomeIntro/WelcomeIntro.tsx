import styles from "./WelcomeIntro.module.scss";

type Props = {
  /** Si hay proveedores de descuentos (el paso de tarjetas): sin ellos, el punto de descuentos no va. */
  discounts: boolean;
};

const POINTS = [
  {
    icon: "search",
    title: "Buscá lo que tenés ganas",
    text: "“Café con wifi para trabajar”, “bar tranquilo para una cita” o “algo abierto ahora para cenar”.",
  },
  {
    icon: "discount",
    title: "Descuentos con tus tarjetas",
    text: "Te mostramos en qué lugares te sirven los beneficios de tu banco.",
  },
  {
    icon: "heart",
    title: "Guardá los que te gustan",
    text: "Y te recomendamos lugares parecidos.",
  },
] as const;

/**
 * Presentación de la bienvenida: qué se puede hacer con la app, en tres puntos con ícono (buscar, descuentos, guardar).
 * Los íconos son máscaras de CSS de public/icons, como el corazón de las cards.
 */
const WelcomeIntro = (props: Props) => (
  <ul className={styles.points}>
    {POINTS.filter((point) => props.discounts || point.icon !== "discount").map((point) => (
      <li key={point.icon} className={styles.point}>
        <span className={styles.icon} data-icon={point.icon} aria-hidden />
        <div>
          <p className={styles.title}>{point.title}</p>
          <p className={styles.text}>{point.text}</p>
        </div>
      </li>
    ))}
  </ul>
);

export default WelcomeIntro;
