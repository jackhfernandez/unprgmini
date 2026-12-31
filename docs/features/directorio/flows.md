---
title: Directorio — flujos
owner: jackhfernandez
sources:
  - src/App.tsx
  - src/domain/campus.ts
  - src/data/campus.ts
  - src/data/huellas-identificadas.ts
  - src/map/MapSurface.tsx
verified: 5b9a755
status: current
---

# Flujos

## Abrir una ficha por enlace directo

```mermaid
sequenceDiagram
    actor V as Visitante
    participant U as URL
    participant A as App
    participant D as directory
    V->>U: abre ?lugar=id
    A->>U: placeFromLocation lee lugar
    A->>D: busca coincidencia exacta
    alt id existente
        D-->>A: lugar
        A-->>V: ficha abierta, cámara con focusPlace y pin o huella resaltada
    else id ausente o desconocido
        D-->>A: undefined
        A-->>V: vista inicial; si había un id, aviso con botón para buscar
        V->>A: busca o cierra el aviso
        A->>U: replaceState quita ?lugar
    end
```
- `focusPlace` solo mueve la cámara si el lugar tiene `position` o `members`; con `members` encuadra todos los edificios con `fitCamera`, y hasta 760 px de ancho los deja sobre la ficha. Con `position`, el zoom de enfoque es `Math.max(camera.zoom, 1.65)`. Sin posición abre la ficha sin resaltado, y con `featureId` resalta todas las áreas con ese ID. El aviso de un ID desconocido se cierra con su botón, con `Escape` o al abrir la búsqueda. `src/App.tsx:placeFromLocation`, `hasUnknownPlace`, `dismissUnknownPlace`, `focusPlace`, `src/map/MapSurface.tsx:MapSurface`.

## Buscar, seleccionar y copiar enlace

```mermaid
sequenceDiagram
    actor V as Visitante
    participant A as App
    participant S as searchPlaces
    participant H as history
    participant M as MapSurface
    V->>A: pulsa Buscar o tecla /
    A->>A: openSearch cierra Ambiente y enfoca el campo
    V->>A: escribe consulta
    A->>S: searchPlaces con directory y query, y collapseGroups
    S-->>A: resultados con todos los términos
    alt hay resultados
        V->>A: elige un resultado
        A->>A: setPlace cierra búsqueda y Ambiente y enfoca cámara
        A->>H: pushState con placeUrl
        A->>M: selected y cámara
    else hay lugares parecidos
        A->>S: similarPlaces con directory y query
        A-->>V: No hay resultados exactos. Quizá buscas:
    else no hay resultados
        A-->>V: No hay resultados. Prueba con «Pabellón 1».
    end
    V->>A: pulsa Copiar enlace
    A->>A: navigator.clipboard.writeText con placeUrl
    alt escritura permitida
        A-->>V: Enlace copiado.
    else error
        A-->>V: Puedes copiar el enlace desde la barra de direcciones.
    end
```
- `searchPlaces` normaliza tildes y mayúsculas, exige todos los términos y, con consulta `H###`, `H###A` o `H###B`, ordena primero la ficha con ese código como alias exacto. Un resultado único también se selecciona al enviar el formulario. `src/domain/campus.ts:searchPlaces`, `src/App.tsx:App`.
- Al cerrar la ficha con el botón o `Escape`, `closeDetail` llama a `setPlace` sin lugar, elimina `?lugar` con `pushState` y devuelve el foco al origen o al botón de búsqueda. `src/App.tsx:closeDetail`.
- **Copiar enlace** no navega ni cambia el historial; escribe la URL canónica con `?lugar` y conserva `copyStatus` hasta la siguiente selección o restauración. `src/App.tsx:copyPlaceLink`.

## Navegación con popstate

```mermaid
sequenceDiagram
    actor V as Visitante
    participant N as Navegador
    participant A as App
    participant D as directory
    V->>N: atrás o adelante
    N->>A: evento popstate
    A->>D: placeFromLocation lee la URL
    alt lugar válido
        D-->>A: lugar
        A->>A: setSelected, limpia copyStatus, cierra búsqueda y enfoca cámara
        A-->>V: ficha restaurada
    else sin lugar o id desconocido
        D-->>A: undefined
        A-->>V: sin ficha, con aviso si el id es desconocido, y paneles restantes sin cambios
    end
```
- `restorePlace` no cierra **Ambiente** en ninguna rama, a diferencia de `setPlace`; el hueco está en [Hallazgos](README.md#hallazgos). `src/App.tsx:App`.
- Al volver a una URL sin lugar no se cierra la búsqueda ni se recentra la cámara; solo se limpian la selección y el mensaje de copia. `src/App.tsx:App`.

## Construcción del directorio con extendDirectory

```mermaid
sequenceDiagram
    participant C as data/campus
    participant E as extendDirectory
    participant S as splitBuildings
    participant D as directory
    C->>C: parsea 58 fichas manuales de places.json
    C->>E: extendDirectory(places, campus)
    loop cada fila de identifiedFootprints
        E->>C: busca feature osm-way-N
        alt no es Polygon de edificio
            E->>E: descarta la fila
        else huella válida
            E->>S: consulta partes de la huella
            alt ya existe ficha manual con ese featureId
                E->>E: no genera ficha y conserva alias
            else falta ficha
                E->>E: interiorPoint calcula posición y fuente
                E->>D: agrega edificio-hNNN
            end
        end
    end
    E->>D: agrega alias a manuales y devuelve 58 más 55 generadas
    E->>D: groupBuildings marca members y near, y agrega 10 fichas de grupo
```
- La llamada de `data/campus.ts` pasa solo las huellas de `campus.geojson`; `lambayeque.geojson` y las geometrías de campo no alimentan los códigos H. Los alias se arman con el código y los sufijos `A`/`B` cuando hay `splitBuildings`; las filas descartadas o las fichas manuales existentes no crean IDs nuevos. El detalle está en [Datos](data.md). `src/data/campus.ts:directory`, `src/data/huellas-identificadas.ts:extendDirectory`.

## Hallazgos

Los huecos de `popstate` frente a Ambiente y el alias duplicado H050 están en [Hallazgos](README.md#hallazgos).
