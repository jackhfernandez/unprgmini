---
title: Datos cartográficos — flujos
owner: jackhfernandez
sources:
  - scripts/import-osm.mjs
  - scripts/import-entorno-osm.mjs
  - scripts/plano-huellas.mjs
  - scripts/extraer-metadatos.py
  - src/data/huellas-identificadas.ts
  - src/data/levantamiento.ts
verified: 5257a78
status: current
---

# Flujos de importación y levantamiento

Los cuatro scripts son herramientas de desarrollo: ninguno se ejecuta en el build ni en el navegador. Los de OSM escriben el archivo completo al final; un error previo a `writeFile` deja la instantánea anterior intacta.

## Importación del campus (`import-osm.mjs`)

```mermaid
sequenceDiagram
    actor Dev as Desarrollador
    participant S as import-osm.mjs
    participant OSM as API OSM 0.6
    participant FS as campus.geojson
    Dev->>S: npm run data:osm
    S->>OSM: GET map.json con bbox del campus
    alt HTTP distinto de 200 o tiempo agotado
        S-->>Dev: error sin escritura
    else respuesta válida
        S->>S: buscar way 1022180911 y nodo 9427467861
        alt falta campus o puerta
            S-->>Dev: error sin escritura
        else elementos presentes
            S->>S: normalizar campus, puerta, huellas, áreas verdes, canchas y vías
            alt falta un nodo referenciado por una vía
                S-->>Dev: error sin escritura
            else todo resuelto
                S->>FS: writeFile FeatureCollection
                S-->>Dev: log de cantidad de elementos
            end
        end
    end
```

Timeout de 30 s (`AbortSignal.timeout(30_000)`) y sin reintentos. Incluye el campus como `Polygon` y la puerta como `Point`. Recorre las vías ordenadas por ID: acepta `building` si está cerrada y tiene algún vértice dentro del campus, con `height` y `levels` solo si son números positivos; acepta `green` o `court` si está cerrada, tiene algún vértice dentro del campus y su `leisure` está en `park`, `garden`, `pitch`; convierte a `road` o `path` toda vía con `highway` distinta de `proposed` y `construction`, con `area !== 'yes'` y que toque el `bbox`. Marca `bicycle` según `tags.bicycle` o `highway=cycleway`, y `oneWayForBicycles` con `oneway:bicycle`, `oneway` o rotonda (`junction=roundabout`) salvo `no`, `false` o `0` (`scripts/import-osm.mjs:lineFor`, `scripts/import-osm.mjs:feature`). El resultado depende del estado vivo de OSM y no es reproducible byte a byte; los datos son © colaboradores de OpenStreetMap bajo ODbL 1.0.

## Importación del entorno (`import-entorno-osm.mjs`)

```mermaid
sequenceDiagram
    actor Dev as Desarrollador
    participant S as import-entorno-osm.mjs
    participant OSM as API OSM 0.6
    participant Geo as campus.geojson
    participant Out as lambayeque.geojson
    Dev->>S: node scripts/import-entorno-osm.mjs
    S->>OSM: GET map.json con bbox urbano
    alt HTTP distinto de 200 o tiempo agotado
        S-->>Dev: error sin escritura
    else respuesta válida
        S->>Geo: readFile y conjunto de IDs
        alt falta campus.geojson o error de lectura
            S-->>Dev: error sin escritura
        else campus leído
            S->>S: armar relaciones 1337429 y 1338542 con miembros outer
            alt relación ausente, miembro no outer, anillo abierto o nodo faltante
                S-->>Dev: error sin escritura
            else relaciones cerradas
                S->>S: agregar iglesia 91235681 y vías fuera de campus.geojson
                alt falta iglesia, contorno abierto o nodo faltante
                    S-->>Dev: error sin escritura
                else armado completo
                    S->>Out: writeFile lambayeque.geojson
                    S-->>Dev: log de elementos
                end
            end
        end
    end
```

El script lee `src/data/campus.geojson` para excluir las vías ya importadas (`campusIds`). Las dos relaciones se reducen a un anillo exterior simple uniendo tramos por sus extremos; la iglesia San Pedro (`91235681`) exige un anillo cerrado. Las vías resultantes solo guardan `highway` y `name`, sin campos de bicicleta. Igual que el importador del campus, depende de OSM en vivo y de la ODbL 1.0.

