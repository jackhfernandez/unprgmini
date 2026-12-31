---
title: Directorio — modelo de datos
owner: jackhfernandez
sources:
  - src/domain/campus.ts
  - src/data/places.json
  - src/data/huellas-identificadas.ts
  - src/data/campus.ts
  - src/data/landmarks.ts
verified: 5b9a755
status: current
---

# Modelo de datos

El directorio combina fichas manuales (`places.json`), un catálogo constante de huellas identificadas por código H y la partición de dibujo de dos huellas OSM. `src/domain/campus.ts:Place`, `src/data/huellas-identificadas.ts:identifiedFootprints`, `src/data/landmarks.ts:splitBuildings`.

```mermaid
erDiagram
    CampusFeature ||--o{ Place : respalda
    identifiedFootprints }o--|| CampusFeature : vincula
    identifiedFootprints ||--o| Place : genera
    CampusFeature ||--o| splitBuildings : divide

    Place {
        string id PK "slug único"
        string name "nombre visible"
        string category "enum de seis valores"
        string aliases "lista de alias"
        string position "opcional longitud latitud"
        string featureId FK "opcional"
        boolean outsideCampus "opcional true"
        string description "texto de la ficha"
        string accessibility "opcional observación"
        string code "opcional código H"
        object near "opcional name y meters"
        string members "opcional IDs de edificios"
        object source "label y url opcional"
    }
    CampusFeature {
        string id PK "osm-way osm-node campo"
        string type "Feature"
        string kind "campus building green court road path gate"
        string geometry "Polygon LineString o Point"
        number height "opcional en metros"
        number levels "opcional en pisos"
        string highway "opcional en vías"
        boolean bicycle "opcional"
        boolean oneWayForBicycles "opcional"
    }
    identifiedFootprints {
        string code PK "H001 a H082"
        number osm "número de way OSM"
        string name "nombre del lugar"
        string category "categoría de Place"
    }
    splitBuildings {
        string featureId PK "osm-way partido"
        string parts "dos anillos LonLat"
    }
```

## Diccionario de datos

| Campo | Tipo | Significado | Valores válidos | Unidades / precisión | Escribe |
|---|---|---|---|---|---|
| `Place.id` | string | Identificador estable compartido en `?lugar=` | minúsculas, dígitos y guiones | — | `src/data/places.json` a mano o `edificio-hNNN` en `extendDirectory` |
| `Place.name` | string | Nombre visible de la ficha | no vacío | — | `places.json` o `extendDirectory` |
| `Place.category` | enum | Categoría de la ficha | `Entrada`, `Facultad`, `Académico`, `Administración`, `Servicio`, `Espacio común` | — | `places.json` o huella identificada |
| `Place.aliases` | string[] | Términos de búsqueda y códigos H | — | — | `places.json`; `extendDirectory` agrega código, sufijos `A`/`B` cuando hay `splitBuildings` y, en las generadas, las palabras de `everydayNames` |
| `Place.position` | `[number, number]` | Pin de la ficha | WGS84 `[longitud, latitud]`; si hay `featureId` debe caer en la geometría | grados decimales | `places.json` o `interiorPoint` al generar |
| `Place.featureId` | string | Huella, nodo o contorno de campo asociado | ID existente en la geometría; ausente si no hay `position` | — | `places.json` o `extendDirectory` |
| `Place.outsideCampus` | `true` opcional | Marca lugares públicos fuera del perímetro y suprime recorridos | `true` o ausente; en polígonos debe corresponder a estar fuera del perímetro | — | `places.json` |
| `Place.description` | string | Texto de la ficha | — | — | `places.json` o descripción por código H en `extendDirectory` |
| `Place.accessibility` | string opcional | Lo observado en un acceso puntual, no un recorrido completo | — | — | `places.json`; `extendDirectory` la agrega a H012, H013, H008 y H069 |
| `Place.code` | string opcional | Código permanente de la huella | `H001`–`H082` | — | `extendDirectory` |
| `Place.near` | `{ name, meters }` opcional | Referencia conocida más cercana al pin | una ficha de `references` | metros en línea recta, redondeados a 10 | `groupBuildings` |
| `Place.members` | string[] opcional | Edificios que reúne la ficha | IDs con `position` | — | `groupBuildings` |
| `Place.source.label` | string | Procedencia mostrada en la ficha | no vacío | — | `places.json` o `extendDirectory` |
| `Place.source.url` | string opcional | Enlace externo de referencia | URL | — | `places.json` o way de OSM en fichas generadas |
| `CampusFeature.id` | string | ID de la geometría | `osm-way-*`, `osm-node-*`, `osm-relation-*`, `campo-*` | — | importador OSM o `levantamiento.ts` / `landmarks.ts` |
| `CampusFeature.properties` | object | Tipo, altura, niveles o atributos de vía | `kind`, `height`, `levels`, `name`, `highway`, `bicycle`, `oneWayForBicycles` | metros y pisos orientativos | GeoJSON OSM o datos de campo |
| `CampusFeature.geometry` | objeto GeoJSON | Polígono, línea o punto en WGS84 | `Polygon`, `LineString`, `Point` | grados decimales | GeoJSON OSM o datos de campo |
| `identifiedFootprints.code` | string | Código H permanente del plano | `H001`–`H082` con ausencias del CSV | — | `src/data/huellas-identificadas.ts` a mano |
| `identifiedFootprints.osm` | number | Way OSM que corresponde al código | entero positivo | — | `src/data/huellas-identificadas.ts` a mano |
| `identifiedFootprints.name` | string | Nombre de la ficha generada | — | — | `src/data/huellas-identificadas.ts` a mano |
| `identifiedFootprints.category` | enum | Categoría de la ficha generada | mismas seis categorías de `Place` | — | `src/data/huellas-identificadas.ts` a mano |
| `splitBuildings.featureId` | string | Huella OSM que se dibuja en dos partes | `osm-way-708346935`, `osm-way-708346936` | — | `src/data/landmarks.ts` a mano |
| `splitBuildings.parts` | `[LonLat[]]` | Dos anillos que sustituyen el dibujo de la huella | dos polígonos cerrados | grados decimales | `src/data/landmarks.ts` a mano |

