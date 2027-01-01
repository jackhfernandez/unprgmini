---
title: Contexto del proyecto
owner: jackhfernandez
sources:
  - src/data/campus.ts
  - src/map/weather.ts
verified: 5257a78
status: current
---

# Contexto del proyecto

## Propósito

UNPRG Mini convierte la Ciudad Universitaria de la Universidad Nacional Pedro Ruiz Gallo, en Lambayeque, en una maqueta navegable. Sirve para explorar y orientarse, especialmente a estudiantes nuevos y visitantes. Es una demo no oficial. Web en español, alojada en GitHub Pages, con entrada directa al mapa y sin backend en esta primera etapa.

**Objetivo de la demo completa:** reproducir de cerca la sensación de Tiny Lima: pixel art isométrico, ocho giros en pasos de 45°, respuesta directa al arrastre y zoom, minimapa, ambiente día/noche y animación discreta. Darle identidad al campus con fachadas y accesos reconocibles. La búsqueda local encuentra edificios o lugares por nombre y sigla y cada ficha tiene enlace directo. La meta es incorporar **8–12 lugares verificados**; la primera entrega empieza por el acceso de Juan XXIII con 2 de Mayo.

El campus empezó con un sector piloto y el resto rayado con la leyenda «Por dibujar», inspirado en cómo el proyecto de referencia incorpora nuevos sectores (como el Chorrillos mencionado en el encargo). Desde diciembre de 2026 se dibuja todo el perímetro OSM, porque la geometría abierta ya cubre el campus; la trama queda disponible si la cobertura vuelve a recortarse. Una huella OSM sin identificación es un volumen orientativo, no una ficha confirmada. El progreso visual y el número de lugares identificados son dos cosas distintas.

El entorno incluye referencias públicas de Lambayeque: el Parque Infantil, la Plaza de Armas, la iglesia San Pedro, el Museo Brüning, el Hospital Belén, el Mercado Modelo, Metro y el paradero de micros a Chiclayo. Se pueden buscar y compartir, pero los recorridos desde la entrada siguen dentro del campus. Las fichas y la maqueta muestran rampas o rebajes observados sin calificarlos como trayectos accesibles completos.

La losa frente a H056, cerca de la Plaza del Saber, se usa actualmente para un taller de danzas según el colaborador. Se representa sin marcas ni porterías de fútbol, con bailarines ambientales que no indican horarios ni disponibilidad.

## Referencias de producto

