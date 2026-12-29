---
title: Vida del campus — componentes
owner: jackhfernandez
sources:
  - src/map/campusPeople.ts
  - src/map/pavilionPeople.ts
  - src/map/sportsPickup.ts
  - src/map/sports.ts
  - src/map/traffic.ts
  - src/map/sprites.ts
  - src/map/MapSurface.tsx
  - src/map/weather.ts
verified: 5257a78
status: current
---

# Vida del campus

Simulación determinista de estudiantes, ocupantes de los pabellones en Z, partidos, fila de jugadores y bus de recojo. **Es ambientación:** las puertas de animación, los turnos de partidos, la fila del Comedor, los tiempos del bus y la evacuación nocturna no describen horarios, accesos, aulas, cupos ni disponibilidad reales.

## Componentes

```mermaid
flowchart TB
    subgraph plan["Preparación determinista"]
        traffic["traffic.ts:campusTraffic"]
        sprites["sprites.ts:shuttleTiming y samplePath"]
        pavilionPlan["pavilionPeople.ts:preparePavilionPeople"]
        campusPlan["campusPeople.ts:prepareCampusPeople"]
        pickupPlan["sportsPickup.ts:prepareSportsPickup"]
        sports["sports.ts:courtPlay y courtPlayersAt"]
    end
    subgraph frame["Cuadro animado en MapSurface.tsx"]
        clocks["elapsed y nightElapsed"]
        frames["pavilionPeopleFrame y campusPeopleFrame"]
        sportsFrame["sportsFrame"]
        busSample["shuttleSample"]
    end
    subgraph clima["Clima compartido"]
        weather["weather.ts:weatherSpeedScale y campusPeopleVisibleInWeather"]
    end
    traffic --> sprites
    traffic --> pickupPlan
    sports --> pickupPlan
    pavilionPlan --> campusPlan
    pickupPlan --> sportsFrame
    pickupPlan --> busSample
    clocks --> frames
    clocks --> sportsFrame
    clocks --> busSample
    pavilionPlan --> frames
    campusPlan --> frames
    weather --> frames
    weather --> sportsFrame
```

| Componente | Responsabilidad | Código |
| --- | --- | --- |
| `traffic.ts` | Rutas de 6 vehículos, 9 peatones ambientales y bus; marcha compartida (`walkingSpeed = 1.65`, `walkingStepMs = 190`) y plan del bus (`speed 7.5`, `brake 16`, `dwell 33000`, `period 180000`) | `src/map/traffic.ts:campusTraffic`, `src/map/traffic.ts:walkingDuration` |
| `sprites.ts` | Tiempos, distancia y muestreo del bus; muestreo de rutas y semillas deterministas | `src/map/sprites.ts:shuttleTiming`, `src/map/sprites.ts:shuttleDistance`, `src/map/sprites.ts:shuttleSample` |
| `pavilionPeople.ts` | Actores de los cuatro pabellones en Z: llegadas por senderos, patios, escaleras, galerías, aulas y evacuación nocturna con apagado de vanos | `src/map/pavilionPeople.ts:preparePavilionPeople`, `src/map/pavilionPeople.ts:pavilionPeopleFrame` |
| `campusPeople.ts` | Estudiantes fuera de pabellones: red peatonal, puertas, grupos, almuerzo del Comedor y salida nocturna | `src/map/campusPeople.ts:prepareCampusPeople`, `src/map/campusPeople.ts:campusPeopleFrame`, `src/map/campusPeople.ts:lunchPose` |
| `sportsPickup.ts` | Turnos de partidos y viaje de jugadores de la cancha a la fila y al bus | `src/map/sportsPickup.ts:prepareSportsPickup`, `src/map/sportsPickup.ts:sportsFrame` |
| `sports.ts` | Formaciones, poses de jugadores y pelota por deporte | `src/map/sports.ts:courtPlay`, `src/map/sports.ts:courtBall`, `src/map/sports.ts:courtPlayersAt` |
| `MapSurface.tsx` | Relojes `elapsed` y `nightElapsed`, importación diferida de ambos módulos de personas, dibujo de actores y omisión en Radiografía | `src/map/MapSurface.tsx:MapSurface` |
| `weather.ts` | Escala de velocidad `0,85` en `ventarron` y filtro por hash en `lluvia` | `src/map/weather.ts:weatherSpeedScale`, `src/map/weather.ts:campusPeopleVisibleInWeather` |

## Cómo se arma la ambientación

