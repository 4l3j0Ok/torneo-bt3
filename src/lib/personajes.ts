import type { ImageMetadata } from "astro";

type Modulos = Record<string, { default: ImageMetadata }>;

const cartas = import.meta.glob<{ default: ImageMetadata }>("../assets/personajes/*.{webp,png,jpg}", {
  eager: true,
}) as Modulos;

const ALIAS: Record<string, string> = {
  frieza: "freezer",
  freeza: "freezer",
  krillin: "krilin",
  "android-18": "androide-18",
  c18: "androide-18",
  tien: "ten-shin-han",
  tenshinhan: "ten-shin-han",
  "tien-shinhan": "ten-shin-han",
  "ten-shinhan": "ten-shin-han",
  buu: "majin-buu",
  "majin-boo": "majin-buu",
  kakarotto: "goku",
  kakaroto: "goku",
};

export function slugDe(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function buscar(modulos: Modulos, slug: string): ImageMetadata | undefined {
  const entrada = Object.entries(modulos).find(([ruta]) =>
    (ruta.split("/").pop() ?? "").startsWith(`${slug}.`),
  );
  return entrada?.[1].default;
}

export function arteDe(personaje?: string): { carta?: ImageMetadata } {
  if (!personaje) return {};
  const base = slugDe(personaje);
  return { carta: buscar(cartas, ALIAS[base] ?? base) };
}