| Proyecto | Qué aporta |
| --- | --- |
| [Tiny Lima](https://www.tinylima.com/) y [cómo se hace](https://www.tinylima.com/about/) | La referencia de mayor peso. Pixel art generado a partir de geometría, ocho orientaciones, fichas, escena a pantalla completa, controles discretos, animación sobre una base precalculada, día/noche y cobertura por etapas. |
| [PUC-SP: campus de Consolação](https://github.com/PUCTech/3D-puc) · [demo](https://mapa.puctech.com.br/) | Campus isométrico estático, directorio, ficha compartible y distinción explícita entre datos estimados y documentados. |
| [UIT iMap](https://github.com/UIT-iMap/uit-imap) | Localiza edificios y aulas y usa fotos panorámicas. Para la UNPRG, empezar con fotos propias de entradas y referencias escritas; las panorámicas pueden esperar. |
| [MIT Facilities](https://web.mit.edu/facilities/maps/maps.html) | Capas de entradas y rampas: referente para accesibilidad cuando podamos inspeccionar el terreno. |
| [Campus map styles](https://github.com/RalucaNicola/campus-map) | Explora estilos alternativos de un mismo campus; útil para mantener la geometría separada de la forma de presentarla. |

Tiny Lima usa un renderizador en Python y teselas WebP, además de fuentes de datos adicionales para su escala. Para un solo campus usamos Canvas 2D con una base en memoria por vista y animación en otra capa. Se recrea el lenguaje visual con arte propio. La ficha puede mostrar un recorrido estático orientativo desde la entrada. Caminar y Bicicleta colocan al personaje donde se toca el mapa y permiten dirigirlo con teclado o botones, con una cámara que lo acompaña y mayor velocidad en bicicleta. Los partidos, incluido el básquet en el Coliseo, rotan entre cinco canchas con un máximo de tres en juego a la vez. Al terminar, los equipos caminan al paradero de recojo y suben al bus celeste. De noche no hay partidos ni jugadores camino al bus. Fuera de los pabellones, otros estudiantes entran y salen de las facultades y unidades académicas y conversan en grupos junto a las puertas, con menos gente que en los pabellones. En la hora del almuerzo, doce salen por el portón del Comedor y hacen fila en su vereda; el beneficio es limitado y la fila no crece más. Nadie camina sobre edificios, árboles ni objetos. El cuadrángulo junto al Coliseo se puede recorrer y queda reservado como futuro paradero de llegada. El selector **Ambiente** incluye horas (`amanecer`, `día`, `anochecer`, `noche`) y climas de ambientación propios de Lambayeque (`despejado`, `nublado`, `garúa`, `lluvia`, `ventarrón` con árboles al viento), sin datos meteorológicos en vivo ni servicios externos. La navegación guiada y en tiempo real, los modos de vuelo y el tráfico externo de Tiny Lima quedan fuera de esta demo.

## Dirección visual

- El mapa es el protagonista: abre entre la entrada de Juan XXIII y la Plaza del Saber, con las calles cercanas de contexto y un acceso independiente a la vista del campus completo. Los controles compactos quedan arriba y al borde derecho. La ficha se abre abajo a la izquierda en escritorio y al pie en móvil. Maqueta recupera la vista en isla; Radiografía aplana el dibujo y resalta los caminos y edificios con fachadas de referencia.
- Las ubicaciones importantes no quedan tapadas: un árbol o un muro que cubre la portada principal en un giro se dibuja casi transparente solo en ese giro. Lo mismo vale para las casas de las calles frente al campus y a los lugares detallados.
- Las calles cercanas de Lambayeque se pueblan con casas y edificios sencillos de ambientación: fachadas de colores variados y, a los lados y atrás, casi siempre ladrillo a la vista. Cada una es un dato fijo, igual en cada visita. Dan contexto y no describen construcciones reales; no aparecen en la Radiografía, que muestra geometría y lugares, ni en la maqueta en isla.
- Tipografía Tiny5 en la marca y Geist en textos prácticos, ambas con licencia OFL. Paleta de referencia: arena `#E2C79B`, ladrillo `#A95F45`, verde algarrobo `#58724B`, asfalto `#525B60` y sombra `#29394A`. Las variaciones de brillo distinguen techos, fachadas y sombra. El tramado de lo pendiente también se distingue sin depender del color.
- «Estoy aquí» ayuda a orientarse sin convertir el visor en un navegador: marca una lectura por toque, con su margen de error, y no sigue al visitante. Pide permiso solo al tocar el botón y la ubicación no sale del visor ([ADR 0005](adr/0005-ubicacion-del-visitante-solo-en-memoria.md)). Lo aceptó el responsable del repositorio, según transmitió un colaborador el 31 de diciembre de 2026.
- Desde el primer arranque: arrastre, pellizco y zoom, controles de teclado, enfoque visible y animación apagada por defecto si se solicita movimiento reducido. El catálogo sigue siendo operable en HTML.

## Secuencia acordada

1. **Datos:** perímetro y acceso OSM, revisión de referencias y catálogo inicial; la comunidad identifica los primeros puntos.
2. **Maqueta:** validar un sector con entradas, fachadas y paleta; extender el dibujo cuando haya datos verificables. Priorizar la lectura a tamaño móvil.
3. **Visor:** navegación, búsqueda, fichas, capas y modo noche; validar que un estudiante encuentre destinos sin ayuda.
4. **Publicación:** Actions compila y verifica. GitHub Pages sirve la demo y sus enlaces directos.
5. **Evolución:** recorridos a pie desde puertas verificadas, accesos sin escalones y un modo «Primer día». Para una fase con backend, conectar una fuente autorizada de aulas, pisos y horarios, y definir si «disponible» significa libre según el horario o un estado actualizado en tiempo real.

El [tablero de tareas](tareas.md) registra lo que se puede continuar sin los planos, lo que depende de material de campo y qué se ha comprobado.
