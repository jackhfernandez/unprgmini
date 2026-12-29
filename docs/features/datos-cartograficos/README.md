---
title: Datos cartográficos — componentes
owner: jackhfernandez
sources:
  - scripts/import-osm.mjs
  - scripts/import-entorno-osm.mjs
  - scripts/plano-huellas.mjs
  - scripts/extraer-metadatos.py
  - src/domain/campus.ts
  - src/data/campus.ts
  - src/data/levantamiento.ts
  - src/data/huellas-identificadas.ts
verified: 5257a78
status: current
---

# Datos cartográficos

Pipeline de importación desde OpenStreetMap y de incorporación del levantamiento de campo. Mantiene separadas la instantánea OSM (`campus.geojson`, `lambayeque.geojson`), la geometría y el arte de campo (`levantamiento.ts`, `landmarks.ts`), el directorio manual (`places.json`) y los CSV documentales de `docs/levantamientos/`. Los scripts OSM dependen del estado vivo de OSM: dos ejecuciones en fechas distintas no son reproducibles byte a byte. Los datos OSM se publican bajo ODbL 1.0. El EXIF de una foto ubica la cámara, no el edificio.

## Componentes

```mermaid
flowchart TB
    subgraph fuentes["Fuentes"]
        osm["API OSM 0.6"]
        fotos["Fotos de campo con EXIF"]
        aportes["Aportes del colaborador"]
    end
    subgraph scripts["Scripts de desarrollo"]
        imp["import-osm.mjs"]
        entorno["import-entorno-osm.mjs"]
        plano["plano-huellas.mjs"]
        meta["extraer-metadatos.py"]
    end
    subgraph datos["Datos del repositorio"]
        campusGeo["src/data/campus.geojson"]
        urbanGeo["src/data/lambayeque.geojson"]
        campo["src/data/levantamiento.ts"]
        csv["docs/levantamientos/ CSV y SVG"]
        manual["places.json, landmarks.ts y huellas-identificadas.ts"]
    end
    subgraph visor["Visor"]
        datosCampus["src/data/campus.ts"]
        dominio["src/domain/campus.ts"]
    end
    osm --> imp --> campusGeo
    campusGeo --> entorno --> urbanGeo
    campusGeo --> plano
    campusGeo --> datosCampus
    urbanGeo --> datosCampus
    manual --> plano
    campo --> plano
    manual --> datosCampus
    fotos --> meta --> csv
    aportes --> csv
    plano --> csv
    datosCampus --> dominio
```

| Componente | Responsabilidad | Código |
| --- | --- | --- |
| `import-osm.mjs` | Descarga el recorte del campus, normaliza perímetro, puerta, huellas, áreas y vías; escribe `campus.geojson` con IDs `osm-*` | `scripts/import-osm.mjs:insideCampus`, `scripts/import-osm.mjs:lineFor` |
| `import-entorno-osm.mjs` | Descarga el recorte urbano, arma dos relaciones OSM, la iglesia y vías no presentes en `campus.geojson`; escribe `lambayeque.geojson` | `scripts/import-entorno-osm.mjs:add` |
| `plano-huellas.mjs` | Regenera `numeracion-huellas.csv` y `plano-huellas-numeradas.svg` reutilizando los códigos H previos | `scripts/plano-huellas.mjs` |
| `extraer-metadatos.py` | Exporta EXIF de una carpeta de fotos a CSV, con recorte opcional | `scripts/extraer-metadatos.py:photo_row`, `scripts/extraer-metadatos.py:coordinates` |
| `src/domain/campus.ts` | Tipos `CampusFeature`, `Place`, `LonLat`; búsqueda normalizada y URL de lugar | `src/domain/campus.ts:CampusFeature`, `src/domain/campus.ts:searchPlaces` |
| `src/data/levantamiento.ts` | Huellas, céspedes, senderos, árboles y accesos de campo aproximados, fuera de OSM | `src/data/levantamiento.ts:fieldBuildings`, `src/data/levantamiento.ts:fieldGroves` |
| `src/data/huellas-identificadas.ts` | Cruce de códigos H con huellas OSM y ampliación determinista del directorio | `src/data/huellas-identificadas.ts:identifiedFootprints`, `src/data/huellas-identificadas.ts:extendDirectory` |
| `src/data/campus.ts` | Carga las instantáneas y el catálogo en el build; define la cobertura editorial | `src/data/campus.ts:campus`, `src/data/campus.ts:urbanFeatures` |

## Ejecución

| Comando | Escribe | Notas |
| --- | --- | --- |
| `npm run data:osm` | `src/data/campus.geojson` | Definido en `package.json`; ejecuta `node scripts/import-osm.mjs` |
| `node scripts/import-entorno-osm.mjs` | `src/data/lambayeque.geojson` | Requiere `src/data/campus.geojson` para excluir IDs duplicados |
| `node scripts/plano-huellas.mjs` | `docs/levantamientos/numeracion-huellas.csv`, `docs/levantamientos/plano-huellas-numeradas.svg` | Conserva los códigos H del registro previo |
| `python3 scripts/extraer-metadatos.py <carpeta> <salida> [--bbox O S E N]` | CSV de metadatos | Requiere Pillow; se ejecuta solo en el equipo de desarrollo |

`campus.geojson` y `lambayeque.geojson` no se editan a mano. Reimportar necesita red solo en desarrollo; el navegador recibe los archivos ya incluidos en el build. El detalle de comandos y fallos está en [Flujos](flows.md).

## Depende de / lo usa

- **Depende de:** API pública de OpenStreetMap (`api.openstreetmap.org/api/0.6/map.json`), Node ≥24 (`package.json:engines`), Pillow para el script Python; `places.json`, `landmarks.ts` (`splitBuildings`, `removedBuildings`), `levantamiento.ts` (`fieldBuildings`, `fieldGroves`) y `huellas-identificadas.ts`.
- **Lo usan:** `src/data/campus.ts` carga instantáneas, directorio y `fieldUrban`; `src/App.tsx` arma `createScene([...campus, ...fieldBuildings, ...fieldGroves], coverage, urbanFeatures)`; `scripts/plano-huellas.mjs` importa `landmarks.ts`, `levantamiento.ts` y `huellas-identificadas.ts`. La cobertura y las fuentes están descritas en [Datos del campus](../../datos.md) y [Arquitectura](../../arquitectura.md).

## Hallazgos

- **Scripts sin pruebas:** `tests/*.test.ts` y `e2e/visor.spec.ts` no importan ni ejecutan `scripts/import-osm.mjs`, `scripts/import-entorno-osm.mjs`, `scripts/plano-huellas.mjs` ni `scripts/extraer-metadatos.py`; una búsqueda de `scripts`, `import-osm`, `plano-huellas` y `extraer` en `tests/` y `e2e/` no tiene coincidencias. Los scripts OSM tampoco reintentan: solo usan `AbortSignal.timeout(30_000)`.

## Preguntas abiertas

- Licencia y crédito de las fotos que lleguen a publicarse: `TBD (responsable: jackhfernandez)`.
- Periodicidad o criterio para regenerar las instantáneas OSM y el plano de huellas: `TBD (responsable: jackhfernandez)`.

## Ver también

[Datos](data.md) · [Flujos](flows.md) · [Datos del campus](../../datos.md) · [Arquitectura](../../arquitectura.md) · [C4 contexto](../../architecture/c4-context.md) · [ADR 0003](../../adr/0003-datos-de-campo-separados-de-osm.md) · [Directorio](../directorio/README.md) · [Recorridos](../recorridos/README.md) · [Glosario](../../glossary.md) · [Inicio](../../README.md)
