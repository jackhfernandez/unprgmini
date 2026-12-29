---
title: Datos cartográficos — modelo de datos
owner: jackhfernandez
sources:
  - src/domain/campus.ts
  - src/data/levantamiento.ts
  - src/data/huellas-identificadas.ts
  - scripts/import-osm.mjs
  - scripts/import-entorno-osm.mjs
  - scripts/plano-huellas.mjs
  - scripts/extraer-metadatos.py
  - docs/levantamientos/2026-12-17-fotos.csv
  - docs/levantamientos/2026-12-17-observaciones.csv
  - docs/levantamientos/2026-12-19-metadatos.csv
  - docs/levantamientos/2026-12-19-observaciones.csv
  - docs/levantamientos/Codigos_y_Nombres_Huellas_UNPRG_llenado.csv
  - docs/levantamientos/numeracion-huellas.csv
verified: 5257a78
status: current
---

# Modelo de datos cartográficos

Todas las coordenadas geográficas se guardan como `LonLat = [longitud, latitud]` en WGS84 (`src/domain/campus.ts:LonLat`). `campus.geojson` y `lambayeque.geojson` son `FeatureCollection` de `CampusFeature`; `levantamiento.ts` usa el mismo tipo pero vive separado de OSM y no forma parte del grafo de rutas.

```mermaid
erDiagram
    CAMPUS_FEATURE {
        string id PK
        string kind
        string geometryType
        number height
        number levels
        string name
        string highway
        boolean bicycle
        boolean oneWayForBicycles
    }
    PLACE {
        string id PK
        string name
        string category
        string aliases
        string featureId FK
        string sourceLabel
    }
    IDENTIFIED_FOOTPRINT {
        string code PK
        number osmWay
        string name
        string category
    }
    NUMERACION_HUELLA {
        string numero PK
        string huella_id FK
        string estado
        string nombre
        number partes
    }
    CODIGO_NOMBRE {
        string codigo PK
        string nombre
    }
    METADATO_19 {
        string foto_id PK
        string archivo
        string metodo_gps
        string estado_gps
        number longitud_camara
        number latitud_camara
    }
    OBSERVACION_19 {
        string id PK
        string tema
        string lugar_id
        string huella_id
        string fotos
        string referencia_17_diciembre
    }
    FOTO_17 {
        string archivo PK
        string categoria
        string observaciones
    }
    OBSERVACION_17 {
        string id PK
        string lugar_id
        string huella_osm
        string estado_huella
    }
    CAMPUS_FEATURE ||--o{ NUMERACION_HUELLA : "huella_id"
    NUMERACION_HUELLA ||--o| CODIGO_NOMBRE : "codigo"
    CAMPUS_FEATURE ||--o| PLACE : "featureId"
    CAMPUS_FEATURE ||--o{ IDENTIFIED_FOOTPRINT : "osm-way"
    IDENTIFIED_FOOTPRINT }o--o{ PLACE : "alias o ficha"
    PLACE ||--o{ OBSERVACION_17 : "lugar_id"
    CAMPUS_FEATURE ||--o{ OBSERVACION_17 : "huella_osm"
    FOTO_17 }o--o{ OBSERVACION_17 : "observaciones"
    METADATO_19 }o--o{ OBSERVACION_19 : "fotos"
    CAMPUS_FEATURE ||--o{ OBSERVACION_19 : "huella_id"
    OBSERVACION_17 ||--o{ OBSERVACION_19 : "referencia_17_diciembre"
    OBSERVACION_19 }o--o| PLACE : "lugar_id"
```

## Diccionario de datos

