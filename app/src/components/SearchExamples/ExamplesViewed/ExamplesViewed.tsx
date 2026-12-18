"use client";

import { useEffect, useRef } from "react";
import type { ExamplesPage } from "@/lib/product-analytics/events";
import { track } from "@/lib/product-analytics/track";

type Props = {
  pageType: ExamplesPage;
  slug: string | null;
  count: number;
};

/**
 * search_examples_viewed: la primera vez que el bloque "¿Buscás otra cosa?" entra en pantalla (la mitad visible), una
 * sola vez por página vista (en /search, por búsqueda: SearchExamples le pone la búsqueda de key). Observa su
 * contenedor (la sección). Sin IntersectionObserver no manda nada.
 */
const ExamplesViewed = (props: Props) => {
  const ref = useRef<HTMLSpanElement>(null);
  const { pageType, slug, count } = props;

  useEffect(() => {
    const target = ref.current?.parentElement;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        track("search_examples_viewed", { page_type: pageType, slug, count });
      },
      { threshold: 0.5 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [pageType, slug, count]);

  return <span ref={ref} hidden aria-hidden />;
};

export default ExamplesViewed;
