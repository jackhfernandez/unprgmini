---
title: Explorar campus — componentes
owner: jackhfernandez
sources:
  - src/App.tsx
  - src/map/MapSurface.tsx
  - src/map/projection.ts
  - src/map/MiniMap.tsx
  - src/map/scene.ts
verified: 5257a78
status: current
---

# Explorar campus

El visor dibuja la Ciudad Universitaria sobre un Canvas 2D con una capa base y otra de animación, y ofrece cámara libre, ocho giros, tres modos de dibujo, minimapa, atajos de teclado y un personaje controlable en **Caminar** y **Bicicleta**. Está pensado para estudiantes nuevos y visitantes que quieren orientarse en la maqueta.

- Recorrer el campus con arrastre, pellizco, rueda, botones y teclado.
- Cambiar entre vista de mapa, Maqueta y Radiografía.
- Orientarse con el minimapa y saltar a una zona tocándolo.
- Colocar un personaje en el mapa y moverlo con flechas o botones de dirección.

El detalle de la base, la capa animada, el orden de profundidad y las cachés de sprites está en [Arquitectura](../../arquitectura.md).

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    subgraph visor["Visor estático en el navegador"]
        app["App"]
        surface["MapSurface"]
        proj["projection"]
        scene["scene"]
        explorer["explorer"]
        minimap["MiniMap"]
        traffic["traffic"]
    end
    app -->|"cámara, modo y estado"| surface
    app -->|"cámara y recorrido"| minimap
    surface -->|"proyección y cámara"| proj
    surface -->|"renderBase y MapMode"| scene
    surface -->|"paso y seguimiento"| explorer
    explorer -->|"walkingSpeed"| traffic
    minimap -->|"worldPoint y cámara"| proj
    minimap -->|"mapStreets y cobertura"| scene
