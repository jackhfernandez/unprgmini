import type { CampusFeature, LonLat } from '../domain/campus.ts';
import { toLonLat, toWorld } from '../map/projection.ts';

// Dos bloques en construcción de la escuela de Computación e Informática, en el espacio vacío al costado de
// los Laboratorios de Física (H013), al oeste. Indicación local del 31/12/2026: su lugar, su número y que son grandes.
// Las medidas son de maqueta. Para moverlos basta cambiar `center` y los dos pines de places.json, que van
// en el extremo que mira al sendero del laboratorio.
const informaticaWorks = { center: [-79.909671, -6.707421] as LonLat, width: 44, depth: 18, gap: 10 };

function worksBlock(side: 1 | -1): LonLat[] {
  const [x, y] = toWorld(informaticaWorks.center);
  const { width, depth, gap } = informaticaWorks;
  const [north, south] = side < 0 ? [y - gap / 2 - depth, y - gap / 2] : [y + gap / 2, y + gap / 2 + depth];
  return ([[x - width / 2, north], [x + width / 2, north], [x + width / 2, south], [x - width / 2, south], [x - width / 2, north]] as const)
    .map(([east, down]) => toLonLat([east, down]));
}

// Contorno de maqueta: punto de la hoja del 16/12 y fotos 110521–110731 del 19/12.
// Entre el Pabellón 1 y el paso que se ve junto a la torre gris. No es un levantamiento topográfico.
export const fieldBuildings: readonly CampusFeature[] = [{
  type: 'Feature',
  id: 'campo-arquitectura',
  properties: { kind: 'building' },
  geometry: {
    type: 'Polygon',
    coordinates: [[
      [-79.906690, -6.707738], [-79.906315, -6.707756], [-79.906319, -6.707872],
      [-79.906688, -6.707853], [-79.906696, -6.707873], [-79.906713, -6.707872],
      [-79.906708, -6.707832], [-79.906694, -6.707833], [-79.906690, -6.707738],
    ]],
  },
}, {
  // Museo al este de H033, hacia el parque; posición y contorno aproximados.
  type: 'Feature',
  id: 'campo-museo-historia-natural',
  properties: { kind: 'building' },
  geometry: { type: 'Polygon', coordinates: [[
    [-79.907829, -6.707272], [-79.907801, -6.707272], [-79.907801, -6.707340],
    [-79.907829, -6.707340], [-79.907829, -6.707272],
  ]] },
}, {
  // F280 muestra el local al oeste del camino y la losa al este. El contorno es de maqueta.
  type: 'Feature',
  id: 'campo-local-suta',
  properties: { kind: 'building' },
  geometry: { type: 'Polygon', coordinates: [[
    [-79.905730, -6.708110], [-79.905629, -6.708114], [-79.905638, -6.708221],
    [-79.905737, -6.708217], [-79.905730, -6.708110],
  ]] },
}, {
  type: 'Feature',
  id: 'campo-informatica-1',
  properties: { kind: 'building' },
  geometry: { type: 'Polygon', coordinates: [worksBlock(-1)] },
}, {
  type: 'Feature',
  id: 'campo-informatica-2',
  properties: { kind: 'building' },
  geometry: { type: 'Polygon', coordinates: [worksBlock(1)] },
}];

// Lugares del entorno sin contorno en OSM. Lote del Museo Brüning entre Huamachuco y Atahualpa: contiene el
// nodo OSM 633941418 y su contorno es de maqueta (ver `bruningMuseum` en landmarks.ts).
export const fieldUrban: readonly CampusFeature[] = [{
  type: 'Feature',
  id: 'campo-museo-bruning',
  properties: { kind: 'building' },
  geometry: { type: 'Polygon', coordinates: [[
    [-79.904060, -6.703914], [-79.903575, -6.704029], [-79.903624, -6.704381],
    [-79.904164, -6.704376], [-79.904060, -6.703914],
  ]] },
}, {
  // Andén de dibujo alrededor del nodo OSM 6450783586, «Micros a Chiclayo» (ver `chiclayoStop`).
  type: 'Feature',
  id: 'campo-paradero-chiclayo',
  properties: { kind: 'green' },
  geometry: { type: 'Polygon', coordinates: [[
    [-79.903172, -6.705442], [-79.903194, -6.705575], [-79.903241, -6.705567],
    [-79.903219, -6.705434], [-79.903172, -6.705442],
  ]] },
}];

