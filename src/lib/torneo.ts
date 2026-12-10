import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { parse } from "yaml";
import { torneoSchema, type Participante, type TorneoData } from "./schema";

export const RUTA_DATOS: string = resolve(process.env.TORNEO_DATA ?? "data/torneo.yaml");

export type FaseId = "grupos" | "octavos" | "cuartos" | "semifinal" | "final";
export type FaseTorneo = "inscripciones" | "grupos" | "llaves" | "finalizado";
export type Etapa = "campeon" | "eliminado" | "llaves" | "grupos" | "inscrito";

export interface Lado {
  jugador?: Participante;
  semilla?: number;
  origen?: string;
  puntaje?: number;
  gano?: boolean;
}

export interface Partido {
  id: string;
  fase: FaseId;
  titulo: string;
  grupo?: string;
  a: Lado;
  b: Lado;
  fecha?: string;
  jugado: boolean;
  mejorDe: number;
  ganador?: Participante;
}

export interface Fila {
  participante: Participante;
  pos: number;
  pj: number;
  g: number;
  p: number;
  jf: number;
  jc: number;
  dj: number;
  pts: number;
}

export interface GrupoEstado {
  nombre: string;
  filas: Fila[];
  partidos: Partido[];
  completo: boolean;
}

export interface Ronda {
  id: Exclude<FaseId, "grupos">;
  nombre: string;
  partidos: Partido[];
}

export interface Ficha {
  participante: Participante;
  grupo?: string;
  posGrupo?: number;
  semilla?: number;
  g: number;
  p: number;
  estado: string;
  etapa: Etapa;
  partidos: Partido[];
}

export interface Estado {
  data: TorneoData;
  zona: string;
  version: string;
  actualizado: string;
  participantes: Participante[];
  inscritos: number;
  cupos: number;
  grupos: GrupoEstado[];
  semillas: {
    lista: (Participante | undefined)[];
    provisional: boolean;
    origen: "manual" | "grupos" | "ninguna";
  };
  rondas: Ronda[];
  campeon?: Participante;
  subcampeon?: Participante;
  fase: FaseTorneo;
  faseTexto: string;
  jugados: number;
  totalPartidos: number;
  proximos: Partido[];
  recientes: Partido[];
  objetivo?: { fecha: string; texto: string };
  fichas: Record<string, Ficha>;
}

export type Carga =
  | { ok: true; data: TorneoData; version: string; actualizado: string }
  | { ok: false; ruta: string; errores: string[] };

const PARES: [number, number][] = [
  [1, 16],
  [8, 9],
  [5, 12],
  [4, 13],
  [3, 14],
  [6, 11],
  [7, 10],
  [2, 15],
];

const IDS_LLAVES: string[] = [
  ...Array.from({ length: 8 }, (_, i) => `octavos-${i + 1}`),
  ...Array.from({ length: 4 }, (_, i) => `cuartos-${i + 1}`),
  ...Array.from({ length: 2 }, (_, i) => `semifinal-${i + 1}`),
  "final",
];

const NOMBRE_RONDA: Record<Exclude<FaseId, "grupos">, string> = {
  octavos: "Octavos de final",
  cuartos: "Cuartos de final",
  semifinal: "Semifinales",
  final: "Final",
};

let cache: { mtime: number; size: number; carga: Carga } | undefined;