## Reglas de construcción y validación

- `extendDirectory` solo procesa filas H cuya `osm-way-<osm>` exista como `Polygon` con `kind = building`; si ya hay una ficha manual con ese `featureId`, no crea otra y solo le agrega alias. `src/data/huellas-identificadas.ts:extendDirectory`.
- La posición generada usa `interiorPoint` sobre la primera parte de `splitBuildings` o sobre el anillo completo; barre latitudes intermedias y elige el punto medio del tramo interior más ancho. `src/data/huellas-identificadas.ts:interiorPoint`.
- `groupBuildings` reúne los edificios que comparten nombre según la lista `groups`. Si la facultad ya tiene ficha manual (`agronomia`, `faceac`, `fachse`), esa ficha recibe `members`; si no, se crea una sin `position`. Reunir los edificios no resuelve cuál lleva el letrero: eso sigue pendiente en la ficha manual. `src/data/huellas-identificadas.ts:groupBuildings`.
- `tests/campus.test.ts` verifica IDs únicos y con formato, coherencia de `featureId` con la geometría, ausencia de `position` cuando falta `featureId`, pertenencia al perímetro para `outsideCampus` y correspondencia de los códigos H con `docs/levantamientos/numeracion-huellas.csv`.
- La prueba del directorio excluye H035, H075, H081, H083 y H084 del cruce con el CSV respondido; esos códigos no forman parte de `identifiedFootprints`. `tests/campus.test.ts`.
- Los lugares sin pin no tienen `featureId`; el quiosco conserva `quiosco-electronica` sin huella y usa los polígonos de `walkwayKioskPolygons`. `src/data/places.json`, `src/map/MapSurface.tsx:finishPointer`.
- Un alias duplicado de H050 se genera al combinarse `places.json` con `extendDirectory`; ver [Hallazgos](README.md#hallazgos). `src/data/places.json`, `src/data/huellas-identificadas.ts:extendDirectory`.

## Preguntas abiertas

- ¿Debe rechazarse o deduplicarse un código H repetido en alias durante la construcción? `TBD (responsable: jackhfernandez)`

## Ver también

[Componentes](README.md) · [Flujos](flows.md) · [Datos del campus](../../datos.md) · [Arquitectura](../../arquitectura.md) · [Glosario](../../glossary.md) · [Mapa de documentación](../../README.md) · [Contexto C4](../../architecture/c4-context.md) · ADR [0003](../../adr/0003-datos-de-campo-separados-de-osm.md)
