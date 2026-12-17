# Arquitectura

Vite genera un sitio estático. El visor es una única página en `/unprgmini/`. El navegador recibe el catálogo y la geometría incluidos en el build. Reimportar datos OSM requiere red solo en el equipo de desarrollo.

| Ruta | Responsabilidad |
| --- | --- |
| `src/App.tsx` | Estado de selección, cámara y controles; búsqueda, fichas, ayuda, accesibilidad, selector de tema, URL e historial. |
| `src/domain/campus.ts` | Tipos de los datos, búsqueda normalizada y enlaces directos. Independiente de Canvas y React. |
| `src/data/campus.ts` | Carga local de la geometría y el directorio. Define la cobertura editorial del dibujo; hoy es el perímetro OSM completo. |
| `src/data/campus.geojson` | Instantánea GeoJSON WGS84 (longitud, latitud). No editar a mano; se puede regenerar con `npm run data:osm`. |
| `src/data/places.json` | Directorio editado a mano. Cada ficha muestra su fuente y aclara si la identificación local está pendiente de confirmación en campo. |
| `src/data/landmarks.ts` | Perfiles de fachada y alturas orientativas para el dibujo, independientes de la instantánea OSM; `plan: 'z'` marca los pabellones en Z. Referencias de la puerta y la Plaza del Saber; la plaza se ubica en el centro del sendero circular de la rotonda (OSM 1209870952). También guarda el paradero de buses y la carpa azul de su entrada. |
| `src/map/pavilion.ts` | Plano de un pabellón en Z a partir de su huella: ejes locales, cuello con el pasillo de planta baja y posición de las dos escaleras de ida y vuelta. Sin Canvas, para poder probarlo. |
| `src/map/projection.ts` | Proyección isométrica e inversa, cámaras, límites de arrastre, zoom bajo el cursor y bandas de densidad del raster. |
| `src/map/scene.ts` | Dibuja el mapa contextual, la maqueta en isla y la radiografía. Cuando hay evidencia, aplica perfiles de fachada sobre la huella OSM. En los pabellones en Z abre el pasillo del cuello en planta baja y dibuja las escaleras de los patios como sólidos ordenados por profundidad; cada una va delante o detrás del pabellón según hacia dónde mire su fachada en cada giro. Prevalece la altura OSM si existe; las alturas para ilustración no se publican como medidas. Exporta también `buildingSilhouettes` y `isOccludedByBuildings` para ocultar carros y peatones que pasan detrás de un edificio, y delega `animatedPosition` en `sampleRoute`. |
| `src/map/models.ts` | Modelos 3D de bajo polígono dibujados con código: sedán, mototaxi y combi, y peatones con ciclo de caminata continuo. Cada modelo es una lista de bloques convexos en coordenadas locales (frente, derecha, altura) que se proyectan con `project`, igual que los edificios, así que conservan la perspectiva en cualquier rumbo y giro. Oculta las caras traseras, sombrea cada cara según su normal con la luz de las fachadas y ordena los bloques por capa y profundidad. Las piernas y los brazos oscilan en el sentido de la marcha. De noche proyecta el haz de los faros en el suelo. Incluye el bus universitario (celeste, franja azul y puertas a la derecha), el paradero y la carpa azul de la entrada de buses, que se dibujan en la base. |
| `src/map/sprites.ts` | Paletas deterministas de carros y peatones por tema, elección de variante y muestreo de rutas a velocidad constante con desplazamiento de carril. `shuttleDistance` programa el bus: crucero, frenado hasta el paradero, espera, arranque y salida, y lo oculta hasta la vuelta siguiente. Sin dependencia del DOM. |
| `src/map/MapSurface.tsx` | Canvas de base y capa de animación, gestos, etiquetas, puntos seleccionables y área de selección por huella si hay ficha vinculada. Cambia de lado las etiquetas que se saldrían por el borde derecho y oculta las que taparían otro pin u otra etiqueta; la seleccionada se evalúa primero. Con las etiquetas desactivadas solo se renderiza el pin del lugar seleccionado, que conserva su nombre. |
| `src/map/MiniMap.tsx` | Plano norte arriba en SVG con red vial y caminos, visor de cámara y acceso directo por coordenada. |
| `src/styles.css` | Diseño adaptable, paleta, escala visual, tipografía, foco y paneles. |
| `scripts/import-osm.mjs` | Descarga un recorte pequeño, normaliza vías/huellas y conserva IDs de OSM. No modifica datos en OSM ni el catálogo manual. |
| `tests/`, `e2e/` | Node Test Runner para datos, búsqueda, URL, proyección, pabellones, rutas y modelos de carros y peatones. Playwright verifica el build, la animación y los gestos en Chromium de escritorio y móvil emulado. |
| `.github/workflows/pages.yml` | Verificación en pull requests y `main`, fusión automática de PR internos y publicación de `dist` en GitHub Pages desde `main`. |

