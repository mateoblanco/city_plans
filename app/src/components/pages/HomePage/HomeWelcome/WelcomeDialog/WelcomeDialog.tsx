"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import ArrowRight from "@/assets/arrow_right.svg";
import Logo from "@/assets/logo.svg";
import Button from "@/components/base/Button/Button";
import Dialog from "@/components/base/Dialog/Dialog";
import DiscountChoices from "@/components/DiscountChoices/DiscountChoices";
import type { DiscountProvider } from "@/components/DiscountChoices/utils/options";
import { readMyCards, setMyCards } from "@/components/pages/SearchPage/utils/my-cards";
import { addSaved } from "@/components/pages/SearchPage/utils/saved";
import { markSaveHintDone } from "@/components/pages/SearchPage/utils/save-hint";
import { markWelcomeDone, notifyWelcomeClosed } from "../utils/welcome";
import { track } from "@/lib/product-analytics/track";
import WelcomeIntro from "./WelcomeIntro/WelcomeIntro";
import WelcomePlaces from "./WelcomePlaces/WelcomePlaces";
import styles from "./WelcomeDialog.module.scss";

type Props = {
  providers: DiscountProvider[];
};

const STEPS = {
  intro: { title: "¿A dónde vamos?", description: "Lugares para comer, tomar algo o un café en Montevideo." },
  cards: { title: "¿De qué bancos tenés tarjeta?", description: "Te mostramos los descuentos que podés usar." },
  places: { title: "Elegí hasta 3 lugares que te gusten", description: "Así te recomendamos mejores lugares para vos." },
} as const;

type Step = keyof typeof STEPS;

/**
 * Bienvenida de la home: una presentación (sin contar como paso: qué se puede hacer, en tres puntos; "Empezar" pasa
 * al primer paso) y dos pasos: tus tarjetas (las filas del panel de Descuentos) y hasta 3
 * lugares que te gustan. Las tarjetas pasan a ser mis tarjetas; los lugares van a guardados (el corazón), con la fecha. Escape, el fondo o
 * "Saltear" en el último paso la cierran; terminada o salteada no vuelve. Si se guardó algo, la home se actualiza con
 * las filas nuevas ("Guardados", "Para vos", "Descuentos con <Banco>"). Sin proveedores, sólo el paso de lugares.
 */
const WelcomeDialog = (props: Props) => {
  const router = useRouter();
  const steps: Step[] = props.providers.length > 0 ? ["intro", "cards", "places"] : ["intro", "places"];
  /** Los pasos que se cuentan ("Paso 1 de 2"): la presentación no. */
  const counted: Step[] = steps.filter((candidate) => candidate !== "intro");
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState<Step>(steps[0]);
  const [cards, setCards] = useState<string[]>(() => readMyCards());
  const [places, setPlaces] = useState<string[]>([]);
  /** Si ya se guardaron tarjetas (en el paso 1): al cerrar, la home se actualiza aunque se saltee el resto. */
  const savedCards = useRef(false);
  /** Las tarjetas confirmadas con "Siguiente" (analítica: welcome_completed). */
  const chosenCards = useRef<string[]>([]);
  const index = counted.indexOf(step);

  /**
   * Analítica de producto: terminada ("Listo", o con tarjetas elegidas en el paso 1) manda las tarjetas (ids de banco,
   * `itau`); salteada o cerrada sin elegir nada, el paso. Los lugares elegidos no se mandan (son guardados).
   */
  const finish = (refresh: boolean, completed = chosenCards.current.length > 0) => {
    if (completed) track("welcome_completed", { cards: chosenCards.current });
    else track("welcome_skipped", { step });
    markWelcomeDone();
    setOpen(false);
    notifyWelcomeClosed();
    if (refresh) router.refresh();
  };

  const next = () => {
    if (cards.length > 0) {
      savedCards.current = setMyCards(cards);
      chosenCards.current = cards;
    }
    setStep("places");
  };

  const done = () => {
    const saved = places.length > 0 && addSaved(places);
    // Ya leyó para qué sirve guardar: el toast del primer guardado no sale.
    if (saved) markSaveHintDone();
    finish(saved || savedCards.current, true);
  };

  const footer =
    step === "intro" ? (
      <Button
        type="button"
        variant="primary"
        size="md"
        label="Empezar"
        iconEnd={<ArrowRight aria-hidden />}
        onClick={() => setStep(steps[1])}
      />
    ) : step === "cards" ? (
      <>
        <Button type="button" variant="tertiary" size="md" label="Saltear" onClick={() => setStep("places")} />
        <Button type="button" variant="primary" size="md" label="Siguiente" onClick={next} />
      </>
    ) : (
      <>
        <Button type="button" variant="tertiary" size="md" label="Saltear" onClick={() => finish(savedCards.current)} />
        <Button type="button" variant="primary" size="md" label="Listo" onClick={done} />
      </>
    );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) finish(savedCards.current);
      }}
      title={STEPS[step].title}
      eyebrow={index >= 0 && counted.length > 1 ? `Paso ${index + 1} de ${counted.length}` : undefined}
      description={STEPS[step].description}
      step={step}
      centered={step === "intro"}
      icon={step === "intro" ? <Logo /> : undefined}
      footer={footer}
    >
      {step === "intro" ? (
        <WelcomeIntro discounts={props.providers.length > 0} />
      ) : step === "cards" ? (
        <div className={styles.cards}>
          <DiscountChoices providers={props.providers} selected={cards} onChange={setCards} />
        </div>
      ) : (
        <WelcomePlaces selected={places} onChange={setPlaces} />
      )}
    </Dialog>
  );
};

export default WelcomeDialog;
