---
title: Ambiente — estados
owner: jackhfernandez
sources:
  - src/map/weather.ts
  - src/map/weatherEffects.ts
  - src/map/AmbientePanel.tsx
  - src/map/MapSurface.tsx
  - src/map/scene.ts
  - src/App.tsx
  - src/map/campusPeople.ts
  - src/map/sportsPickup.ts
verified: 624c7b0
status: current
---

# Estados de Ambiente

`TimeOfDay` y `Weather` son valores de React en `src/App.tsx:App`; `Theme` no tiene estado propio, se deriva con `themeForTimeOfDay`.

## Hora (`TimeOfDay`)

```mermaid
stateDiagram-v2
    [*] --> dia: estado inicial
    amanecer --> noche: tecla N
    dia --> noche: tecla N
    anochecer --> dia: tecla N
    noche --> dia: tecla N
    note right of dia
        El panel Hora fija directamente
        amanecer, dia, anochecer o noche
        desde cualquier estado.
    end note
```

| De | A | Disparador | Guarda | Código |
| --- | --- | --- | --- | --- |
| inicial | `dia` | montaje de `App` | — | `src/App.tsx:App` |
| cualquiera | opción elegida | clic en el grupo Hora | — | `src/map/AmbientePanel.tsx:AmbientePanel` |
| `amanecer` o `dia` | `noche` | tecla `N` | Sin modificadores, foco fuera de campos de texto, ayuda cerrada | `src/App.tsx:App` → `src/map/weather.ts:toggleTimeOfDay` |
| `anochecer` o `noche` | `dia` | tecla `N` | Igual que la anterior | `src/App.tsx:App` → `src/map/weather.ts:toggleTimeOfDay` |

## Tema (`Theme`)

```mermaid
stateDiagram-v2
    [*] --> day
    day --> night: timeOfDay pasa a anochecer o noche
    night --> day: timeOfDay pasa a amanecer o dia
```

| De | A | Disparador | Guarda | Código |
| --- | --- | --- | --- | --- |
| `day` | `night` | `timeOfDay` vale `anochecer` o `noche` | — | `src/map/weather.ts:themeForTimeOfDay` |
| `night` | `day` | `timeOfDay` vale `amanecer` o `dia` | — | `src/map/weather.ts:themeForTimeOfDay` |

El `Theme` se recalcula en cada render de `App` y se pasa a `MapSurface` y a `renderBase`. `anochecer` y `noche` comparten `night`; `amanecer` y `dia` comparten `day`. El efecto de ese reparto sobre la evacuación nocturna está en [Vida del campus — estados](../vida-del-campus/states.md).

## Clima (`Weather`)

```mermaid
stateDiagram-v2
    [*] --> despejado: estado inicial
    despejado --> nublado: panel Clima
    despejado --> garua: panel Clima
    despejado --> lluvia: panel Clima
    despejado --> ventarron: panel Clima
    note right of despejado
        El panel Clima permite pasar de
        cualquier clima a cualquier otro.
        No hay transiciones automáticas.
    end note
```

| De | A | Disparador | Guarda | Código |
| --- | --- | --- | --- | --- |
| inicial | `despejado` | montaje de `App` | — | `src/App.tsx:App` |
| cualquiera | clima elegido | clic en el grupo Clima | — | `src/map/AmbientePanel.tsx:AmbientePanel` |

## Efectos por clima

Los partidos de la tabla son de día: en `anochecer` y `noche` no hay partidos ni jugadores camino al bus, con cualquier clima.

Los velos de hora se suman a los del clima: `amanecer` agrega `rgba(255, 192, 118, 0.16)` y `anochecer` agrega dos velos violetas (`rgba(118, 86, 162, 0.22)` y `rgba(176, 128, 210, 0.10)`). Las sombras dependen de hora y clima (`shadowAlphaScale`). En `lluvia` la visibilidad de cada peatón del campus se decide por paridad de `hashId(id)`; el almuerzo no se filtra.

| Clima | Velo atmosférico | Velo de suelo | Sombras (`amanecer` / resto) | Partículas | Personas y partidos | Velocidad |
| --- | --- | --- | --- | --- | --- | --- |
| `despejado` | Solo velo de hora | Ninguno | `0,72` / `1` | No se carga el módulo | Todos visibles; partidos activos | `1` |
| `nublado` | `rgba(154, 162, 166, 0.20)` | Ninguno | `0,5` / `0,58` | No se carga el módulo | Todos visibles; partidos activos | `1` |
| `garua` | `rgba(120, 138, 152, 0.05)` | `rgba(30, 44, 58, 0.08)` | `0,72` / `1` | 60–160 gotas finas | Todos visibles; partidos activos | `1` |
| `lluvia` | `rgba(32, 48, 66, 0.18)` | `rgba(22, 34, 48, 0.24)` | `0,72` / `1` | 80–210 gotas lejanas, 120–320 principales y 16–48 salpicaduras | Peatones del campus filtrados y grupos ocultos; pabellones y almuerzo siguen; `activeGames` y `walkers` vacíos | `1` |
| `ventarron` | `rgba(196, 152, 92, 0.15)` | Ninguno | `0,72` / `1` | 60–170 motas y 8–22 cintas diagonales | Todos visibles; partidos activos; árboles con 4 variantes | `0,85` en campus, partidos, pabellones y peatones ambientales; `1` en vehículos y bus |

Fuentes de la tabla: `src/map/weather.ts:atmosphereVeils`, `src/map/weather.ts:groundDarkenVeil`, `src/map/weather.ts:shadowAlphaScale`, `src/map/weatherEffects.ts:paintWeatherEffects`, `src/map/weather.ts:weatherSpeedScale`, `src/map/weather.ts:campusPeopleVisibleInWeather`, `src/map/campusPeople.ts:campusPeopleFrame`, `src/map/sportsPickup.ts:sportsFrame`, `src/map/MapSurface.tsx:MapSurface`.

## Hallazgos

- No hay transiciones de estado ocultas: el clima y la hora solo cambian por `setTimeOfDay`/`setWeather` del panel o por la tecla `N`. La consecuencia de compartir `Theme` entre `anochecer` y `noche` se registra en [Vida del campus — estados](../vida-del-campus/states.md).
- En `ventarron` las partículas de `weatherEffects.ts` avanzan con `elapsed` sin aplicar `weatherSpeedScale`; el factor `0,85` se aplica a peatones, campus, partidos y pabellones, no al polvo ni a las ráfagas.

## Preguntas abiertas

- Política de efectos de clima con `prefers-reduced-motion`: `TBD (responsable: jackhfernandez)`.

## Ver también

[Componentes](README.md) · [Vida del campus — estados](../vida-del-campus/states.md) · [Arquitectura](../../arquitectura.md) · [ADR 0004](../../adr/0004-variantes-precalculadas-para-el-viento.md) · [Glosario](../../glossary.md) · [Inicio](../../README.md)
