---
title: 0004 — Variantes precalculadas para el viento
owner: jackhfernandez
sources:
  - src/map/weather.ts
  - src/map/MapSurface.tsx
verified: 5257a78
status: current
---

# 0004. Variantes precalculadas para el viento

- **Estado:** aceptada
- **Fecha:** 2026-12-20
- **Registro:** reconstruida el 26 de diciembre de 2026 a partir del código y la documentación existente
- **Afecta a:** [ambiente](../features/ambiente/README.md)

## Contexto

En `ventarron` los árboles deben mecerse. Forman parte del bitmap base, donde el orden de profundidad con edificios y el velo de la portada ya están resueltos ([ADR 0002](0002-canvas-2d-con-capa-de-animacion.md)).

## Decisión

Se precalculan cuatro variantes del bitmap base, una por cada nivel de `SWAY_LEVELS` (`src/map/weather.ts`). `MapSurface` las genera de una en una, cediendo el hilo entre ellas, y muestra la más cercana a `swayVariantIndex` sin pasar por el estado de React. En la documentación anterior figura como «enfoque (b)».

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Enfoque (a): simular el viento solo con efectos dibujados encima de la maqueta | Los árboles quedaban quietos |

Motivo indicado por el responsable del proyecto el 29 de diciembre de 2026.

## Consecuencias

- **A favor:** conserva el orden de profundidad y el velo en los ocho giros, y fuera de `ventarron` no cuesta nada.
- **En contra:** guarda cuatro bitmaps en memoria (23,01 MB frente a 5,75 MB en la medición de [arquitectura](../arquitectura.md)) y hay que regenerarlos al girar o cambiar la hora. El movimiento tiene cuatro posiciones, no es continuo.
