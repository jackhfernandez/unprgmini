import type { LonLat } from '../domain/campus.ts';

type Facade = 'gallery' | 'bands' | 'fins' | 'portico' | 'warehouse';
// `plan: 'z'` agrega el pasillo de planta baja en el cuello y las dos escaleras de los patios (ver map/pavilion.ts).
type BuildingArt = { facade: Facade; height: number; plan?: 'z' };

// Alturas de dibujo orientativas. No representan mediciones ni se muestran en las fichas.
export const buildingArt: Readonly<Record<string, BuildingArt | undefined>> = {
  'osm-way-708346927': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346929': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346928': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346932': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346947': { facade: 'bands', height: 15 },
  'osm-way-1209870972': { facade: 'fins', height: 14 },
  'osm-way-1209870942': { facade: 'portico', height: 4.2 },
  'osm-way-1209870979': { facade: 'portico', height: 5.5 },
  'osm-way-1209870978': { facade: 'warehouse', height: 5 },
};

export const entrance: LonLat = [-79.9066383, -6.706302];
// Centro de la rotonda de la Plaza del Saber: el sendero circular de OSM (way 1209870952) tiene unos 18 m de diámetro.
export const plazaDelSaber: LonLat = [-79.9066839, -6.7068911];

export const coliseumCourtId = 'osm-way-1209870944';
export const volleyballCourtId = 'osm-way-1582400540';

// Recorrido de los buses de recojo de estudiantes, según indicación local (diciembre de 2026):
// entran por Av. Huamachuco junto a una carpa azul, dan la vuelta a las losas y se detienen
// en el paradero al sur del almacén deportivo antes de salir por donde entraron.
// Las posiciones del paradero y de la carpa son aproximadas.
export const busStop: LonLat = [-79.9049948, -6.7080585];
export const busGate: LonLat = [-79.9040722, -6.7076812];

export type LandmarkTree = {
  position: LonLat;
  radius: number;
  rise: number;
};

// Árboles sobre la arena en torno al paradero, al sur-sureste del almacén deportivo y en
// diagonal junto a la vía de servicio este (way 369938623). Arte aproximado, separado de OSM.
export const landmarkTrees: readonly LandmarkTree[] = [
  // Entorno del paradero y borde sur-sureste del almacén deportivo
  { position: [-79.9050626, -6.7080764], radius: 3.3, rise: 7.8 },
  { position: [-79.90504, -6.7080001], radius: 3.4, rise: 7.9 },
  { position: [-79.9049975, -6.7079911], radius: 3.3, rise: 7.8 },
  // Línea diagonal hacia el suroeste sobre la arena, junto a la vía de servicio este
  { position: [-79.9049495, -6.7081708], radius: 3.4, rise: 7.9 },
  { position: [-79.904926, -6.7082354], radius: 3.5, rise: 8.0 },
  { position: [-79.9049025, -6.7083001], radius: 3.4, rise: 7.9 },
  { position: [-79.9048754, -6.7083729], radius: 3.5, rise: 8.0 },
];

// Quiosco cerrado sobre la arena al noreste del almacén deportivo, entre este y el sendero
// 1209870965. Arte aproximado sin ficha en el directorio; falta confirmarlo en campo.
export const closedKiosk: { position: LonLat; tangent: readonly [number, number] } = {
  position: [-79.90504, -6.7078698],
  tangent: [0.334, 0.942],
};
