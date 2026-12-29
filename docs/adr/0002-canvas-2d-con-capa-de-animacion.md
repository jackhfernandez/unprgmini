---
title: 0002 — Canvas 2D con capa de animación
owner: jackhfernandez
sources:
  - src/map/MapSurface.tsx
  - src/map/projection.ts
verified: 5257a78
status: current
---

# 0002. Canvas 2D con capa de animación

- **Estado:** aceptada
- **Fecha:** 2026-12-16
- **Registro:** reconstruida el 26 de diciembre de 2026 a partir del código y la documentación existente
- **Afecta a:** [explorar el campus](../features/explorar-campus/README.md), [ambiente](../features/ambiente/README.md) y [vida del campus](../features/vida-del-campus/README.md)

## Contexto

El referente visual es Tiny Lima: pixel art isométrico con ocho giros, zoom y animación. Ese proyecto usa un renderizador en Python y teselas WebP, además de fuentes adicionales, para cubrir una ciudad ([contexto](../contexto.md)). Aquí se dibuja un solo campus.

## Decisión

`MapSurface` usa dos `<canvas>` 2D con la misma cámara. El primero muestra un bitmap de la maqueta generado en el navegador para cada giro y conjunto de opciones. El segundo dibuja personas, vehículos y clima por cuadro. Los controles, el directorio y las fichas son HTML.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Teselas pregeneradas, como Tiny Lima | Responden a la escala de una ciudad; para un campus basta una base en memoria por vista |

No consta que se evaluara WebGL ni una biblioteca de mapas.

## Consecuencias

- **A favor:** mover la cámara reutiliza el bitmap, no hay proceso previo de teselas y la geometría sirve para los ocho giros.
- **En contra:** el dibujo cuesta CPU y memoria en el dispositivo. La oclusión entre las dos capas se resuelve con recortes propios.
- **Seguimiento:** revisar el rendimiento antes de ampliar el área. Las mediciones están en [arquitectura](../arquitectura.md).
