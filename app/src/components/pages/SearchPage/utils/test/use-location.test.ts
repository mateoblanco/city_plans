import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshGrantedLocation, requestLocation, resetLocationSession } from "../use-location";

/** Navegador falso: el permiso dado, la posición que devuelve y la cookie que queda escrita. */
function browser(state: PermissionState | null, position = { latitude: -34.9011, longitude: -56.1645 }, error?: number) {
  const getCurrentPosition = vi.fn((ok: PositionCallback, fail?: PositionErrorCallback | null) =>
    error === undefined ? ok({ coords: position } as GeolocationPosition) : fail?.({ code: error, PERMISSION_DENIED: 1 } as GeolocationPositionError),
  );
  const cookies: string[] = [];
  vi.stubGlobal("navigator", {
    permissions: state === null ? undefined : { query: async () => ({ state }) },
    geolocation: { getCurrentPosition },
  });
  vi.stubGlobal("location", { protocol: "https:" });
  vi.stubGlobal("document", {
    set cookie(value: string) {
      cookies.push(value);
    },
  });
  return { getCurrentPosition, cookies };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.unstubAllGlobals();
  resetLocationSession();
});

describe("refreshGrantedLocation (la home nunca pide el permiso)", () => {
  it("sin el permiso dado (prompt) o sin Permissions API no toma la ubicación ni escribe nada", async () => {
    for (const state of ["prompt", null] as const) {
      const { getCurrentPosition, cookies } = browser(state);
      const refresh = vi.fn();
      refreshGrantedLocation(null, refresh);
      await flush();
      expect(getCurrentPosition).not.toHaveBeenCalled();
      expect(cookies).toEqual([]);
      expect(refresh).not.toHaveBeenCalled();
    }
  });

  it("con el permiso dado y sin ubicación guardada, la toma sin diálogo, la guarda redondeada y vuelve a pedir la página", async () => {
    const { getCurrentPosition, cookies } = browser("granted");
    const refresh = vi.fn();
    refreshGrantedLocation(null, refresh);
    await flush();
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(cookies[0]).toMatch(/^here=-34\.901,-56\.164; path=\/; max-age=120;/);
    // La cookie vieja (7 días) se borra.
    expect(cookies[1]).toMatch(/^loc=; path=\/; max-age=0;/);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("con la ubicación guardada cerca, sólo renueva la cookie; si se movió, vuelve a pedir la página", async () => {
    const still = browser("granted");
    const refreshStill = vi.fn();
    refreshGrantedLocation({ lat: -34.901, lng: -56.165 }, refreshStill);
    await flush();
    expect(still.cookies[0]).toMatch(/^here=/);
    expect(refreshStill).not.toHaveBeenCalled();

    browser("granted", { latitude: -34.92, longitude: -56.165 });
    const refreshMoved = vi.fn();
    refreshGrantedLocation({ lat: -34.901, lng: -56.165 }, refreshMoved);
    await flush();
    expect(refreshMoved).toHaveBeenCalledTimes(1);
  });

  it("permiso retirado: guarda denied; vuelve a pedir la página sólo si había una ubicación que sacar", async () => {
    const withOrigin = browser("denied");
    const refresh = vi.fn();
    refreshGrantedLocation({ lat: -34.901, lng: -56.165 }, refresh);
    await flush();
    expect(withOrigin.cookies[0]).toMatch(/^here=denied/);
    expect(refresh).toHaveBeenCalledTimes(1);

    const without = browser("denied");
    const refreshNone = vi.fn();
    refreshGrantedLocation(null, refreshNone);
    await flush();
    expect(without.cookies[0]).toMatch(/^here=denied/);
    expect(without.getCurrentPosition).not.toHaveBeenCalled();
    expect(refreshNone).not.toHaveBeenCalled();
  });
});

describe("la ubicación de ahora (Safari dice prompt aunque haya aceptado)", () => {
  it("pide una posición de hace menos de un minuto como mucho", async () => {
    const { getCurrentPosition } = browser("prompt");
    await requestLocation("search");
    expect((getCurrentPosition.mock.calls[0] as unknown[])[2]).toMatchObject({ maximumAge: 60000 });
  });

  it("con prompt, después de obtenerla en esta carga, la toma sin diálogo y vuelve a buscar si se movió", async () => {
    browser("prompt");
    await requestLocation("search");
    const moved = browser("prompt", { latitude: -34.92, longitude: -56.165 });
    const refresh = vi.fn();
    refreshGrantedLocation({ lat: -34.901, lng: -56.165 }, refresh);
    await flush();
    expect(moved.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(moved.cookies[0]).toMatch(/^here=-34\.92,-56\.165;/);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("con ask (volver a la pestaña con la cookie vencida), la pide aunque diga prompt", async () => {
    const { getCurrentPosition } = browser("prompt", { latitude: -34.92, longitude: -56.165 });
    const refresh = vi.fn();
    refreshGrantedLocation({ lat: -34.901, lng: -56.165 }, refresh, true);
    await flush();
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("con ask y el permiso negado en el diálogo, guarda denied y vuelve a buscar; otra falla no escribe nada", async () => {
    const denied = browser("prompt", undefined, 1);
    const refresh = vi.fn();
    refreshGrantedLocation({ lat: -34.901, lng: -56.165 }, refresh, true);
    await flush();
    expect(denied.cookies[0]).toMatch(/^here=denied/);
    expect(refresh).toHaveBeenCalledTimes(1);

    const timeout = browser("prompt", undefined, 3);
    const refreshTimeout = vi.fn();
    refreshGrantedLocation({ lat: -34.901, lng: -56.165 }, refreshTimeout, true);
    await flush();
    expect(timeout.cookies).toEqual([]);
    expect(refreshTimeout).not.toHaveBeenCalled();
  });
});