// Sector arbolado de F075, F225 y F229. La way 551192085 sirve de referencia:
// el césped y las copas se dibujan retirados de la calzada, sin atribuirle un uso zoológico.
export const groveId = 'campo-arboleda-vicerrectorado';
export const danceFloorId = 'campo-losa-danzas';
export const flagsGardenId = 'campo-jardin-banderas';
export const waterGardenId = 'campo-cesped-ficsa';
export const ficsaGardenId = 'campo-jardin-h072-h073';
// Punto aproximado señalado en la captura; no es una medición topográfica.
export const waterTower: LonLat = [-79.906155, -6.708392];
export const fieldGroves: readonly CampusFeature[] = [{
  type: 'Feature',
  id: groveId,
  properties: { kind: 'green' },
  geometry: {
    type: 'Polygon',
    coordinates: [[
      [-79.906575, -6.706337], [-79.905325, -6.706385], [-79.905347, -6.706902],
      [-79.905605, -6.706883], [-79.906379, -6.706845], [-79.906475, -6.706834],
      [-79.906509, -6.706750], [-79.906565, -6.706705], [-79.906575, -6.706337],
    ]],
  },
}, {
  // Césped aproximado entre los edificios de FICSA; las vías se dibujan encima.
  type: 'Feature',
  id: ficsaGardenId,
  properties: { kind: 'green' },
  geometry: { type: 'Polygon', coordinates: [[
    [-79.907950, -6.707910], [-79.906990, -6.707875],
    [-79.906990, -6.708180], [-79.907410, -6.708245],
    [-79.907930, -6.708245], [-79.907950, -6.707910],
  ]] },
}, {
  type: 'Feature',
  id: waterGardenId,
  properties: { kind: 'green' },
  geometry: { type: 'Polygon', coordinates: [[
    [-79.906970, -6.708020], [-79.906225, -6.708035],
    [-79.906225, -6.708068], [-79.906260, -6.708511],
    [-79.906970, -6.708448], [-79.906970, -6.708020],
  ]] },
}, {
  // Jardín aproximado alrededor de la plaza, sin modificar las vías OSM.
  type: 'Feature',
  id: flagsGardenId,
  properties: { kind: 'green' },
  geometry: { type: 'Polygon', coordinates: [[
    [-79.906480, -6.706983], [-79.906115, -6.706999],
    [-79.906110, -6.707138], [-79.906470, -6.707135],
    [-79.906480, -6.706983],
  ]] },
}, {
  // Cuadrángulo marcado frente a H056, al oeste de la Plaza del Saber.
  // No se añaden marcas deportivas: actualmente se usa como espacio de danza.
  type: 'Feature',
  id: danceFloorId,
  properties: { kind: 'court' },
  geometry: { type: 'Polygon', coordinates: [[
    [-79.907190, -6.706851], [-79.907035, -6.706837],
    [-79.907012, -6.706962], [-79.907178, -6.706990],
    [-79.907190, -6.706851],
  ]] },
}];

// Claros de tierra dentro del césped; contornos de dibujo inspirados en las fotos.
export const groveClearings: readonly (readonly LonLat[])[] = [
  [[-79.905674, -6.706844], [-79.905584, -6.706850], [-79.905530, -6.706815],
    [-79.905554, -6.706776], [-79.905650, -6.706760], [-79.905724, -6.706796]],
  [[-79.906100, -6.706605], [-79.905962, -6.706642], [-79.905865, -6.706590],
    [-79.905889, -6.706525], [-79.905978, -6.706492], [-79.906121, -6.706521]],
  [[-79.906440, -6.706697], [-79.906376, -6.706738], [-79.906288, -6.706700],
    [-79.906289, -6.706646], [-79.906368, -6.706599], [-79.906429, -6.706640]],
];

