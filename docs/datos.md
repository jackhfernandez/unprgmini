---
title: Datos del campus y cómo colaborar
owner: jackhfernandez
sources:
  - src/data/**
  - scripts/**
  - docs/levantamientos/**
verified: TBD
status: draft
---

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
| `../unprg_fotos_ubicacion/` | Segundo recorrido fotográfico. Incluye el plano señalizado del campus, letreros, fachadas, rampas y rebajes, además de tomas del espacio público de Lambayeque. Se publican metadatos seleccionados y observaciones, sin los originales. |

`src/data/campus.geojson`, `src/data/lambayeque.geojson` y las huellas OSM del plano numerado usan datos © colaboradores de OpenStreetMap bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/); la licencia [MIT](../LICENSE) del código no los cubre. Las fotos que se publiquen tendrán crédito y permiso o licencia propios. No copies capturas de mapas ni conviertas sus trazos en datos propios.

La Plaza del Saber es una sola plaza circular en el centro de la rotonda, según la descripción local. Su pin y su dibujo usan el centro del sendero circular de OSM [1209870952](https://www.openstreetmap.org/way/1209870952), de unos 18 m de diámetro. El punto de la hoja quedaba unos 16 m al norte, sobre la calzada de la rotonda, y producía un segundo círculo. El monumento (zócalo claro con relieves, dos figuras de bronce que sostienen un libro, la U con el tumi dorado, palmeras reales y arbustos podados) es arte aproximado a partir de fotos de referencia que no se publican en el repositorio.

El recorrido de los buses de recojo de estudiantes viene de una indicación local y su corrección sobre el mapa (diciembre de 2026). No ingresan por la Puerta de Posgrado en Av. Huamachuco (`osm-way-1188723895`); entran por el acceso sur sobre la Panamericana Norte (1N, `osm-way-1188723894`), bordean el sector sur por `369938623` y `1384061310`, rodean las losas en sentido horario (`1582400542`, `1209870964`, `1209870973`, `551192021` y `369938623`) y paran al sur del almacén deportivo. Salen continuando hacia el sur por `369938623` y el mismo acceso `1188723894` hacia la Panamericana Norte. Tanto la Puerta de Posgrado (`posgradoGate`) como la portada del acceso sur de buses (`busGate`) y el paradero (`busStop`) son arte aproximado guardado en `src/data/landmarks.ts`, fuera del GeoJSON, con medidas pendientes de confirmación en campo. La frecuencia del bus y la fila de espera en el paradero son solo ambientación y no representan horarios ni aforo reales.

La captura anotada por el usuario aporta el recorrido de los jugadores: las salidas de las tres losas numeradas, la losa de vóley y el portón del Coliseo convergen en el cruce junto a vóley; de ahí bordean el quiosco y llegan al paradero de **recojo** cerca del almacén. El cuadrángulo anotado junto al Coliseo se guarda en `src/data/landmarks.ts` como `busArrivalArea`: se puede recorrer por dentro y es el futuro paradero de **llegada**. Queda pendiente el recorrido del bus hasta ese cuadrángulo. El contorno y los senderos son aproximaciones de la maqueta derivados de la captura; se guardan como coordenadas `[longitud, latitud]`, separados de OSM y de los recorridos orientativos de las fichas.

Los árboles añadidos sobre la arena alrededor del paradero, al sur-sureste del almacén deportivo y en diagonal junto a la vía de servicio este (`osm-way-369938623`), así como el pequeño quiosco cerrado con persiana metálica bajada al norte del almacén (entre este, la losa de vóley y el sendero `1209870965`), son arte aproximado guardado en `src/data/landmarks.ts` fuera del GeoJSON. El quiosco no tiene ficha, nombre ni horario y falta confirmarlo en campo.

Una captura anotada del visor (diciembre de 2026) indica que las huellas [`708346935`](https://www.openstreetmap.org/way/708346935) y [`708346936`](https://www.openstreetmap.org/way/708346936) son, cada una, dos edificios separados. `splitBuildings` en `src/data/landmarks.ts` las corta en su escalón; el GeoJSON no cambia. Según la misma indicación local, el paso entre las mitades es tan ancho como el sendero paralelo [`1209870877`](https://www.openstreetmap.org/way/1209870877) y se dibuja pavimentado (`buildingPassages`). Forma parte de la exploración de la maqueta. La captura también ubica arbustos a ambos lados del sendero [`1209870876`](https://www.openstreetmap.org/way/1209870876), camino a las aulas, y un quiosco pequeño al sur de [`708346938`](https://www.openstreetmap.org/way/708346938). Además, todos los edificios que dan al tramo norte–sur de `1209870877` tienen arbustos en el borde del sendero. Las posiciones salen de registrar la captura contra la proyección del visor. Son arte aproximado. El quiosco reutiliza el modelo con persiana del almacén y tiene ficha tras la corrección local; falta confirmar en campo su posición y el tipo de vegetación.

Otra captura anotada (diciembre de 2026) ajusta el parque frente a la Biblioteca, el área verde [`1582400545`](https://www.openstreetmap.org/way/1582400545) de la ficha `plaza-virgencita`. Los caminos forman una cruz con una explanada redonda en el centro, donde está el pequeño altar de la Virgen: una vitrina sobre pedestal, como describe la observación del levantamiento. Otro camino sigue el borde este hasta el bebedero. La huella [`1209870977`](https://www.openstreetmap.org/way/1209870977) se registró como edificio porque tenía un toldo; según la indicación local hoy solo hay un bebedero más pequeño, así que `removedBuildings` la saca del dibujo y `drinkingFountain` lo ubica en su extremo oeste. El GeoJSON no cambia. Los caminos, la explanada y ambos modelos son arte aproximado. El pin de la ficha conserva su coordenada de campo, unos 5 m al oeste del altar.

El directorio incluye las plazas, el Coliseo al aire libre, las tres losas numeradas, la losa de vóley, Vicerrectorado y los cuatro pabellones en Z. El pin de Pabellón 1 proviene de la hoja; para 2–4 se usa un punto interior de cada huella, en el orden este–oeste confirmado localmente. El nuevo levantamiento confirma que Rectorado y Vicerrectorado comparten la huella `1209870942`; el plano los reúne en el número 18 y las fotos muestran sus entradas. Arquitectura se reconoce desde el Pabellón 1 y el pasaje al sur; se dibuja con un contorno orientativo de campo, independiente de OSM.

El [perímetro OSM `369938579`](https://www.openstreetmap.org/way/369938579) de la Plaza del Saber se dibuja como calzada alrededor del sendero peatonal. Los partidos en las losas y el básquet en el Coliseo son ambientación, sin atribuir horarios ni disponibilidad. El uso de vóley en la [losa `1582400540`](https://www.openstreetmap.org/way/1582400540) frente al Coliseo se basa en una indicación local, no en la animación.

El importador guarda `bicycle` cuando OSM identifica una ciclovía o permite expresamente circular en bicicleta, y `oneWayForBicycles` cuando hay sentido restringido. El visor calcula recorridos a pie orientativos sobre vías interiores conectadas. La consulta OSM del 17 de diciembre de 2026 no confirmó una conexión ciclista desde la puerta; tampoco acredita el permiso de ingreso al campus.

Falta medir el contorno y la altura de Arquitectura. Los demás pendientes siguen en [tareas](tareas.md).

## Levantamiento del 17 de diciembre de 2026

- [Índice de 131 fotos (CSV)](levantamientos/2026-12-17-fotos.csv): cada fila conserva el nombre exacto del original local, una categoría y uno o más IDs de observación separados por `|`. Incluye siete fotos del centro de Lambayeque, fuera del campus.
- [Observaciones y huellas (CSV)](levantamientos/2026-12-17-observaciones.csv): enlazar `fotos.observaciones` con `observaciones.id`. `lugar_id` enlaza con `places.json` y `huella_osm` con el ID de `campus.geojson`. Las últimas dos observaciones usan fotos anteriores (Biblioteca y almacén); la columna `evidencia_previa` permite comprobarlas junto con las referencias complementarias de la hoja y las fotos de la primera visita.

Los JPG nuevos carecen de GPS en EXIF. Para asociar un elemento con una huella se compararon los letreros, la secuencia de tomas, la forma de los edificios y las referencias previas. El Pabellón 1 se reconoce por el patio y su relación con Arquitectura; el Coliseo por la placa y su entrada; Idiomas y Posgrado aparecen al fondo desde la explanada, y el Vicerrectorado se reconoce junto a su plaza. `coincide` permite usar `huella_osm`; `pendiente` conserva el nombre o una descripción sin pin, con `huella_candidata` solo como referencia de revisión. `sin_huella` se usa para referencias de entorno sin polígono asignado. Los IDs enlazan con el **objeto fotografiado**, no indican la posición de la cámara.

`niveles_visibles` registra únicamente los niveles distinguibles en el frente observado. `altura_dibujo_m` es la escala del volumen en la maqueta; una celda vacía indica que no hay dato. No se midieron alturas de edificios. Los colores se describen de forma aproximada por la iluminación de las tomas. Los CSV se comparten en GitHub; los originales y las placas como imágenes permanecen en `../fotos_unprg/`.

El Coliseo usa el contorno OSM de la cancha y las fotos de sus gradas, reja y muros de cerca de un piso (`IMG_20261217_153740345.jpg`, `IMG_20261217_153754501_HDR.jpg` e `IMG_20261217_153807127.jpg`). La maqueta usa 3,5 m de altura orientativa para los muros. El muro turquesa de los dos recuadros (`IMG_20261217_153623258.jpg`) se dibuja al sur de la losa de vóley, hacia las losas numeradas, con ubicación y dimensiones aproximadas. Ninguno de los muros cambia la geometría ni los recorridos importados.

## Levantamiento del 19 de diciembre de 2026

- [Metadatos EXIF de 334 fotos](levantamientos/2026-12-19-metadatos.csv): archivo, fecha local, tamaño, orientación, latitud/longitud de la cámara, altitud, hora UTC y método de ubicación si constan en EXIF. Se excluyeron seis capturas de actividad. `CELLID` figura en 291 fotos, `GPS` en 42 y `FUSED` en una; solo hay 60 pares de coordenadas distintos. La precisión no es conocida y la altitud del teléfono no es la de un edificio. El exportador aplica un recorte explícito del campus y el entorno fotografiado.
- [Observaciones del levantamiento](levantamientos/2026-12-19-observaciones.csv): separa fachadas, pisos visibles, colores, cubiertas y accesos observados de la ubicación. `fotos` enlaza a `foto_id` separando IDs con `|`; `referencia_17_diciembre` enlaza el inventario previo. El plano señalizado fotografiado (`F075`) aporta nombres y ubicaciones relativas; no se republica su imagen.
- [Plano SVG numerado](levantamientos/plano-huellas-numeradas.svg), [registro por huella](levantamientos/numeracion-huellas.csv) y [CSV respondido por el colaborador](levantamientos/Codigos_y_Nombres_Huellas_UNPRG_llenado.csv). Se puede responder «H084 = …» o usar los sufijos `A` y `B` cuando el visor representa dos bloques dentro de una misma huella OSM. Los códigos H son estables e independientes de los números del cartel del campus. Para un edificio sin huella (o la losa detrás del Comedor), sirve marcar el contorno sobre el SVG o enviar un pin OSM con dos esquinas de referencia.

El Comedor figura como número 41 en el plano señalizado y es H038 en el registro de huellas. Los bloques nuevos de la Escuela Profesional de Ingeniería en Computación e Informática, la losa y la Unidad Ejecutora de Inversiones (número 40 del cartel) tienen fichas sin pin. El conjunto en obra de `F133–F135` no tiene un rótulo que permita distinguir esas dependencias.

### Incorporación del CSV de nombres

Los nombres revisados se integran por código H. Las filas vacías quedan pendientes. H075 corresponde en el registro a la huella compartida de Rectorado y Vicerrectorado; se conserva esa asociación y «zoológico» queda como alias de la arboleda. H081 sigue retirado del dibujo, porque era un toldo: el Almacén General tiene ficha sin pin. H083 conserva la Biblioteca mientras falta delimitar la división indicada en la nota. H084 conserva el contorno aproximado de Arquitectura. «Plaza de las Banderas» sustituye a «Plaza del Vicerrectorado» y conserva su enlace.

El colaborador corrigió la ubicación del Quiosco, que vende útiles de escritorio y bebidas: es el ya dibujado junto a H015 y frente a H074, no otro frente a Electrónica. F159 muestra paredes crema, ventanales oscuros y borde amarillo en la cubierta; se actualiza el modelo sin inferir horarios ni apertura. Se retira el contorno incorrecto H085 sin reutilizar el código; la ficha conserva su ID histórico `quiosco-electronica` para no romper enlaces y usa la posición aproximada de `walkwayKiosk`. Se puede seleccionar tocando el volumen dibujado en la maqueta; los polígonos de selección proceden del mismo modelo. El Local del SUTA (H086) se reconoce al oeste de la vía, frente al extremo de la Biblioteca y con las losas al otro lado. Su referencia F280 tiene ubicación de cámara `CELLID`; se contrastó la fachada con el camino, la cancha y el tanque visibles. Las posiciones y el contorno del SUTA son aproximados y quedan por comprobar en campo.

La foto del quiosco es F159 (`IMG_20261219_105356141.jpg`, 19/12/2026 10:53:56), con EXIF `[-79.9086304, -6.7078080]` mediante `CELLID`. Esta coordenada corresponde a la cámara y tiene precisión desconocida; la posición del quiosco se basa en la indicación local y la relación entre H015 y H074. El original no se publica.

Las fichas distinguen rampas, rebajes y escalones visibles del acceso completo con silla de ruedas. La foto no mide pendientes, anchos ni continuidad entre veredas. Los puntos azules de la maqueta ubican rampas y rebajes aproximados en Arquitectura, Rectorado, Bienestar y el Coliseo. Los senderos de campo se dibujan sin alterar el grafo de recorridos de OSM. Los edificios sin un perfil asociado se muestran con colores neutros. En el entorno, OSM aporta los contornos del [Parque Infantil](https://www.openstreetmap.org/relation/1338542), la [Plaza de Armas](https://www.openstreetmap.org/relation/1337429) y la [iglesia San Pedro](https://www.openstreetmap.org/way/91235681); las fotos aportan el diseño de juegos, paseos y ornamentación.

### Segunda revisión de fachadas y arbolado

Al cruzar las tomas se toma el EXIF como posición de la cámara y se verifica qué fachada tiene enfrente. Por ejemplo, F015 conserva la misma coordenada `CELLID` de las fotos de la entrada. Los dos rótulos visibles en la toma, su posición a lados opuestos del sendero OSM `1209870937` y el plano F075 permiten identificar Entomología (`708346941`, número 49) y Microbiología (`1209870916`, número 50). En Veterinaria, el muro perimetral y el final de la vía de servicio distinguen el frente de F095–F097 (H064) del bloque con marcos verde menta. El CSV identifica H062–H064 como Veterinaria y H060 como FACEAC. El perfil verde de H063 sigue siendo aproximado. Las alturas de dibujo son orientativas. Un rótulo legible alcanza para incorporar una ficha; si no se puede relacionar con un contorno, la ficha queda sin pin.

La [huella OSM `551192085`](https://www.openstreetmap.org/way/551192085) sirve de referencia para la arboleda entre la entrada y el óvalo, frente al Vicerrectorado. Las fotos F225 y F229 confirman copas grandes, bases de tronco encaladas, césped y claros de tierra al otro lado de la calzada. El dibujo usa un contorno de campo retirado de la calzada, añade la vereda y conserva la etiqueta histórica de OSM solo como alias de búsqueda. La cantidad y posición de los árboles son aproximadas.

La Plaza de las Banderas conserva el enlace `plaza-vicerrectorado` y se ubica aproximadamente entre la Plaza del Saber y el Rectorado mediante la coordenada de campo ya registrada y el punto indicado por el colaborador. `plaza_vicerrectorado.jpg` y `plaza_vicerrectorado_01.jpg` tienen fecha EXIF del 16/12/2026, 18:39:00 y 18:40:07 respectivamente; `IMG_20261217_154036095_HDR.jpg` muestra el jardín, palmeras y mástiles, con fecha EXIF 17/12/2026 15:40:36. En los metadatos disponibles de estas tres fotos no se encontraron coordenadas GPS. La posición no es una medición del monumento: el césped, las palmeras y los mástiles son aproximaciones que deben contrastarse en campo.

El colaborador aportó una fotografía del tanque elevado con las iniciales UNPRG y señaló su posición en una captura de la maqueta, junto al Local del SUTA. Se representa con depósito cilíndrico, altura aproximada de 20 m —similar a la altura de dibujo de Arquitectura— y césped extendido hacia FICSA. La ubicación, forma y extensión son aproximaciones visuales, no medidas de campo. También se recibió otra vista del SUTA; no se ha identificado con certeza el archivo original de estas imágenes adjuntas ni se dispone de fecha o coordenadas EXIF verificables.

Para H072, H073 y H001 el colaborador indicó respectivamente cuatro, tres y dos pisos; se dibujan fachadas crema con estructura ocre y ventanas oscuras, además de árboles y césped aproximados en el entorno de FICSA. Las fotografías adicionales muestran el arbolado y otra vista del edificio nuevo de Arquitectura; no se han vinculado con certeza a archivos originales, por lo que no se atribuyen fechas ni coordenadas EXIF. Las posiciones de árboles y el contorno del césped son interpretaciones visuales y deben contrastarse en campo.

El colaborador identifica H050 (OSM 1209870909) como el Decanato de la Facultad de Medicina Humana, visible en el letrero fotografiado, y confirma sus tres pisos. La ficha anteriormente no tenía huella; ahora apunta a H050. La fachada y la posición del pin son aproximaciones. La imagen adjunta no se ha vinculado con certeza a su original; las fotos F024, F026 y F029 del inventario registran el frente y sus metadatos disponibles.

El colaborador señaló las cuatro esquinas de una losa frente a H056, al oeste de la Plaza del Saber, y corrigió su ubicación inicial errónea en la arboleda del Vicerrectorado. Según su indicación, se usó para fútbol y ahora sirve para un taller de danzas: se dibuja como cuadrángulo sin porterías ni líneas deportivas, con un sendero gráfico a la pista y bailarines de ambientación. `campo-losa-danzas` y el sendero son geometría aproximada interpretada de la captura, separada del OSM y de las rutas; deben medirse y contrastarse en el lugar. No se ha vinculado con certeza la foto adjunta a un archivo original accesible, por lo que no se dispone de fecha ni ubicación EXIF verificables.

## Casas de las calles

Las casas y edificios sencillos que bordean las calles de Lambayeque son arte de ambientación (diciembre de 2026). `scripts/repartir-casas.ts` los repartió una vez sobre los ejes viales de OSM y el resultado quedó fijo en `src/data/casas.ts`; su posición, número, pisos, alturas y colores son inventados y no proceden de huellas de OSM, fotos ni mapas de terceros. Por indicación local, las fachadas llevan colores variados y los lados que no dan a la calle casi siempre se dejan en ladrillo sin tarrajear. Por eso no tienen ficha ni aparecen en la Radiografía. Falta contrastar en campo qué tramos no están construidos, sobre todo en la vía sin nombre al oeste del campus ([`91290044`](https://www.openstreetmap.org/way/91290044)).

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
2. Añadir la ficha a `src/data/places.json`. Si existe una huella confirmada, asociar `featureId` y colocar el pin dentro de ella; registrar aparte la entrada en la descripción. Para incorporar un lote por código H, revisar la correspondencia en `src/data/huellas-identificadas.ts` y regenerar el plano y el registro.
3. Si la foto tiene permiso, documentar autoría y permiso antes de añadir soporte de fotos al visor. El proyecto todavía no publica imágenes de campo.
4. Probar búsqueda, carga de la ficha, enlace directo y visibilidad en móvil. Actualizar cobertura y tablero si corresponde; el sector visual puede avanzar por separado.

### Patio occidental

Las huellas OSM 708346933 y 708346934 reciben arte original de vestíbulo acristalado y galería, respectivamente. La panorámica de septiembre de 2021 compartida por el colaborador, quien indicó que el aspecto se mantiene, sirvió solo de referencia visual. La asignación a las huellas, las alturas gráficas y las caras ocultas son aproximadas. No se incorporaron imágenes ni geometría de Google Maps.

El colaborador identificó una imagen de la Virgen a la izquierda del vestíbulo. La hornacina de piedra se dibuja a escala ampliada con posición aproximada, sin ficha propia. Es independiente del altar de la Plaza de la Virgencita.


### Plaza del Saber, paradero y Comedor

Las panorámicas compartidas por el colaborador se usaron como referencia visual para arte original. No se incorporaron fotografías ni trazados de Google Maps. Los senderos y la calzada de la plaza proceden de OSM. Las veredas junto a las vías 1181202671 y 1582400543 y los dos cruces de la animación son aproximaciones gráficas, sin confirmación de señalización o accesibilidad.

El paradero de recojo conserva su ubicación local y tiene dos cubiertas, paneles claros y baranda azul. El CSV confirma el Comedor en H038 (OSM 1209870897), cuyo frente largo sobre Emiliano Niño coincide con el número 41 del cartel. Las tres fotos nocturnas adjuntas (`WhatsApp Image 2026-12-19 at 9.50.22 PM.jpeg`, `WhatsApp Image 2026-12-19 at 9.50.22 PM (1).jpeg` y `WhatsApp Image 2026-12-19 at 9.50.23 PM.jpeg`) no conservan GPS EXIF. El rótulo sobre el acceso acristalado, los cuerpos grises, los peldaños y las celosías se cotejaron en las tomas frontales y oblicuas y sirvieron de referencia para el dibujo. Las fotos quedan en el archivo local.

Según la indicación del colaborador, en la hora del almuerzo un grupo limitado de estudiantes sale por el portón cercano al Comedor y hace fila para entrar. El portón (`comedorGate`) se ubica donde el sendero OSM 1209870923 cruza el cerco hacia Emiliano Niño, junto a la esquina oeste del edificio. Son arte aproximado la vereda de concreto que recorre la fachada desde ese portón, el tramo sin muro frente a ella y el paso por suelo abierto que la animación usa para llegar desde el sendero OSM 1209870884 (`comedorApproach`). Falta confirmar en campo el uso del portón. La fila de doce personas, su ritmo y su hora son ambientación; no describen el horario ni el cupo del beneficio.

### Frente ocre de Medicina Veterinaria

La observación F095 del 19 de diciembre y la panorámica compartida por el colaborador distinguen el bloque rotulado de tres niveles de los edificios verde claro del entorno. El colaborador confirmó que la vegetación sigue como en la referencia. El panel ocre, los marcos crema, el jardín, la palmera baja, los árboles altos y los arbustos rojizos son arte original aproximado. No se incorporan imágenes ni trazados de Google Maps.

El CSV confirma Veterinaria en H064 (OSM 1209870924) junto a la vía 498416241. El plano señala varios bloques de la facultad con el número 37. La ficha conserva su ID y gana un pin; las veredas del dibujo quedan fuera del cálculo de rutas.

### Esquina de Medicina Humana

El colaborador confirmó la vigencia de la panorámica de octubre de 2021. Se consultó también la vista satelital como referencia visual para distinguir los volúmenes y el arbolado. El dibujo usa las huellas de OpenStreetMap y arte propio, sin incorporar imágenes ni calcar geometría de Google Maps.

La fachada ocre con emblema se representa en H042, el bloque bajo con un mural original en H041 y el edificio crema con cubierta roja en H054. El CSV identifica H041 y H042 como Medicina Humana y H054 como Auditorio Francisco Aguinaga. La ficha del Decanato sigue sin pin. El número 43 del plano del campus agrupa varias huellas y el emblema de la facultad no identifica por sí solo la oficina. El busto, el quiosco de copias, las veredas y las plantas son aproximaciones de ambientación.

### Color y patio de los pabellones

El colaborador indicó que los cuatro pabellones en Z son actualmente amarillos. La panorámica de agosto de 2021 muestra la pintura anterior y se consultó solo como referencia de los antepechos, las ventanas altas, las puertas y el mobiliario. El dibujo conserva las huellas OSM y las observaciones históricas de campo. No se incorporaron imágenes ni trazados de Google Maps.

### Hospital, mercado, Metro y paradero a Chiclayo

Servicios útiles para estudiantes, revisados el 26 de diciembre de 2026:

| Lugar | Geometría | Fuente |
| --- | --- | --- |
| Hospital Provincial Docente Belén de Lambayeque | Lote OSM `704106918` | [OpenStreetMap](https://www.openstreetmap.org/way/704106918), con dirección y etiqueta de emergencia |
| Mercado Modelo | Lote OSM `622445680` | [OpenStreetMap](https://www.openstreetmap.org/way/622445680) |
| Metro | Huella OSM `708346905` y nodo `5517572321` | [OpenStreetMap](https://www.openstreetmap.org/node/5517572321) |
| Paradero «Micros a Chiclayo» | Nodo OSM `6450783586`, de 2019; el andén es de dibujo | [OpenStreetMap](https://www.openstreetmap.org/node/6450783586) |

También se agregaron las dos calzadas de la avenida Cáceres (`91014067` y `91014077`), que bordean el hospital; la segunda se recortó en el nodo `11038173290` para que ambas terminen juntas. Los pabellones y las naves se interpretaron de una vista satelital, solo como referencia visual. Las alturas, los toldos, la ambulancia y el micro son de dibujo, y Metro no lleva logotipo. El frente de Metro se retira unos 3 m de su huella porque la Panamericana se dibuja más ancha. Faltan fotos de las fachadas y confirmar en campo el paradero y los horarios, que por eso no aparecen en las fichas.

La jardinera con farola, el cuadro de árboles y las bancas de concreto se representan de forma aproximada en el patio entre los pabellones 1 y 2. La posición de cada elemento y el tono exacto de la pintura quedan por confirmar. Los vanos de la animación no indican el número real de aulas.

### Parque Infantil de Lambayeque

El colaborador confirmó la vigencia de la panorámica de febrero de 2025 tomada en la esquina de Junín con Emiliano Niño. También se consultó la vista satelital como referencia visual para ubicar la galería circular, la losa multiuso, las graderías de colores, la concha acústica, las jardineras y la arboleda hacia Huamachuco. El contorno sigue siendo la relación OSM 1338542 y el dibujo es arte propio. No se incorporaron imágenes ni trazados de Google Maps.

`childrenPark` guarda la composición en metros respecto al centro del recuadro del parque. Las medidas, la cantidad de árboles, el edificio de dos pisos de la esquina y la posición de los columpios y el tobogán son aproximados y quedan por confirmar en campo.

### Plaza de Armas de Lambayeque

El colaborador compartió la panorámica de julio de 2025 desde 2 de Mayo con Bolívar. También se consultó la vista satelital como referencia visual para ubicar la fuente octogonal, la explanada central, los paseos, los jardines con sardinel rojo, los árboles grandes y los obeliscos. El contorno sigue siendo la relación OSM 1337429, cuyo lado de 8 de Octubre es oblicuo. El dibujo es arte propio. No se incorporaron imágenes ni trazados de Google Maps.

`armsPlaza` guarda la composición en metros respecto al centro del recuadro. El usuario indicó que hay un obelisco en cada esquina y que los paseos diagonales desde los obeliscos al centro no existen; el dibujo conserva solo los paseos rectos. Las posiciones de los cuatro obeliscos, la cantidad y especie de los árboles, el trazado exacto de los paseos y la forma del pedestal de la fuente son aproximados.

### Iglesia San Pedro y Museo Brüning

El 26 de diciembre se revisó qué comisarías, iglesias y museos caen en el área que ya cubre el mapa. La posición sale de OpenStreetMap; el nombre y la dirección se contrastaron con otra fuente.

| Lugar | Resultado | Fuentes |
| --- | --- | --- |
| Museo Arqueológico Nacional Brüning | Dentro. Se agrega con ficha y dibujo | [Nodo OSM 633941418](https://www.openstreetmap.org/node/633941418), [Ministerio de Cultura](https://museos.cultura.pe/museos/museo-arqueol%C3%B3gico-nacional-br%C3%BCning), [ArchDaily](https://www.archdaily.com/es/774895/clasicos-de-arquitectura-museo-arqueologico-nacional-hans-heinrich-bruning-celso-prado-pastor) |
| Iglesia San Pedro | Ya tenía ficha. Se redibuja | [Vía OSM 91235681](https://www.openstreetmap.org/way/91235681) y fotos del 19 de diciembre |
| Comisaría Sectorial Lambayeque, 2 de Mayo 316 | Fuera, unas dos cuadras al norte de la última calle dibujada | Dirección en [Juntas de Norte a Sur](https://juntasdenorteasur.com/listing/comisaria-pnp-lambayeque/); no figura en OSM |
| Museo Tumbas Reales de Sipán | Fuera, al este de la Panamericana | [Nodo OSM 2916936201](https://www.openstreetmap.org/node/2916936201) |

OSM solo tiene un punto para el museo. El lote, el cubo, el pabellón de ingreso y el jardín se interpretaron a partir de fotos públicas y una vista satelital, como referencia visual; `bruningMuseum` guarda la composición en metros locales. El mural es una composición propia y simplificada, no una copia. En la iglesia, la huella OSM se dibuja como atrio y el templo se ajusta dentro, por lo que sale algo más pequeño que el real; `sanPedroTemple` guarda sus torres, naves y cúpulas. Las alturas de ambos son de dibujo. No se incorporaron imágenes ni trazados de Google Maps.

Hay iglesias evangélicas pequeñas cerca del campus que no se dibujan: no se encontró una fuente abierta que confirme su posición y su fachada.

### Muro perimetral

En la panorámica de febrero de 2025 en Juan XXIII se ve el muro del campus: cuerpo amarillo y franja beige arriba. Por indicación del colaborador, se dibuja con ese acabado en todo el perímetro OSM, incluso en los tramos que hoy tienen otro tipo de cerco. La altura de 3 m es aproximada. El muro se abre en la entrada principal, en los portones de Posgrado y de buses y donde una calle o un sendero OSM cruza el perímetro. Estas aberturas no acreditan que el acceso esté permitido.

### Fachadas a partir de panorámicas del interior

El colaborador indicó que las panorámicas 360° del interior del campus (agosto–octubre de 2021) conservan las estructuras actuales, aunque desde entonces han cambiado colores y detalles. Se recorrieron doce de esas panorámicas y la vista satelital como referencia visual. Cada vista se asignó a su huella por la posición de la cámara y el rumbo de la imagen. Con eso se dio fachada `reticula` a 23 huellas: alturas por número de pisos, pórticos menta o grises y paños crema, blancos, amarillos o menta (`body`). Los tres bloques de Ingeniería Mecánica y Eléctrica usan una panorámica de agosto de 2025 tomada desde la vía sur.

Los colores de 2021 son provisionales. Por ejemplo, en esas tomas los pabellones aparecen en menta y crema, y hoy son amarillos. Los nombres de las huellas vienen de `numeracion-huellas.csv`; las panorámicas no se usaron para identificar dependencias. No se incorporaron imágenes ni trazados de Google Maps. En tres sectores (noreste de Medicina, el borde oeste y el sur de Ingeniería Química) no había panorámica cercana, y sus huellas conservan la fachada genérica. Las fotos de 28 de Julio confirman el zócalo gris del muro perimetral.

### H066: Ciencias Biológicas

La imagen aportada por el usuario para H066 muestra un conjunto blanco y crema con un volumen de paño casi ciego, ranuras horizontales altas, un ala con vanos oscuros y un extremo crema con ventanas y lamas. El usuario confirmó que el edificio tiene tres pisos. Delante se ve un cerramiento negro temporal y material de obra. El CSV identifica la huella [OSM 1209870926](https://www.openstreetmap.org/way/1209870926) como edificio de Ciencias Biológicas sin uso; la imagen no confirma su situación actual ni sus accesos. La fachada y su orientación respecto a la huella son aproximaciones de dibujo, con altura orientativa no medida. No se incorpora la foto al repositorio.

### H067: edificio de cuatro pisos

Las dos fotos aportadas para H067 muestran un edificio amarillo y blanco de cuatro pisos, según confirmó el usuario. Una fachada tiene franjas verticales de vidrio oscuro con aletas y pequeños paños blancos; la cara contigua presenta una retícula amarilla y blanca, algunas ventanas y bajantes grises. El usuario precisó que los ventanales miran a la pista: se representan en la cara sur de la huella [OSM 1209870927](https://www.openstreetmap.org/way/1209870927), junto a la vía de servicio 1384061310. La altura es orientativa. El nombre y los accesos siguen sin confirmar, por lo que no se crea ficha.

La imagen oblicua corresponde a F136 (`IMG_20261219_104746275_HDR.jpg`, 19/12/2026 10:47:46). El EXIF registra `[-79.9094086, -6.7081261]` mediante `CELLID`: posición de la cámara con precisión desconocida, no del edificio. Las fotos no se incorporan al repositorio.

### H068 y H070: sector sur

El usuario confirmó dos pisos para H068 y H070. H068 ([OSM 1209870928](https://www.openstreetmap.org/way/1209870928)) muestra un volumen amarillo y crema con un cuerpo gris sobre el acceso, un paño alto acristalado y paredes claras de ladrillo; su nombre sigue pendiente y no se crea ficha. H070 ([OSM 1209870930](https://www.openstreetmap.org/way/1209870930)) está identificado en el CSV como Ingeniería Química e Industrias Alimentarias; presenta marcos amarillos, paños crema y gris y vanos oscuros altos. Las fachadas del dibujo y su orientación son aproximadas.

Las imágenes coinciden con F137 (`IMG_20261219_104818314_HDR.jpg`, 19/12/2026 10:48:18), F138 (`IMG_20261219_104844652_HDR.jpg`, 10:48:45) y F139 (`IMG_20261219_104850315_HDR.jpg`, 10:48:50). Las tres registran `[-79.9093246, -6.7082481]` en el EXIF con método `CELLID`: posición aproximada de la cámara, no del edificio. El muro, la vía y los edificios visibles se usan junto con la identificación local para contrastar la correspondencia. Los originales permanecen fuera del repositorio.

### H013: Laboratorios de Física

El usuario confirmó tres pisos en H013A y H013B, representados como dos partes de la huella [OSM 708346936](https://www.openstreetmap.org/way/708346936). Las fotos muestran marcos amarillo ocre, paños crema y gris oscuro, vanos altos con rejas, escaleras exteriores blancas, jardines con las letras «FÍSICA» y rebajes o rampas pintados de azul. La maqueta actualiza la altura y los paños; las escaleras y los elementos del jardín quedan pendientes de ubicación precisa. Una rampa visible no confirma un recorrido accesible completo.

Las imágenes coinciden visualmente con los originales locales del 19/12/2026: F112 (`IMG_20261219_104054385.jpg`, 10:40:54), F113 (`IMG_20261219_104118723.jpg`, 10:41:19), F120 (`IMG_20261219_104307695_HDR.jpg`, 10:43:08) y F121 (`IMG_20261219_104322474_HDR.jpg`, 10:43:22). F112 registra la cámara en `[-79.9087982, -6.7067890]`, F113 en `[-79.9089279, -6.7072992]` y F120–F121 en `[-79.9088745, -6.7073721]` (longitud, latitud). Los cuatro metadatos indican `CELLID`, de precisión desconocida; F112 conserva una posición distante, por lo que no se usa como pin. La correspondencia se basa en la identificación del usuario, los rótulos y las fachadas, no en la coordenada más cercana. Los originales permanecen fuera del repositorio.

### H012: Agronomía

El usuario identifica H012A y H012B como Agronomía y confirma tres pisos. Las fotos muestran marcos amarillos, paños crema, ventanas altas con rejas, una escalera exterior gris y las letras «AGRONOMÍA» en el jardín. En las tomas del pasaje, Agronomía queda a la izquierda y FACFyM al otro lado. Se actualizan las fachadas de las dos partes de la huella [OSM 708346935](https://www.openstreetmap.org/way/708346935), se aproxima una escalera gris hacia el patio de H007 y se añaden puntos azules por las rampas observadas; no acreditan un recorrido accesible completo. Las posiciones, medidas y orientación de la escalera y las rampas quedan por confirmar; el rótulo del jardín sigue sin dibujar.

Las tres primeras imágenes coinciden con F117 (`IMG_20261219_104218169_HDR.jpg`, 19/12/2026 10:42:18), F118 (`IMG_20261219_104237598_HDR.jpg`, 10:42:37) y F119 (`IMG_20261219_104258588_HDR.jpg`, 10:42:58). Las tres registran `[-79.9088745, -6.7073721]` mediante `CELLID`, posición de cámara de precisión desconocida. Las dos tomas adicionales desde la esquina de FACFyM no se han vinculado con certeza a archivos originales; sus metadatos quedan pendientes. La asociación con H012 viene del usuario y el CSV, contrastada con el letrero y el patio. Los originales no se publican.

### H007 y patio de Agronomía

El usuario identifica H007 ([OSM 708346930](https://www.openstreetmap.org/way/708346930)) como un bloque de tres pisos frente al patio de H012. El CSV lo atribuye a Ingeniería Zootecnia. Las fotos muestran marcos amarillos, paños crema, ventanas oscuras y, al otro lado, la escalera exterior gris de Agronomía. Se añaden un árbol de copa y un pino de ramas escalonadas con posiciones y tamaños aproximados, sujetos a las restricciones de edificios y caminos del visor. No se ha determinado la especie botánica.

No se han podido vincular con certeza las tres imágenes adjuntas a sus archivos originales locales, por lo que no se dispone de metadatos verificables de esas tomas. Las coordenadas de F115–F116 corresponden a otras fotos cercanas y no se atribuyen a estas imágenes. La relación entre H007 y H012 proviene de la indicación del usuario y la comparación del patio; la posición exacta de la escalera y de los árboles queda por medir.

### H065: Ingeniería Zootecnia

El usuario identifica H065 como un edificio de cuatro pisos. Las fotos muestran marcos amarillo ocre, paños crema, ventanas oscuras y una escalera exterior de ida y vuelta con antepechos grises y cubierta blanca. El dibujo usa el retranqueo de la huella [OSM 1209870925](https://www.openstreetmap.org/way/1209870925) para representar la escalera; su posición, dimensiones y altura son aproximadas. Se observa un rebaje azul junto a la vereda, sin evidencia suficiente para calificar la accesibilidad del recorrido.

Las imágenes coinciden con F130 (`IMG_20261219_104559670_HDR.jpg`, 19/12/2026 10:46:00), F131 (`IMG_20261219_104623338_HDR.jpg`, 10:46:23) y F132 (`IMG_20261219_104650264.jpg`, 10:46:50). Los tres originales registran `[-79.9093704, -6.7077851]` (longitud, latitud) mediante `CELLID`: es una posición de cámara de precisión desconocida, no un punto del edificio. La forma de la huella, el retranqueo y el edificio en obra visible al fondo complementan la identificación del usuario. Los originales no se publican.

### H008 y H069: Ciencias Biológicas

El usuario identifica H008 ([OSM 708346931](https://www.openstreetmap.org/way/708346931)) y H069 ([OSM 1209870929](https://www.openstreetmap.org/way/1209870929)) con el conjunto donde se lee el letrero «Facultad de Ciencias Biológicas». Las fotos muestran fachadas de tres niveles visibles con marcos amarillos, paños crema y grises, ventanas altas, una escalera exterior y varias rampas o rebajes azules. Los dos puntos azules añadidos a la maqueta señalan aproximadamente elementos observados, no accesos medidos ni un recorrido accesible verificado. La ubicación exacta del rótulo y la escalera respecto de las huellas queda pendiente.

Las fotos muestran el conjunto unido, mientras que las huellas aparecen separadas; el usuario indica que esta discrepancia se repite en muchos edificios. Se conserva la geometría actual y queda pendiente revisar la conexión de H008/H069 y los demás conjuntos antes de cambiarla.

Las imágenes coinciden con F140 (`IMG_20261219_104914730_HDR.jpg`, 19/12/2026 10:49:15), F141 (`IMG_20261219_104940580_HDR.jpg`, 10:49:40) y F142 (`IMG_20261219_104944857_HDR.jpg`, 10:49:45). Los tres originales indican `[-79.9093246, -6.7082481]` mediante `CELLID`, con precisión desconocida: es una posición de cámara, no un pin de acceso. La identificación de las huellas proviene del usuario y el CSV, contrastada con el letrero y el entorno; las fotos no se incorporan al repositorio.

### H036: bloque de Arte

El usuario identifica H036 ([OSM 1209870895](https://www.openstreetmap.org/way/1209870895)) como un edificio de dos pisos y señala sus escaleras exteriores frente a H061. Las fotos muestran la fachada curva crema y amarilla, galerías acristaladas, escaleras rectas con barandas oscuras y elementos grises. La maqueta conserva la huella OSM y aproxima el emplazamiento y dimensiones de los tramos; faltan mediciones y revisión visual.

Las imágenes corresponden a F088 (`IMG_20261219_103432629.jpg`, 19/12/2026 10:34:32), F089 (`IMG_20261219_103520767_HDR.jpg`, 10:35:21) y F084 (`IMG_20261219_103345125_HDR.jpg`, 10:33:45). Las tres registran `[-79.9091568, -6.7063532]` mediante `CELLID`; es la posición aproximada de la cámara, con precisión desconocida, no una coordenada de la escalera. La huella se vincula por la indicación del usuario, la curva y la relación con H061 y el cerco. Los originales no se publican.

### H037: Oficina de Tecnología de Información

El usuario identifica H037 ([OSM 1209870896](https://www.openstreetmap.org/way/1209870896)) como un bloque de OTI de dos pisos frente a H036. La foto muestra marcos amarillos, paños crema, ventanas con carpintería clara y bandas horizontales gris oscuro. El dibujo adapta esas características a la huella; los detalles de las caras no visibles y la altura son aproximados.

La imagen corresponde a F067 (`IMG_20261219_102843738_HDR.jpg`, 19/12/2026 10:28:44). Su EXIF indica `[-79.9086914, -6.7059049]` mediante `CELLID`, con precisión desconocida; corresponde a la cámara, no al edificio. Se emplea la identificación del usuario y el CSV, contrastada con la fachada, no la proximidad del EXIF. El original no se publica.

### H015: bloque de tres pisos

El usuario confirma tres pisos para H015 ([OSM 708346938](https://www.openstreetmap.org/way/708346938)). La foto muestra galerías con antepechos amarillos, paños crema y una escalera exterior gris. El dibujo actualiza la altura y la fachada; falta ubicar y modelar la escalera con mayor precisión.

La imagen corresponde a F156 (`IMG_20261219_105322430_HDR.jpg`, 19/12/2026 10:53:22). Su EXIF registra `[-79.9086304, -6.7078080]` mediante `CELLID`, posición de cámara con precisión desconocida. El CSV identifica H015 como Ingeniería Agrícola, mientras que el cartel en primer plano menciona un proyecto de FACFyM; el cartel no demuestra por sí solo qué dependencia ocupa el edificio. La identificación del usuario y el CSV se conservan, con esa discrepancia pendiente de contraste. El original no se publica.

### H074: edificio de cinco pisos

El usuario confirma que H074 ([OSM 1209870935](https://www.openstreetmap.org/way/1209870935)) pertenece a Ingeniería Agrícola y tiene cinco pisos. La imagen muestra un volumen amarillo y crema con un paño vertical de vidrio oscuro, cubierta oscura y un rebaje azul frente al ingreso. La orientación de sus caras y su altura de dibujo son aproximadas. Se incorpora la ficha con el ID estable `edificio-h074`.

La foto es F161 (`IMG_20261219_105416561.jpg`, 19/12/2026 10:54:16). Su EXIF indica orientación 6 y `[-79.9086304, -6.7078080]` mediante `CELLID`, posición de cámara con precisión desconocida. La asociación a H074 viene del usuario, no de la coordenada EXIF. El original permanece fuera del repositorio.

### Invernadero, OTI y Museo de Historia Natural

El usuario identifica el invernadero H032 ([OSM 1209870891](https://www.openstreetmap.org/way/1209870891)): la foto muestra malla gris, zócalo amarillo y cubierta inclinada; el cartel dice «Invernadero 2» y menciona el anexo de los laboratorios 1 y 2 de Fitopatología. H033 ([OSM 1209870892](https://www.openstreetmap.org/way/1209870892)) tiene dos pisos según el usuario. Sus paños claros y cubierta oscura son aproximaciones del dibujo.

El Museo de Historia Natural aparece en la imagen como una construcción baja junto a H033, con reja, cubierta rojiza y letrero. El usuario corrigió su ubicación al otro lado de H033, frente al parque, en la zona donde la maqueta proyectaba la sombra del bloque. La huella de campo independiente `campo-museo-historia-natural`, su ficha seleccionable y el punto azul por el rebaje observado se trasladan al lado este; sus coordenadas y contorno siguen siendo aproximados. El punto no acredita un recorrido accesible completo. La asignación anterior de museo a H035 se retira por corrección del usuario: H035 queda sin nombre hasta confirmar. No se han localizado con certeza los originales de las cuatro fotos adjuntas, de modo que no se pueden registrar sus coordenadas EXIF ni fechas; no se usan metadatos de otras imágenes como sustituto.

## Escuela de Computación e Informática en construcción

El 31 de diciembre de 2026 el colaborador, estudiante de la escuela, indicó que va al costado de los Laboratorios de Física (H013), en un espacio vacío donde se construyen dos edificios grandes. También dijo que mientras tanto la atención es en Electrónica. Esto corrige la indicación del 19 de diciembre, que la situaba detrás del Comedor.

`campo-informatica-1` y `campo-informatica-2` son contornos de maqueta: se conocen el lugar, la cantidad y que son grandes, no sus medidas ni sus pisos. El colaborador confirmó ese mismo día que es el espacio libre al oeste del laboratorio. `informaticaWorks`, en `src/data/levantamiento.ts`, permite moverlos juntos.
