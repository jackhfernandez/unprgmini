---
title: 0001 — Sitio estático sin backend
owner: jackhfernandez
sources:
  - vite.config.ts
  - package.json
  - src/data/campus.ts
  - .github/workflows/pages.yml
verified: 5257a78
status: current
---

# 0001. Sitio estático sin backend

- **Estado:** aceptada
- **Fecha:** 2026-12-16
- **Registro:** reconstruida el 26 de diciembre de 2026 a partir del código y la documentación existente
- **Afecta a:** todo el visor y su despliegue

## Contexto

La primera etapa es una demo educativa no oficial. El catálogo y la geometría caben en el repositorio, y todavía no existe una fuente autorizada de aulas ni horarios ([contexto](../contexto.md)). GitHub Pages sirve archivos estáticos bajo `/unprgmini/`.

## Decisión

El visor se compila con Vite como un sitio estático. `src/data/campus.ts` incluye los datos en la compilación. Nada en el visor requiere credenciales ni un servicio de mapas en tiempo real. Una API futura vivirá aparte.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Incorporar ya un backend para aulas y disponibilidad | Se aplaza hasta contar con fuentes autorizadas |

No consta que se evaluaran otros alojamientos.

## Consecuencias

- **A favor:** no hay servidor, secretos ni base de datos que operar; código y datos se versionan y revierten juntos.
- **En contra:** cada corrección de una ficha exige un PR y un despliegue, y los datos de OSM envejecen hasta la siguiente importación.
- **Seguimiento:** los enlaces directos deben ir en parámetros de URL y todo recurso debe respetar la ruta base.
