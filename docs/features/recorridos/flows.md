---
title: Recorridos — flujos
owner: jackhfernandez
sources:
  - src/App.tsx
  - src/map/route.ts
  - src/map/projection.ts
  - src/data/landmarks.ts
  - src/map/scene.ts
  - src/map/MapSurface.tsx
verified: 5257a78
status: current
---

# Flujos

## Recorrido a pie desde la ficha

```mermaid
sequenceDiagram
    autonumber
    actor V as Visitante
    participant A as App
    participant R as campusRoute
    participant S as scene y projection
    participant M as MapSurface y MiniMap

    V->>A: pulsa A pie en la ficha
    A->>A: activa travelMode walking y evalúa destination
    alt sin posición, es la entrada o es outsideCampus
        A-->>V: no muestra la sección Cómo llegar
    else hay destino interior
        A->>R: campusRoute(scene, toWorld(puerta elegida), toWorld(destination), walking)
        R->>S: recorre scene.streets y filtra highway peatonal y punto medio dentro del campus
        R->>S: nearestSegment del origen con límite 5 m
        alt no hay tramo de origen
            R-->>A: undefined
            A-->>V: No hay un recorrido a pie conectado desde la puerta elegida.
        else hay origen
            R->>R: construye grafo con claves de coordenada redondeada y ejecuta Dijkstra
            R->>S: nearestSegment del destino sobre tramos alcanzables con límite 75 m
            alt no hay tramo de destino alcanzable
                R-->>A: undefined
                A-->>V: No hay un recorrido a pie conectado desde la puerta elegida.
            else hay destino alcanzable
                R->>R: reconstruye puntos desde start.point hasta end.point y calcula longitud
                R-->>A: points y length
                A->>M: pasa los puntos al bitmap base y al minimapa
                A-->>V: Recorrido orientativo de N m, y metros que faltan si termina a 32 m o más.
            end
        end
    end
```

- El filtro peatonal solo admite `footway`, `path`, `pedestrian`, `steps`, `residential` y `service`; descarta tramos de longitud cero y los que quedan fuera del perímetro por su punto medio. `src/map/route.ts:campusRoute`.
- `nearestSegment` compara la distancia al punto más cercano del segmento y descarta la distancia igual o mayor al límite; por eso el origen queda estrictamente a menos de 5 m y el destino a menos de 75 m a pie o 32 m en bicicleta. `src/map/route.ts:nearestSegment`.
- Dijkstra usa nodos con clave de coordenada redondeada a cinco decimales, aristas bidireccionales y selección lineal del pendiente de menor distancia. El destino se busca solo entre los tramos cuyo primer extremo quedó alcanzado. `src/map/route.ts:routeOnSegments`.
- Si origen y destino caen en el mismo segmento, la ruta devuelve dos puntos y la distancia recta entre ambos; si no, elige el extremo del segmento de destino de menor coste y reconstruye el camino con el mapa de predecesores. La longitud no incluye los enlaces desde la portada hasta el origen ajustado ni desde el destino ajustado hasta la ficha. `src/map/route.ts:routeOnSegments`.
- La ruta se pinta en el suelo antes de los volúmenes y se comparte entre el mapa y el minimapa; no depende de animación ni de clima. Al girar o cambiar el zoom los puntos no cambian. `src/map/scene.ts:renderBase`, `src/map/MapSurface.tsx:MapSurface`, `src/map/MiniMap.tsx:MiniMap`.

## Bicicleta sin recorrido confirmado

```mermaid
sequenceDiagram
    autonumber
    actor V as Visitante
    participant A as App
    participant R as campusRoute
    participant S as scene y projection

    V->>A: pulsa En bicicleta en la ficha
    A->>A: activa travelMode cycling
    A->>R: campusRoute(scene, toWorld(puerta elegida), toWorld(destination), cycling)
    R->>S: recorre scene.streets y exige bicycle, sin oneWayForBicycles y sin steps
    R->>S: recorta tramos con punto medio dentro del campus y busca origen a menos de 5 m
    alt no hay origen o no hay destino alcanzable a menos de 32 m
        R-->>A: undefined
        A-->>V: No hay un recorrido en bicicleta confirmado desde la puerta elegida.
    else existe conexión ciclista
        R-->>A: points y length
        A->>A: dibuja recorrido orientativo en mapa y minimapa
    end
```

- El filtro ciclista depende de `bicycle` verdadero y de la ausencia de `oneWayForBicycles`; con la instantánea OSM actual no hay conexión ciclista confirmada desde la portada, por lo que el resultado visible es el aviso sin trazo. `src/map/route.ts:campusRoute`, `docs/datos.md`.
- Pulsar de nuevo la modalidad activa la desactiva y vuelve el texto `Elige desde qué puerta y cómo quieres llegar.` si el destino sigue visible. `src/App.tsx:App`.

## Cambio de ficha con modalidad activa

```mermaid
sequenceDiagram
    autonumber
    actor V as Visitante
    participant A as App
    participant R as campusRoute

    V->>A: selecciona otra ficha
    A->>A: setPlace no reinicia travelMode
    A->>A: recalcula destination con el nuevo lugar
    A->>R: campusRoute con la modalidad que seguía activa
    R-->>A: ruta o undefined para el nuevo destino
    A-->>V: actualiza ficha, trazo y mensaje o oculta la sección
```

- El caso está registrado en [Hallazgos](README.md#hallazgos): la modalidad no se limpia al cambiar de lugar. `src/App.tsx:setPlace`, `App`.
- La sección **Cómo llegar** queda oculta si el nuevo lugar no tiene `position`, es `entrada-juan-xxiii` o es `outsideCampus`; al volver a un lugar con posición reaparece con la modalidad previa. `src/App.tsx:App`.

## Hallazgos

Sin hallazgos adicionales. El comportamiento de `travelMode` al cambiar de ficha está en [Hallazgos](README.md#hallazgos).