| Entidad.campo | Tipo | Significado | Valores válidos | Unidades / precisión | Escrito por |
| --- | --- | --- | --- | --- | --- |
| `CampusFeature.id` | string | Identificador estable | `osm-<type>-<id>` o `campo-*` | — | `import-osm.mjs`, `import-entorno-osm.mjs`, `levantamiento.ts` a mano |
| `CampusFeature.properties.kind` | enum | Tipo de elemento | `campus`, `building`, `green`, `court`, `road`, `path`, `gate` | — | `import-osm.mjs`, `import-entorno-osm.mjs`, `levantamiento.ts` |
| `CampusFeature.geometry` | GeoJSON | `Polygon` para `campus`, `building`, `green`, `court`; `LineString` para `road`, `path`; `Point` para `gate` | anillos cerrados | WGS84, `[longitud, latitud]` | Mismos scripts y archivo |
| `properties.height` | number opcional | Altura de la etiqueta OSM `height`, quita el sufijo ` m` | > 0 | metros | `import-osm.mjs` |
| `properties.levels` | number opcional | Pisos de `building:levels` | > 0 | pisos | `import-osm.mjs` |
| `properties.name` | string opcional | Nombre de la vía OSM | — | — | `import-osm.mjs`, `import-entorno-osm.mjs` |
| `properties.highway` | string | Etiqueta vial OSM; se omiten `proposed`, `construction` y `area=yes` | p. ej. `footway`, `residential` | — | `import-osm.mjs`, `import-entorno-osm.mjs` |
| `properties.bicycle` | boolean opcional | La vía permite bicicleta | `true` | — | `import-osm.mjs` |
| `properties.oneWayForBicycles` | boolean opcional | Sentido único para bicicleta | `true` | — | `import-osm.mjs` |
| `Place.*` | objeto | Ficha del directorio: `id`, `name`, `category`, `aliases`, `position`, `featureId`, `outsideCampus`, `description`, `accessibility`, `source` | categorías de `src/domain/campus.ts:Place` | `position` en `LonLat` | `src/data/places.json` a mano; `extendDirectory` agrega `edificio-hNNN` |
| `IDENTIFIED_FOOTPRINT` | tupla | `[code, osm, name, category]` que enlaza un código H con una huella `osm-way-<osm>` y crea o amplía la ficha | códigos `H001`…; huella debe ser `Polygon` `building` | — | `src/data/huellas-identificadas.ts` a mano |
| `levantamiento.ts` | varias constantes | `fieldBuildings`, `fieldUrban`, `fieldGroves`, `groveClearings`, `fieldSurfaces`, `fieldWalkways`, `agronomyTrees`, `ficsaTrees`, `fieldAccesses`, `waterTower` | `building`/`green`/`court` o `LonLat`; `rampa`/`rebaje` | metros para radios y alturas de dibujo | Edición manual, separada de OSM |
| `lambayeque.geojson` | GeoJSON | Relaciones 1337429 y 1338542 como `green`, iglesia 91235681 como `building` y vías del recorte urbano como `road`/`path`; omite IDs ya presentes en `campus.geojson` | sin `bicycle` ni `oneWayForBicycles` | WGS84 | `import-entorno-osm.mjs` |
| `FOTO_17.archivo` | string | Nombre exacto del original local | `*.jpg` | — | Levantamiento manual |
| `FOTO_17.observaciones` | string | IDs de observación separados por `\|` | IDs de `2026-12-17-observaciones.csv` | — | Levantamiento manual |
| `OBSERVACION_17.*` | CSV | `id`, `lugar_id`, `tema`, `huella_osm`, `huella_candidata`, `estado_huella`, `niveles_visibles`, `altura_dibujo_m`, `colores`, `diseno_y_referencia`, `evidencia_previa` | `estado_huella`: `coincide`, `pendiente`, `sin_huella`, `fuera_del_campus`; vacío = sin dato | `altura_dibujo_m` en metros de maqueta | Levantamiento manual |
| `METADATO_19.*` | CSV | `foto_id` (`F###`), `archivo`, `fecha_captura_local`, `ancho_px`, `alto_px`, `orientacion_exif`, `longitud_camara`, `latitud_camara`, `altitud_camara_m`, `fecha_hora_gps_utc`, `metodo_gps`, `estado_gps` | `metodo_gps`: `CELLID`, `GPS`, `FUSED`; `estado_gps`: `coordenadas_exif`, `sin_coordenadas`, `fuera_del_recorte`; `foto_id` asigna `F001`… por orden de archivo | coordenadas a 7 decimales; altitud a 1 decimal, en metros | `scripts/extraer-metadatos.py:photo_row` |
| `OBSERVACION_19.*` | CSV | `id`, `tema`, `lugar_id`, `huella_id`, `estado`, `niveles_visibles`, `fachada`, `cubierta`, `acceso_observado`, `fotos`, `referencia_17_diciembre`, `nota` | `huella_id` es ID de `CampusFeature` o vacío; `fotos` separa `F###` por `\|`; `estado` texto libre (`ubicado`, `perfil_aproximado`, `huella_pendiente`, etc.); `referencia_17_diciembre` enlaza un `id` de 17 de diciembre | — | Levantamiento manual |
| `NUMERACION_HUELLA.*` | CSV | `numero` (`H###`), `huella_id`, `estado`, `nombre`, `partes` | `estado`: `identificada`, `pendiente de nombre`, `contorno aproximado`, `retirada` | — | `scripts/plano-huellas.mjs` |
| `CODIGO_NOMBRE.codigo` | string | Código H respondido por el colaborador | `H001`… | — | `Codigos_y_Nombres_Huellas_UNPRG_llenado.csv` a mano |

## Enlaces entre archivos

- **17 de diciembre:** `2026-12-17-fotos.csv:observaciones` separa IDs con `|` que apuntan a `2026-12-17-observaciones.csv:id`; en observaciones, `lugar_id` apunta a `places.json` y `huella_osm` a un ID de `campus.geojson` o `lambayeque.geojson`. Los IDs enlazan con el objeto fotografiado, no con la cámara.
- **19 de diciembre:** `2026-12-19-observaciones.csv:fotos` separa `foto_id` con `|` que apuntan a `2026-12-19-metadatos.csv:foto_id`; `referencia_17_diciembre` enlaza con `2026-12-17-observaciones.csv:id`; `huella_id` y `lugar_id` enlazan con el visor.
- **Códigos H:** `Codigos_y_Nombres_Huellas_UNPRG_llenado.csv:codigo` enlaza con `numeracion-huellas.csv:numero`; `huellas-identificadas.ts` fija el cruce código → `osm-way-*` que `plano-huellas.mjs` escribe como `huella_id`. Los códigos son estables y no se reutilizan: una huella retirada permanece con su número y estado `retirada`.
- **EXIF:** `longitud_camara` y `latitud_camara` son la posición de la cámara con precisión desconocida; la altitud es la del teléfono, no la del edificio. La asociación con una huella se contrasta con rótulos, fachadas y entorno (`docs/datos.md`). Los originales permanecen fuera del repositorio (`../fotos_unprg/`, `../unprg_fotos_ubicacion/`).

## Ver también

[Componentes](README.md) · [Flujos](flows.md) · [Datos del campus](../../datos.md) · [ADR 0003](../../adr/0003-datos-de-campo-separados-de-osm.md) · [Directorio](../directorio/README.md) · [Glosario](../../glossary.md) · [Inicio](../../README.md)
