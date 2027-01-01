---
title: Directorio — componentes
owner: jackhfernandez
sources:
  - src/App.tsx
  - src/domain/campus.ts
  - src/data/campus.ts
  - src/data/huellas-identificadas.ts
  - src/data/places.json
  - src/map/MapSurface.tsx
verified: 4cae8b2
status: current
---

# Directorio

El directorio reúne las fichas editadas a mano en `src/data/places.json` con las fichas generadas a partir de los códigos H del levantamiento, y las expone al buscador, a la URL `?lugar=<id>`, a la ficha y a la selección directa sobre la maqueta. Al commit verificado suma **125 lugares**: 60 manuales, 55 generados por código H y 10 fichas que reúnen los edificios de una facultad u oficina. La lista del buscador muestra 80, porque junta los edificios que comparten nombre. `src/data/campus.ts:directory`, `src/data/huellas-identificadas.ts:extendDirectory`.

- Buscar un lugar por nombre, sigla, alias o código H, con sugerencias si hay un error de escritura.
- Ver en una sola ficha todos los edificios de una facultad, numerados en el mapa.
- Abrir una ficha desde un enlace directo o desde un pin o huella.
- Compartir la ficha con **Copiar enlace**.
- Seleccionar una huella OSM, el quiosco o el Museo de Historia Natural desde el mapa.

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    subgraph visor["Visor estático en el navegador"]
        app["App"]
        domain["domain/campus"]
        data["data/campus"]
        manual["places.json"]
        huellas["huellas-identificadas"]
        landmarks["landmarks"]
        surface["MapSurface"]
    end
    app -->|"búsqueda, URL y ficha"| domain
    app -->|"directorio"| data
    app -->|"escena y selección"| surface
    data -->|"parsea"| manual
    data -->|"extiende"| huellas
    huellas -->|"splitBuildings, partes A/B"| landmarks
    surface -->|"fichas y featureId"| data
