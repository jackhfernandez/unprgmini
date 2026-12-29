---
title: Recorridos — componentes
owner: jackhfernandez
sources:
  - src/App.tsx
  - src/map/route.ts
  - src/map/projection.ts
  - src/data/landmarks.ts
  - src/map/MiniMap.tsx
verified: 5257a78
status: current
---

# Recorridos

La ficha de un lugar puede mostrar un **recorrido orientativo** desde la entrada principal hasta el camino conectado más cercano a ese lugar, en modalidad **A pie** o **En bicicleta**. No es una ruta de navegación ni acredita permiso de acceso: solo conecta tramos OSM interiores al campus y termina en el punto alcanzable más próximo al destino. `src/map/route.ts:campusRoute`, `src/App.tsx:App`.

- Elegir **A pie** o **En bicicleta** en la sección **Desde la entrada** de la ficha.
- Ver la distancia orientativa y el trazo sobre la maqueta y el minimapa.
- Consultar el aviso correspondiente cuando no hay recorrido para esa modalidad.

La sección **Desde la entrada** solo se muestra si el lugar tiene `position` y no es `entrada-juan-xxiii` ni un lugar con `outsideCampus: true`. `src/App.tsx:App`.

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    subgraph visor["Visor estático en el navegador"]
        app["App"]
        route["route"]
        proj["projection"]
        scene["scene"]
        landmarks["landmarks"]
        surface["MapSurface"]
        minimap["MiniMap"]
    end
    app -->|"destino, entrance y modalidad"| route
    app -->|"entrance"| landmarks
    app -->|"puntos de ruta"| surface
    app -->|"puntos de ruta"| minimap
    route -->|"closestPointOnSegment y pointInRing"| proj
    route -->|"streets y campus.ring"| scene
    surface -->|"renderBase pinta el trazo"| scene
    minimap -->|"scene y cámara"| scene
```

| Componente | Responsabilidad | Código |
|---|---|---|
| App | Decide si hay destino, mantiene `travelMode`, calcula la ruta con `useMemo` y muestra el mensaje de estado. | `src/App.tsx:App` |
| route | Filtra vías por modalidad, recorta al campus, ajusta origen y destino y ejecuta Dijkstra sobre las coordenadas. | `src/map/route.ts:campusRoute`, `routeOnSegments`, `nearestSegment` |
| projection | Convierte a coordenadas locales y da `closestPointOnSegment` y `pointInRing`. | `src/map/projection.ts:toWorld`, `closestPointOnSegment`, `pointInRing` |
| scene | Expone `streets` con vías OSM y el polígono `campus.ring`; `renderBase` pinta la ruta en el suelo. | `src/map/scene.ts:createScene`, `renderBase` |
| landmarks | Define la coordenada de la portada usada como origen. | `src/data/landmarks.ts:entrance` |
| MapSurface | Recibe `route.points` y los pinta en el bitmap base. | `src/map/MapSurface.tsx:MapSurface` |
| MiniMap | Dibuja la polilínea `mini-route` con los puntos del recorrido actual. | `src/map/MiniMap.tsx:MiniMap` |

## Reglas del recorrido

- Origen: `toWorld(entrance)`, la portada de Juan XXIII con 2 de Mayo. Destino: `toWorld(selected.position)`. `src/App.tsx:App`, `src/data/landmarks.ts:entrance`.
- Solo se usan vías de `scene.streets`; cada tramo entre vértices consecutivos se incluye si su punto medio cae dentro de `scene.campus.ring`. Los pasos, veredas y senderos de campo (`passages`, `sidewalks`) no entran. `src/map/route.ts:campusRoute`.
- **A pie** admite `footway`, `path`, `pedestrian`, `steps`, `residential` y `service`. **En bicicleta** exige `bicycle` verdadero, descarta `oneWayForBicycles` y descarta `steps`. `src/map/route.ts:campusRoute`.
- El origen se ajusta al tramo más cercano a menos de 5 m; el destino se ajusta a un tramo alcanzable a menos de 32 m. Si no hay ninguno, no hay recorrido. `src/map/route.ts:campusRoute`, `nearestSegment`, `routeOnSegments`.
- La longitud mostrada es la del camino entre el punto de origen ajustado y el punto de destino ajustado; no suma los tramos de enlace desde la portada al primer tramo ni desde el último tramo hasta la ficha. `src/map/route.ts:routeOnSegments`.
- El recorrido se dibuja bajo los edificios en el bitmap base y se conserva igual al girar o cambiar el zoom, porque los puntos están en coordenadas locales. `src/map/scene.ts:renderBase`, `src/map/MapSurface.tsx:MapSurface`.
- `trailRoute` expone el mismo ajuste a tramos sin límites para usos de animación; la ficha usa `campusRoute`. `src/map/route.ts:trailRoute`, `campusRoute`.

> Inferido: limitar el grafo a `scene.streets` dentro del perímetro evita presentar senderos de campo o pasos aproximados como caminos confirmados.

## Mensajes de estado

| Condición | Texto mostrado |
|---|---|
| Ruta calculada | `Recorrido orientativo: <N> m hasta el camino más cercano.` |
| Bicicleta sin ruta | `No hay un recorrido en bicicleta confirmado desde la entrada.` |
| A pie sin ruta | `No hay un recorrido a pie conectado desde la entrada.` |
| Destino visible sin modalidad | `Elige cómo quieres llegar.` |

Los textos se generan en `src/App.tsx:App`; pulsar de nuevo la modalidad activa la desactiva.

## Depende de / usado por

- Depende de la escena OSM (`scene.streets`, `scene.campus.ring`), de la proyección local y de `entrance` en `landmarks.ts`. `src/map/route.ts:campusRoute`.
- Usado por la ficha del [Directorio](../directorio/README.md) para ofrecer la sección **Desde la entrada**, por [Explorar campus](../explorar-campus/README.md) para pintar el trazo en `MapSurface` y por `MiniMap` para la vista general.

## Hallazgos

- `travelMode` persiste al elegir otra ficha: `setPlace` no lo reinicia y el `useMemo` calcula la ruta del nuevo destino con la misma modalidad. Si el nuevo lugar no tiene posición, es la entrada o queda fuera del campus, la sección se oculta pero la modalidad sigue activa para la siguiente ficha. `src/App.tsx:setPlace`, `App`.

## Preguntas abiertas

- ¿Debe reiniciarse la modalidad de viaje al seleccionar otro lugar? `TBD (responsable: jackhfernandez)`
- ¿Debe la distancia mostrada incluir los tramos de enlace desde la portada hasta el origen ajustado y hasta la ficha? `TBD (responsable: jackhfernandez)`

## Ver también

[Flujos](flows.md) · [Arquitectura](../../arquitectura.md) · [Datos del campus](../../datos.md) · [Glosario](../../glossary.md) · [Mapa de documentación](../../README.md) · [Contexto C4](../../architecture/c4-context.md) · ADR [0001](../../adr/0001-sitio-estatico-sin-backend.md), [0003](../../adr/0003-datos-de-campo-separados-de-osm.md) · [Directorio](../directorio/README.md) · [Explorar campus](../explorar-campus/README.md) · [Datos cartográficos](../datos-cartograficos/README.md) · [Ambiente](../ambiente/README.md) · [Vida del campus](../vida-del-campus/README.md)
