---
title: Vida del campus — estados
owner: jackhfernandez
sources:
  - src/map/campusPeople.ts
  - src/map/pavilionPeople.ts
  - src/map/sportsPickup.ts
  - src/map/traffic.ts
  - src/map/sprites.ts
  - src/map/MapSurface.tsx
  - src/map/weather.ts
verified: 5257a78
status: current
---

# Estados de la vida del campus

Ningún estado se guarda entre recargas: `campusPeopleFrame`, `pavilionPeopleFrame`, `sportsFrame` y `shuttleSample` derivan la pose y la etapa de cada actor a partir de `elapsed` y `nightElapsed` de `MapSurface`.

## Almuerzo en el Comedor

`lunchPose` calcula la pose de los 12 comensales por vuelta (`lunchRounds = 3`). Antes de `departMs` o después de `exitEnd` no se dibuja.

```mermaid
stateDiagram-v2
    [*] --> fuera
    fuera --> camino: time >= departMs
    camino --> fila: walked >= target - 0.01 y time < serveMs
    fila --> camino: la fila avanza al ser recibido el anterior
    camino --> entra: time >= serveMs
    fila --> entra: time >= serveMs
    entra --> come: time >= enterEnd
    come --> sale: time >= exitMs
    sale --> fuera: time >= exitEnd
```

| De | A | Disparador y guarda | Código |
| --- | --- | --- | --- |
| fuera | camino | `time >= departMs` y `time < serveMs` | `src/map/campusPeople.ts:lunchPose` |
| camino | fila | `walked >= target - 0.01`, `target = goer.length - (slot - admitted) * spacing` | `src/map/campusPeople.ts:lunchPose` |
| fila | camino | Avance `progress = (time - ahead.serveMs) / lunchAdvanceMs` en `[0, 1]` | `src/map/campusPeople.ts:lunchPose` |
| camino o fila | entra | `time >= serveMs`; recorre `enter` de `head` a `door` | `src/map/campusPeople.ts:lunchPose` |
| entra | come, sale y fuera | `time >= enterEnd`, luego `exitMs` y `exitEnd = exitMs + exitLength / walkingSpeed * 1000` | `src/map/campusPeople.ts:lunchPose`, `src/map/campusPeople.ts:planLunch` |

## Salida nocturna del campus

```mermaid
stateDiagram-v2
    [*] --> dentro
    dentro --> saliendo: theme = night y nightElapsed >= night.startMs
    saliendo --> fuera: nightElapsed >= night.endMs
    fuera --> [*]
```

| De | A | Disparador y guarda | Código |
| --- | --- | --- | --- |
| dentro | saliendo | `theme === 'night'` y `nightElapsed >= actor.night.startMs`; acceso de menor costo | `src/map/campusPeople.ts:nightWalk`, `src/map/campusPeople.ts:campusPeopleFrame` |
| saliendo | fuera | `nightElapsed >= actor.night.endMs`; al llegar a `plan.nightExitMs` la lista queda vacía | `src/map/campusPeople.ts:campusPeopleFrame` |
| día | noche | Cambia `theme` con `previousTheme.current !== theme`; `nightElapsed = 0` | `src/map/MapSurface.tsx:MapSurface` |

Cada persona sale por el acceso más cercano a `nightSpeed = 1.9` m/s; los caminantes arrancan con `Math.round(random() * nightStaggerMs)` (`9000` ms) y los grupos suman `1400` ms por integrante. De noche no se dibujan grupos ni almuerzo.

## Actores de pabellones

`PavilionActorStage` en `src/map/pavilionPeople.ts` es `route | patio | stair | corridor | door | class | gone`. Un actor `arrival` llega por la ruta OSM desde la entrada; uno `local` comienza en el patio; `class` y `gone` no se dibujan.

```mermaid
stateDiagram-v2
    state "class" as en_aula
    [*] --> route: llegada
    [*] --> patio: local
    route --> patio
    patio --> stair: piso 2
    patio --> corridor: piso 1
    stair --> corridor
    corridor --> door
    door --> en_aula: entrada diurna
    en_aula --> door: salida local
    door --> corridor: salida
    corridor --> stair: piso 2
    corridor --> patio: piso 1
    stair --> patio
    patio --> route: evacuación
    route --> gone: fin
```

