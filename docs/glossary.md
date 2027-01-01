---
title: Glosario
owner: jackhfernandez
sources:
  - src/domain/campus.ts
  - src/map/projection.ts
  - src/map/weather.ts
  - src/data/huellas-identificadas.ts
  - src/data/campus.ts
verified: 5257a78
status: current
---

# Glosario

## Lugares y geometría

| Término | Significado | No confundir con | En el código |
|---|---|---|---|
| Lugar | Entrada del directorio con ID estable, nombre, categoría y procedencia | Huella: un lugar puede no tener ninguna | `Place` |
| Ficha | Panel que muestra un lugar seleccionado | El lugar en sí | `App.tsx`, `.place-panel` |
| Ficha de grupo | Ficha que reúne los edificios de una facultad u oficina | Cada edificio, que conserva su ficha y su enlace | `Place.members`, `groupBuildings` |
| Directorio | Fichas manuales más las generadas por código H | El GeoJSON | `directory`, `extendDirectory` |
| Huella | Contorno de un edificio en planta, de OSM o de campo | Prueba de que el edificio está identificado | `CampusFeature` con `kind: 'building'` |
| Código H | Número permanente de una huella en el plano (`H038`). `A` y `B` nombran las partes de una huella dividida | Los números del cartel del campus | `identifiedFootprints`, `numeracion-huellas.csv` |
| Pin | Marca de la posición de un lugar | Una puerta: el pin no siempre señala el acceso | `Place.position` |
| Cobertura | Área que se dibuja con detalle; hoy, todo el perímetro OSM | Límite oficial de la universidad | `coverage` |
| Entorno | Lugares públicos de Lambayeque fuera del campus | El campus: no reciben recorridos | `outsideCampus`, `urbanFeatures` |
| Levantamiento | Recorrido fotográfico y sus observaciones | Medición topográfica | `levantamiento.ts`, `docs/levantamientos/` |
| Instantánea OSM | Copia de la geometría de OpenStreetMap en una fecha | Datos en vivo | `campus.geojson`, `lambayeque.geojson` |

## Vista

| Término | Significado | No confundir con | En el código |
|---|---|---|---|
| Giro | Una de las ocho orientaciones, en pasos de 45° | Rotación libre | `Camera.turn`, de 0 a 7 |
| Mapa | Vista inicial, con las calles cercanas | Maqueta | `MapMode` `'map'` |
| Maqueta | Vista en isla. También nombra al dibujo del campus en general | Mapa | `MapMode` `'model'` |
| Radiografía | Vista aplanada que resalta caminos y edificios con fachada de referencia | Planos interiores | `MapMode` `'layers'` |
| Bitmap base | Imagen del campus para un giro y unas opciones | Capa animada | `renderBase`, `BaseBitmap` |
| Capa animada | Segundo canvas, con personas, vehículos y clima | Bitmap base | `MapSurface`, `traffic` |
| Velo | Objeto casi transparente porque tapa una ubicación clave en ese giro; también, el tinte de color del ambiente | — | `veilAlpha`, `atmosphereVeils` |

## Movimiento y ambiente

| Término | Significado | No confundir con | En el código |
|---|---|---|---|
| Recorrido | Línea orientativa desde una de las dos puertas hasta el camino más cercano al lugar | Permiso de acceso o ruta accesible | `campusRoute` |
| Caminar y Bicicleta | Modos para mover un personaje por la maqueta | «A pie» y «En bicicleta» de la ficha, que trazan un recorrido | `explorerMode` frente a `travelMode` |
| Ambiente | Hora y clima elegidos por la persona | Datos meteorológicos o la hora real | `TimeOfDay`, `Weather` |
| Tema | Día o noche, derivado de la hora | Tema del sistema operativo | `themeForTimeOfDay` |
| Ambientación | Personas, partidos, bus y fila simulados | Horarios, cupos o accesos reales | `campusPeople.ts`, `sportsPickup.ts` |
| Pabellón en Z | Cada uno de los cuatro pabellones de aulas con dos alas unidas por un cuello | Otros edificios de facultades | `plan: 'z'`, `pavilion.ts` |