## Plano y registro de huellas (`plano-huellas.mjs`)

```mermaid
sequenceDiagram
    actor Dev as Desarrollador
    participant S as plano-huellas.mjs
    participant Data as campus.geojson, places.json y fuentes
    participant Reg as numeracion-huellas.csv
    participant SVG as plano-huellas-numeradas.svg
    Dev->>S: node scripts/plano-huellas.mjs
    S->>Data: leer campus.geojson, places.json, landmarks, levantamiento y huellas-identificadas
    S->>Reg: leer registro previo si existe
    alt registro ausente
        S->>S: mapa vacío y siguiente código H001
    else registro presente
        S->>S: conservar número H por huella y siguiente mayor más uno
    end
    S->>S: filtrar huellas con ancla dentro del perímetro y asignar H solo a IDs nuevos
    alt datos inválidos o lectura fallida
        S-->>Dev: error sin nueva salida
    else cálculo completo
        S->>Reg: writeFile numero, huella_id, estado, nombre, partes
        S->>SVG: writeFile plano con etiquetas, anticolisión y leyenda ODbL
        S-->>Dev: log de huellas numeradas
    end
```

El registro previo es la fuente de estabilidad de los códigos H: `numbers` conserva todos los IDs vistos, los nuevos reciben `H###` con el consecutivo mayor más uno y los IDs ausentes de las huellas actuales o marcados en `removedBuildings` quedan con estado `retirada`. El estado sale de las huellas y `places.json`: `identificada` si alguna ficha apunta al `featureId`, `pendiente de nombre` si no, `contorno aproximado` para `campo-*` y `retirada` para las eliminadas; `partes` usa `splitBuildings` (`scripts/plano-huellas.mjs`). El SVG dibuja el perímetro, las huellas, `fieldGroves`, los códigos H con sufijos `A` y `B` en huellas partidas, la leyenda de colores y la atribución ODbL. Las huellas son de OpenStreetMap bajo ODbL 1.0; el plano es un documento derivado. El CSV se escribe antes de generar el SVG: un fallo en el SVG dejaría el registro actualizado y el plano anterior.

## Metadatos EXIF (`extraer-metadatos.py`)

```mermaid
sequenceDiagram
    actor Dev as Desarrollador
    participant S as extraer-metadatos.py
    participant Fotos as Carpeta local
    participant CSV as CSV de metadatos
    Dev->>S: python3 extraer-metadatos.py carpeta salida --bbox OESTE SUR ESTE NORTE
    alt carpeta inexistente, bbox invertido o sin JPG
        S-->>Dev: parser.error y código 2
    else entrada válida
        S->>Fotos: listar y ordenar archivos .jpg y .jpeg
        loop cada foto
            S->>S: leer EXIF con Pillow y validar GPS
            alt coordenadas válidas dentro del bbox
                S->>S: fila con coordenadas, altitud, hora UTC y método
            else sin coordenadas válidas o fuera del recorte
                S->>S: fila con estado_gps sin_coordenadas o fuera_del_recorte
            end
        end
        S->>CSV: escribir CSV UTF-8 con salto de línea LF
        S-->>Dev: log de cantidad de fotos
    end
```

`foto_id` se asigna como `F001`, `F002`, etc. según el orden alfabético de los archivos. `coordinates` convierte grados, minutos y segundos a decimal y rechaza referencias o rangos inválidos; `gps_method` decodifica `GPSProcessingMethod` cuando empieza con el prefijo ASCII de EXIF. `altitude` aplica la referencia negativa y redondea a 1 decimal; `gps_time` arma ISO UTC con `GPSDateStamp` y `GPSTimeStamp`. Sin `--bbox` se conservan todas las coordenadas válidas; con `--bbox`, las fotos fuera del recorte quedan con `estado_gps = fuera_del_recorte` y sin columnas de coordenadas. Una imagen corrupta hace fallar la lectura antes de abrir el CSV de salida. El EXIF ubica la cámara, no el edificio; la precisión no se registra y el método `CELLID` o `GPS` solo indica el origen de la posición.

## Ver también

[Componentes](README.md) · [Modelo de datos](data.md) · [Datos del campus](../../datos.md) · [ADR 0003](../../adr/0003-datos-de-campo-separados-de-osm.md) · [Glosario](../../glossary.md) · [Inicio](../../README.md)
