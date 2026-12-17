# Arquitectura

Vite genera un sitio estático. El visor es una única página en `/unprgmini/`. El navegador recibe el catálogo y la geometría incluidos en el build. Reimportar datos OSM requiere red solo en el equipo de desarrollo.

| Ruta | Responsabilidad |
| --- | --- |
| `src/App.tsx` | Estado de selección, cámara y controles; búsqueda, fichas, ayuda, accesibilidad, selector de tema, URL e historial. |
| `src/domain/campus.ts` | Tipos de los datos, búsqueda normalizada y enlaces directos. Independiente de Canvas y React. |
| `src/data/campus.ts` | Carga local de la geometría y el directorio. Define la cobertura editorial del dibujo; hoy es el perímetro OSM completo. |
| `src/data/campus.geojson` | Instantánea GeoJSON WGS84 (longitud, latitud). No editar a mano; se puede regenerar con `npm run data:osm`. |
| `src/data/places.json` | Directorio editado a mano. Cada ficha muestra su fuente y aclara si la identificación local está pendiente de confirmación en campo. |
| `src/map/projection.ts` | Proyección isométrica e inversa, cámara, conversiones, límites de arrastre y zoom bajo el cursor. |
| `src/map/scene.ts` | Convierte GeoJSON a metros locales; compone suelo, fachadas, caminos, volúmenes y vegetación estilizada. Las alturas ausentes se representan con volúmenes de muestra. Un edificio se dibuja si su centro cae en la cobertura, porque algunas huellas cruzan levemente el cerco OSM. |
| `src/map/MapSurface.tsx` | Canvas de base y capa de animación, gestos, etiquetas, puntos seleccionables y área de selección por huella si hay ficha vinculada. Cambia de lado las etiquetas que se saldrían por el borde derecho y oculta las que taparían otro pin u otra etiqueta; la seleccionada se evalúa primero. |
| `src/map/MiniMap.tsx` | Plano norte arriba en SVG, recorte de cobertura, visor de cámara y acceso directo por coordenada. |
| `src/styles.css` | Diseño adaptable, paleta, escala visual, tipografía, foco y paneles. |
| `scripts/import-osm.mjs` | Descarga un recorte pequeño, normaliza vías/huellas y conserva IDs de OSM. No modifica datos en OSM ni el catálogo manual. |
| `tests/`, `e2e/` | Node Test Runner para datos, búsqueda, URL y proyección. Playwright verifica el build y los gestos en Chromium de escritorio y móvil emulado. |
| `.github/workflows/pages.yml` | Verificación en pull requests y `main`; en `main` publica `dist` en GitHub Pages. La fuente de Pages es GitHub Actions. |

El repositorio remoto usa objetos Git SHA-256 (IDs de 64 caracteres). Para otro equipo, clona el remoto con Git actualizado en lugar de inicializar un repositorio local SHA-1. `actions/checkout@v6` incluye el soporte de SHA-256 desde la versión 6.0.3.

## Flujo de datos y renderizado

`OSM → campus.geojson → proyección a metros locales → base en Canvas → paneles HTML`

`Ficha confirmada → places.json → buscador / pin → cámara y URL (?lugar=<id>)`

Los ocho giros comparten la misma geometría. La base del ángulo y tema actuales se regenera cuando cambian esas dos opciones, no para cada gesto. El movimiento y zoom reutilizan ese bitmap, con interpolación de píxeles desactivada. La capa de animación tiene su propio Canvas y se puede apagar. El minimapa lleva el estado inverso de la proyección al plano norte arriba. Atribución y enlaces de fuentes son texto HTML.

## Contrato del directorio

Un lugar tiene `id` estable en minúsculas con guiones, `name`, `category` (`Entrada`, `Facultad`, `Académico`, `Administración`, `Servicio` o `Espacio común`), `aliases`, `position: [longitud, latitud]`, `description`, `source` y `featureId` opcional. Un `featureId` enlaza una geometría OSM, no el nombre público del lugar. Para un punto, se usa la coordenada del nodo. Para una ficha asociada a la huella de un edificio, `position` va dentro de la huella; la próxima extensión podrá separar el punto de etiqueta de la ubicación de sus entradas. Un lugar puede tener pin antes de tener modelo confirmado. No se publican fichas de edificios sin identificar.

## Próximas extensiones

- **Dibujo:** si crece el área, revisar rendimiento antes de precalcular más vistas. Si se incorpora otra procedencia para alturas o arte, guardarla aparte de la instantánea OSM y documentar licencia y método de verificación.
- **Navegación:** agregar entradas y un grafo peatonal ya verificado; no interpretar una vía dibujada, un tono o `access=private` como indicación de recorrido público.
- **Aulas y disponibilidad:** el renderizador consume geometría y estados del visor. Añadir un cliente de datos independiente cuando exista API; esta aportará catálogos `edificio → piso → aula`, consulta y horarios. Reutilizar el ID del edificio, mantener un directorio estático si el servicio falla y mostrar fuente y frescura de disponibilidad. Las credenciales y la integración institucional vivirán en un servicio externo a GitHub Pages.
