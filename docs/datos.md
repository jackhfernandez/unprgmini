# Datos del campus y cómo colaborar

## Fuentes y cobertura

| Fuente | Uso |
| --- | --- |
| [OpenStreetMap: perímetro UNPRG](https://www.openstreetmap.org/way/1022180911) | Fuente de geometría. La instantánea del 16 de diciembre de 2026 contiene 83 huellas interiores o limítrofes según el filtro del importador; se dibujan todas, porque su centro cae dentro del perímetro. Es un inventario de geometría, no un conteo de edificios de la universidad, ni de lugares ya verificados. |
| [OSM: puerta](https://www.openstreetmap.org/node/9427467861), [Juan XXIII](https://www.openstreetmap.org/way/89025813), [Calle 2 de Mayo](https://www.openstreetmap.org/way/91116267) | La puerta en `-6.706302, -79.9066383` (latitud, longitud) es la entrada de referencia indicada por el responsable del proyecto. La etiqueta `access=private` de OSM no permite inferir horarios ni permisos de ingreso. |
| [Portal UNPRG](https://www.unprg.edu.pe/) y [contacto oficial](https://www.gob.pe/institucion/unprg/contacto-y-numeros-de-emergencias) | Contrastan la dirección y los nombres oficiales; no asignan por sí solos ubicaciones precisas a las huellas del mapa. |
| Identificación local (diciembre de 2026) | Un estudiante reconoció sobre un plano numerado de huellas OSM seis edificios del sector piloto: Rectorado, Biblioteca, Bienestar Universitario, Centro de Idiomas (dentro de un edificio cuyo nombre falta), Posgrado y el almacén de material deportivo de las canchas. Indicó también que las cinco huellas al norte de Juan XXIII (OSM 698130762, 698130766, 698130768, 698130770 y 698132474) no pertenecen a la universidad. Falta la confirmación en campo con fotos. El mismo conocimiento local describe los pabellones en Z: el cuello que une las dos barras es un pasillo abierto solo en planta baja, y en cada patio hay una escalera de ida y vuelta, simétrica a la del otro patio, frente a la mitad libre de una barra. Se sube de espaldas al pabellón hasta un descanso a media altura y se gira 180° hacia el segundo piso. Posición y medidas son arte orientativo: tramos de 1,5 m, 4,4 m de recorrido y descanso de 1,4 m. |
| [Google Maps: ficha UNPRG](https://maps.app.goo.gl/TRtgzEVu79FF5a1JA) | El enlace redirige a la ficha de la universidad. Sirve de orientación, separado del proceso de importación y dibujo. |
| `../unprgmini_resources/mapa_unprg.png` y `../unprgmini_resources/unprg-escalado.jpeg` | Dos capturas locales proporcionadas por el usuario. Ayudan a entender la extensión y qué lugares conviene levantar. Contienen elementos de Google Maps; quedan fuera del repositorio, del build y del trazado de geometrías. La segunda es una imagen procesada y no se usa para validar rótulos. |
| `../fotos_unprg/` | Fotografías propias de campo. `Screenshot_20261216-214504_Sheets.png` aporta 15 puntos en latitud, longitud. La entrada coincide a unos 2,5 m del nodo OSM, y Posgrado, Centro de Idiomas y Bienestar caen en las huellas ya identificadas. Los JPG sirven de referencia para el dibujo y se conservan en la carpeta local. |

`src/data/campus.geojson`, con datos © colaboradores de OpenStreetMap, se distribuye bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Las fotos que se publiquen tendrán crédito y permiso o licencia propios. No copies capturas de mapas ni conviertas sus trazos en datos propios.

La Plaza del Saber es una sola plaza circular en el centro de la rotonda, según la descripción local. Su pin y su dibujo usan el centro del sendero circular de OSM [1209870952](https://www.openstreetmap.org/way/1209870952), de unos 18 m de diámetro. El punto de la hoja quedaba unos 16 m al norte, sobre la calzada de la rotonda, y producía un segundo círculo. El monumento (zócalo claro con relieves, dos figuras de bronce que sostienen un libro, la U con el tumi dorado, palmeras reales y arbustos podados) es arte aproximado a partir de fotos de referencia que no se publican en el repositorio.

El recorrido de los buses de recojo de estudiantes viene de una indicación local sobre el mapa (diciembre de 2026). Entran por la vía de servicio de Av. Huamachuco al sur de Posgrado, junto a una carpa azul. Siguen las vías de servicio OSM 877805989 y 1192777256, rodean las losas en sentido horario (369938623, 1384061309, 1384061310, 1582400542, 1209870964, 1209870973 y 551192021) y paran al sur del almacén deportivo. Salen por donde entraron. La posición del paradero y de la carpa es aproximada y falta confirmarla en campo. La frecuencia del bus y la fila de espera en el paradero son solo ambientación y no representan horarios ni aforo reales.

Los árboles añadidos sobre la arena alrededor del paradero, al sur-sureste del almacén deportivo y en diagonal junto a la vía de servicio este (`osm-way-369938623`), así como el pequeño quiosco cerrado con persiana metálica bajada al noreste del almacén (entre este y el sendero `1209870965`), son arte aproximado guardado en `src/data/landmarks.ts` fuera del GeoJSON. El quiosco no tiene ficha, nombre ni horario y falta confirmarlo en campo.

Una captura anotada del visor (diciembre de 2026) indica que las huellas [`708346935`](https://www.openstreetmap.org/way/708346935) y [`708346936`](https://www.openstreetmap.org/way/708346936) son, cada una, dos edificios separados. `splitBuildings` en `src/data/landmarks.ts` las corta en su escalón; el GeoJSON no cambia. Según la misma indicación local, el paso entre las mitades es tan ancho como el sendero paralelo [`1209870877`](https://www.openstreetmap.org/way/1209870877) y se dibuja pavimentado (`buildingPassages`), sin agregarlo a los recorridos. La captura también ubica arbustos a ambos lados del sendero [`1209870876`](https://www.openstreetmap.org/way/1209870876), camino a las aulas, y un quiosco pequeño al sur de [`708346938`](https://www.openstreetmap.org/way/708346938). Además, todos los edificios que dan al tramo norte–sur de `1209870877` tienen arbustos en el borde del sendero. Las posiciones salen de registrar la captura contra la proyección del visor. Son arte aproximado y no tienen ficha. Falta confirmar en campo el tipo de vegetación y la posición del quiosco, que reutiliza el modelo con persiana del quiosco del almacén.

El directorio incluye las plazas, el Coliseo al aire libre, las tres losas numeradas, la losa de vóley, Vicerrectorado y los cuatro pabellones en Z. El pin de Pabellón 1 proviene de la hoja; para 2–4 se usa un punto interior de cada huella, en el orden este–oeste confirmado localmente. El letrero de los vicerrectorados coincide con la huella `1209870942`. La foto nueva del Rectorado confirma su letrero, pero no confirma si comparte o no el contorno del Vicerrectorado. Arquitectura se reconoce desde el patio del Pabellón 1; el punto de la hoja queda fuera de las huellas importadas, y la ficha queda sin pin.

El [perímetro OSM `369938579`](https://www.openstreetmap.org/way/369938579) de la Plaza del Saber se conserva como superficie y conexión de las vías. Los partidos en las losas son ambientación, sin atribuir horarios ni disponibilidad. El uso de vóley en la [losa `1582400540`](https://www.openstreetmap.org/way/1582400540) frente al Coliseo se basa en una indicación local, no en la animación.

El importador guarda `bicycle` cuando OSM identifica una ciclovía o permite expresamente circular en bicicleta, y `oneWayForBicycles` cuando hay sentido restringido. El visor calcula recorridos a pie orientativos sobre vías interiores conectadas. La consulta OSM del 17 de diciembre de 2026 no confirmó una conexión ciclista desde la puerta; tampoco acredita el permiso de ingreso al campus.

Para completar Arquitectura: confirmar el centro del techo o el contorno, guardar la posición en `places.json`, asociar `featureId` si la geometría está validada y añadir su perfil a `landmarks.ts`. Para Rectorado: conservar el ID de la ficha, confirmar contorno y entrada, y añadir el pin cuando se conozca la huella correcta. Los demás pendientes siguen en [tareas](tareas.md).

## Levantamiento del 17 de diciembre de 2026

- [Índice de 131 fotos (CSV)](levantamientos/2026-12-17-fotos.csv): cada fila conserva el nombre exacto del original local, una categoría y uno o más IDs de observación separados por `|`. Incluye siete fotos del centro de Lambayeque, fuera del campus.
- [Observaciones y huellas (CSV)](levantamientos/2026-12-17-observaciones.csv): enlazar `fotos.observaciones` con `observaciones.id`. `lugar_id` enlaza con `places.json` y `huella_osm` con el ID de `campus.geojson`. Las últimas dos observaciones usan fotos anteriores (Biblioteca y almacén); la columna `evidencia_previa` permite comprobarlas junto con las referencias complementarias de la hoja y las fotos de la primera visita.

Los JPG nuevos carecen de GPS en EXIF. Para asociar un elemento con una huella se compararon los letreros, la secuencia de tomas, la forma de los edificios y las referencias previas. El Pabellón 1 se reconoce por el patio y su relación con Arquitectura; el Coliseo por la placa y su entrada; Idiomas y Posgrado aparecen al fondo desde la explanada, y el Vicerrectorado se reconoce junto a su plaza. `coincide` permite usar `huella_osm`; `pendiente` conserva el nombre o una descripción sin pin, con `huella_candidata` solo como referencia de revisión. `sin_huella` se usa para referencias de entorno sin polígono asignado. Los IDs enlazan con el **objeto fotografiado**, no indican la posición de la cámara.

`niveles_visibles` registra únicamente los niveles distinguibles en el frente observado. `altura_dibujo_m` es la escala del volumen en la maqueta; una celda vacía indica que no hay dato. No se midieron alturas de edificios. Los colores se describen de forma aproximada por la iluminación de las tomas. Los CSV se comparten en GitHub; los originales y las placas como imágenes permanecen en `../fotos_unprg/`.

El Coliseo usa el contorno OSM de la cancha y las fotos de sus gradas, reja y muros de cerca de un piso (`IMG_20261217_153740345.jpg`, `IMG_20261217_153754501_HDR.jpg` e `IMG_20261217_153807127.jpg`). La maqueta usa 3,5 m de altura orientativa para los muros. El muro turquesa de los dos recuadros (`IMG_20261217_153623258.jpg`) se dibuja al sur de la losa de vóley, hacia las losas numeradas, con ubicación y dimensiones aproximadas. Ninguno de los muros cambia la geometría ni los recorridos importados.

## Qué enviar si no hay planos

**Lo más práctico es una nota o un CSV con un punto por lugar y dos fotos propias por edificio.** No hace falta JSON. Para una primera vuelta, basta con el acceso ya ubicado y cuatro lugares más. Envía:

1. **Nombre del cartel y sigla habitual.** Si una facultad usa varios pabellones, identifica cada pabellón por separado.
2. **Ubicación.** Marca en OpenStreetMap la entrada que usa la gente y comparte el enlace con el pin, o manda las coordenadas del celular tomadas en la puerta. Si sabes cuál es la huella, añade el enlace al objeto de OSM. Si no, indica un cruce o referencia.
3. **Dos fotos propias:** una de la fachada completa y otra de la entrada con el letrero. Guarda archivos con nombres como `fachada.jpg` y `entrada.jpg` en una carpeta identificable, por ejemplo `../unprgmini_resources/aportes/<lugar>/`. Incluye fecha y permiso de publicación. Evita que se distingan rostros, placas o documentos.
4. **Opcional:** pisos visibles, color del techo, entrada accesible observada y una indicación corta para llegar. Pon `sin confirmar` cuando no estés seguro. Un video corto sirve si el acceso es confuso o hay dos puertas; acompáñalo de una nota con el minuto donde se ve el acceso.

Para un único lugar, conviene mandar texto; si recorres varios, copia estos encabezados en una hoja o CSV:

```csv
nombre,sigla,pin_osm_o_coordenadas,referencia,pisos_visibles,foto_fachada,foto_entrada,fecha,publicacion
```

En un mensaje se pueden escribir coordenadas como `latitud, longitud`. Al incorporarlas al repositorio, el importador y el directorio usan **`[longitud, latitud]`**. El agente convierte la nota o el CSV al formato validado por el código y conserva la procedencia. Un dato pendiente puede anotarse como tarea sin aparecer en el visor.

## Incorporar un lugar confirmado

1. Revisar la fuente y si el pin marca la entrada, la huella o solo la zona. Verificar nombre y ubicación antes de publicar; dejar pisos y altura vacíos si no se conocen.
2. Añadir la ficha a `src/data/places.json` siguiendo la entrada existente. Si existe una huella OSM confirmada, asociar `featureId` y colocar la posición del pin dentro de ella; registrar aparte la referencia a la entrada en la descripción.
3. Si la foto tiene permiso, documentar autoría y permiso antes de añadir soporte de fotos al visor. El proyecto todavía no publica imágenes de campo.
4. Probar búsqueda, carga de la ficha, enlace directo y visibilidad en móvil. Actualizar cobertura y tablero si corresponde; el sector visual puede avanzar por separado.
