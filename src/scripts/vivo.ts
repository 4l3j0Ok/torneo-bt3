const actual = document.querySelector<HTMLMetaElement>('meta[name="torneo-version"]')?.content;
const aviso = document.querySelector<HTMLElement>("[data-aviso]");

async function revisar(): Promise<void> {
  if (!actual || !aviso || !aviso.hidden) return;
  try {
    const respuesta = await fetch("/api/version", { cache: "no-store" });
    if (!respuesta.ok) return;
    const { version } = (await respuesta.json()) as { version: string };
    if (version !== actual) aviso.hidden = false;
  } catch {
    // Sin conexión: se vuelve a intentar en el próximo ciclo.
  }
}

if (actual && aviso) {
  setInterval(revisar, 30_000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void revisar();
  });
  aviso.querySelector("[data-recargar]")?.addEventListener("click", () => location.reload());
  aviso.querySelector("[data-descartar]")?.addEventListener("click", () => (aviso.hidden = true));
}
