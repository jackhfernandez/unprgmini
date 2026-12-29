---
title: Despliegue
owner: jackhfernandez
sources:
  - .github/workflows/pages.yml
  - vite.config.ts
  - playwright.config.ts
  - .nvmrc
verified: 5257a78
status: current
---

# Despliegue

Un único workflow, `.github/workflows/pages.yml`, verifica los cambios, fusiona los PR listos y publica el sitio.

```mermaid
flowchart TB
    rama["Rama en el repositorio"] -->|"Abre un PR"| verify["verify<br/>Tipos, pruebas y Playwright"]
    fork["Rama de un fork"] -->|"Abre un PR"| verify
    verify -->|"PR interno que no es borrador"| automerge["automerge<br/>Fusiona el commit verificado"]
    verify -->|"PR de fork"| manual["Fusión manual"]
    automerge -->|"Fusiona y lanza workflow_dispatch"| main["main"]
    manual -->|"Produce un push"| main
    main -->|"Vuelve a verificar y sube dist"| deploy["deploy<br/>actions/deploy-pages"]
    deploy -->|"Publica"| pages["GitHub Pages<br/>/unprgmini/"]
```

| Entorno | URL | Dónde corre | Quién lo despliega |
|---|---|---|---|
| Desarrollo | `http://localhost:5173/unprgmini/` | Equipo local, `npm run dev` | Cada desarrollador |
| Prueba de navegador | `http://127.0.0.1:4173/unprgmini/` | `vite preview`, levantado por `playwright.config.ts` | Playwright, local o en Actions |
| Producción | <https://jackhfernandez.github.io/unprgmini/> | GitHub Pages | Job `deploy`, solo desde `main` |

No hay entorno de preproducción: un PR se comprueba en `verify`, pero no obtiene una URL propia.

## Jobs

| Job | Cuándo | Qué hace |
|---|---|---|
| `verify` | PR, `push` a `main` y ejecución manual | `npm ci`, `npm run check`, `npm test` y `npm run test:e2e`, que también compila. En `main`, sube `dist` como artefacto |
| `automerge` | PR hacia `main`, del mismo repositorio, que no sea borrador | Comprueba que el commit siga siendo el verificado, lo fusiona con `gh pr merge --merge --match-head-commit` y lanza el workflow en `main` |
| `deploy` | `main`, fuera de un PR | Publica el artefacto. Un despliegue nuevo cancela el que esté en curso (`cancel-in-progress`) |

`automerge` lanza el workflow de forma explícita porque una fusión hecha con `GITHUB_TOKEN` no dispara el evento `push`.

## Protección de `main`

El ruleset `Aprobar-merge` vive en la configuración de GitHub, no en el repositorio. Consultado por API el 26 de diciembre de 2026, estaba activo y pedía:

- cambios solo mediante PR, con cero aprobaciones obligatorias;
- el check `verify` en verde y la rama al día con `main`;
- sin borrado de `main` ni `push --force`.

Un PR listo se fusiona sin revisión humana cuando pasa `verify`. Para que espere, hay que abrirlo como borrador.

## Ver también

[Desplegar y revertir](../operations/deploy-and-rollback.md) · [Ejecución local](../operations/local-setup.md)