El repositorio remoto usa objetos Git SHA-256 (IDs de 64 caracteres). Para otro equipo, clona el remoto con Git actualizado en lugar de inicializar un repositorio local SHA-1. `actions/checkout@v6` incluye el soporte de SHA-256 desde la versión 6.0.3.

El ruleset `Aprobar-merge` protege `main`: exige que el PR esté al día y que pase `verify`. Después de `verify`, el workflow fusiona los PR listos que salen de ramas del propio repositorio, comprobando que el commit siga siendo el que se verificó. Los borradores esperan hasta quedar listos y los PR de forks se fusionan manualmente. Tras una fusión automática, el workflow solicita la publicación en `main` con `workflow_dispatch`, porque una fusión con `GITHUB_TOKEN` no dispara el evento de `push` para Actions.

## Flujo de datos y renderizado

`OSM → campus.geojson → proyección a metros locales → base en Canvas → paneles HTML`

`Ficha → places.json → buscador y URL (?lugar=<id>) → pin y cámara si existe una posición comprobada`

Los ocho giros comparten geometría. La base se regenera cuando cambia el ángulo, tema, modo o banda de densidad (`1.5`, `2.4`, `3.5` píxeles por unidad de proyección antes del límite, con un máximo de 4,6 millones de píxeles por bitmap). Mientras no se cruce una banda, el gesto reutiliza el bitmap sin suavizado. Las bandas cercanas agregan trazos de fachada que no aparecen en las lejanas. Los vehículos y peatones decorativos se dibujan en otro Canvas como modelos 3D de bajo polígono (`src/map/models.ts`) proyectados en cada cuadro, más un bus universitario que entra por Av. Huamachuco, rodea las losas, se detiene en el paradero y sale por la misma entrada (una vuelta cada tres minutos, como ambientación; no es un horario). Todos se ordenan por profundidad vertical y se ocultan detrás de las siluetas proyectadas de los edificios; se detienen en Radiografía y con movimiento reducido. La selección se superpone al mapa sin volver a dibujar la base.

## Contrato del directorio

Un lugar tiene `id` estable en minúsculas con guiones, `name`, `category`, `aliases`, `description` y `source`. `position: [longitud, latitud]` y `featureId` se pueden omitir: una ficha ya identificada, como Arquitectura, puede existir sin pin ni huella adjudicada. Si hay `featureId`, su posición debe corresponder a ese punto o caer dentro del polígono; no representa necesariamente una puerta.

## Próximas extensiones

- **Dibujo:** si crece el área, revisar rendimiento antes de precalcular más vistas. Si se incorpora otra procedencia para alturas o arte, guardarla aparte de la instantánea OSM y documentar licencia y método de verificación.
- **Navegación:** agregar entradas y un grafo peatonal ya verificado; no interpretar una vía dibujada, un tono o `access=private` como indicación de recorrido público.
- **Aulas y disponibilidad:** el renderizador consume geometría y estados del visor. Añadir un cliente de datos independiente cuando exista API; esta aportará catálogos `edificio → piso → aula`, consulta y horarios. Reutilizar el ID del edificio, mantener un directorio estático si el servicio falla y mostrar fuente y frescura de disponibilidad. Las credenciales y la integración institucional vivirán en un servicio externo a GitHub Pages.
