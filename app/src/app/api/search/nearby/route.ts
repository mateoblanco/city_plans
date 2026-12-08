import type { NextRequest } from "next/server";
import { searchPlaces } from "@/server/search";
import { LOCATION_COOKIE } from "@/lib/location";
import { HOME_MAP_PLACES, homeMapOrigin } from "@/server/home/map-places";
import { parseSavedCookie, SAVED_COOKIE } from "@/components/pages/SearchPage/utils/saved-cookie";

/**
 * Los lugares del mapa de la home (mobile): los primeros HOME_MAP_PLACES de "cerca tuyo" sin texto, en Todo (lo mismo
 * que /search?loc=near), desde la ubicación de la cookie `here` o, sin ella, desde el centro (homeMapOrigin). Sin
 * texto no hay modelo ni embedding: sólo SQL. La ubicación viaja en la cookie, no en la URL (no queda en los logs).
 */
export async function GET(request: NextRequest) {
  try {
    const likes = parseSavedCookie(request.cookies.get(SAVED_COOKIE)?.value);
    const userLocation = homeMapOrigin(request.cookies.get(LOCATION_COOKIE)?.value);
    const response = await searchPlaces("", { loc: "near", userLocation, likes });
    return Response.json({ results: response.results.slice(0, HOME_MAP_PLACES) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Error en /api/search/nearby", error);
    return Response.json({ error: "No pudimos traer los lugares cercanos." }, { status: 500 });
  }
}
