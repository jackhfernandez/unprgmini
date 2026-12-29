---
title: Ambiente — componentes
owner: jackhfernandez
sources:
  - src/map/weather.ts
  - src/map/weatherEffects.ts
  - src/map/AmbientePanel.tsx
  - src/map/MapSurface.tsx
  - src/map/scene.ts
  - src/App.tsx
verified: 5257a78
status: current
---

# Ambiente

Control de **Hora** (`TimeOfDay`, 4 valores) y **Clima** (`Weather`, 5 valores) de la maqueta. Deriva un `Theme` día/noche, tiñe la base, ajusta sombras y añade partículas animadas. No consulta servicios externos ni datos en vivo: todo el estado vive en `src/App.tsx:App` y no se persiste en URL ni en almacenamiento local.

## Componentes

```mermaid
flowchart TB
    subgraph ui["Interfaz"]
        panel["AmbientePanel.tsx — carga diferida"]
        toggle["Botón Ambiente y tecla N"]
    end
    subgraph estado["Estado en App.tsx"]
        valores["timeOfDay y weather"]
        tema["theme derivado"]
    end
    subgraph dominio["Dominio sin Canvas"]
        weather["weather.ts"]
        effects["weatherEffects.ts — carga diferida"]
    end
    subgraph render["Render"]
        scene["scene.ts:renderBase"]
        surface["MapSurface.tsx"]
    end
    panel --> valores
    toggle --> valores
    valores --> tema
    valores --> scene
    tema --> scene
    weather --> scene
    valores --> surface
    tema --> surface
    surface -->|"garua, lluvia o ventarron"| effects
    weather --> effects
    effects --> surface
```

| Componente | Responsabilidad | Código |
| --- | --- | --- |
| `weather.ts` | Contratos `TimeOfDay`, `Weather` y `Theme`; opciones; derivación y alternancia; viento, balanceo, velocidad, visibilidad y velos | `src/map/weather.ts:TIME_OF_DAY_OPTIONS`, `src/map/weather.ts:themeForTimeOfDay`, `src/map/weather.ts:windAt`, `src/map/weather.ts:atmosphereVeils` |
| `weatherEffects.ts` | Dibuja llovizna, lluvia con salpicaduras o polvo y ráfagas por lotes, con `timeMs` determinista | `src/map/weatherEffects.ts:paintWeatherEffects` |
| `AmbientePanel.tsx` | Panel `#ambiente-panel` con grupos Hora y Clima; botones con `aria-pressed` | `src/map/AmbientePanel.tsx:AmbientePanel` |
| `App.tsx` | Estado de hora y clima, atajo `N`, botón Ambiente con `aria-expanded` y montaje diferido del panel | `src/App.tsx:App` |
| `MapSurface.tsx` | Carga `weatherEffects.ts` bajo demanda, pasa `timeOfDay`/`weather` a la base y precarga las variantes del viento | `src/map/MapSurface.tsx:MapSurface` |
| `scene.ts` | Aplica `shadowAlphaScale`, `groundDarkenVeil` y `atmosphereVeils` en la base, fuera de Radiografía | `src/map/scene.ts:renderBase` |

## Comportamiento

- Valores iniciales: `timeOfDay = 'dia'` y `weather = 'despejado'` (`src/App.tsx:App`).
- `themeForTimeOfDay` devuelve `day` para `amanecer` y `dia`, y `night` para `anochecer` y `noche`.
- La tecla `N` llama a `toggleTimeOfDay`: `amanecer` o `dia` pasan a `noche`; `anochecer` o `noche` pasan a `dia`. Se ignora dentro de campos de texto, con modificadores o con la ayuda abierta (`src/App.tsx:App`).
- El panel se carga con `lazy`/`Suspense` al abrir el botón Ambiente. Se cierra con `Escape` o con clic fuera del panel y del botón.
- `weatherEffects.ts` solo se importa si el clima es `garua`, `lluvia` o `ventarron`. En Radiografía (`mode === 'layers'`) se omiten la atmósfera de la base y las partículas.
- El viento base (`BASE_WIND_DIRECTION`) tiene dirección unitaria y oscila ±5°; `windAt` limita la fuerza a `[0.25, 1]`. `windTravel` es la integral exacta de esa fuerza y siempre crece; las partículas avanzan con `windTravel(timeMs)`, no con `windAt(t) * t` (`src/map/weatherEffects.ts:paintWeatherEffects`).
- En `ventarron` animado, `MapSurface` genera 4 variantes del bitmap base con `SWAY_LEVELS = [0.2, 0.52, 0.84, 1.16]` y elige la más cercana con `swayVariantIndex(elapsed)`; `treeSwayShift` inclina palmeras, árboles y arbustos con amplitud distinta.
- > Inferido: las 4 variantes precalculadas existen para conservar el orden de profundidad y el velo de portada sin repintar árboles en cada cuadro.

## Depende de / lo usa

- **Depende de:** `src/domain/campus.ts:Point`, `src/map/projection.ts:project` y los iconos de `lucide-react` usados por el panel.
- **Lo usan:** `src/App.tsx` (estado, tema y panel), `src/map/MapSurface.tsx` y `src/map/scene.ts` (render), `src/map/campusPeople.ts` (`weatherSpeedScale`, `campusPeopleVisibleInWeather`), `src/map/sportsPickup.ts` (`weatherSpeedScale`) y `tests/weather.test.ts`.

## Hallazgos

- **Carga diferida sin manejo de error:** `src/map/MapSurface.tsx:MapSurface` importa `pavilionPeople.ts`, `campusPeople.ts` y `weatherEffects.ts` con `void import(...).then(...)`, sin `.catch`, y el repositorio no define ningún `ErrorBoundary` en `src/`, `tests/` ni `e2e/`. Si un módulo falla al cargar, la promesa queda rechazada sin manejo y la capa correspondiente nunca se activa.

## Preguntas abiertas

- Persistencia de `timeOfDay` y `weather` en la URL o en almacenamiento local: `TBD (responsable: jackhfernandez)`.
- Comportamiento esperado con `prefers-reduced-motion`: la animación se pausa, pero no hay regla explícita sobre si los efectos de clima deben ocultarse por completo: `TBD (responsable: jackhfernandez)`.

## Ver también

[Estados](states.md) · [Vida del campus](../vida-del-campus/README.md) · [Explorar campus](../explorar-campus/README.md) · [Arquitectura](../../arquitectura.md) · [ADR 0002](../../adr/0002-canvas-2d-con-capa-de-animacion.md) · [ADR 0004](../../adr/0004-variantes-precalculadas-para-el-viento.md) · [Glosario](../../glossary.md) · [Inicio](../../README.md)
