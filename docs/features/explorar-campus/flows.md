---
title: Explorar campus — flujos
owner: jackhfernandez
sources:
  - src/App.tsx
  - src/map/MapSurface.tsx
  - src/map/explorer.ts
  - src/map/traffic.ts
  - src/map/projection.ts
verified: 5257a78
status: current
---

# Flujos

## Gesto de puntero: arrastre, toque y pellizco

```mermaid
sequenceDiagram
    autonumber
    actor U as Visitante
    participant M as MapSurface
    participant P as projection

    U->>M: pointerdown en el mapa
    M->>M: captura el puntero y guarda el punto de presión
    alt segundo puntero (pellizco)
        M->>M: marca el gesto como movido
        U->>M: pointermove de ambos punteros
        M->>P: zoomAt con factor de distancia y ancla en el punto medio
        M->>P: panCamera con el desplazamiento del punto medio
    else un puntero que se mueve
        U->>M: pointermove
        alt distancia desde la presión menor a 5 px
            M->>M: no desplaza todavía
        else distancia de 5 px o más
            M->>M: marca el gesto como movido
            M->>P: panCamera con el delta desde el punto previo
        end
    end
    U->>M: pointerup del último puntero
    alt puntero cancelado o captura perdida
        M->>M: descarta el gesto y limpia la presión
    else sin movimiento y sin cancelación
        M->>M: trata el gesto como toque
        alt exploración activa
            M->>M: coloca el personaje en worldPoint del toque
        else modo distinto de layers y el toque cae en el quiosco
            M->>M: selecciona quiosco-electronica por sus polígonos
        else el toque cae en el techo o pared del museo
            M->>M: selecciona museo-historia-natural
        else el toque cae en una huella con ficha
            M->>M: selecciona la ficha de esa huella, o la de pin más cercano
        end
    end
```

- El umbral de arrastre es de `5` píxeles; en un pellizco ambos punteros fijan el punto medio y el factor de zoom se calcula con la distancia entre ellos. `src/map/MapSurface.tsx:startPointer`, `movePointer`, `finishPointer`.
- En Radiografía (`layers`) se omite el quiosco y los edificios se tocan con altura cero, usando el anillo plano. Una huella partida en varias áreas con el mismo `id` selecciona la misma ficha. `src/map/MapSurface.tsx:finishPointer`.
- La rueda del ratón hace zoom anclado al puntero con `exp(-deltaY * unidades * 0.0015)` y equivale a `16` para modo línea o `view.height` para modo página; se ignora cuando el evento nace en un botón. `src/map/MapSurface.tsx:MapSurface`.
- Si dos fichas comparten la misma huella, gana la de pin más cercano al toque, con el desplazamiento de altura del edificio si no es Radiografía. `src/map/MapSurface.tsx:finishPointer`.

## Colocar y dirigir al personaje

```mermaid
sequenceDiagram
    autonumber
    actor U as Visitante
    participant A as App
    participant M as MapSurface
    participant E as explorer

    U->>A: pulsa Caminar o Bicicleta
    A->>M: explora el modo y enfoca la superficie
    M->>M: limpia dirección retenida y steering
    U->>M: toque en el mapa o Intro en la superficie enfocada
    M->>M: positionExplorer fija posición y tangente
    M-->>U: muestra los botones de dirección
    U->>M: mantiene flecha o pulsa botón de dirección
    M->>M: holdDirection suma la fuente y aplica un paso de 0.15 s
    loop cada cuadro con intervalo mínimo de 30 ms
        M->>E: stepExplorer con delta limitado a 60 ms
        E->>E: convierte la dirección de pantalla al giro actual y aplica 1.65 o 4.8 m/s
        alt el destino entra en un edificio o cancha y el origen no
            E-->>M: misma posición y nueva tangente
            M->>M: el personaje gira sin avanzar
        else avance permitido
            E-->>M: nueva posición y tangente
            M->>A: followExplorer desplaza la cámara
            M->>M: redibuja la capa animada y el personaje
        end
    end
    U->>M: suelta la dirección o la ventana pierde el foco
    M->>M: stopExploringInput limpia la dirección
    U->>A: pulsa el modo activo o Escape sin paneles abiertos
    A->>M: retira explorerMode
    M->>M: limpia personaje, dirección y foco
```

- Las flechas del teclado y los botones en pantalla comparten el mismo mapa de direcciones; se pueden mantener dos fuentes a la vez y la dirección resultante toma el signo de cada eje. `src/map/MapSurface.tsx:holdDirection`, `exploreKeys`.
- `stepExplorer` permite salir de una huella donde el personaje quedó colocado, pero bloquea la entrada a cualquier edificio o cancha dibujada. Al chocar, el personaje gira hacia la dirección pulsada sin avanzar. `src/map/explorer.ts:stepExplorer`, `src/map/MapSurface.tsx:moveExplorer`.
- `followExplorer` desplaza la cámara con `panCamera` en sentido opuesto al avance para que el personaje permanezca acompañado en pantalla. `src/map/explorer.ts:followExplorer`.
- Con **Animación** apagada el personaje se mueve igual, pero la fase de caminata o pedaleo queda en `0` aunque haya dirección pulsada. El personaje controlado se dibuja después de las demás personas y los vehículos, y ningún árbol ni edificio lo tapa; solo los efectos de clima se pintan encima. `src/map/MapSurface.tsx:MapSurface`.
- Activar un pin con teclado coloca al personaje en la posición del lugar; con puntero lo coloca en el punto tocado del mapa. `src/map/MapSurface.tsx:MapSurface`.
- El temporizador de dirección se cancela al soltar o al perder foco; no hay reintentos ni envíos externos. `src/map/MapSurface.tsx:MapSurface`.

## Hallazgos

Los huecos conocidos de visualización y teclado están en [Hallazgos](README.md#hallazgos). El orden de cierre de paneles está en [Estados](states.md).
