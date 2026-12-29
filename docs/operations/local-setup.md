---
title: Ejecución local
owner: jackhfernandez
sources:
  - package.json
  - .nvmrc
  - vite.config.ts
  - playwright.config.ts
verified: 5257a78
status: current
---

# Ejecución local

## Requisitos

- Node.js 24 (`.nvmrc`; `package.json` exige `>=24`) y npm.
- Git con soporte de objetos SHA-256. El repositorio usa ese formato; clónalo en lugar de inicializar uno nuevo.
- Chromium de Playwright, solo para las pruebas de navegador.
- Python 3 y Pillow 10 o posterior, solo para extraer metadatos de fotos.

No hay archivos `.env`, credenciales ni servicios que levantar.

## Pasos

```bash
git clone https://github.com/jackhfernandez/unprgmini.git
cd unprgmini
npm ci
npm run dev
```

Abre `http://localhost:5173/unprgmini/`. La ruta `/unprgmini/` es obligatoria porque es la `base` de Vite.

## Comprobar

```bash
npm run check
npm test
npx playwright install chromium
npm run test:e2e
```

`npm run test:e2e` compila y prueba la versión servida en el puerto 4173, en escritorio y en un Pixel 7 emulado.

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compila en `dist` |
| `npm run preview` | Sirve la compilación |
| `npm run data:osm` | Vuelve a descargar `campus.geojson`. Reemplaza el archivo; ver [flujos de datos](../features/datos-cartograficos/flows.md) |

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| La página no carga en `http://localhost:5173/` | Falta la ruta base: usa `/unprgmini/` |
| Playwright no arranca el servidor | El puerto 4173 está ocupado y se usa `--strictPort`: cierra el proceso que lo ocupa |
| Playwright no encuentra el navegador | Ejecuta `npx playwright install chromium` |
| Git rechaza el formato de objetos | Actualiza Git a una versión con soporte de SHA-256 |
