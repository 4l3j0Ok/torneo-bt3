# Torneo Budokai Tenkaichi 3

Página del torneo hecha con Astro (renderizado en servidor). Muestra la cuenta regresiva, los inscritos, la fase de grupos, las llaves (octavos, cuartos, semifinales y final), los próximos combates y los resultados.

**Todo el contenido sale de un archivo YAML** (`data/torneo.yaml`). Se lee en cada petición: editas el archivo, recargas la página y listo. No hace falta compilar ni desplegar de nuevo. Quien tenga la página abierta ve un aviso de «Hay novedades» en menos de 30 segundos.

## Comandos

```bash
pnpm install
pnpm dev        # desarrollo en http://localhost:4321 (escucha en 0.0.0.0)
pnpm build      # valida tipos y compila a dist/
node dist/server/entry.mjs   # producción (HOST y PORT por variables de entorno)
```

Variable opcional: `TORNEO_DATA` con la ruta al YAML (por defecto `data/torneo.yaml`). En producción, monta ese archivo como volumen para editarlo sin tocar la imagen.

Si el YAML tiene un error, la página muestra qué falla (con línea y columna) y responde con un 500 hasta que se arregle.

## Estructura del YAML

El archivo `data/torneo.yaml` trae comentarios que explican cada bloque. Resumen:

| Campo | Qué hace |
| --- | --- |
| `torneo.titulo`, `kicker`, `subtitulo` | Textos de la portada |
| `torneo.fechaInicio` | Fecha y hora de inicio, con zona (`2027-01-16T20:00:00-03:00`). Antes de esa fecha la cuenta regresiva apunta al inicio; después, al próximo combate programado |
| `torneo.zonaHoraria` | Zona para mostrar horarios (`America/Argentina/Buenos_Aires` por defecto) |
| `torneo.cupos` | Cupos totales (por defecto 16). Los libres se muestran como «Cupo libre» |
| `torneo.inscripcionUrl` | Si existe, aparece el botón «Inscribirme» mientras haya cupos |
| `torneo.imagenHero` | URL de una imagen de portada (reemplaza la del juego) |
| `torneo.estado` | Fuerza la fase: `inscripciones`, `grupos`, `llaves` o `finalizado`. Si lo omites, se calcula sola |
| `formato.mejorDeGrupos`, `mejorDeLlaves`, `mejorDeFinal` | Al mejor de N en cada etapa (solo informativo) |
| `participantes[]` | `id` (único), `nombre`, `personaje`, `bio`, `imagen`, `imagenPersonaje` |
| `grupos[]` | `nombre` y la lista de `participantes` (ids). Los combates de cada grupo se generan solos |
| `resultadosGrupos[]` | `a`, `b` (ids), `puntaje: [juegosDeA, juegosDeB]` y `fecha`. Sin `puntaje` queda como programado |
| `semillasManuales[]` | Lista de ids ordenada por semilla. Si la completas, reemplaza el cálculo automático |
| `llaves` | Resultados por id: `octavos-1` a `octavos-8`, `cuartos-1` a `cuartos-4`, `semifinal-1`, `semifinal-2`, `final`. Cada uno con `puntaje` y `fecha` |
| `reglas[]` | Lista de reglas que se muestra en Formato |

### Imágenes

- **Personajes:** la imagen sale sola a partir del campo `personaje`. El catálogo incluye Goku, Vegeta, Gohan, Piccolo, Trunks, Freezer, Cell, Majin Buu, Krilin, Gotenks, Broly, Bardock, Androide 18, Ten Shin Han, Yamcha y Nappa. Son renders con fondo transparente de 900×1350 px, en `src/assets/personajes/` (nombre en minúsculas y guiones, por ejemplo `majin-buu.webp`). Detrás se dibuja un fondo de energía con un color distinto por jugador. Para otro personaje, agrega su imagen ahí (WebP, PNG o JPG, con fondo transparente y proporción 2:3; requiere compilar) o usa `imagenPersonaje` con una URL (no requiere compilar).
- **Jugadores:** `imagen` es la foto o avatar del jugador (`https://...` o una ruta como `/jugadores/zenkai.jpg` si el archivo está en `public/`). Se muestra como una burbuja sobre el personaje. Si la URL falla, no se muestra.
- **Portada y fondo de llaves:** `src/assets/img/hero.jpg` (3840×2160, arte principal oficial de Sparking! Zero, de la web de Bandai Namco, original de 5760×3240) y `energia.jpg` (2400×1350, tramo de la nebulosa de ese mismo arte, a resolución nativa). Se pueden reemplazar con otros archivos con el mismo nombre. También puedes usar `torneo.imagenHero` en el YAML con una URL.

