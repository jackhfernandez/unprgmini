---
title: 0003 — Datos de campo separados de OSM
owner: jackhfernandez
sources:
  - scripts/import-osm.mjs
  - scripts/import-entorno-osm.mjs
  - src/data/campus.ts
verified: 5257a78
status: current
---

# 0003. Datos de campo separados de OSM

- **Estado:** aceptada
- **Fecha:** 2026-12-19
- **Registro:** reconstruida el 26 de diciembre de 2026 a partir del código y la documentación existente
- **Afecta a:** [datos cartográficos](../features/datos-cartograficos/README.md) y [directorio](../features/directorio/README.md)

## Contexto

La geometría abierta de OpenStreetMap tiene licencia ODbL y se puede volver a importar. El levantamiento propio aporta contornos aproximados, fachadas y nombres con otra procedencia y precisión ([datos](../datos.md)).

## Decisión

Los archivos `campus.geojson` y `lambayeque.geojson` son instantáneas de OSM y no se editan a mano. Los contornos de campo van en `src/data/levantamiento.ts`, el arte y las alturas de dibujo en `src/data/landmarks.ts`, y las fichas en `src/data/places.json`. Se combinan al cargar la aplicación.

La fecha corresponde al commit que creó `levantamiento.ts` (`6d78a35`).

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Corregir los GeoJSON importados a mano | La siguiente importación reemplaza el archivo y borraría los cambios; además mezclaría procedencias |

## Consecuencias

- **A favor:** se puede reimportar sin perder el trabajo de campo, y cada dato conserva su fuente.
- **En contra:** los archivos propios apuntan a IDs de OSM. Si un objeto desaparece o cambia de ID, hay que revisar esas referencias.
- **Seguimiento:** `tests/campus.test.ts` comprueba la relación entre fichas y geometría.