| De | A | Disparador y guarda | Código |
| --- | --- | --- | --- |
| `route` | `patio` | Inicio del tramo `patio` de día | `src/map/pavilionPeople.ts:buildActorPlan` |
| `patio` | `stair` o `corridor` | `floor === 1` sube por `pushStair`; `floor === 0` va directo | `src/map/pavilionPeople.ts:pushStair`, `src/map/pavilionPeople.ts:pushPolyline` |
| `stair` o `corridor` | `corridor` o `door` | Fin de escalera y llegada al vano del aula | `src/map/pavilionPeople.ts:buildActorPlan` |
| `door` | `class` o `corridor` | Entra de día (`activeSegment`) o sale con `leaving = true` | `src/map/pavilionPeople.ts:activeSegment`, `src/map/pavilionPeople.ts:buildActorPlan` |
| `class` | `door` o `gone` | Tras `dayLocalClassMs` (local) o `dayArrivalClassMs` (llegada) | `src/map/pavilionPeople.ts:buildActorPlan` |
| `corridor` | `stair` o `patio` | Baja según el piso durante la salida; `patio` toma `route` en la evacuación nocturna | `src/map/pavilionPeople.ts:buildActorPlan` |

Por pabellón hay un actor local por cada bahía de planta baja y de segundo piso, hasta dos extra en vanos espaciados de segundo piso si el ala tiene 4 o más bahías allí, y llegadas desde la entrada: una de planta baja y hasta tres de segundo piso por ala (`src/map/pavilionPeople.ts:preparePavilionPeople`). Mientras `nightMs < nightDoorClearMs`, el vano integra `litNightBays` y `MapSurface` lo pinta con `paintPavilionBayOverlay`.

## Partidos, fila y bus

`SportsWalker['state']` es `court | walking | waiting | boarding`; `sportsFrame` omite a los actores cuya cancha sigue en `activeGames` y devuelve listas vacías en `lluvia` y de noche.

```mermaid
stateDiagram-v2
    [*] --> court
    court --> walking: time >= leaveAt
    walking --> waiting: time >= enterAt y fromEntry >= slot y time < boardAt
    waiting --> boarding: time >= boardAt
    boarding --> [*]: onBoardingPath >= boardingLength
```

```mermaid
stateDiagram-v2
    [*] --> fuera
    fuera --> cruce: t = 0 al iniciar la vuelta
    cruce --> frenado: t >= cruiseIn
    frenado --> paradero: t >= cruiseIn + ramp
    paradero --> salida: t >= cruiseIn + ramp + dwell
    salida --> fuera: distance >= total
```

| Actor | De | A | Disparador y guarda | Código |
| --- | --- | --- | --- | --- |
| jugador | — | `court` | Inicio de la ronda, `time < leaveAt` con `leaveAt = enterAt - walkMs` | `src/map/sportsPickup.ts:pickupWalker` |
| jugador | `court` | `walking` | `time >= leaveAt`; recorre la ruta de la cancha al paradero | `src/map/sportsPickup.ts:pickupWalker` |
| jugador | `walking` | `waiting` | `time >= enterAt`, `fromEntry >= slot`, `time < boardAt`; `fromEntry = (time - enterAt) / 1000 * walkingSpeed` | `src/map/sportsPickup.ts:pickupWalker` |
| jugador | `waiting` | `boarding` | `time >= boardAt` y `onBoardingPath < boardingLength`; al terminar devuelve `undefined` | `src/map/sportsPickup.ts:pickupWalker` |
| bus | fuera | cruce y frenado | `t = 0`; `t >= cruiseIn` inicia el frenado y `t >= cruiseIn + ramp` llega a `stopAt` | `src/map/sprites.ts:shuttleDistance` |
| bus | frenado | paradero y salida | `t >= cruiseIn + ramp + dwell` inicia la salida; `distance >= total` devuelve `null` hasta la vuelta siguiente | `src/map/sprites.ts:shuttleDistance` |

