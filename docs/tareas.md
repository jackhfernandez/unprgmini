# Tareas de UNPRG Mini

Marca `[x]` al verificar cada resultado. Las tareas de datos pueden trabajarse en paralelo al visor.

## 1. Contexto y datos

- [x] Documentar objetivo, decisiones, referentes y plan de evolución.
- [x] Revisar enlace a Google Maps y las dos capturas locales; registrar su rol y procedencia.
- [x] Importar el perímetro, la puerta de Juan XXIII con 2 de Mayo y la geometría abierta de referencia.
- [x] Publicar en el directorio local la ficha de la entrada y documentar la recolección sin planos.
- [ ] Observar en campo los accesos y confirmar de 8 a 12 lugares con sus nombres, siglas y posiciones; comenzar con cuatro adicionales a la entrada.
  - Avance: un estudiante identificó por conocimiento local seis edificios del sector piloto (Rectorado, Biblioteca, Bienestar Universitario, Centro de Idiomas, Posgrado y el almacén de material deportivo) y se publicaron sus fichas. Falta la observación en campo con foto del letrero y de la entrada.
- [x] Incorporar los cuatro pabellones en Z: OSM [708346927](https://www.openstreetmap.org/way/708346927), [708346929](https://www.openstreetmap.org/way/708346929), [708346928](https://www.openstreetmap.org/way/708346928) y [708346932](https://www.openstreetmap.org/way/708346932), de este a oeste. El primero cuenta con foto y coordenada de campo.
- [ ] Identificar las facultades de las huellas [708346946](https://www.openstreetmap.org/way/708346946) y [708346948](https://www.openstreetmap.org/way/708346948); una de ellas sería Ingeniería Mecánica, sin confirmar cuál.
- [ ] Confirmar las áreas administrativas del oeste del sector piloto: huellas [708346941](https://www.openstreetmap.org/way/708346941), [1209870892](https://www.openstreetmap.org/way/1209870892), [1209870893](https://www.openstreetmap.org/way/1209870893), [1209870894](https://www.openstreetmap.org/way/1209870894), [1209870914](https://www.openstreetmap.org/way/1209870914), [1209870915](https://www.openstreetmap.org/way/1209870915) y [1209870916](https://www.openstreetmap.org/way/1209870916).
- [x] Incorporar la puerta, las plazas, el Coliseo, las tres losas y Vicerrectorado a partir del levantamiento propio.
- [ ] Confirmar la huella del Rectorado detrás del Vicerrectorado, la huella de Arquitectura y el nombre del edificio del Centro de Idiomas. Las fichas de Rectorado y Arquitectura están preparadas sin pin.
- [ ] Registrar en OpenStreetMap `building:levels` de los edificios identificados y volver a importar con `npm run data:osm`.
- [x] Revisar las fotos propias y la hoja de coordenadas de `../fotos_unprg/`.
- [x] Clasificar las 131 fotos del 17 de diciembre y registrar pisos visibles, colores, diseño y correspondencias en los [CSV del levantamiento](levantamientos/2026-12-17-fotos.csv). Añadir fichas sin pin para Veterinaria, Agronomía y FACEAC a partir de sus letreros.
- [ ] Confirmar las huellas de Veterinaria, Agronomía, FACEAC y los bloques sin identificar del levantamiento; separar por edificio las fotos de entorno antes de reutilizar sus alturas.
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
- [ ] En móvil emulado con CPU ×4, reducir aún más el coste por cuadro de la animación para que `TaskDuration` deje de saturar y pueda acreditarse el −30 % de CPU/s también en el peor escenario móvil; el avance actual se ve en el intervalo entre cuadros (`p50` de 283 a 100 ms), no en la fracción de CPU.
- [ ] En modo Caminar, el repintado más rápido eleva el número de cuadros dibujados por segundo y con ello la CPU/s medida (`0,370 → 0,466` en escritorio y `0,191 → 0,362` en móvil) aunque el `p50` entre cuadros mejora (`50 → 16,7 ms` y `417 → 133 ms`). Falta evitar el reinicio del efecto de animación con cada movimiento/actualización de cámara y mantener el tope de 42 ms sin regresión de CPU.

### Próxima fase para agentes

- [ ] Incorporar el recorrido del bus hasta el paradero de llegada junto al Coliseo cuando el usuario indique el trazado.
- [ ] Validar con la universidad y en campo un recorrido continuo en bicicleta desde la puerta: registrar tramos permitidos, sentido, cruces y fuente. Añadir un caso de navegador con recorrido ciclista cuando exista esa conexión.
- [ ] Verificar entradas, rampas, escaleras y cruces de las rutas peatonales principales; registrar la fuente antes de ofrecer rutas accesibles o probar la guía «Primer día».
- [ ] Probar búsqueda, zoom y pellizco en un teléfono físico, incluidos la plaza de noche y los recorridos con la ficha abierta. Registrar equipo, navegador y observaciones.
- [ ] Suavizar la reaparición de vehículos al reiniciarse una ruta abierta sin trazar conexiones que no existan.
- [ ] Acordar con la universidad las fuentes de aulas, pisos, horarios y disponibilidad.
- [ ] Implementar el cliente de búsqueda de aulas y una API separada de GitHub Pages.
