---
title: Explorar campus — estados
owner: jackhfernandez
sources:
  - src/App.tsx
  - src/map/MapSurface.tsx
  - src/map/explorer.ts
verified: 5257a78
status: current
---

# Estados

## Modo de dibujo

`MapMode` es un estado local de `App` con tres valores: `map`, `model` y `layers`. No se guarda en la URL ni en almacenamiento. `src/map/scene.ts:MapMode`, `src/App.tsx:App`.

```mermaid
stateDiagram-v2
    [*] --> map
    map --> model: pulsar Maqueta
    model --> map: pulsar Maqueta
    map --> layers: pulsar Radiografía
    layers --> map: pulsar Radiografía
    model --> layers: pulsar Radiografía
    layers --> model: pulsar Maqueta
```

| Desde | Hasta | Disparador | Guarda | Código |
|---|---|---|---|---|
| inicial | `map` | carga del visor | — | `src/App.tsx:App` |
| `map` | `model` | pulsar Maqueta | — | `src/App.tsx:App` |
| `model` | `map` | pulsar Maqueta | — | `src/App.tsx:App` |
| `map` | `layers` | pulsar Radiografía | — | `src/App.tsx:App` |
| `layers` | `map` | pulsar Radiografía | — | `src/App.tsx:App` |
| `model` | `layers` | pulsar Radiografía | — | `src/App.tsx:App` |
| `layers` | `model` | pulsar Maqueta | — | `src/App.tsx:App` |

En `layers`, el botón **Animación** queda deshabilitado, la capa de tráfico no se crea salvo que la exploración esté activa y la base omite efectos atmosféricos y volumen 3D. `src/App.tsx:App`, `src/map/MapSurface.tsx:MapSurface`, `src/map/scene.ts:renderBase`.

## Ciclo del explorador

`explorerMode` distingue `walking` y `cycling`; el personaje (`explorer` y `explorerRef`) nace al colocar la posición. `src/App.tsx:App`, `src/map/MapSurface.tsx:MapSurface`.

```mermaid
stateDiagram-v2
    [*] --> off
    off --> mode_on: activar Caminar o Bicicleta
    mode_on --> off: Escape o pulsar el modo activo
    mode_on --> placed: toque en el mapa, Intro o pin
    placed --> moving: mantener flecha o pulsar botón de dirección
    moving --> placed: soltar la dirección o perder foco de ventana
    placed --> off: Escape o pulsar el modo activo
    moving --> off: Escape o pulsar el modo activo
    note right of placed
        Cambiar entre Caminar y Bicicleta conserva la posición
        y cambia el modelo del personaje controlado.
    end note
```

| Desde | Hasta | Disparador | Guarda | Código |
|---|---|---|---|---|
| `off` | `mode_on` | pulsar Caminar o Bicicleta | el modo seleccionado no era el activo | `src/App.tsx:App` |
| `mode_on` | `off` | pulsar el modo activo o `Escape` | no hay panel ni ficha que consuman el `Escape` | `src/App.tsx:App` |
| `mode_on` | `placed` | toque sin arrastre en el mapa | puntero único, no cancelado y sin movimiento de 5 px | `src/map/MapSurface.tsx:finishPointer`, `positionExplorer` |
| `mode_on` | `placed` | `Intro` en la superficie enfocada | no existe personaje colocado | `src/map/MapSurface.tsx:MapSurface` |
| `mode_on` | `placed` | activar un pin | el pin esté visible | `src/map/MapSurface.tsx:MapSurface` |
| `placed` | `moving` | mantener flecha o pulsar botón de dirección | existe personaje y la entrada no está repetida | `src/map/MapSurface.tsx:holdDirection` |
| `moving` | `placed` | soltar dirección o perder foco de ventana | — | `src/map/MapSurface.tsx:stopExploringInput` |
| `moving` | `moving` | intentar avanzar contra una huella | el destino cae dentro de edificio, cancha o casa de las calles y el origen no | `src/map/explorer.ts:stepExplorer` |
| `placed` o `moving` | `off` | `Escape` o pulsar el modo activo | no hay panel ni ficha abiertos | `src/App.tsx:App` |

