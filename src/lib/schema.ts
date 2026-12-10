import { z } from "astro/zod";

const fechaIso = z.string().refine((valor) => !Number.isNaN(Date.parse(valor)), {
  message: "Fecha no válida. Formato esperado: 2027-01-16T20:00:00-03:00",
});

const urlImagen = z.string().refine((valor) => /^(https?:\/\/|\/)/.test(valor), {
  message: "Debe ser una URL que empiece con https:// o una ruta que empiece con /",
});

const zonaHoraria = z.string().refine(
  (valor) => {
    try {
      new Intl.DateTimeFormat("es", { timeZone: valor });
      return true;
    } catch {
      return false;
    }
  },
  { message: "Zona horaria no válida. Ejemplo: America/Argentina/Buenos_Aires" },
);

const puntaje = z.tuple([z.number().int().min(0), z.number().int().min(0)]);

export const participanteSchema = z.object({
  id: z.string().min(1, "Cada participante necesita un id único"),
  nombre: z.string().min(1, "Cada participante necesita un nombre"),
  imagen: urlImagen.optional(),
  imagenPersonaje: urlImagen.optional(),
  personaje: z.string().optional(),
  bio: z.string().optional(),
});

export const torneoSchema = z.object({
  torneo: z.object({
    kicker: z.string().default("Torneo de Dragon Ball Z"),
    titulo: z.string().default("Budokai Tenkaichi 3"),
    subtitulo: z.string().optional(),
    fechaInicio: fechaIso,
    zonaHoraria: zonaHoraria.default("America/Argentina/Buenos_Aires"),
    lugar: z.string().default("Online"),
    cupos: z.number().int().min(2).max(64).default(16),
    inscripcionUrl: z.url().optional(),
    imagenHero: urlImagen.optional(),
    estado: z.enum(["inscripciones", "grupos", "llaves", "finalizado"]).optional(),
  }),
  formato: z
    .object({
      mejorDeGrupos: z.number().int().min(1).default(3),
      mejorDeLlaves: z.number().int().min(1).default(3),
      mejorDeFinal: z.number().int().min(1).default(5),
    })
    .default({ mejorDeGrupos: 3, mejorDeLlaves: 3, mejorDeFinal: 5 }),
  participantes: z.array(participanteSchema),
  grupos: z
    .array(
      z.object({
        nombre: z.string().min(1),
        participantes: z.array(z.string()),
      }),
    )
    .default([]),
  resultadosGrupos: z
    .array(
      z.object({
        a: z.string(),
        b: z.string(),
        puntaje: puntaje.optional(),
        fecha: fechaIso.optional(),
      }),
    )
    .default([]),
  semillasManuales: z.array(z.string()).default([]),
  llaves: z
    .record(
      z.string(),
      z.object({
        puntaje: puntaje.optional(),
        fecha: fechaIso.optional(),
      }),
    )
    .default({}),
  reglas: z.array(z.string()).default([]),
});

export type TorneoData = z.infer<typeof torneoSchema>;
export type Participante = z.infer<typeof participanteSchema>;