### Cómo elegir imágenes (comparar metadatos antes de usarlas)

Ni la resolución declarada ni el peso del archivo bastan: un fotograma de vídeo de 720p reescalado a 4K pesa 6 MB y mide 3840×2160, pero solo tiene unos 600 px de detalle real. Antes de usar una imagen, pásala por el analizador:

```bash
pip install pillow numpy
python scripts/analizar-imagenes.py ruta/a/imagen1.png ruta/a/imagen2.jpg
```

Muestra formato, píxeles, peso, bits por píxel, **resolución efectiva** (ancho nativo real), nitidez y artefactos de compresión. Criterios que usé:

- Que la resolución efectiva sea al menos igual al ancho al que se va a mostrar. Para portada, 2300 px o más.
- Descartar los fotogramas de tráiler y vídeo: su resolución efectiva ronda los 400–900 px aunque midan 4K y pesen 6 MB (incluso los de 1080p con 18 bits por píxel: es ruido de vídeo, no detalle).
- Las mejores fuentes son los archivos de diseño de las webs oficiales (por ejemplo, el CMS de bandainamcoent.com, que sirve imágenes de hasta 5760×3240) y los banners de Steam (`library_hero_2x.jpg`), no las capturas de la wiki.
- Budokai Tenkaichi 3 es un juego de PS2/Wii (480p): no existe una versión HD real de sus imágenes, solo ampliaciones.
- En la Dragon Ball Wiki, añadir `&format=original` a la URL del archivo. Sin eso, la CDN entrega un WebP con pérdida (10 veces más liviano) aunque el archivo se llame `.png`.
- El analizador mide detalle, así que un fondo suave, como un campo de estrellas, sale con resolución efectiva baja sin que sea de mala calidad. Úsalo para comparar imágenes de contenido parecido.
- **Caché en desarrollo:** el servidor de desarrollo entrega las imágenes con caché de un año. Si cambias un archivo de `src/assets/` y sigues viendo el anterior, haz una recarga forzada (Ctrl+Shift+R). En producción los archivos llevan un hash en el nombre y esto no ocurre.

### Cómo se arman las llaves

- Los 16 jugadores pasan a octavos. La semilla sale de la posición en el grupo: los primeros de cada grupo reciben las semillas 1 a 4, los segundos 5 a 8, y así.
- Dentro de cada nivel se ordena por puntos (victoria = 3), diferencia de juegos y juegos a favor.
- Mientras la fase de grupos no termine, el cuadro se muestra como **provisional**.
- Cada ganador avanza solo a la ronda siguiente. Los cruces son 1-16, 8-9, 5-12, 4-13, 3-14, 6-11, 7-10 y 2-15.

Los datos de `data/torneo.yaml` son de ejemplo. Reemplázalos con los participantes reales.

## Créditos de las imágenes

Los renders de personajes son de *Dragon Ball: Sparking! Zero* (el sucesor de Budokai Tenkaichi), descargados de [Dragon Ball Wiki](https://dragonball.fandom.com) en su versión original sin pérdida. La portada y el fondo de las llaves son arte oficial de *Sparking! Zero* tomado de la web de Bandai Namco (bandainamcoent.com). Dragon Ball pertenece a Bird Studio, Shueisha y Toei Animation; el juego, a Bandai Namco. El sitio es de fans, sin fines de lucro, para un torneo entre amigos. Si lo publicas abiertamente en internet, conviene tenerlo en cuenta.
