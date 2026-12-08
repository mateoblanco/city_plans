"use client";

import { useEffect } from "react";
import "./PageScrollLock.module.scss";

/**
 * Marca <html> con data-explore-page mientras la home o /search está a la vista: en mobile la página no scrollea (el
 * mapa es el fondo y el contenido va en el panel). Va en el layout de `(explore)` (ExploreMapProvider). No alcanza con
 * html:has(...): al ir a otra página (la ficha), Next deja el layout oculto en el DOM para restaurarlo al volver, y la
 * otra página quedaba sin scroll. Al ocultarlo, React desmonta este efecto y la marca se va.
 */
const PageScrollLock = () => {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.explorePage = "";
    return () => {
      delete root.dataset.explorePage;
    };
  }, []);

  return null;
};

export default PageScrollLock;
