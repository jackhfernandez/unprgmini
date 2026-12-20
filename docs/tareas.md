# Tareas de UNPRG Mini

Marca `[x]` al verificar cada resultado. Las tareas de datos pueden trabajarse en paralelo al visor.

## 1. Contexto y datos

- [x] Documentar objetivo, decisiones, referentes y plan de evolución.
- [x] Revisar enlace a Google Maps y las dos capturas locales; registrar su rol y procedencia.
- [x] Importar el perímetro, la puerta de Juan XXIII con 2 de Mayo y la geometría abierta de referencia.
- [x] Publicar en el directorio local la ficha de la entrada y documentar la recolección sin planos.
- [ ] Observar en campo los accesos y confirmar de 8 a 12 lugares con sus nombres, siglas y posiciones; comenzar con cuatro adicionales a la entrada.
  - Avance: el segundo levantamiento documenta letreros y entradas en Rectorado, Vicerrectorado, Bienestar, Posgrado y Arquitectura. Falta completar las mediciones y los accesos de otros sitios.
- [x] Incorporar los cuatro pabellones en Z: OSM [708346927](https://www.openstreetmap.org/way/708346927), [708346929](https://www.openstreetmap.org/way/708346929), [708346928](https://www.openstreetmap.org/way/708346928) y [708346932](https://www.openstreetmap.org/way/708346932), de este a oeste. El primero cuenta con foto y coordenada de campo.
- [x] Identificar H023 (`708346946`) como Auditorio de la Escuela de Posgrado y H025 (`708346948`) como Ingeniería Mecánica y Eléctrica. Se contrastaron los perfiles de F249–F254 con la identificación local.
- [x] Incorporar los nombres aportados para H033, H034, H035, H055 y H056. H056 agrupa varias dependencias; falta distinguir sus entradas y contornos.
- [ ] Confirmar los accesos de las fichas de letrero sin correspondencia individual: FEDURG, talleres de Enfermería, Fitopatología, Escuela de Arte, FACHSE, LIBUN y Laboratorio de Pesquería A.
- [x] Incorporar la puerta, las plazas, el Coliseo, las tres losas y Vicerrectorado a partir del levantamiento propio.
- [x] Vincular Rectorado y Vicerrectorado a su huella compartida e incorporar un contorno aproximado para Arquitectura con base en la hoja y el nuevo recorrido fotográfico.
- [ ] Medir el contorno y la altura de Arquitectura y confirmar el nombre del edificio donde funciona el Centro de Idiomas.
- [x] Compartir los metadatos de las 334 fotos, cruzar 36 observaciones con el levantamiento previo y preparar el [plano de 84 huellas numeradas](levantamientos/plano-huellas-numeradas.svg).
- [x] Vincular la ficha y el dibujo del Comedor a H038 y actualizar la fachada con las tres fotos nocturnas.
- [ ] Delimitar los bloques nuevos de la Escuela Profesional de Ingeniería en Computación e Informática, la losa y la Unidad Ejecutora de Inversiones detrás del Comedor.
- [x] Compartir el CSV de identificación y actualizar el registro y el plano de huellas. Incorporar Electrónica y el Quiosco de techo marrón, el Local del SUTA y el nombre Plaza de las Banderas.
- [ ] Medir el Quiosco de Electrónica (H085) y el Local del SUTA (H086), ubicar el Almacén General y delimitar la división indicada junto a H083.
- [ ] Registrar en OpenStreetMap `building:levels` de los edificios identificados y volver a importar con `npm run data:osm`.
- [x] Revisar las fotos propias y la hoja de coordenadas de `../fotos_unprg/`.
- [x] Clasificar las 131 fotos del 17 de diciembre y registrar pisos visibles, colores, diseño y correspondencias en los [CSV del levantamiento](levantamientos/2026-12-17-fotos.csv). Añadir fichas sin pin para Veterinaria, Agronomía y FACEAC a partir de sus letreros.
- [ ] Confirmar el frente verde de Veterinaria, los accesos de Agronomía y qué huella de FACEAC corresponde a la fachada rotulada; separar por edificio las fotos de entorno antes de reutilizar sus alturas.
- [x] Identificar la losa de vóley frente al Coliseo con la huella OSM [1582400540](https://www.openstreetmap.org/way/1582400540) y la indicación local.

## 2. Maqueta y cobertura

- [x] Implementar proyección isométrica, base pixelada y ocho orientaciones sobre una misma geometría.
- [x] Mostrar el sector piloto y señalar como «Por dibujar» el resto del campus.
- [x] Diferenciar los volúmenes estimados de los lugares con ficha verificada.
- [x] Dibujar el arco y la caseta de la entrada, la Plaza del Saber y perfiles para Posgrado, Idiomas, Vicerrectorado, Biblioteca, el almacén y los pabellones.
- [x] Aumentar la densidad del Canvas por bandas de zoom y agregar detalles en las vistas cercanas.
- [x] Dibujar en los cuatro pabellones el pasillo abierto de planta baja en el cuello de la Z y las dos escaleras de ida y vuelta de los patios, según la descripción local. Comprobado en los ocho giros, en escritorio y en móvil con modo noche.
- [x] Unificar la Plaza del Saber en una sola plaza circular en el centro de la rotonda: césped, anillo pavimentado sobre el sendero de OSM, monumento en 3D sobre su zócalo y palmeras que dejan libre el frente. Pin y dibujo comparten el centro del sendero circular.
- [x] Agregar el bus universitario con el recorrido indicado localmente: entrada por Av. Huamachuco junto a la carpa azul, vuelta a las losas, parada y salida por la misma entrada. Se dibujan el paradero y la carpa, y el paradero tiene ficha y enlace directo (`?lugar=paradero-buses`).
- [ ] Confirmar en campo la posición y medidas del paradero, de la Puerta de Posgrado, de la portada sur de buses (1N) y del quiosco cerrado al norte del almacén deportivo, y si hay más de un bus o paradero.
- [ ] Confirmar en campo la orientación del monumento de la Plaza del Saber; hoy el zócalo se dibuja de este a oeste.
- [ ] Confirmar con medidas el ancho del pasillo y verificar la posición de las escaleras para los Pabellones 2–4. Las fotos nuevas muestran las escaleras de ida y vuelta en el Pabellón 1.
- [x] Actualizar las fachadas de los pabellones en Z, Biblioteca, Vicerrectorado, Idiomas, Posgrado y el almacén con colores y patrones del levantamiento.
- [x] Actualizar Arquitectura, Biblioteca y Bienestar con el segundo levantamiento; dibujar las huellas sin perfil de campo con colores neutros. Registrar tramos de concreto, senderos y puntos de rampa o rebaje que se localizaron en las fotos.
- [x] Revisar en escritorio y Pixel 7 la arboleda frente al Vicerrectorado, el frente del Comedor sobre Emiliano Niño y el Quiosco de techo marrón frente a Electrónica.
- [x] Incorporar el Parque Infantil, la Plaza de Armas y la iglesia San Pedro como entorno urbano con fichas y enlaces directos.
- [x] Dibujar las gradas y los muros del Coliseo al aire libre, la cancha con red de vóley y el muro turquesa delante de las losas.
- [ ] Medir en campo el contorno y la altura de los muros deportivos y la posición exacta del muro turquesa.
- [ ] Completar geometría y perfiles de los edificios restantes con más fotos y medidas.
- [x] Ampliar la cobertura a todo el perímetro OSM: se dibujan las 83 huellas y se retira la leyenda «Por dibujar».
- [x] Ajustar el encuadre inicial para separar la maqueta del título y los créditos en escritorio.
- [ ] Revisar con un estudiante que la maqueta completa se reconozca.

## 3. Visor

- [x] Añadir arrastre, rueda, pellizco, giro, restablecimiento, minimapa y ayuda de teclado.
- [x] Añadir búsqueda local, ficha seleccionable con fuente y enlace compartible.
- [x] Añadir etiquetas, día/noche y una animación ambiental que respete la preferencia de movimiento.
- [x] Ocultar los pines de los lugares al desactivar las etiquetas; el lugar seleccionado conserva su pin y su nombre para no perder la referencia de la ficha o del enlace directo.
- [x] Abrir el visor con Etiquetas desactivado: sin pines ni nombres de calles al cargar; el botón o la tecla <kbd>L</kbd> los muestra. Un enlace directo conserva el pin del lugar seleccionado.
- [x] Ocultar la etiqueta de un lugar que tape otro pin u otra etiqueta; reaparece al pasar el cursor o enfocar el pin y no bloquea los gestos del mapa.
- [x] Evitar etiquetas recortadas en los bordes y mostrar en las fichas la procedencia y el estado de verificación en campo.
- [x] Abrir el mapa entre la entrada y la plaza, agregar vista de campus completo, radiografía, minimapa vial y peatones decorativos.
- [x] Sustituir vehículos y peatones por sprites en pixel art dibujados con código (`src/map/sprites.ts`): sedanes, mototaxis y combis con faros nocturnos, peatones con ciclo de caminata de cuatro cuadros, ocho orientaciones, rutas continuas por carril, caché fuera de pantalla y oclusión detrás de edificios.
- [x] Reemplazar los sprites planos por modelos 3D de bajo polígono (`src/map/models.ts`): los carros mantienen la perspectiva en cualquier rumbo y giro, con caras sombreadas, ruedas, ventanas, faros y calaveras; los peatones caminan con las piernas y los brazos oscilando hacia adelante y atrás, sin abrirse hacia los lados.
- [ ] Revisar el uso de gestos en un teléfono físico y probar la búsqueda de dos destinos con estudiantes.
- [ ] Incorporar una foto propia y una referencia de llegada cuando haya material autorizado.

## 4. Verificación y publicación

- [x] Crear README breve, reglas para agentes, tablero y comandos locales.
- [x] Añadir pruebas de datos, proyección, búsqueda y enlaces; cubrir los flujos de visor con Playwright.
- [x] Verificar la compilación, seis pruebas unitarias y seis de navegador (incluido arrastre o pellizco), y revisar la vista inicial en escritorio y móvil emulado.
- [x] Con siete lugares: compilación, seis pruebas unitarias (búsqueda de los nuevos lugares) y ocho de navegador, que incluyen la superposición de etiquetas; revisión en escritorio y móvil emulado.
- [x] Con el campus completo y los siete lugares: compilación, seis pruebas unitarias y ocho de navegador; revisión en escritorio, móvil emulado y modo noche, y giro de la base en unos 20 ms.
- [x] Tras el ajuste de encuadre, etiquetas y procedencia: compilación, seis pruebas unitarias y ocho de navegador; capturas en escritorio y móvil emulado.
- [x] Fase de detalle: TypeScript, compilación, siete pruebas unitarias y doce de navegador, incluyendo densidad de zoom, modos, pabellones y fichas sin pin. Revisión visual en escritorio y móvil emulado.
- [x] Con el pasillo y las escaleras de los pabellones: TypeScript, compilación, ocho pruebas unitarias (incluye el plano de los pabellones en Z) y doce de navegador.
- [x] Al ocultar las etiquetas: TypeScript, compilación, ocho pruebas unitarias y catorce ejecuciones de navegador (siete pruebas en escritorio y móvil emulado), incluida la desaparición de los pines no seleccionados y la permanencia del seleccionado; revisión visual en escritorio y móvil.
- [x] Con sprites en pixel art para carros y personas: TypeScript, compilación, catorce pruebas unitarias (incluye rumbo, muestreo de rutas, variantes/paletas, grillas y oclusión) y dieciséis ejecuciones de navegador (ocho pruebas en escritorio y móvil emulado), incluida la animación continua del canvas sin errores de consola; revisión visual de día y noche en escritorio y móvil.
- [x] Con modelos 3D para carros y peatones: TypeScript, compilación, quince pruebas unitarias (incluye caras visibles, equivalencia entre girar la cámara y girar el vehículo, zancada sin apertura lateral y escala) y dieciséis ejecuciones de navegador; revisión visual de cerca de día y de noche en escritorio y móvil emulado.
- [x] Con la Plaza del Saber unificada: TypeScript, compilación, quince pruebas unitarias y dieciséis ejecuciones de navegador; revisión visual de cerca de día, de noche y girada.
- [x] Con el bus universitario: TypeScript, compilación, diecisiete pruebas unitarias (incluye la programación del bus y las puertas a la derecha) y dieciséis ejecuciones de navegador. Revisión con reloj simulado de la llegada, la espera y la salida, de día y de noche. Enlace directo del paradero en escritorio y móvil emulado.
- [x] Con Etiquetas desactivado al inicio: TypeScript, compilación y 24 pruebas unitarias en local. Las pruebas de navegador se ajustaron para encender Etiquetas donde usan pines y para comprobar el estado inicial apagado; se ejecutan en GitHub Actions.
- [x] Levantamiento del 17 de diciembre: TypeScript, compilación, 24 pruebas unitarias y 22 ejecuciones Playwright. Comprobar los enlaces directos de FACEAC y de la losa de vóley, y revisar fachadas y sector deportivo en escritorio y Pixel 7 emulado, de día, de noche y con giros.
- [x] Levantamiento del 19 de diciembre: TypeScript, compilación, 48 pruebas unitarias y 24 ejecuciones Playwright. Verificar la coherencia entre CSV, fichas y huellas; revisar Arquitectura, Parque Infantil, Plaza de Armas y Rectorado en escritorio y Pixel 7 emulado.
- [x] Identificación por CSV: TypeScript, compilación, 57 pruebas unitarias y 26 ejecuciones Playwright. Verificar los 73 códigos cruzados, búsqueda por H038, enlaces de Comedor y Quiosco, selección de ambas partes de H012 y ficha de la Unidad Ejecutora de Inversiones sin pin. El pellizco emulado comienza debajo de las nuevas etiquetas.
- [x] Configurar GitHub Actions para compilar y publicar en GitHub Pages al actualizar `main`.
- [x] Confirmar el [primer despliegue público](https://github.com/jackhfernandez/unprgmini/actions/runs/49923104055): HTTP 200 y enlace directo de la entrada funcional en un navegador.
- [x] Verificar la fusión automática con el [PR #4](https://github.com/jackhfernandez/unprgmini/pull/4): `verify` pasó [en borrador](https://github.com/jackhfernandez/unprgmini/actions/runs/50048863941) sin fusionarlo. Al marcarlo listo, [Actions lo fusionó](https://github.com/jackhfernandez/unprgmini/actions/runs/50049106049) y [publicó en Pages](https://github.com/jackhfernandez/unprgmini/actions/runs/50049299079). Se comprobó el enlace directo de Pabellón 1 en un navegador.

## 5. Evolución

- [x] Unificar el trazado de calles y cruces debajo de los edificios y usar un solo anillo peatonal para la Plaza del Saber en el mapa, el minimapa y la animación.
- [x] Mantener los árboles fuera de las vías; ocultar a los actores detrás de árboles y edificios y conservar escala y alineación al acercar o alejar.
- [x] Animar jugadores y una pelota dentro de cada una de las tres losas del directorio; respetar Animación, Radiografía y movimiento reducido.
- [x] Añadir «A pie» y «En bicicleta» a las fichas con pin: dibujar el recorrido a pie que esté conectado y avisar cuando no haya conexión ciclista confirmada.
- [x] Mostrar los iconos de Etiquetas, Caminar y Bicicleta desde la vista inicial. Permitir explorar la maqueta por toque, clic o teclado sin abrir una ficha.
- [x] Hacer visibles los jugadores y la pelota de las tres losas con uniformes contrastantes, escala mínima al alejar y poses estáticas con el ambiente pausado.
- [x] Exigir la descarga e integración de cambios remotos antes de escribir código en `AGENTS.md`.
- [x] Verificar esta fase con TypeScript, compilación, 21 pruebas unitarias y 22 ejecuciones Playwright. Revisar ocho giros y comprobar los controles y los jugadores en las tres losas en escritorio y móvil emulado.
- [x] Ajustar la altura de las personas a proporciones realistas (~1,74 m, más bajas que un piso y más altas que un sedán), sin escala mínima inflada en jugadores ni explorador.
- [x] Poblar las tres losas con equipos enfrentados 5 contra 5 (cada equipo en su mitad mirando al rival, con camisetas contrastantes y pelota en movimiento determinista).
- [x] Añadir la fila determinista del paradero en la vereda (`shuttleQueue`), sincronizada con el bus para subir uno a uno por la puerta delantera derecha y volver a formarse antes de la siguiente vuelta.
- [x] Dibujar en `landmarks.ts` y `scene.ts` los árboles aproximados del entorno del paradero/almacén y la línea diagonal junto a la vía de servicio este, más el quiosco cerrado con persiana bajada al noreste del almacén (sin ficha; pendiente de confirmación en campo).
- [x] Verificar con TypeScript, compilación, 24 pruebas unitarias, 22 ejecuciones Playwright y revisión visual de capturas en escritorio y Pixel 7 (día y noche) enfocando el paradero con el bus detenido, las canchas, los árboles y el quiosco.
- [x] Según una captura anotada (diciembre de 2026): dibujar como dos edificios las huellas `708346935` y `708346936`, cortadas en su escalón y separadas por un paso pavimentado tan ancho como el sendero paralelo `1209870877` (~3,1 m con bordillo); añadir arbustos a ambos lados del sendero `1209870876` que lleva a las aulas, arbustos en el borde del sendero norte–sur `1209870877` frente a cada edificio que da a él y un quiosco pequeño en el rincón al sur de `708346938`. Arbustos y quiosco se intercalan por profundidad con los edificios; los pasos no entran en los recorridos. Tras la revisión cruzada (Gemini 4 Hydrogen): orden de pintado por la base del edificio en vez del centroide, selección y resaltado de todas las partes de una huella partida y oclusión de actores tras los arbustos. Verificado con TypeScript, compilación, 27 pruebas unitarias (tres nuevas: partes y paso de ~3,1 m; arbustos y quiosco libres de huellas, vías y pasos; arbusto delante a 0° y detrás a 180°) y 22 ejecuciones Playwright; capturas en los ocho giros de día y de noche en escritorio, y en Pixel 7.
- [ ] Confirmar en campo la posición del quiosco pequeño al sur de `708346938` y el tipo de vegetación de los senderos `1209870876` y `1209870877`.
- [x] Según otra captura anotada: en el parque frente a la Biblioteca (área verde `1582400545`) dibujar caminos en cruz, una explanada redonda con el altar de la Virgen (vitrina sobre pedestal) en el cruce y un camino por el borde este hasta el bebedero. Dejar de dibujar la huella `1209870977`, que se detectó como edificio por un toldo que ya no existe, y poner en su extremo oeste un bebedero pequeño. Los árboles del parque dejan libres los caminos y un claro alrededor del altar. Verificado con TypeScript, compilación, 28 pruebas unitarias (una nueva para el parque) y 22 ejecuciones Playwright; capturas en cinco giros de día, de noche y en Pixel 7.
- [ ] Confirmar en campo el trazado y el ancho de los caminos del parque de la Virgencita, el tamaño de la explanada del altar y la posición del bebedero.
- [x] Hacer que Caminar y Bicicleta sigan los senderos al ritmo de los peatones, y habilitar el cuadrángulo junto al Coliseo como espacio transitable y futuro paradero de llegada.
- [x] Animar básquet en el Coliseo, rotar el uso de las cinco canchas con dos o tres partidos por turno y hacer que los mismos jugadores sigan el recorrido anotado al paradero de recojo para esperar y subir uno a uno al bus celeste. Verificado con TypeScript, compilación, 30 pruebas unitarias y 22 ejecuciones Playwright: puntería a los aros, conexión del cuadrángulo, turnos, fila y embarque antes de la salida. Revisión con reloj simulado y capturas del Coliseo, la caminata, la fila y el embarque en escritorio y Pixel 7.
- [x] Registrar en `AGENTS.md` la publicación en `main` mediante PR tras verificar el funcionamiento y las pruebas, y la eliminación de las ramas locales y remotas que ya estén integradas.
- [x] Verificar la colocación exacta de Caminar y Bicicleta, el manejo con botones y teclado, la mayor velocidad de la bicicleta y el seguimiento de cámara. TypeScript, compilación, 32 pruebas unitarias y 22 ejecuciones Playwright; revisión visual en escritorio y Pixel 7.
- [x] Corregir el acceso y recorrido inicial del bus universitario y dibujar la Puerta de Posgrado: retirar la carpa azul de Av. Huamachuco, modelar en 3D la Puerta de Posgrado (`posgradoGate` frente a `osm-way-1188723895`) y la portada del acceso sur sobre la Panamericana Norte 1N (`busGate` en `osm-way-1188723894`), intercaladas por profundidad con los edificios (`propSlots`). Actualizar `campusTraffic` para entrar y salir por el acceso sur en 1N recorriendo `369938623` y `1384061310` hasta las losas sin pasar por Posgrado, y actualizar la ficha `paradero-buses`. Verificado con TypeScript, compilación, 35 pruebas unitarias (3 nuevas para puertas, despejes y ruta del bus) y 22 ejecuciones Playwright; revisión visual en escritorio y Pixel 7 (día, noche, giros y Radiografía).
- [x] Reubicar el quiosco cerrado (`closedKiosk`) al norte del almacén deportivo (`osm-way-1209870978`, despejado del edificio, la losa de vóley y los senderos) según la captura anotada en 45°, y unificar el orden topológico de profundidad en las ocho rotaciones (`orderSceneItems` / `sceneDrawOrder` para edificios, árboles, estructuras deportivas, monumentos, quioscos y portadas; `orderWallFaces` para huellas cóncavas; `orderModelBlocks` en `models.ts`). Verificado con TypeScript, compilación, 37 pruebas unitarias (2 nuevas de oclusión en los 8 giros en `scene.test.ts` y `models.test.ts`) y 22 ejecuciones Playwright; revisión visual en los ocho giros (0°–315°) en sector deportivo, Coliseo, parque de la Biblioteca, pabellones en Z y portadas.
- [x] Animar estudiantes en los cuatro pabellones en Z (llegadas desde la entrada principal, ingreso a aulas, subida por escaleras de ida y vuelta y recorrido por toda la segunda planta con alineación de pisos y oclusión por barandas/pilares/pasamanos, más evacuación nocturna escalonada con apagado progresivo de vanos; claves internas sin nombres ni horarios inventados). Durante la revisión visual se corrigió el recorte del cuello/techo propio (`pavilionOwnOccluders` con `clip('evenodd')` por polígono y `part?: 'all' | 'gallery' | 'stairs'` en `paintPavilionForeground`) y se cambió el pasamanos de las escaleras a `palette.slate` para evitar el brillo ámbar nocturno. Verificado con TypeScript, compilación, 43 pruebas unitarias (`tests/pavilionPeople.test.ts` y `tests/scene.test.ts`), 24 ejecuciones Playwright (escritorio `1280×720` y móvil `412×839`) y capturas en día, noche (2,5 s, 8 s y 35 s), giro de 180° y Pabellón 4. Pendientes opcionales menores: ventanas de alas exteriores no expuestas permanecen ámbar de noche en la base, un árbol de patio preexistente asoma bajo la escalera este en 180°, y el chequeo por pies de `isOccludedByBuildings` permite un leve solape en el borde del techo norte al salir.

- [x] Medir y reducir el coste de dibujo del visor sin cambiar la escena ni el comportamiento: trigonometría de giro cacheada en `projection.ts`, `shade` y normales escalares sin asignaciones intermedias en `models.ts`, y recorte por árboles solo cuando la caja del actor intersecta la copa o el tronco en `MapSurface.tsx` (mismo `clip('evenodd')` y mismo orden cuando hay solape; se omite `save`/`clip` si no hace falta). Medición Playwright con build en `preview` (10 s por escenario; Desktop Chrome y Pixel 7 con CPU ×4): escritorio vista inicial día `0,869 → 0,568` de CPU/s (−34,6 %), campus noche `0,691 → 0,533` (−22,8 %), Caminar `0,370 → 0,466`; móvil vista inicial día `TaskDuration` sigue saturado (`1,011 → 1,000`) pero el intervalo entre cuadros baja de `p50 283 → 100 ms` y los cuadros rAF pasan de 35 a 92 en 10 s; campus noche móvil `p50 150 → 83 ms` con CPU saturada (`0,999 → 1,002`); Caminar móvil `0,191 → 0,362` (`p50 417 → 133 ms`). Primer dibujo del mapa: escritorio `405 → 392 ms`, móvil `1266 → 1230 ms`. Las ocho capturas de referencia con Animación apagada (inicial/campus, día/noche, escritorio/móvil) son idénticas píxel a píxel. Verificado con TypeScript, compilación, 43 pruebas unitarias y 24 ejecuciones Playwright.
- [x] Evitar repintados innecesarios del mapa base y preparaciones de actores dependientes de la cámara en `MapSurface.tsx`: no se llama a `renderBase` con la vista a tamaño cero, los cambios de densidad por zoom mantienen el bitmap actual y se regeneran tras 150 ms de zoom estable (si vuelve a la densidad mostrada antes, no se genera nada), los cambios de escena, giro, tema, modo, árboles o recorrido siguen generando enseguida con un solo `renderBase`, y la capa animada usa el mismo `detailed` que el bitmap mostrado. `preparedVehicles`, `preparedPedestrians`, `pavilionPalettes`, `pavilionById`, `sportsPalettes` y `explorerPalette` pasan a `useMemo` con sus dependencias reales; el efecto conserva el redibujado síncrono al mover la cámara y el tope de 42 ms. Medición con build sin minificar y punto de interrupción condicional en `renderBase` (6 clics en Acercar cada 100 ms desde campus completo; longtask con PerformanceObserver, animación encendida): repintados de la base `2 → 1` en escritorio y móvil; tarea más larga durante el gesto `204 → 0 ms` en escritorio y `807 → 95 ms` en Pixel 7 con CPU ×4; `renderBase` al cargar `2 → 1` en ambos; primer dibujo `413 → 327 ms` en escritorio y `1245 → 913 ms` en móvil. Con `measure.mjs` (10 s), CPU/s al caminar `0,464 → 0,458` en escritorio y `0,369 → 0,363` en móvil, sin subir. Las diez capturas con Animación apagada (las ocho de referencia más campus completo tras 6 clics en Acercar cuando `data-density` se estabiliza, en escritorio y móvil) son idénticas píxel a píxel. La prueba e2e de zoom espera con `expect.poll` a que cambie `data-density`. Verificado con TypeScript, compilación, 43 pruebas unitarias, 24 ejecuciones Playwright y `npm run build`.
- [x] Cachear los sprites de peatones en `src/map/models.ts` y usarlos en `src/map/MapSurface.tsx`: 16 direcciones, 8 posturas, clave con colores reales de la paleta (incluidas las camisetas de los jugadores), giro, escala redondeada a 0,01 y dpr; rasterizado con `drawPersonModel` en lienzos fuera de pantalla a resolución de dispositivo, alineado a píxeles de dispositivo con `imageSmoothingEnabled = false`; precarga de las 8 posturas al descubrir paleta y rumbo; caché LRU de 2048 entradas que se vacía al cambiar escala, giro, tema o dpr; durante el zoom se vuelve al modelo directo tras 150 ms de escala estable. Se agrupan además los recortes de oclusores propios de cada pabellón en una ruta y se acota la caja de árboles de su ala sin cambiar píxeles fuera de las personas. Medición Playwright de 10 s por escenario (Desktop Chrome y Pixel 7 con CPU ×4, sin carga externa): escritorio vista inicial día `0,565 → 0,303` de CPU/s (−46,3 %), campus noche `0,491 → 0,309`, Caminar `0,450 → 0,347`; móvil vista inicial día `p50 100 → 50,1 ms` y CPU/s `1,003 → 0,996` (el intervalo ya cumple ≤60 ms; la CPU sigue saturada), campus noche `p50 99,9 → 33,3 ms`, Caminar `p50 150 → 83,3 ms`; primer dibujo escritorio `322 → 512 ms` y móvil `954 → 879 ms`. Capturas con Animación apagada frente a la base `cda0a39`: solo cambian píxeles de personas; píxeles distintos en escritorio inicial día 1325, inicial noche 347, campus día 592, campus noche 173, campus zoom 2801; en móvil inicial día 3293, inicial noche 945, campus día 1851, campus noche 488, campus zoom 6175. Recortes ampliados ×4 de un grupo de personas en `perf3/recorte-personas-antes-4x.png` y `perf3/recorte-personas-despues-4x.png`. Verificado con TypeScript, compilación, 45 pruebas unitarias (2 nuevas de cuantización y clave de sprite) y 24 ejecuciones Playwright. La precarga de las ocho posturas se añadió después de esa medición, cuando una carga externa de CPU impidió remedir con fiabilidad; no cambia el resultado visual.
- [x] Diagnosticar y reducir el coste de la capa animada en móvil. Causas medidas con Playwright (Pixel 7, build en `preview`, CPU ×4 y ×10, Chromium con GPU real mediante `--enable-gpu --ignore-gpu-blocklist --use-angle=gl` y sin GPU): (1) la caché de sprites de 2048 entradas nunca se estabilizaba, porque guardaba un lienzo por paleta × rumbo × postura y hay ~220 personas con paletas casi únicas (los jugadores giran en los 16 rumbos). Creaba 1528 lienzos en los primeros 3 s y luego 100–180 por segundo sin parar. (2) Cada `pointermove` o paso de zoom reiniciaba el efecto de la capa animada y la redibujaba entera dentro del commit de React, sin el tope de 42 ms; a CPU ×10 un arrastre de 2 s tardaba 7,5 s con GPU y 32 s sin GPU en procesarse. (3) Los 6 carros y el bus se dibujaban como modelos 3D en cada cuadro (~217 `fill`), y las barandas de los pabellones sumaban ~120 `stroke` y 28 `fill`; en total ~250 `fill`, 120 `stroke`, 127 `save/restore` y 30 `clip` por cuadro. Con GPU, el hilo de GPU pasaba el 15–18 % del tiempo ocupado incluso a la velocidad del escritorio. Cambios: atlas de sprites de personas por paleta con rasterizado diferido al inicio del cuadro, hojas de 64 rumbos para carros y bus, primeros planos de los pabellones rasterizados por giro y escala, bucle persistente con desplazamiento CSS entre cuadros durante los gestos, y sprites de la escala estable ampliados durante el zoom en lugar del modelo directo. Resultados frente a `97ea63e`: lienzos creados en 24 s `~5000 → 35` (ninguno nuevo después de 6 s); por cuadro `~250 fill + 120 stroke + 127 save/restore → ~10 fill + 0 stroke + 24 save/restore`. Con GPU sin ralentizar, el hilo de GPU pasa de `600–730 → 320–335 ms` por cada 4 s (~250 ms tras 30 s, cuando ya no quedan posturas por rasterizar) y el principal de `710–770 → 550–575 ms`. Con GPU a CPU ×10: reposo sin tareas largas (`167 → 0 ms`; cuadro máximo `107 → 26–40 ms`), arrastre `41 → 55–56 fps` (tareas largas `394 → 0 ms`), pellizco `27 → 48–49 fps` (`1440 → 140–180 ms`). Capturas con Animación apagada frente a `97ea63e` (inicial, campus y zoom; día y noche; escritorio y Pixel 7): como máximo 105 píxeles distintos de ~920 000, todos de antialiasing en las barandas; con animación encendida, los carros, el mototaxi, el bus y los haces nocturnos se ven iguales. Verificado con TypeScript, 48 pruebas unitarias y 24 ejecuciones Playwright, y con `npm run build`. Hay 3 pruebas nuevas en `models.test.ts`: el atlas difiere el rasterizado y no crea lienzos tras calentarse, respeta su presupuesto de píxeles, y los vehículos estampan su volumen y conservan la sombra y los faros en vector. Además, la de `scene.test.ts` comprueba que `pavilionForegroundBounds` contiene todo el primer plano en los 8 giros.
- [ ] En móvil emulado con CPU ×4, reducir aún más el coste por cuadro de la animación para que `TaskDuration` deje de saturar y pueda acreditarse el −30 % de CPU/s también en el peor escenario móvil. En Chromium headless sin GPU, la mayor parte de esa saturación es la composición por software del lienzo (`Commit`, 2026 ms de cada 4 s a CPU ×4). Ese coste es proporcional a sus píxeles (778 ms con dpr 1) y casi desaparece con GPU (221 ms), así que no representa a un teléfono con aceleración. Opciones abiertas: bajar el dpr de la capa animada o la cadencia de 42 ms en equipos lentos, hornear en caché el recorte propio de cada pabellón (~13 % del hilo de GPU restante) y recortar el JavaScript por cuadro (`pavilionPeopleFrame`, oclusión por edificios).
- [ ] En modo Caminar, la CPU extra viene de ~30 pasos por segundo con la cámara siguiendo al personaje. Cada paso tiene que redibujar la capa animada para que siga alineada con el mapa, y bajarlo a 20 cambiaría la fluidez: queda abierto como decisión del usuario.

### Próxima fase para agentes

- [ ] Incorporar el recorrido del bus hasta el paradero de llegada junto al Coliseo cuando el usuario indique el trazado.
- [ ] Validar con la universidad y en campo un recorrido continuo en bicicleta desde la puerta: registrar tramos permitidos, sentido, cruces y fuente. Añadir un caso de navegador con recorrido ciclista cuando exista esa conexión.
- [ ] Verificar entradas, rampas, escaleras y cruces de las rutas peatonales principales; registrar la fuente antes de ofrecer rutas accesibles o probar la guía «Primer día».
- [ ] Probar búsqueda, zoom y pellizco en un teléfono físico, incluidos la plaza de noche y los recorridos con la ficha abierta. Registrar equipo, navegador y observaciones.
- [ ] Suavizar la reaparición de vehículos al reiniciarse una ruta abierta sin trazar conexiones que no existan.
- [ ] Acordar con la universidad las fuentes de aulas, pisos, horarios y disponibilidad.
- [ ] Implementar el cliente de búsqueda de aulas y una API separada de GitHub Pages.

### Patio occidental

- [x] Diferenciar las fachadas de 708346933 y 708346934. Revisadas con Playwright en escritorio y móvil desde dos ángulos, con compilación, tipos, 48 pruebas unitarias y 24 de navegador correctas.
- [ ] Confirmar en campo la correspondencia de las fachadas y localizar el quiosco azul y el bloque naranja del fondo antes de intervenirlos.
- [x] Dibujar la hornacina de la Virgen junto al vestíbulo. Verificada de frente en móvil y escritorio y comprobada la presencia de ambos altares en los ocho giros.

### Plaza del Saber y edificios de referencia

- [x] Separar la calzada perimetral del anillo peatonal y proyectar el ancho de las vías según el giro de la maqueta.
- [x] Mantener los nueve paseos de ambientación alejados de la calzada. Verificar las ocho rutas de los pabellones y limitar el paso por la calzada a los dos cruces de la rotonda.
- [x] Dibujar las cubiertas y la baranda del paradero de recojo y la fachada provisional del Comedor en H038. Revisadas las tres vistas en móvil y escritorio con Playwright. Pasaron tipos, compilación, 50 pruebas unitarias y 24 de navegador.
- [ ] Confirmar en campo las veredas y cruces representados en la animación.

### Jardín y fachada de Veterinaria

- [x] Representar provisionalmente en H064 el frente ocre de F095, el jardín y la vereda. Comprobar que la vegetación deja libres la fachada y los pasos, y que las seis palmeras de la plaza se mantienen en su anillo.
- [x] Verificar en móvil y escritorio el jardín y el enlace directo de Veterinaria sin pin. Pasaron tipos, compilación, 51 pruebas unitarias y 24 de navegador.

### Esquina de Medicina Humana

- [x] Dibujar el frente ocre, el bloque con mural, la cubierta roja, el jardín, el busto y el quiosco de copias. Revisar tres giros en escritorio y móvil. Verificar los modelos en los ocho giros y las distancias a las vías. Pasaron tipos, compilación, 52 pruebas unitarias y 24 de navegador.
- [ ] Confirmar en campo las correspondencias de H041, H042 y H054 y distinguir la entrada del Decanato antes de colocar su pin.

### Pabellones amarillos

- [x] Ajustar el color de los cuatro pabellones, las ventanas altas, las puertas, los antepechos y los descansos de las escaleras. Comparar el patio antes y después en móvil y escritorio y revisar el modo nocturno.
- [x] Añadir árboles, bancas y jardinera con farola en el patio entre los pabellones 1 y 2. Verificar el espacio libre junto a los senderos y las escaleras, los ocho giros y el enlace directo del Pabellón 1. Pasaron tipos, compilación, 53 pruebas unitarias y 24 de navegador.
- [ ] Verificar en campo la distribución del mobiliario y el tono de la pintura actual.

### Parque Infantil

- [x] Redibujar el Parque Infantil a partir de la panorámica vigente y la vista satelital. Incluye la galería circular, la losa multiuso con graderías de colores, la concha acústica, el edificio de la esquina, los juegos, las jardineras, la reja y la arboleda. Revisar cuatro giros en escritorio y móvil, el modo nocturno y el enlace directo de la ficha. Una prueba comprueba que los elementos quedan dentro del cerco, que los árboles dejan libres la galería y la losa y que los tres volúmenes aparecen una vez en cada giro. Pasaron tipos, compilación, 54 pruebas unitarias y 24 de navegador.
- [ ] Confirmar en campo la ubicación de los juegos, el uso del edificio de la esquina y la forma de la concha acústica.

### Plaza de Armas

- [x] Redibujar la Plaza de Armas a partir de la panorámica vigente y la vista satelital. Incluye losetas, jardines con sardinel rojo, ejes y diagonales, la explanada con la fuente octogonal, árboles grandes, palmeras y obeliscos en las esquinas noroeste y sureste. Revisar cuatro giros en escritorio y móvil, el modo nocturno y el enlace directo de la ficha. Una prueba comprueba que los árboles dejan libres los paseos y la explanada, que los paseos y obeliscos quedan dentro del contorno y que los modelos aparecen una vez en cada giro. Pasaron tipos, compilación, 55 pruebas unitarias y 24 de navegador.
- [ ] Confirmar en campo el obelisco sureste, la forma de la fuente y el trazado de los paseos.

### Muro perimetral

- [x] Dibujar el muro amarillo con franja beige en todo el perímetro, abierto en la entrada, los portones y los cruces de calles y senderos. Los tramos que miran a la cámara se vuelven casi transparentes según el giro. Revisar el frente y el fondo en varios giros, en escritorio, en móvil y de noche. Una prueba comprueba la orientación de los tramos, las aberturas, el reparto entre frente y fondo y el orden de dibujo en los ocho giros. Pasaron tipos, compilación, 56 pruebas unitarias y 24 de navegador.
- [ ] Confirmar en campo la altura del muro, los tramos con otro cerco y los accesos peatonales.

### Ubicaciones sin tapar

- [x] Velar los árboles de la arboleda que tapan la portada principal: se dibujan casi transparentes solo en los giros en que quedan delante y la cubren (hoy, el giro 0). Revisar los ocho giros en escritorio y el giro 0 en móvil. Una prueba con la escena de la app, que incluye la arboleda del levantamiento, comprueba que solo se velan los árboles delante de la portada que la pisan, que el giro 0 tiene velo y que hay giros sin él. Pasaron tipos, compilación, 59 pruebas unitarias y 26 de navegador.
- [ ] Elegir otras ubicaciones clave (Plaza del Saber, Comedor) y protegerlas si un giro las tapa.

### Fachadas desde panorámicas del interior

- [x] Asignar fachada, altura y colores a 23 huellas sin detalle a partir de las panorámicas 360° del interior y la vista satelital. Comparar antes y después en dos giros, en móvil y de noche. Una prueba comprueba que los paños de color usan la retícula sobre huellas dibujadas con la altura indicada. Agregar el zócalo gris al muro. Pasaron tipos, compilación, 58 pruebas unitarias y 26 de navegador.
- [ ] Confirmar en campo los colores actuales de esas 23 huellas, que en 2021 podían ser distintos.
- [ ] Buscar referencias para las 39 huellas que conservan la fachada genérica, sobre todo en el noreste de Medicina, el borde oeste y el entorno de Ingeniería Química.
