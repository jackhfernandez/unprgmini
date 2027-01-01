---
title: 0005 — Ubicación del visitante solo en memoria
owner: jackhfernandez
sources:
  - src/map/position.ts
  - src/App.tsx
  - src/map/MapSurface.tsx
verified: PENDIENTE
status: current
---

# 0005. Ubicación del visitante solo en memoria

- **Estado:** aceptada el 2026-12-31; el acuerdo del responsable del repositorio lo transmitió un colaborador
- **Fecha:** 2026-12-31
- **Afecta a:** [explorar campus](../features/explorar-campus/README.md)

## Contexto

Quien llega por primera vez no sabe en qué parte de la maqueta está. El proyecto deja fuera la navegación en tiempo real y no tiene backend ([ADR 0001](0001-sitio-estatico-sin-backend.md)).

## Decisión

«Estoy aquí» hace una sola lectura con `navigator.geolocation.getCurrentPosition` cada vez que se toca. El navegador pide permiso en ese momento y no al abrir la página. El visor dibuja un punto y un círculo con el margen de error, y guarda la lectura solo en el estado de React: no la pone en la URL, no la almacena y no la envía. Los mensajes dependen de la lectura:

| Caso | Qué hace |
|---|---|
| Permiso negado, sin señal o más de 15 s | Explica qué pasó y cómo seguir |
| Margen de más de 250 m | No dibuja nada y dice cuánto puede fallar |
| Fuera de la zona dibujada | Lo dice y no dibuja nada |
| Fuera del campus por más que el margen | Dibuja el punto y avisa que está fuera |
| Margen de 60 a 250 m | Dibuja el punto y pide fiarse del círculo |

Los límites de 60 y 250 m son un criterio inicial, sin medir en el campus.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Seguir al visitante con `watchPosition` | Es navegación en tiempo real: gasta batería y promete una precisión que el GPS no da entre edificios |
| Pedir el permiso al abrir | La mayoría lo negaría sin saber para qué es |

## Consecuencias

- **A favor:** ayuda a orientarse sin servidor ni credenciales.
- **En contra:** el punto azul se parece a los que marcan rampas y rebajes; lo distinguen el borde blanco y el círculo. El margen puede cubrir varios edificios. El navegador puede usar el servicio de ubicación de su fabricante para calcularla; eso queda fuera del control del visor.
- **Pendiente:** probarla caminando en el campus con celulares reales y ajustar los límites.
