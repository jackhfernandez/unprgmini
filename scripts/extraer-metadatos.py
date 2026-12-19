#!/usr/bin/env python3
"""Exporta metadatos de fotos de campo a CSV. Requiere Pillow."""

import argparse
import csv
import math
from datetime import datetime
from pathlib import Path

from PIL import ExifTags, Image


FIELDS = [
    "foto_id", "archivo", "fecha_captura_local", "ancho_px", "alto_px", "orientacion_exif",
    "longitud_camara", "latitud_camara", "altitud_camara_m", "fecha_hora_gps_utc",
    "metodo_gps", "estado_gps",
]


def coordinates(gps):
    try:
        values = []
        for tag, limit, positive, negative in (("GPSLongitude", 180, "E", "W"), ("GPSLatitude", 90, "N", "S")):
            degrees, minutes, seconds = map(float, gps[tag])
            ref = gps[f"{tag}Ref"]
            value = degrees + minutes / 60 + seconds / 3600
            if not (0 <= degrees <= limit and 0 <= minutes < 60 and 0 <= seconds < 60
                    and value <= limit and ref in (positive, negative)):
                return None
            values.append(-value if ref == negative else value)
        return tuple(values)
    except (KeyError, ValueError, TypeError, ZeroDivisionError):
        return None


def gps_time(gps):
    try:
        hours, minutes, seconds = (int(value) for value in gps["GPSTimeStamp"])
        day = datetime.strptime(gps["GPSDateStamp"], "%Y:%m:%d")
        return day.replace(hour=hours, minute=minutes, second=seconds).isoformat() + "Z"
    except (KeyError, ValueError, TypeError, ZeroDivisionError, OverflowError):
        return ""


def altitude(gps):
    try:
        value = float(gps["GPSAltitude"])
        if math.isfinite(value):
            return round(-value if gps.get("GPSAltitudeRef") in (1, b"\x01") else value, 1)
    except (KeyError, ValueError, TypeError, ZeroDivisionError):
        pass
    return ""


def gps_method(gps):
    raw = gps.get("GPSProcessingMethod")
    if isinstance(raw, bytes) and raw.startswith(b"ASCII\x00\x00\x00"):
        return raw[8:].decode("ascii", errors="replace").strip("\x00 ")
    return ""


def photo_row(path, bbox):
    with Image.open(path) as image:
        exif = image.getexif()
        details = exif.get_ifd(ExifTags.IFD.Exif)
        gps = {ExifTags.GPSTAGS.get(key, key): value for key, value in exif.get_ifd(ExifTags.IFD.GPSInfo).items()}
        timestamp = details.get(36867, exif.get(306, ""))
        try:
            timestamp = datetime.strptime(timestamp, "%Y:%m:%d %H:%M:%S").isoformat()
        except (ValueError, TypeError):
            timestamp = ""
        row = {
            "archivo": path.name, "fecha_captura_local": timestamp,
            "ancho_px": image.width, "alto_px": image.height, "orientacion_exif": exif.get(274, ""),
            "estado_gps": "sin_coordenadas",
        }
        point = coordinates(gps)
        if point is None:
            return row
        lon, lat = point
        if bbox and not (bbox[0] <= lon <= bbox[2] and bbox[1] <= lat <= bbox[3]):
            row["estado_gps"] = "fuera_del_recorte"
            return row
        return {
            **row, "longitud_camara": f"{lon:.7f}", "latitud_camara": f"{lat:.7f}",
            "altitud_camara_m": altitude(gps), "fecha_hora_gps_utc": gps_time(gps),
            "metodo_gps": gps_method(gps), "estado_gps": "coordenadas_exif",
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("carpeta", type=Path)
    parser.add_argument("salida", type=Path)
    parser.add_argument("--bbox", nargs=4, type=float, metavar=("OESTE", "SUR", "ESTE", "NORTE"))
    args = parser.parse_args()
    if not args.carpeta.is_dir():
        parser.error(f"No existe la carpeta: {args.carpeta}")
    if args.bbox and not (args.bbox[0] < args.bbox[2] and args.bbox[1] < args.bbox[3]):
        parser.error("El recorte debe ir de oeste a este y de sur a norte.")
    photos = sorted(path for path in args.carpeta.iterdir() if path.is_file() and path.suffix.lower() in (".jpg", ".jpeg"))
    if not photos:
        parser.error("La carpeta no contiene fotos JPG.")
    rows = [{"foto_id": f"F{index:03}", **photo_row(photo, args.bbox)} for index, photo in enumerate(photos, 1)]
    with args.salida.open("w", encoding="utf-8", newline="") as output:
        writer = csv.DictWriter(output, FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(f"{len(rows)} fotos → {args.salida}")


if __name__ == "__main__":
    main()
