"use client";

import { Button } from "@base-ui/react/button";
import { usePathname, useRouter } from "next/navigation";
import ArrowLeft from "@/assets/arrow_left.svg";
import { goBack, hasInAppHistory, isEntryPage } from "@/components/Header/utils/navigation";
import { track } from "@/lib/product-analytics/track";
import styles from "./BackButton.module.scss";

type Props = {
  /** Texto claro u oscuro según la barra de color; sin barra, el de siempre. */
  tone: "light" | "dark" | null;
  placeId: string;
  slug: string;
};

/**
 * "← Volver": la página anterior si se llegó desde la app; si no (URL abierta directo), la home. Si la ficha es la
 * primera página de la carga (Google, un link) dice "← Más lugares": hace lo mismo, cambia sólo el texto.
 */
const BackButton = (props: Props) => {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <Button
      type="button"
      className={styles.back}
      data-tone={props.tone ?? undefined}
      onClick={() => {
        track("place_back_clicked", { place_id: props.placeId, slug: props.slug, to: hasInAppHistory() ? "back" : "home", button: "bar" });
        goBack(router);
      }}
    >
      <ArrowLeft aria-hidden width={16} height={13} />
      {isEntryPage(pathname) ? "Más lugares" : "Volver"}
    </Button>
  );
};

export default BackButton;