`shuttleTiming` devuelve `null` si la ruta mide 0; si no, `brake = min(plan.brake, stopAt, max(0, total - stopAt))`, `ramp = 2 * brake / speed`, `cruiseIn = max(0, stopAt - brake) / speed`, `arriveMs = (cruiseIn + ramp) * 1000` y `departMs = arriveMs + dwell`. `shuttleSample` devuelve `null` si `shuttleDistance` es `null` o no hay ruta; `prepareSportsPickup` fija `busClockStart` con `timing.departMs` para alinear la parada con la subida.

## Constantes

| Constante | Valor | Uso y código |
| --- | --- | --- |
| `lunchPeriodMs`, `lunchStartMs`, `lunchOpenMs` | `300000`, `-30000`, `50000` ms | Vuelta de 5 min, desfase inicial y primera recepción (`src/map/campusPeople.ts:planLunch`) |
| `lunchServeMs`, `lunchAdvanceMs`, `lunchMarginMs` | `6500`, `600`, `4000` ms | Recepciones, avance de fila y margen de cierre (`src/map/campusPeople.ts:planLunch`) |
| `lunchGoers`, `lunchRounds`, `queueSpacing`, `queueLane`, `exitLane` | `12`, `3`, `0,95`, `1.0`, `2.0` m | Comensales, variantes, fila y carriles; `atGateMs = 12000 + slot * 3300 + random * 900` (`src/map/campusPeople.ts:planLunch`) |
| Candidatos y estancia | `200000`/`280000` ms; `45000 + random * 30000` ms | Descarte de orígenes lejanos y tiempo dentro del Comedor (`src/map/campusPeople.ts:planLunch`) |
| `dayOutSpeed`, `dayStairSpeed`, `nightExitSpeed`, `nightStairSpeed` | `1.85`, `1.2`, `1.9`, `1.35` m/s | Marcha de pabellones de día y de noche (`src/map/pavilionPeople.ts:buildActorPlan`) |
| `dayArrivalClassMs`, `dayLocalClassMs`, `nightStaggerMaxMs` | `5000`, `6500`, `7500` ms | Permanencia en aula y desfase de evacuación (`src/map/pavilionPeople.ts:buildActorPlan`) |
| `nightSpeed`, `nightStaggerMs` | `1.9` m/s, `9000` ms | Salida nocturna del campus (`src/map/campusPeople.ts:nightWalk`) |
| `period`, `dwell`, `speed`, `brake`, `arriveAt`, `boardAt` | `180000`, `33000` ms; `7.5` m/s; `16` m; `147000`, `147800` ms | Plan del bus, llegada (`period - dwell`), subida (`boardDelay = 800`) y fin de partido `41500 + index * 5500` ms (`src/map/traffic.ts:campusTraffic`, `src/map/sportsPickup.ts:prepareSportsPickup`) |

## Hallazgos

- **La evacuación no se reinicia al pasar de `anochecer` a `noche`:** ambos devuelven `night` en `src/map/weather.ts:themeForTimeOfDay`; `src/map/MapSurface.tsx:MapSurface` solo hace `nightElapsed.current = 0` cuando `previousTheme.current !== theme`. El cambio dentro del mismo `Theme` conserva el reloj y la evacuación continúa en vez de empezar de nuevo.
- **Lluvia de noche:** la rama nocturna de `src/map/campusPeople.ts:campusPeopleFrame` no aplica `campusPeopleVisibleInWeather`; todos los actores que salen se dibujan, mientras que de día la lluvia oculta grupos y cerca de la mitad de los peatones.

## Preguntas abiertas

- Si el paso `anochecer` → `noche` debe reiniciar la evacuación nocturna desde las aulas: `TBD (responsable: jackhfernandez)`.

## Ver también

[Componentes](README.md) · [Ambiente — estados](../ambiente/states.md) · [Arquitectura](../../arquitectura.md) · [Datos](../../datos.md) · [ADR 0002](../../adr/0002-canvas-2d-con-capa-de-animacion.md) · [Glosario](../../glossary.md) · [Inicio](../../README.md)
