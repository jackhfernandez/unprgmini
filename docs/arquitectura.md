# Arquitectura

Vite genera un sitio estático. El visor es una única página en `/unprgmini/`. El navegador recibe el catálogo y la geometría incluidos en el build. Reimportar datos OSM requiere red solo en el equipo de desarrollo.

| Ruta | Responsabilidad |
| --- | --- |
| `src/App.tsx` | Estado de selección, cámara y controles; búsqueda, fichas, modalidad de recorrido y exploración libre, ayuda, accesibilidad, selector de tema, URL e historial. |
| `src/domain/campus.ts` | Tipos de los datos, búsqueda normalizada y enlaces directos. Independiente de Canvas y React. |
| `src/data/campus.ts` | Carga local de la geometría y el directorio. Define la cobertura editorial del dibujo; hoy es el perímetro OSM completo. |
| `src/data/campus.geojson` | Instantánea GeoJSON WGS84 (longitud, latitud). No editar a mano; se puede regenerar con `npm run data:osm`. |
| `src/data/places.json` | Directorio editado a mano. Cada ficha muestra su fuente y aclara si la identificación local está pendiente de confirmación en campo. |
| `src/data/landmarks.ts` | Perfiles de fachada y alturas orientativas para el dibujo, independientes de la instantánea OSM; `plan: 'z'` marca los pabellones en Z. Referencias de la puerta y la Plaza del Saber; la plaza se ubica en el centro del sendero circular de la rotonda (OSM 1209870952). También guarda el paradero de buses, la carpa azul de su entrada, los árboles aproximados del entorno del paradero y un quiosco cerrado sin ficha. `splitBuildings` reemplaza en el dibujo una huella OSM por varias partes con el mismo ID y `buildingPassages` dibuja el paso pavimentado entre ellas. `walkwayPlants` y `walkwayKiosk` son los arbustos del sendero y el quiosco pequeño junto a los edificios `708346935`, `708346936` y `708346938`; `hedgedFootways` indica los tramos de sendero con arbustos frente a los edificios. `parkPaths`, `virginShrine` y `drinkingFountain` dibujan el parque de la Virgencita; `removedBuildings` lista las huellas OSM que ya no son edificios y no se dibujan. |
| `src/map/pavilion.ts` | Plano de un pabellón en Z a partir de su huella: ejes locales, cuello con el pasillo de planta baja y posición de las dos escaleras de ida y vuelta. Sin Canvas, para poder probarlo. |
| `src/map/projection.ts` | Proyección isométrica e inversa, cámaras, límites de arrastre, zoom bajo el cursor y bandas de densidad del raster. |
| `src/map/scene.ts` | Prepara la escena y dibuja el mapa contextual, la maqueta en isla y la Radiografía. Unifica el trazado visible de vías para el mapa y el minimapa, excluye las vías y huellas de las ubicaciones de árboles, y prepara sus copas proyectadas y las siluetas de edificios. Aplica perfiles de fachada, distingue las galerías de patio del exterior en los pabellones en Z y dibuja su pasillo y escaleras. Prevalece la altura OSM si existe. Reparte los arbustos de `hedgedFootways` cada 3,2 m, solo donde hay un edificio a menos de 8 m del eje. Los arbustos de los senderos y el quiosco pequeño se intercalan con los edificios según la profundidad de sus bases (`propSlots`). `passages` añade a la exploración los pasos entre edificios, los caminos del parque y los senderos deportivos; las fichas siguen usando `streets` (OSM). El monumento de la Plaza del Saber, el altar y el bebedero se ordenan por profundidad con los árboles. |
| `src/map/models.ts` | Modelos 3D de bajo polígono: sedán, mototaxi, combi, bus universitario, peatones (~1,74 m) con ciclo de caminata y ciclista de exploración. Proyecta los modelos con la misma cámara que los edificios y dibuja los faros nocturnos. |
| `src/map/sprites.ts` | Paletas deterministas, elección de variante y muestreo de rutas por distancia o en bucle. `shuttleDistance` calcula el frenado, la parada y la salida del bus universitario. |
| `src/map/traffic.ts` | Rutas de los vehículos, peatones ambientales y bus de recojo. Define la misma marcha para peatones, explorador y equipos que van al paradero. |
| `src/map/route.ts` | Calcula recorridos de las fichas sobre tramos OSM conectados, con filtros por modalidad. Para explorar conecta además los senderos dibujados y el área transitable de llegada, y encaja los destinos fuera de la red en el tramo alcanzable más próximo. |
| `src/map/sports.ts` | Obtiene los ejes de las canchas y calcula equipos, posiciones y pelota. Vóley usa 6 contra 6 y pases altos; las losas numeradas y el Coliseo usan 5 contra 5. En el Coliseo la pelota sigue un arco de tiro y cae por el aro. |
| `src/map/sportsPickup.ts` | Programa los partidos por turno y usa el reloj del bus de recojo para coordinar la salida de jugadores, la fila y la subida por la puerta delantera derecha. |
| `src/map/sportLandmarks.ts` | Modelos de las gradas, muros, pórtico y canastas del Coliseo, y del muro turquesa junto a vóley. Comparte el punto de salida por el portón con la animación. Los modelos generan siluetas para ocluir actores; sus alturas son de dibujo. |
| `src/map/MapSurface.tsx` | Canvas de base y capa de animación con la misma cámara y escala; gestos, oclusión de actores por copas y edificios, etiquetas, pines y selección por huella. Una huella partida (`splitBuildings`) se selecciona y se resalta con todas sus partes. Los actores se ocultan también tras los arbustos de los senderos. Las etiquetas empiezan desactivadas (`labels` en `App.tsx`); así solo se renderiza el pin del lugar seleccionado. |
| `src/map/MiniMap.tsx` | Plano norte arriba en SVG con la red vial compartida, el recorrido actual y el visor de cámara. |
| `src/styles.css` | Diseño adaptable, paleta, escala visual, tipografía, foco y paneles. |
| `scripts/import-osm.mjs` | Descarga un recorte pequeño, normaliza vías/huellas y conserva IDs de OSM. No modifica datos en OSM ni el catálogo manual. |
| `docs/levantamientos/` | CSV editoriales con el índice de las fotos locales y las observaciones enlazadas al directorio y a OSM. El visor incorpora sus resultados por medio de `places.json` y `landmarks.ts`. |
| `tests/`, `e2e/` | Node Test Runner para datos, búsqueda, URL, proyección, pabellones, rutas y modelos de carros y peatones. Playwright verifica el build, la animación y los gestos en Chromium de escritorio y móvil emulado. |
| `.github/workflows/pages.yml` | Verificación en pull requests y `main`, fusión automática de PR internos y publicación de `dist` en GitHub Pages desde `main`. |