```

| Componente | Responsabilidad | Código |
|---|---|---|
| App | Estado de cámara, modo, etiquetas, animación, exploración, paneles, URL y atajos. | `src/App.tsx:App` |
| MapSurface | Canvas base y capa animada, gestos de puntero, rueda, selección por toque, foco y personaje. | `src/map/MapSurface.tsx:MapSurface` |
| projection | Proyección isométrica e inversa, cámaras, límites, zoom anclado y bandas de densidad. | `src/map/projection.ts:project`, `toWorld`, `panCamera`, `zoomAt` |
| scene | Construye la escena, define `MapMode`, dibuja la base con `renderBase` y resuelve si una huella se dibuja. | `src/map/scene.ts:createScene`, `renderBase`, `MapMode` |
| explorer | Convierte la dirección de pantalla en metros, calcula el paso, bloquea huellas y acompaña con la cámara. | `src/map/explorer.ts:stepExplorer`, `followExplorer` |
| MiniMap | Plano norte arriba en SVG con red vial, recorrido, área visible y foco al hacer clic. | `src/map/MiniMap.tsx:MiniMap` |
| traffic | Define la velocidad peatonal usada por Caminar y las rutas de ambientación. | `src/map/traffic.ts:walkingSpeed` |

## Cámara y proyección

- Origen local `[-79.90665, -6.70725]`, inclinación `tilt = 0.55` y ocho giros de 45° (`orientationCount = 8`). `project` y `unproject` convierten entre metros locales y pantalla. `src/map/projection.ts:origin`, `tilt`, `orientationCount`.
- `homeCamera` abre entre la entrada y la Plaza del Saber con zoom `1.48`; `campusCamera` encuadra el campus completo con zoom `0.86`. `src/map/projection.ts:homeCamera`, `campusCamera`.
- El zoom se limita a `0.7..5`; el centro se limita a `x ∈ [-490, 515]` e `y ∈ [-450, 345]`. `zoomAt` conserva el punto bajo el cursor y `panCamera` convierte el desplazamiento de pantalla a metros según el giro. `src/map/projection.ts:zoomAt`, `panCamera`.
- Los botones y `+`/`-` aplican factores de `1.23`; los botones se deshabilitan en los límites. `src/App.tsx:changeZoom`.
- La cámara se puede mover arrastrando, con pellizco, rueda, flechas o el minimapa; `Q`/`E` y los botones giran, y el botón de restablecer orientación solo fija `turn = 0`. `src/App.tsx:App`, `src/map/projection.ts:rotateCamera`.
- La densidad de rasterizado usa bandas `1.5`, `2.4` y `3.5`; el bitmap actual se mantiene y se regenera 150 ms después de un zoom estable. `src/map/projection.ts:rasterDensity`, `src/map/MapSurface.tsx:MapSurface`.
- `resetView` vuelve a la vista inicial o al campus completo y cierra la ficha abierta escribiendo la URL sin `?lugar`. `src/App.tsx:resetView`.

## Modos de dibujo

- **Mapa** es el modo inicial: maqueta isométrica con calles de contexto atenuadas en los bordes. `src/map/scene.ts:renderBase`.
- **Maqueta** (`model`) añade el zócalo y la sombra de isla bajo el perímetro del campus. `src/map/scene.ts:renderBase`.
- **Radiografía** (`layers`) aplana los edificios a su huella, resalta caminos y fachadas de referencia, desactiva la animación y omite efectos de clima. `src/map/scene.ts:renderBase`, `src/App.tsx:App`.
- Las transiciones y condiciones están en [Estados](states.md).

## Minimapa y teclado

El minimapa muestra norte arriba, el polígono del campus, calles y senderos, cobertura, parques urbanos, recorrido actual y el rectángulo de la vista. Al pulsarlo con puntero mueve el centro de la cámara al punto equivalente; con teclado vuelve al centro `[0, 0]`. `src/map/MiniMap.tsx:MiniMap`.

| Entrada | Efecto | Código |
|---|---|---|
| Arrastrar, rueda o pellizco | Desplaza o acerca el mapa. | `src/map/MapSurface.tsx:MapSurface` |
| Flechas | Desplaza la cámara 55 unidades si la exploración no está activa. | `src/App.tsx:App` |
| `Q` / `E` | Gira 45° a izquierda o derecha. | `src/App.tsx:rotateCamera` |
| `+` / `-` | Acerca o aleja con factor `1.23`. | `src/App.tsx:changeZoom` |
| `H` / `0` | Vuelve a la vista inicial y cierra la ficha. | `src/App.tsx:resetView` |
| `/` | Abre la búsqueda. | `src/App.tsx:openSearch` |
| `N`, `L`, `A`, `?` | Alterna día/noche, etiquetas, animación y ayuda. | `src/App.tsx:App` |
| `Escape` | Cierra paneles o sale de la exploración según el orden de [Estados](states.md). | `src/App.tsx:App` |

Los atajos se ignoran dentro de campos editables, salvo `Escape`; con la ayuda modal abierta se ignoran todos y el diálogo se cierra de forma nativa. `src/App.tsx:App`.

## Estoy aquí

El botón hace una sola lectura de ubicación por toque, pide permiso en ese momento y dibuja un punto con su margen de error. No sigue al visitante, no cambia la URL y no guarda la lectura. Avisa si no hay permiso, si tarda más de 15 s, si la lectura cae fuera del campus o del mapa y si es poco precisa; con más de 250 m de margen no dibuja nada. La decisión está en el [ADR 0005](../../adr/0005-ubicacion-del-visitante-solo-en-memoria.md). `src/App.tsx:locate`, `src/map/position.ts:readPosition`, `src/map/MapSurface.tsx:MapSurface`.

## Caminar y Bicicleta

**Caminar** avanza a `1.65 m/s` y **Bicicleta** a `4.8 m/s`; el personaje se coloca con un toque en el mapa, con `Intro` en el mapa enfocado o con un pin, y se mueve con flechas o con los botones de dirección en pantalla. La cámara acompaña al personaje y la dirección retenida se limpia al perder el foco de la ventana. El ciclo de estados y los controles están en [Estados](states.md) y [Flujos](flows.md). `src/map/explorer.ts:stepExplorer`, `src/map/MapSurface.tsx:MapSurface`.

> Inferido: al activar Caminar o Bicicleta, enfocar la superficie busca que las flechas del teclado dirijan al personaje sin exigir otro clic.

## Depende de / usado por

- Depende de React, DOM Canvas 2D, `ResizeObserver`, `prefers-reduced-motion` y de la escena construida con `src/data/campus.ts`, `src/data/landmarks.ts` y `src/data/levantamiento.ts`. `src/App.tsx:App`.
- Usado por la ficha del [Directorio](../directorio/README.md) para selección y resaltado, por [Recorridos](../recorridos/README.md) para pintar la ruta en la base, y por [Ambiente](../ambiente/README.md) y [Vida del campus](../vida-del-campus/README.md) a través de tema, hora, clima y animación.

## Hallazgos

- Si el navegador no entrega un contexto Canvas 2D, el mapa queda en blanco sin mensaje: `renderBase` devuelve `null` y `MapSurface` sale en silencio al no obtener contexto para la base animada o para las capas de pabellón. `src/map/scene.ts:renderBase`, `src/map/MapSurface.tsx:drawBaseBitmap`, `MapSurface`.
- Mientras la exploración está activa pero aún no hay personaje colocado, las flechas no desplazan la cámara y no mueven nada hasta colocar el personaje. `src/App.tsx:App`, `src/map/MapSurface.tsx:MapSurface`.

## Preguntas abiertas

- ¿Qué mensaje o alternativa debe mostrarse cuando no hay contexto Canvas 2D? `TBD (responsable: jackhfernandez)`
- ¿Debe el modo de dibujo sobrevivir a una recarga o compartirse por URL? Hoy es estado local y no se serializa. `TBD (responsable: jackhfernandez)`

## Ver también

[Estados](states.md) · [Flujos](flows.md) · [Arquitectura](../../arquitectura.md) · [Datos](../../datos.md) · [Glosario](../../glossary.md) · [Mapa de documentación](../../README.md) · [Contexto C4](../../architecture/c4-context.md) · ADR [0002](../../adr/0002-canvas-2d-con-capa-de-animacion.md), [0004](../../adr/0004-variantes-precalculadas-para-el-viento.md) · [Directorio](../directorio/README.md) · [Recorridos](../recorridos/README.md) · [Ambiente](../ambiente/README.md) · [Vida del campus](../vida-del-campus/README.md) · [Datos cartográficos](../datos-cartograficos/README.md)
