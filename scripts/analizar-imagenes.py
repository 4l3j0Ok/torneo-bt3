#!/usr/bin/env python3
"""Compara metadatos y calidad real de imágenes.

Métricas:
- px / MB: resolución declarada y peso del archivo.
- bpp: bits por píxel del archivo. Una imagen 4K realmente detallada pesa mucho más que una escalada.
- res_efectiva: ancho nativo estimado. Se reduce la imagen y se vuelve a ampliar; el menor
  tamaño al que casi no se pierde información es su resolución real.
- nitidez: varianza del laplaciano (más alto = más detalle fino).
- bloques: artefactos de compresión en cuadrículas de 8 px (más alto = más compresión visible).
"""
import os
import sys

import numpy as np
from PIL import Image, ExifTags

Image.MAX_IMAGE_PIXELS = None


def gris(im, ancho=1600):
    g = im.convert("L")
    if g.width > ancho:
        g = g.resize((ancho, round(g.height * ancho / g.width)), Image.LANCZOS)
    return np.asarray(g, dtype=np.float32)


def res_efectiva(im):
    g = im.convert("L")
    if g.width > 2400:
        g = g.resize((2400, round(g.height * 2400 / g.width)), Image.LANCZOS)
    w, h = g.size
    base = np.asarray(g, dtype=np.float32)
    for frac in (0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.9, 1.0):
        if frac >= 1.0:
            return 1.0
        pequeno = g.resize((max(8, round(w * frac)), max(8, round(h * frac))), Image.LANCZOS)
        vuelta = np.asarray(pequeno.resize((w, h), Image.BICUBIC), dtype=np.float32)
        if float(np.mean(np.abs(base - vuelta))) < 1.6:
            return frac
    return 1.0


def nitidez(g):
    lap = (
        -4 * g[1:-1, 1:-1]
        + g[:-2, 1:-1]
        + g[2:, 1:-1]
        + g[1:-1, :-2]
        + g[1:-1, 2:]
    )
    return float(lap.var())


def bloques(g):
    h, w = g.shape
    g = g[: h - h % 8, : w - w % 8]
    dx = np.abs(np.diff(g, axis=1))
    en = dx[:, 7::8].mean()
    fuera = np.delete(dx, np.arange(7, dx.shape[1], 8), axis=1).mean()
    return float(en / (fuera + 1e-6))


def exif(im):
    try:
        datos = im.getexif()
        return {ExifTags.TAGS.get(k, k): str(v)[:40] for k, v in list(datos.items())[:4]}
    except Exception:
        return {}


def analizar(ruta):
    tam = os.path.getsize(ruta)
    im = Image.open(ruta)
    w, h = im.size
    g = gris(im)
    frac = res_efectiva(im)
    return {
        "archivo": os.path.basename(ruta),
        "formato": im.format,
        "px": f"{w}x{h}",
        "mpx": round(w * h / 1e6, 2),
        "kb": round(tam / 1024),
        "bpp": round(tam * 8 / (w * h), 3),
        "efectiva": round(w * frac),
        "frac": round(frac, 2),
        "nitidez": round(nitidez(g), 1),
        "bloques": round(bloques(g), 3),
        "icc": "icc" if im.info.get("icc_profile") else "-",
        "exif": exif(im),
    }


if __name__ == "__main__":
    filas = [analizar(r) for r in sys.argv[1:]]
    filas.sort(key=lambda f: -f["efectiva"])
    print(f"{'archivo':44} {'fmt':5} {'px':10} {'KB':>6} {'bpp':>6} {'efectiva':>8} {'nitidez':>8} {'bloques':>8}")
    for f in filas:
        print(f"{f['archivo'][:44]:44} {str(f['formato']):5} {f['px']:10} {f['kb']:>6} {f['bpp']:>6} {f['efectiva']:>8} {f['nitidez']:>8} {f['bloques']:>8}")
