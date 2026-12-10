import type { APIRoute } from "astro";
import { cargarTorneo } from "../../lib/torneo";

export const GET: APIRoute = async () => {
  const carga = await cargarTorneo();
  const cuerpo = carga.ok
    ? { version: carga.version, actualizado: carga.actualizado }
    : { version: "error", errores: carga.errores };
  return new Response(JSON.stringify(cuerpo), {
    status: carga.ok ? 200 : 500,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
};