export type FieldSurface = 'concreto';

// Superficie observada en tramos reconocibles; se aplica solo al dibujo.
export const fieldSurfaces: Readonly<Record<string, FieldSurface | undefined>> = {
  'osm-way-1582400544': 'concreto',
  'osm-way-1209870949': 'concreto',
  'osm-way-1209870973': 'concreto', // Vía al oeste del Coliseo, frente a la explanada.
};

export const fieldWalkways: readonly (readonly LonLat[])[] = [
  // Sigue el paso visto desde la fachada de Arquitectura, hasta la vía al este.
  [[-79.906298, -6.707721], [-79.906304, -6.707879], [-79.906266, -6.707881]],
  // Sendero paralelo a la fachada sur que aparece en la toma hacia la plaza de mástiles.
  [[-79.906047, -6.707192], [-79.905877, -6.707203], [-79.905540, -6.707221]],
  // Vereda al norte de la calzada (F225–F229), desde la curva del óvalo hacia el este.
  [[-79.906477, -6.706865], [-79.906370, -6.706869], [-79.905776, -6.706899],
    [-79.905436, -6.706915], [-79.905354, -6.706921]],
  // Conexión gráfica desde el borde de la losa de danzas hasta la vereda junto a la pista.
  [[-79.907095, -6.706976], [-79.907118, -6.707162]],
];

// Árboles del patio entre Agronomía H012 y H007. Posiciones y tamaños de dibujo aproximados.
export const agronomyTrees: readonly { position: LonLat; radius: number; rise: number; pine?: boolean }[] = [
  { position: [-79.909318, -6.707630], radius: 2.3, rise: 13, pine: true },
  { position: [-79.909225, -6.707632], radius: 3.0, rise: 7.5 },
];

// Arbolado aproximado visto junto a H072 y H073; no indica especies ni posición medida.
export const ficsaTrees: readonly { position: LonLat; radius: number; rise: number }[] = [
  { position: [-79.907225, -6.708015], radius: 4.1, rise: 10 },
  { position: [-79.907190, -6.708065], radius: 3.7, rise: 9.5 },
  { position: [-79.907140, -6.708100], radius: 3.5, rise: 9 },
  { position: [-79.907310, -6.708105], radius: 3.8, rise: 10 },
  { position: [-79.907595, -6.708065], radius: 3.5, rise: 9 },
  { position: [-79.907915, -6.708090], radius: 3.8, rise: 10 },
];

export const fieldAccesses: readonly { position: LonLat; kind: 'rampa' | 'rebaje' }[] = [
  // Posiciones aproximadas del elemento, ubicadas por fachada/cruce, no por el GPS de la cámara.
  { position: [-79.905818, -6.707197], kind: 'rampa' }, // Rectorado, 110833
  { position: [-79.906304, -6.707839], kind: 'rampa' }, // Arquitectura, 110649
  { position: [-79.905457, -6.707335], kind: 'rebaje' }, // Esquina del portón del Coliseo, 111231
  { position: [-79.904607, -6.706351], kind: 'rampa' }, // Bienestar, 114302
  { position: [-79.909105, -6.707922], kind: 'rebaje' }, // Ciencias Biológicas H008, F140–F142; posición aproximada.
  { position: [-79.908881, -6.708023], kind: 'rebaje' }, // Ciencias Biológicas H069, F140–F142; posición aproximada.
  { position: [-79.909255, -6.707426], kind: 'rampa' }, // Agronomía H012A, F117–F119; posición aproximada.
  { position: [-79.909015, -6.707503], kind: 'rampa' }, // Agronomía H012B, fotos del patio; posición aproximada.
  { position: [-79.907796, -6.707306], kind: 'rebaje' }, // Museo, hacia el parque; posición aproximada.
];