export async function cargarTorneo(): Promise<Carga> {
  let info;
  try {
    info = await stat(RUTA_DATOS);
  } catch {
    return {
      ok: false,
      ruta: RUTA_DATOS,
      errores: [
        "No se encontró el archivo del torneo. Crea data/torneo.yaml o define la variable TORNEO_DATA con la ruta al archivo.",
      ],
    };
  }

  if (cache && cache.mtime === info.mtimeMs && cache.size === info.size) return cache.carga;

  let carga: Carga;
  try {
    const crudo: unknown = parse(await readFile(RUTA_DATOS, "utf8"));
    const resultado = torneoSchema.safeParse(crudo);
    if (!resultado.success) {
      carga = {
        ok: false,
        ruta: RUTA_DATOS,
        errores: resultado.error.issues.map(
          (problema) => `${problema.path.join(".") || "(raíz)"}: ${problema.message}`,
        ),
      };
    } else {
      const errores = validarCoherencia(resultado.data);
      carga = errores.length
        ? { ok: false, ruta: RUTA_DATOS, errores }
        : {
            ok: true,
            data: resultado.data,
            version: `${Math.round(info.mtimeMs)}-${info.size}`,
            actualizado: info.mtime.toISOString(),
          };
    }
  } catch (error) {
    carga = {
      ok: false,
      ruta: RUTA_DATOS,
      errores: [
        `El archivo no es un YAML válido: ${error instanceof Error ? error.message : String(error)}`,
      ],
    };
  }

  cache = { mtime: info.mtimeMs, size: info.size, carga };
  return carga;
}

function validarCoherencia(data: TorneoData): string[] {
  const errores: string[] = [];
  const ids = new Set<string>();
  for (const participante of data.participantes) {
    if (ids.has(participante.id)) errores.push(`participantes: el id "${participante.id}" está repetido`);
    ids.add(participante.id);
  }
  if (data.participantes.length > data.torneo.cupos) {
    errores.push(
      `participantes: hay ${data.participantes.length} inscritos y solo ${data.torneo.cupos} cupos`,
    );
  }

  const grupoDe = new Map<string, string>();
  for (const grupo of data.grupos) {
    for (const id of grupo.participantes) {
      if (!ids.has(id)) errores.push(`grupos.${grupo.nombre}: el participante "${id}" no existe`);
      if (grupoDe.has(id)) errores.push(`grupos: "${id}" está en más de un grupo`);
      grupoDe.set(id, grupo.nombre);
    }
  }

  data.resultadosGrupos.forEach((resultado, indice) => {
    const donde = `resultadosGrupos.${indice}`;
    if (!ids.has(resultado.a) || !ids.has(resultado.b)) {
      errores.push(`${donde}: "${resultado.a}" o "${resultado.b}" no existe en participantes`);
      return;
    }
    if (grupoDe.get(resultado.a) !== grupoDe.get(resultado.b)) {
      errores.push(`${donde}: "${resultado.a}" y "${resultado.b}" no están en el mismo grupo`);
    }
    if (resultado.puntaje && resultado.puntaje[0] === resultado.puntaje[1]) {
      errores.push(`${donde}: el puntaje no puede ser un empate`);
    }
  });

  for (const id of data.semillasManuales) {
    if (!ids.has(id)) errores.push(`semillasManuales: el participante "${id}" no existe`);
  }

  for (const [clave, llave] of Object.entries(data.llaves)) {
    if (!IDS_LLAVES.includes(clave)) {
      errores.push(`llaves.${clave}: id no válido. Usa ${IDS_LLAVES.join(", ")}`);
    }
    if (llave.puntaje && llave.puntaje[0] === llave.puntaje[1]) {
      errores.push(`llaves.${clave}: el puntaje no puede ser un empate`);
    }
  }
  return errores;
}

const marca = (fecha: string | undefined, vacio: number): number =>
  fecha ? Date.parse(fecha) : vacio;

function armarPartido(
  id: string,
  fase: FaseId,
  titulo: string,
  a: Lado,
  b: Lado,
  resultado: { puntaje?: [number, number]; fecha?: string } | undefined,
  mejorDe: number,
  grupo?: string,
): Partido {
  const listo = Boolean(a.jugador && b.jugador);
  const puntaje = listo ? resultado?.puntaje : undefined;
  const jugado = Boolean(puntaje && puntaje[0] !== puntaje[1]);
  const ganaA = jugado && puntaje ? puntaje[0] > puntaje[1] : undefined;
  return {
    id,
    fase,
    titulo,
    grupo,
    a: { ...a, puntaje: puntaje?.[0], gano: ganaA },
    b: { ...b, puntaje: puntaje?.[1], gano: ganaA === undefined ? undefined : !ganaA },
    fecha: resultado?.fecha,
    jugado,
    mejorDe,
    ganador: ganaA === undefined ? undefined : ganaA ? a.jugador : b.jugador,
  };
}