- **Red y puertas:** `campusPeople.ts` arma una red con senderos OSM, bordes de vías internas, pasos dibujados (sin los deportivos) y `comedorApproach`; descarta tramos bloqueados, une cruces, engancha extremos sueltos a ≤4 m y agrega atajos a ≤12 m. Cada edificio de `studyBuildingIds` recibe una puerta de animación a 0,6 m de una fachada libre; los accesos son la portada principal, la Puerta de Posgrado y el portón del Comedor (`src/map/campusPeople.ts:prepareCampusPeople`, `src/map/campusPeople.ts:findDoor`).
- **Comedor:** cada vuelta de 5 minutos (`lunchPeriodMs = 300000`) saca 12 estudiantes por el portón, que hacen fila a 1 m de la fachada con 0,95 m de separación y entran de uno en uno cada 6,5 s. Hay 3 variantes de vuelta; de día nadie más usa ese portón y de noche no hay almuerzo (`src/map/campusPeople.ts:planLunch`).
- **Noche:** los estudiantes del campus salen por el acceso más cercano a 1,9 m/s con hasta 9 s de desfase; los pabellones evacúan desde las aulas con hasta 7,5 s de desfase y apagan cada vano cuando sale su último ocupante (`src/map/campusPeople.ts:campusPeopleFrame`, `src/map/pavilionPeople.ts:pavilionPeopleFrame`).
- **Partidos y bus:** cada vuelta de 180 s programa 2 o 3 partidos entre 5 canchas, con finales escalonados desde 41,5 s y +5,5 s por índice. Los jugadores caminan al paradero, esperan en fila y suben por la puerta delantera derecha. El bus entra por el acceso sur de la Panamericana Norte, rodea el sector sur, para junto al almacén y sale por el mismo acceso (`src/map/sportsPickup.ts:prepareSportsPickup`, `src/map/traffic.ts:campusTraffic`).
- **Controles:** pausar **Animación** congela `elapsed` y `nightElapsed`; **Radiografía** (`mode === 'layers'`) oculta a todos los actores; las vistas de mapa y **Maqueta** los dibujan (`src/map/MapSurface.tsx:MapSurface`).
- > Inferido: todas las decisiones de rutas y tiempos usan `createSeed` para dar una animación reproducible entre recargas y máquinas.

## Depende de / lo usa

- **Depende de:** `src/data/landmarks.ts` (`comedorGate`, `comedorApproach`, `entrance`, `posgradoGate`, `busStop`, recorridos deportivos), `src/map/scene.ts` (áreas, pasos, vías, muro perimetral y frente del Comedor), `src/map/pavilion.ts` (ejes, vanos y escaleras), `src/map/route.ts:trailRoute`, `src/map/projection.ts:toWorld`, `src/map/models.ts:walkPhase` y `src/map/weather.ts`.
- **Lo usa:** `src/map/MapSurface.tsx:MapSurface` carga `pavilionPeople.ts` y `campusPeople.ts` con `import()` diferido y llama a los frames en cada cuadro; `src/App.tsx` llega a ellos a través de `MapSurface`. Los cubren `tests/campusPeople.test.ts`, `tests/pavilionPeople.test.ts` y `tests/weather.test.ts`.

## Hallazgos

- **Partidos de noche:** `src/map/sportsPickup.ts:sportsFrame` recibe `elapsed` y `weather`, no `theme` ni `timeOfDay`; en `src/map/MapSurface.tsx:MapSurface` el cálculo de `activeGames` no consulta el tema, así que los partidos y jugadores siguen activos de noche. Solo el color del balón usa `theme`.
- **Pabellones y clima:** `src/map/pavilionPeople.ts:pavilionPeopleFrame` no acepta `weather`. `MapSurface` le pasa `scaledElapsed` y `scaledNightElapsed`, por lo que `ventarron` ralentiza un 15 % a sus actores, pero `lluvia` no los oculta ni suspende la evacuación.
- **Embarque sin bus con viento:** en `src/map/MapSurface.tsx:MapSurface` los vehículos usan `elapsed` y el bus `pickup.busClockStart + elapsed`, sin `weatherSpeedScale`; los peatones ambientales usan `scaledElapsed` y los equipos deportivos escalan dentro de `sportsFrame`. Los dos relojes se separan: al simular una hora de `ventarron` con muestras cada 0,5 s, en 530 de las 656 muestras con jugadores subiendo no había un bus detenido en el paradero. Con `despejado` no ocurrió en ninguna de 652.

## Decisiones

- **De noche no debe haber partidos.** Según la indicación local del 29 de diciembre de 2026, solo ocurren en eventos muy puntuales. Los pabellones y algunas facultades van cerrando hacia las 7 p. m., salvo Posgrado. Es una referencia para la ambientación, no un horario oficial ni confirmado. El código todavía no lo cumple; ver [Hallazgos](#hallazgos).

## Preguntas abiertas

- Qué actividad mostrar de noche en Posgrado, que sigue abierto cuando el resto cierra: `TBD (responsable: jackhfernandez)`.
- Recorrido vehicular del bus hasta el cuadrángulo reservado `busArrivalArea` junto al Coliseo: `TBD (responsable: jackhfernandez)`.

## Ver también

[Estados](states.md) · [Ambiente](../ambiente/README.md) · [Explorar campus](../explorar-campus/README.md) · [Datos](../../datos.md) · [Arquitectura](../../arquitectura.md) · [ADR 0002](../../adr/0002-canvas-2d-con-capa-de-animacion.md) · [Glosario](../../glossary.md) · [Inicio](../../README.md)