El repositorio remoto usa objetos Git SHA-256 (IDs de 64 caracteres). Para otro equipo, clona el remoto con Git actualizado en lugar de inicializar un repositorio local SHA-1. `actions/checkout@v6` incluye el soporte de SHA-256 desde la versión 6.0.3.

El ruleset `Aprobar-merge` protege `main`: exige que el PR esté al día y que pase `verify`. Después de `verify`, el workflow fusiona los PR listos que salen de ramas del propio repositorio, comprobando que el commit siga siendo el que se verificó. Los borradores esperan hasta quedar listos y los PR de forks se fusionan manualmente. Tras una fusión automática, el workflow solicita la publicación en `main` con `workflow_dispatch`, porque una fusión con `GITHUB_TOKEN` no dispara el evento de `push` para Actions.

## Flujo de datos y renderizado

`OSM → campus.geojson → proyección a metros locales → base en Canvas → paneles HTML`

`Ficha → places.json → buscador y URL (?lugar=<id>) → pin y cámara si existe una posición comprobada`

Los ocho giros comparten geometría. La base se regenera al cambiar el ángulo, tema, modo, recorrido o banda de densidad (`1.5`, `2.4`, `3.5` píxeles por unidad de proyección, con un máximo de 4,6 millones de píxeles por bitmap). El suelo, las vías y el recorrido se pintan debajo de los edificios. Las orillas de las calles se dibujan antes de sus rellenos para que los cruces no queden cortados por bordes. En la Plaza del Saber un solo anillo peatonal OSM rodea el conjunto del monumento y las palmeras; el perímetro exterior se conserva como suelo de la plaza y como conexión entre vías.

Los vehículos, peatones y jugadores usan la misma proyección y escala de zoom, con personas a escala realista (~1,74 m, por debajo de un piso de 3,6 m y por encima del techo de un sedán). Se ordenan por el punto de apoyo y se ocultan tras copas y siluetas de edificios. Cada vuelta del bus de recojo abre un turno de dos o tres partidos entre las cinco canchas. Los partidos terminan escalonados: los mismos jugadores salen por el recorrido anotado, mantienen sus uniformes, esperan en la fila y suben uno a uno por la puerta delantera derecha. La ruta actual del bus entra por Av. Huamachuco, recoge junto al almacén deportivo y regresa por la misma entrada. El cuadrángulo transitable junto al Coliseo (`busArrivalArea`, en `landmarks.ts`) reserva el paradero de llegada; su recorrido vehicular queda pendiente. Los tiempos de partidos y bus son ambientación.

**Caminar** y **Bicicleta** son controles de exploración de la maqueta, independientes de los recorridos orientativos de las fichas. Un toque, clic o flecha sigue los senderos conectados y las superficies transitables; los dos modos avanzan a 1,65 m/s, como los peatones y los equipos camino al bus. Se puede entrar y mover libremente dentro del cuadrángulo. Los recortes contra edificios y canchas impiden atravesar sus huellas. Con Animación apagada, el explorador se actualiza sin transición y la escena deportiva queda pausada. Radiografía conserva las superficies y marcas de las canchas y oculta la red, los volúmenes deportivos, los jugadores y la cola.

## Contrato del directorio

Un lugar tiene `id` estable en minúsculas con guiones, `name`, `category`, `aliases`, `description` y `source`. `position: [longitud, latitud]` y `featureId` se pueden omitir: una ficha ya identificada, como Arquitectura, puede existir sin pin ni huella adjudicada. Si hay `featureId`, su posición debe corresponder a ese punto o caer dentro del polígono; no representa necesariamente una puerta.

## Próximas extensiones

- **Dibujo:** si crece el área, revisar rendimiento antes de precalcular más vistas. Si se incorpora otra procedencia para alturas o arte, guardarla aparte de la instantánea OSM y documentar licencia y método de verificación.
- **Navegación:** los recorridos a pie son orientativos. Validar entradas, cruces, restricciones, sentidos ciclistas y accesibilidad en campo antes de añadir indicaciones o la guía «Primer día». El selector de bicicleta solo usa vías con permiso ciclista explícito o ciclovías identificadas; por ahora no hay conexión confirmada desde la puerta.
- **Aulas y disponibilidad:** el renderizador consume geometría y estados del visor. Añadir un cliente de datos independiente cuando exista API; esta aportará catálogos `edificio → piso → aula`, consulta y horarios. Reutilizar el ID del edificio, mantener un directorio estático si el servicio falla y mostrar fuente y frescura de disponibilidad. Las credenciales y la integración institucional vivirán en un servicio externo a GitHub Pages.
