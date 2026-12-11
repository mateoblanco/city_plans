"use client";

import { useRouter } from "next/navigation";
import ArrowLeft from "@/assets/arrow_left.svg";
import Button from "@/components/base/Button/Button";
import { goBack, hasInAppHistory } from "@/components/Header/utils/navigation";
import { track } from "@/lib/product-analytics/track";
import styles from "./HeaderBack.module.scss";

/**
 * Mobile: la flecha de volver del header. En la línea de las pestañas, a la izquierda (TabsLine: /search, y la ficha y las
 * guías con el buscador abierto); al lado del input con el buscador plegado (HeaderSearchFolded). Vuelve como "← Volver"
 * de la ficha (goBack), salvo en /search, que va a la home (toHome); desde su breakpoint no se muestra. En la ficha, el
 * click manda place_back_clicked con el slug de la URL. Va en el shell estático (no conoce el id del lugar) y no usa
 * usePathname: con cacheComponents pediría un Suspense en el header de cada página. Por eso su nombre accesible sigue
 * siendo "Volver" aunque la barra de la ficha diga "← Más lugares".
 */
type Props = {
  /** Desde qué breakpoint no se muestra (el mismo que el compactBelow del Header): md, o ml en la ficha. */
  below?: "md" | "ml";
  /** Va a la home en vez de volver a la página anterior (/search). */
  toHome?: boolean;
};

const PLACE_PATH = /^\/place\/([^/]+)$/;

const HeaderBack = (props: Props) => {
  const router = useRouter();

  return (
    <div className={styles.back} data-below={props.below ?? "md"}>
      <Button
        type="button"
        variant="ghost"
        size="md"
        onlyIcon
        label="Volver"
        icon={<ArrowLeft aria-hidden />}
        onClick={() => {
          if (props.toHome) return router.push("/");
          const placeSlug = PLACE_PATH.exec(window.location.pathname)?.[1];
          if (placeSlug) {
            track("place_back_clicked", { place_id: null, slug: placeSlug, to: hasInAppHistory() ? "back" : "home", button: "header" });
          }
          goBack(router);
        }}
      />
    </div>
  );
};

export default HeaderBack;