```

| Componente | Responsabilidad | Código |
|---|---|---|
| App | Estado de selección, búsqueda, URL, historial, ficha y copia de enlace. | `src/App.tsx:App`, `placeFromLocation`, `setPlace`, `copyPlaceLink` |
| domain/campus | Tipos `Place` y `CampusFeature`, normalización, búsqueda, sugerencias y construcción de la URL. | `src/domain/campus.ts:Place`, `normalizeSearch`, `searchPlaces`, `collapseGroups`, `similarPlaces`, `placeUrl` |
| data/campus | Carga `places.json`, aplica `extendDirectory` y exporta `directory`. | `src/data/campus.ts:directory`, `extendDirectory` |
| places.json | Fichas manuales con ID, nombre, categoría, alias, posición, procedencia y accesibilidad. | `src/data/places.json` |
| huellas-identificadas | Cruza los códigos H con huellas OSM, genera alias, crea fichas `edificio-hNNN` cuando falta una manual y reúne los edificios de cada facultad. | `src/data/huellas-identificadas.ts:identifiedFootprints`, `extendDirectory`, `groupBuildings`, `interiorPoint` |
| landmarks | Define `splitBuildings` para las huellas que se dibujan como dos bloques. | `src/data/landmarks.ts:splitBuildings` |
| MapSurface | Dibuja pines y etiquetas, resalta la huella o el pin seleccionado y convierte toques en selección. | `src/map/MapSurface.tsx:MapSurface`, `finishPointer` |

## Contrato de ficha y URL

- `Place` exige `id` estable en minúsculas con guiones (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), `name`, `category`, `aliases`, `description` y `source`; `position`, `featureId`, `outsideCampus`, `accessibility`, `code`, `near` y `members` son opcionales. `src/domain/campus.ts:Place`, `tests/campus.test.ts`.
- La URL usa `?lugar=<id>` con `placeUrl`: conserva la ruta base `/unprgmini/`, el resto de parámetros y el hash; al cerrar la ficha elimina solo `lugar`. `src/domain/campus.ts:placeUrl`.
- La búsqueda normaliza tildes y mayúsculas, exige todos los términos, trata los términos numéricos como palabra completa y prioriza la ficha que lleva un código H exacto en sus alias. `src/domain/campus.ts:normalizeSearch`, `searchPlaces`.
- `collapseGroups` reemplaza los resultados que comparten nombre por la ficha que los reúne, con la cantidad de edificios. Los que tienen nombre propio, como el Decanato de Medicina Humana, siguen aparte. Un código H exacto lleva a su edificio, no a la facultad. `src/domain/campus.ts:collapseGroups`.
- La ficha de una facultad (`members`) lista sus edificios con número, los resalta todos y encuadra la cámara para que se vean juntos. En el mapa, cada edificio lleva el mismo número, y los que quedarían encimados se separan un poco con `spreadPoints`. `src/App.tsx:focusPlace`, `src/map/projection.ts:fitCamera`, `src/map/MapSurface.tsx:MapSurface`.
- Los códigos H no aparecen en el nombre. La ficha del edificio los muestra junto a la referencia conocida más cercana: «Edificio H036 · a unos 60 m de Comedor Universitario». Es distancia en línea recta entre pines, redondeada a 10 m. `src/data/huellas-identificadas.ts:nearestReference`.
- Si la búsqueda no encuentra nada, `similarPlaces` propone lugares con un nombre parecido: perdona un error en palabras de seis o siete letras y dos desde ocho. Las palabras más cortas, los números y los códigos H deben coincidir. El panel lo avisa con «No hay resultados exactos. Quizá buscas:». `src/domain/campus.ts:similarPlaces`, `src/App.tsx:App`.
- Un `?lugar=<id>` desconocido abre la vista inicial con el aviso «No encontramos ese lugar» y un botón para buscar. Al cerrarlo o buscar, el parámetro se quita de la URL con `replaceState`, sin agregar un paso al historial. `src/App.tsx:hasUnknownPlace`, `dismissUnknownPlace`.
- Hasta 760 px de ancho, la ficha se oculta mientras la búsqueda está abierta, porque ocupan el mismo espacio, y vuelve al cerrarla. `src/styles.css`.
- La ficha muestra categoría, nombre, descripción, accesibilidad observada si existe, procedencia, botón **Copiar enlace**, enlace externo si `source.url` existe y la sección **Cómo llegar** cuando el lugar tiene posición y no es la entrada ni un lugar `outsideCampus`. `src/App.tsx:App`.
- Los lugares sin `position` ni `members` no tienen pin ni ficha resaltada en el mapa; los que tienen `featureId` resaltan todas las áreas dibujadas con ese ID. `src/App.tsx:App`, `src/map/MapSurface.tsx:MapSurface`.

> Inferido: las fichas sin posición se conservan para mantener enlaces y búsqueda aunque no tengan pin ni huella asignada.

## Carga y generación

`data/campus.ts` parsea `places.json` y llama a `extendDirectory` con las huellas de `campus.geojson`; el resultado es el directorio que usa el visor. `everydayNames` agrega a algunas fichas generadas las palabras con las que se las busca, como «baño» para los Servicios Higiénicos. Las fichas generadas reciben `id` `edificio-hNNN`, categoría y nombre del código H, posición interior en la huella o primera parte, descripción específica o genérica y procedencia local con enlace al way de OSM. `src/data/campus.ts:directory`, `src/data/huellas-identificadas.ts:extendDirectory`. El modelo de datos está en [Datos](data.md) y la secuencia de construcción en [Flujos](flows.md).

## Depende de / usado por

- Depende de `src/data/places.json`, `src/data/campus.geojson`, `src/data/landmarks.ts` y de los tipos de `src/domain/campus.ts`. `src/data/campus.ts:directory`.
- Usado por `MapSurface` para pines, etiquetas y selección por huella, por la búsqueda y la ficha de `App`, y por [Recorridos](../recorridos/README.md) para obtener el destino de la ruta.

## Hallazgos

- `popstate` restaura la selección y, si hay lugar, cierra la búsqueda y enfoca la cámara, pero no cierra **Ambiente**; `setPlace` con lugar sí lo cierra. Al volver a una URL sin `?lugar` tampoco cierra búsqueda ni Ambiente ni recentra la cámara. `src/App.tsx:App`, `setPlace`.
- El código H050 queda duplicado en los alias de `decanato-medicina-humana`: ya está en `places.json` y `extendDirectory` vuelve a agregarlo al coincidir el `featureId`. `src/data/places.json`, `src/data/huellas-identificadas.ts:extendDirectory`.

## Preguntas abiertas

- ¿Debe `popstate` cerrar los mismos paneles que `setPlace`? `TBD (responsable: jackhfernandez)`
- ¿Debe validarse la unicidad de alias y códigos H antes de publicar el directorio? `TBD (responsable: jackhfernandez)`

## Ver también

[Datos](data.md) · [Flujos](flows.md) · [Arquitectura](../../arquitectura.md) · [Datos del campus](../../datos.md) · [Glosario](../../glossary.md) · [Mapa de documentación](../../README.md) · [Contexto C4](../../architecture/c4-context.md) · ADR [0001](../../adr/0001-sitio-estatico-sin-backend.md), [0003](../../adr/0003-datos-de-campo-separados-de-osm.md) · [Explorar campus](../explorar-campus/README.md) · [Recorridos](../recorridos/README.md) · [Datos cartográficos](../datos-cartograficos/README.md) · [Ambiente](../ambiente/README.md) · [Vida del campus](../vida-del-campus/README.md)