Al salir de `explorerMode` se limpian el personaje, la dirección retenida y el estado de dirección. Un nuevo toque o pin recoloca el personaje. Al cambiar entre Caminar y Bicicleta con el personaje colocado se conserva la posición y se limpia la dirección pulsada. `src/map/MapSurface.tsx:MapSurface`.

## Paneles y orden de Escape

`App` mantiene los estados booleanos `ambienteOpen` y `searchOpen`, además de `selected` para la ficha, `unknownPlace` para el aviso de un enlace sin ficha y el diálogo modal de ayuda. Abrir la búsqueda o una ficha cierra el aviso. Hasta 760 px, la ficha queda oculta detrás de la búsqueda sin perder la selección. `src/App.tsx:App`, `src/styles.css`.

```mermaid
stateDiagram-v2
    [*] --> closed
    closed --> search_open: pulsar Buscar o tecla /
    closed --> ambiente_open: pulsar Ambiente
    closed --> ficha_open: setPlace con un lugar
    search_open --> ambiente_open: abrir Ambiente
    ambiente_open --> search_open: abrir Búsqueda
    search_open --> ficha_open: seleccionar resultado
    ambiente_open --> ficha_open: setPlace con un lugar
    search_open --> closed: Cerrar búsqueda o Escape
    ambiente_open --> closed: Escape, pulsar Ambiente o clic fuera
    ficha_open --> closed: Cerrar ficha o Escape
```

| Desde | Hasta | Disparador | Guarda | Código |
|---|---|---|---|---|
| `closed` | `search_open` | botón Buscar o `/` | — | `src/App.tsx:openSearch` |
| `closed` | `ambiente_open` | botón Ambiente | — | `src/App.tsx:openAmbiente` |
| `closed` | `ficha_open` | búsqueda, pin o huella | lugar con `id` válido | `src/App.tsx:setPlace` |
| `search_open` | `ambiente_open` | abrir Ambiente | — | `src/App.tsx:openAmbiente` |
| `ambiente_open` | `search_open` | abrir Búsqueda | — | `src/App.tsx:openSearch` |
| `search_open` o `ambiente_open` | `ficha_open` | seleccionar un lugar | — | `src/App.tsx:setPlace` |
| `ficha_open` | `closed` | Cerrar ficha o `Escape` | — | `src/App.tsx:closeDetail`, `setPlace` |
| `ambiente_open` | `closed` | clic fuera, Escape o pulsar Ambiente | el clic no cae dentro del panel ni del botón | `src/App.tsx:App`, `closeAmbiente` |

La ayuda abre un `<dialog>` modal con `showModal()` y cierra con el comportamiento nativo; `openHelp` cierra Ambiente antes de abrirlo y `onClose` devuelve el foco al botón de ayuda. `src/App.tsx:openHelp`.

Orden del atajo `Escape` en la ventana:

1. Si la ayuda está abierta, el atajo se ignora y el diálogo nativo se cierra; el foco vuelve a `helpToggle`. `src/App.tsx:App`.
2. Si `ambienteOpen`, ejecuta `closeAmbiente` y enfoca `ambienteToggle`. `src/App.tsx:closeAmbiente`.
3. Si `searchOpen`, ejecuta `closeSearch` y enfoca `searchToggle`. `src/App.tsx:closeSearch`.
4. Si hay `selected`, ejecuta `closeDetail`: borra `?lugar`, cierra la ficha y devuelve el foco al origen o al botón de búsqueda. `src/App.tsx:closeDetail`.
5. Si `unknownPlace`, cierra el aviso y quita `?lugar` de la URL. `src/App.tsx:dismissUnknownPlace`.
6. Si `explorerMode` está activo, lo desactiva y limpia el personaje. `src/App.tsx:App`.
7. Si no aplica ninguno, no hace nada.

`Escape` se procesa antes de descartar eventos originados en campos editables; el resto de atajos sí se ignoran en `input`, `textarea` y `contenteditable`. `src/App.tsx:App`.

## Hallazgos

Sin hallazgos propios de estados. Los huecos conocidos de paneles y URL están en [Hallazgos del directorio](../directorio/README.md#hallazgos) y los de Canvas en [Hallazgos de explorar campus](README.md#hallazgos).
