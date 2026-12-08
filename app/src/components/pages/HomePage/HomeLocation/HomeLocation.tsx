"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { isBot } from "@/lib/bots";
import type { LatLng } from "@/lib/location";
import {
  permissionState,
  readLocationCookie,
  refreshGrantedLocation,
  requestLocation,
} from "@/components/pages/SearchPage/utils/use-location";
import { useMobile } from "@/components/pages/SearchPage/utils/use-mobile";
import { browserStorage, onWelcomeClosed, shouldShowWelcome } from "../HomeWelcome/utils/welcome";
import HomeMapPublisher from "./HomeMapPublisher/HomeMapPublisher";
import MyLocationButton from "./MyLocationButton/MyLocationButton";
import { entryAsk, homeMapNear } from "./utils/home-location";

type Located = {
  near: LatLng | null;
  /** Sube con cada ubicación encontrada: la key de HomeMapPublisher, así el mapa vuelve a centrarse. */
  fix: number;
};

const noSubscribe = () => () => {};

/** En el servidor no hay cookie (y no se dibuja nada que dependa de esto). */
const initialLocated = (): Located => ({ near: typeof document === "undefined" ? null : homeMapNear(readLocationCookie()), fix: 0 });

/**
 * La ubicación de la persona en la home: el punto, el centro y los lugares cercanos del mapa de fondo (mobile) y "Abierto ahora cerca tuyo"
 * (las filas, con router.refresh()).
 * - Con coordenadas en la cookie: el mapa se centra ahí y se renuevan sin diálogo (refreshGrantedLocation).
 * - Mobile, sin cookie y sin ser un bot: la pide al entrar, o al cerrarse la bienvenida si se va a mostrar
 *   (entryAsk). Con el permiso ya dado (o ya negado) no hay diálogo.
 * - `denied` o `skip` en la cookie: nada; queda el botón "Mi ubicación" (MyLocationButton).
 * - Desktop: nunca pregunta (la home no tiene mapa); con el permiso ya dado la toma sin diálogo.
 */
const HomeLocation = () => {
  const router = useRouter();
  const mobile = useMobile();
  const [located, setLocated] = useState<Located>(initialLocated);
  // Los lugares del mapa: sólo donde hay mapa (mobile) y nunca para un bot.
  const places = useSyncExternalStore(noSubscribe, () => mobile && !isBot(navigator.userAgent), () => false);

  const found = useCallback(() => {
    setLocated((current) => ({ near: homeMapNear(readLocationCookie()), fix: current.fix + 1 }));
    router.refresh();
  }, [router]);

  useEffect(() => {
    const cookie = readLocationCookie();
    if (cookie && cookie.kind !== "coords") return;
    const ask = entryAsk({
      mobile,
      bot: isBot(navigator.userAgent),
      cookie,
      welcome: mobile && !cookie && shouldShowWelcome(browserStorage()),
    });
    if (ask === "never") return refreshGrantedLocation(cookie, found);

    let cancelled = false;
    let cancelRefresh = () => {};
    const locate = () => {
      void permissionState().then((state) => {
        if (cancelled) return;
        // Ya decidido en el navegador: sin diálogo (granted la toma; denied lo guarda en la cookie).
        if (state === "granted" || state === "denied") {
          cancelRefresh = refreshGrantedLocation(null, found);
          return;
        }
        void requestLocation("home_map").then((result) => {
          if (!cancelled && result === "found") found();
        });
      });
    };
    let stopWaiting = () => {};
    if (ask === "after-welcome") stopWaiting = onWelcomeClosed(locate);
    else locate();
    return () => {
      cancelled = true;
      cancelRefresh();
      stopWaiting();
    };
  }, [mobile, found]);

  return (
    <>
      <HomeMapPublisher key={located.fix} near={located.near} places={places} />
      {mobile && <MyLocationButton onFound={found} />}
    </>
  );
};

export default HomeLocation;
