import ExploreMapProvider from "@/components/pages/SearchPage/Results/Map/ExploreMapProvider/ExploreMapProvider";

// La home y /search comparten el mapa: se monta una vez acá y no se recrea al pasar de una a otra.
export default function ExploreLayout({ children }: LayoutProps<"/">) {
  return <ExploreMapProvider>{children}</ExploreMapProvider>;
}