function compararFilas(x: Fila, y: Fila): number {
  return (
    y.pts - x.pts ||
    y.dj - x.dj ||
    y.jf - x.jf ||
    x.participante.nombre.localeCompare(y.participante.nombre, "es")
  );
}

export function construirEstado(
  carga: Extract<Carga, { ok: true }>,
  ahora: Date,
): Estado {
  const { data } = carga;
  const { formato, torneo } = data;
  const porId = new Map(data.participantes.map((p) => [p.id, p]));

  const resultadosGrupo = new Map<string, (typeof data.resultadosGrupos)[number]>();
  for (const resultado of data.resultadosGrupos) {
    resultadosGrupo.set([resultado.a, resultado.b].sort().join("|"), resultado);
  }

  const grupos: GrupoEstado[] = data.grupos.map((grupo) => {
    const jugadores = grupo.participantes
      .map((id) => porId.get(id))
      .filter((p): p is Participante => Boolean(p));
    const partidos: Partido[] = [];
    for (let i = 0; i < jugadores.length; i++) {
      for (let j = i + 1; j < jugadores.length; j++) {
        const A = jugadores[i];
        const B = jugadores[j];
        const guardado = resultadosGrupo.get([A.id, B.id].sort().join("|"));
        const puntaje: [number, number] | undefined = guardado?.puntaje
          ? guardado.a === A.id
            ? guardado.puntaje
            : [guardado.puntaje[1], guardado.puntaje[0]]
          : undefined;
        partidos.push(
          armarPartido(
            `grupo-${grupo.nombre}-${A.id}-${B.id}`,
            "grupos",
            `Grupo ${grupo.nombre}`,
            { jugador: A },
            { jugador: B },
            { puntaje, fecha: guardado?.fecha },
            formato.mejorDeGrupos,
            grupo.nombre,
          ),
        );
      }
    }

    const filas: Fila[] = jugadores.map((participante) => ({
      participante,
      pos: 0,
      pj: 0,
      g: 0,
      p: 0,
      jf: 0,
      jc: 0,
      dj: 0,
      pts: 0,
    }));
    const filaDe = new Map(filas.map((fila) => [fila.participante.id, fila]));
    for (const partido of partidos) {
      if (!partido.jugado || !partido.a.jugador || !partido.b.jugador) continue;
      const fa = filaDe.get(partido.a.jugador.id);
      const fb = filaDe.get(partido.b.jugador.id);
      if (!fa || !fb) continue;
      const pa = partido.a.puntaje ?? 0;
      const pb = partido.b.puntaje ?? 0;
      fa.pj++;
      fb.pj++;
      fa.jf += pa;
      fa.jc += pb;
      fb.jf += pb;
      fb.jc += pa;
      if (pa > pb) {
        fa.g++;
        fa.pts += 3;
        fb.p++;
      } else {
        fb.g++;
        fb.pts += 3;
        fa.p++;
      }
    }
    for (const fila of filas) fila.dj = fila.jf - fila.jc;
    filas.sort(compararFilas);
    filas.forEach((fila, indice) => (fila.pos = indice + 1));

    return {
      nombre: grupo.nombre,
      filas,
      partidos,
      completo: partidos.length > 0 && partidos.every((p) => p.jugado),
    };
  });

  let semillas: Estado["semillas"];
  if (data.semillasManuales.length > 0) {
    semillas = {
      lista: Array.from({ length: 16 }, (_, i) => porId.get(data.semillasManuales[i] ?? "")),
      provisional: false,
      origen: "manual",
    };
  } else if (grupos.some((g) => g.partidos.some((p) => p.jugado))) {
    const orden: Participante[] = [];
    const maxPos = Math.max(...grupos.map((g) => g.filas.length));
    for (let pos = 0; pos < maxPos; pos++) {
      const nivel = grupos
        .map((g) => g.filas[pos])
        .filter((f): f is Fila => Boolean(f))
        .sort(compararFilas);
      orden.push(...nivel.map((f) => f.participante));
    }
    semillas = {
      lista: Array.from({ length: 16 }, (_, i) => orden[i]),
      provisional: !grupos.every((g) => g.completo),
      origen: "grupos",
    };
  } else {
    semillas = { lista: Array(16).fill(undefined), provisional: true, origen: "ninguna" };
  }

  const semillaDe = new Map<string, number>();
  semillas.lista.forEach((p, i) => p && semillaDe.set(p.id, i + 1));
  const conSemilla = (lado: Lado): Lado => ({
    ...lado,
    semilla: lado.jugador ? semillaDe.get(lado.jugador.id) : undefined,
  });
  const desde = (previo: Partido): Lado => ({
    jugador: previo.ganador,
    origen: `Ganador ${previo.titulo}`,
  });

  const octavos = PARES.map(([x, y], i) =>
    armarPartido(
      `octavos-${i + 1}`,
      "octavos",
      `Octavos ${i + 1}`,
      conSemilla({ jugador: semillas.lista[x - 1], origen: `Semilla ${x}` }),
      conSemilla({ jugador: semillas.lista[y - 1], origen: `Semilla ${y}` }),
      data.llaves[`octavos-${i + 1}`],
      formato.mejorDeLlaves,
    ),
  );
  const cuartos = [0, 1, 2, 3].map((i) =>
    armarPartido(
      `cuartos-${i + 1}`,
      "cuartos",
      `Cuartos ${i + 1}`,
      conSemilla(desde(octavos[2 * i])),
      conSemilla(desde(octavos[2 * i + 1])),
      data.llaves[`cuartos-${i + 1}`],
      formato.mejorDeLlaves,
    ),
  );
  const semifinales = [0, 1].map((i) =>
    armarPartido(
      `semifinal-${i + 1}`,
      "semifinal",
      `Semifinal ${i + 1}`,
      conSemilla(desde(cuartos[2 * i])),
      conSemilla(desde(cuartos[2 * i + 1])),
      data.llaves[`semifinal-${i + 1}`],
      formato.mejorDeLlaves,
    ),
  );
  const final = armarPartido(
    "final",
    "final",
    "Final",
    conSemilla(desde(semifinales[0])),
    conSemilla(desde(semifinales[1])),
    data.llaves.final,
    formato.mejorDeFinal,
  );

  const rondas: Ronda[] = [
    { id: "octavos", nombre: NOMBRE_RONDA.octavos, partidos: octavos },
    { id: "cuartos", nombre: NOMBRE_RONDA.cuartos, partidos: cuartos },
    { id: "semifinal", nombre: NOMBRE_RONDA.semifinal, partidos: semifinales },
    { id: "final", nombre: NOMBRE_RONDA.final, partidos: [final] },
  ];

  const campeon = final.ganador;
  const subcampeon = final.jugado
    ? final.a.gano
      ? final.b.jugador
      : final.a.jugador
    : undefined;

  const todos: Partido[] = [...grupos.flatMap((g) => g.partidos), ...rondas.flatMap((r) => r.partidos)];
  const jugados = todos.filter((p) => p.jugado).length;
  const totalPartidos = grupos.reduce((suma, g) => suma + g.partidos.length, 0) + 15;

  const inicio = Date.parse(torneo.fechaInicio);
  const gruposCompletos = grupos.length > 0 && grupos.every((g) => g.completo);
  let fase: FaseTorneo;
  if (torneo.estado) fase = torneo.estado;
  else if (campeon) fase = "finalizado";
  else if (ahora.getTime() < inicio) fase = "inscripciones";
  else if (gruposCompletos || semillas.origen === "manual") fase = "llaves";
  else fase = "grupos";

  const rondaActual = rondas.find((r) => r.partidos.some((p) => !p.jugado))?.nombre;
  const faseTexto =
    fase === "inscripciones"
      ? data.participantes.length >= torneo.cupos
        ? "Cupos completos"
        : "Inscripciones abiertas"
      : fase === "grupos"
        ? "Fase de grupos"
        : fase === "llaves"
          ? (rondaActual ?? "Llaves")
          : "Torneo finalizado";

  const listos = todos.filter((p) => !p.jugado && p.a.jugador && p.b.jugador);
  const futuros = listos
    .filter((p) => p.fecha && Date.parse(p.fecha) > ahora.getTime())
    .sort((x, y) => marca(x.fecha, Infinity) - marca(y.fecha, Infinity));
  const proximos = listos
    .filter((p) => p.fecha)
    .sort((x, y) => marca(x.fecha, Infinity) - marca(y.fecha, Infinity));
  const recientes = todos
    .filter((p) => p.jugado)
    .sort((x, y) => marca(y.fecha, -Infinity) - marca(x.fecha, -Infinity));

  let objetivo: Estado["objetivo"];
  if (fase === "inscripciones" || ahora.getTime() < inicio) {
    objetivo = { fecha: torneo.fechaInicio, texto: "El torneo comienza en" };
  } else if (fase !== "finalizado" && futuros[0]?.fecha) {
    const siguiente = futuros[0];
    objetivo = {
      fecha: siguiente.fecha as string,
      texto: `Próximo combate · ${siguiente.a.jugador?.nombre} vs ${siguiente.b.jugador?.nombre} en`,
    };
  }

  const fichas: Record<string, Ficha> = {};
  for (const participante of data.participantes) {
    const grupo = grupos.find((g) => g.filas.some((f) => f.participante.id === participante.id));
    const fila = grupo?.filas.find((f) => f.participante.id === participante.id);
    const suyos = todos
      .filter((p) => p.a.jugador?.id === participante.id || p.b.jugador?.id === participante.id)
      .sort((x, y) => marca(x.fecha, Infinity) - marca(y.fecha, Infinity));
    const jugadosSuyos = suyos.filter((p) => p.jugado);
    const derrotaEnLlaves = jugadosSuyos.find(
      (p) => p.fase !== "grupos" && p.ganador?.id !== participante.id,
    );

    let etapa: Etapa;
    let estado: string;
    if (campeon?.id === participante.id) {
      etapa = "campeon";
      estado = "Campeón";
    } else if (derrotaEnLlaves) {
      etapa = "eliminado";
      estado =
        derrotaEnLlaves.fase === "final"
          ? "Subcampeón"
          : `Eliminado · ${NOMBRE_RONDA[derrotaEnLlaves.fase as Exclude<FaseId, "grupos">]}`;
    } else if (semillaDe.has(participante.id) && !semillas.provisional) {
      etapa = "llaves";
      estado = "En llaves";
    } else if (grupo) {
      etapa = "grupos";
      estado = "Fase de grupos";
    } else {
      etapa = "inscrito";
      estado = "Inscrito";
    }

    fichas[participante.id] = {
      participante,
      grupo: grupo?.nombre,
      posGrupo: fila?.pos,
      semilla: semillaDe.get(participante.id),
      g: jugadosSuyos.filter((p) => p.ganador?.id === participante.id).length,
      p: jugadosSuyos.filter((p) => p.ganador && p.ganador.id !== participante.id).length,
      estado,
      etapa,
      partidos: suyos,
    };
  }

  return {
    data,
    zona: torneo.zonaHoraria,
    version: carga.version,
    actualizado: carga.actualizado,
    participantes: data.participantes,
    inscritos: data.participantes.length,
    cupos: torneo.cupos,
    grupos,
    semillas,
    rondas,
    campeon,
    subcampeon,
    fase,
    faseTexto,
    jugados,
    totalPartidos,
    proximos,
    recientes,
    objetivo,
    fichas,
  };
}
