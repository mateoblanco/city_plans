"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LEGACY_LOCATION_COOKIE, LOCATION_COOKIE, LOCATION_COOKIE_MAX_AGE, locationCookieValue, metersBetween, parseLocationCookie, type LatLng } from "@/lib/location";
import { track } from "@/lib/product-analytics/track";

/**
 * La ubicación de la persona para "Cerca mío": se pide al navegador, se redondea (~100 m) y va en la cookie `here`, que
 * el servidor lee en cada búsqueda (la URL nunca la lleva). Las coordenadas viven 2 minutos: son el transporte de una
 * posición recién tomada, no una memoria (la persona se mueve). Lo que pasó con el pedido también va ahí: `denied` (no
 * se vuelve a pedir solo) o `skip` (falló o tardó: no se vuelve a pedir en esta sesión).
 */

/** maximumAge: una posición de hace menos de un minuto sale al instante; más vieja, el navegador toma una nueva. */
const GEO_OPTIONS: PositionOptions = { timeout: 10000, maximumAge: 60 * 1000 };
/** Si la ubicación nueva está a más de esto de la guardada, se vuelve a buscar. */
const MOVED_M = 300;

/**
 * Si en esta carga de la página ya se obtuvo la ubicación: Safari dice `prompt` en la Permissions API aunque haya
 * aceptado, pero dentro de la misma sesión no vuelve a preguntar, así que se puede tomar sin diálogo.
 */
let sessionLocated = false;

/** Sólo para los tests: vuelve al estado de una página recién cargada. */
export function resetLocationSession() {
  sessionLocated = false;
}

function writeCookie(value: string, maxAge: number | null) {
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    const age = maxAge === null ? "" : `; max-age=${maxAge}`;
    document.cookie = `${LOCATION_COOKIE}=${value}; path=/${age}; SameSite=Lax${secure}`;
    // La cookie vieja guardaba las coordenadas 7 días: se borra para que no quede nada de eso.
    document.cookie = `${LEGACY_LOCATION_COOKIE}=; path=/; max-age=0; SameSite=Lax${secure}`;
  } catch {
    // Sin cookie, el servidor no sabe la ubicación: la próxima búsqueda la vuelve a pedir.
  }
}

const writeCoords = ({ lat, lng }: LatLng) => writeCookie(locationCookieValue(lat, lng), LOCATION_COOKIE_MAX_AGE.coords);
const writeDenied = () => writeCookie("denied", LOCATION_COOKIE_MAX_AGE.denied);
const writeSkip = () => writeCookie("skip", null);

export function readLocationCookie() {
  try {
    const entry = document.cookie.split("; ").find((part) => part.startsWith(`${LOCATION_COOKIE}=`));
    return parseLocationCookie(entry?.slice(LOCATION_COOKIE.length + 1));
  } catch {
    return null;
  }
}

export type LocateResult = "found" | "denied" | "failed";

/** Pide la ubicación (con el diálogo del navegador si hace falta) y deja el resultado en la cookie. */
export function requestLocation(): Promise<LocateResult> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      writeSkip();
      return resolve("failed");
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        sessionLocated = true;
        writeCoords({ lat: coords.latitude, lng: coords.longitude });
        // Sólo si aceptó: nunca las coordenadas.
        track("location_permission", { result: "granted" });
        resolve("found");
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          writeDenied();
          track("location_permission", { result: "denied" });
          resolve("denied");
        } else {
          writeSkip();
          resolve("failed");
        }
      },
      GEO_OPTIONS,
    );
  });
}

/** El permiso, sin preguntar: null si el navegador no lo dice (Safari viejo). */
async function permissionState(): Promise<PermissionState | null> {
  try {
    if (!navigator.permissions) return null;
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return null;
  }
}

type Refresh = () => void;

/**
 * La ubicación actual sin diálogo: con el permiso dado (`granted`) o ya obtenida en esta carga (`sessionLocated`). Si la
 * persona se movió más de MOVED_M de `origin` (o no había origin), la guarda y llama a refresh; si no, sólo renueva el
 * vencimiento. Si retiró el permiso, guarda `denied` y llama a refresh. Sin poder tomarla sin diálogo no hace nada,
 * salvo con `ask`: entonces la pide igual (puede mostrar el diálogo del navegador). Devuelve cómo cancelarlo.
 */
export function refreshGrantedLocation(origin: LatLng | null, refresh: Refresh, ask = false): () => void {
  let cancelled = false;
  void permissionState().then((state) => {
    if (cancelled) return;
    if (state === "denied") {
      // Sin origin no había ubicación que sacar: sólo se guarda, no hace falta volver a buscar.
      writeDenied();
      if (origin) refresh();
      return;
    }
    if (state !== "granted" && !sessionLocated && !ask) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (cancelled) return;
        sessionLocated = true;
        const next = { lat: coords.latitude, lng: coords.longitude };
        writeCoords(next);
        if (!origin || metersBetween(origin, next) > MOVED_M) refresh();
      },
      (error) => {
        // Falla al refrescar: queda la de antes, que vence sola en 2 minutos. Sólo un no explícito se recuerda.
        if (cancelled || !ask || error.code !== error.PERMISSION_DENIED) return;
        writeDenied();
        if (origin) refresh();
      },
      GEO_OPTIONS,
    );
  });
  return () => {
    cancelled = true;
  };
}

/**
 * Con cerca mío desde la cookie: en cada búsqueda, si se puede sin diálogo, actualiza la ubicación y vuelve a buscar si
 * la persona se movió más de MOVED_M. Al volver a la pestaña hace lo mismo y, si la cookie ya venció y no se puede sin
 * diálogo, la pide (los resultados dicen "cerca tuyo" y esa posición ya no es confiable).
 */
export function useRefreshLocation(origin: LatLng | null) {
  const router = useRouter();
  const lat = origin?.lat;
  const lng = origin?.lng;
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    const refresh = () => router.refresh();
    let cancel = refreshGrantedLocation({ lat, lng }, refresh);
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      cancel();
      cancel = refreshGrantedLocation({ lat, lng }, refresh, readLocationCookie()?.kind !== "coords");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancel();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [lat, lng, router]);
}

/**
 * La home: nunca pide el permiso. Con coordenadas en la cookie, como useRefreshLocation; sin cookie y con el permiso ya
 * dado (de otra visita) o ya obtenida en esta carga, la toma sin diálogo y vuelve a pedir la home, así sale "Abierto ahora cerca tuyo". Con `denied`
 * o `skip` en la cookie no hace nada.
 */
export function useHomeLocation() {
  const router = useRouter();
  useEffect(() => {
    const current = readLocationCookie();
    if (current && current.kind !== "coords") return;
    return refreshGrantedLocation(current, () => router.refresh());
  }, [router]);
}
