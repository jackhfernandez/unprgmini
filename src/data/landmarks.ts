import type { LonLat } from '../domain/campus.ts';
import { toLonLat, toWorld } from '../map/projection.ts';

type Facade = 'mural' | 'medicina' | 'pabellon-rojo' | 'veterinaria' | 'comedor' | 'vestibulo' | 'galeria-patio'
  | 'gallery' | 'bands' | 'fins' | 'obra' | 'portico' | 'warehouse' | 'lamas-horizontales' | 'templo' | 'reticula' | 'biologicas-obra' | 'franjas-verticales' | 'laboratorios-fisica' | 'zootecnia' | 'taller-acristalado' | 'quimica' | 'ciencias-biologicas' | 'arte-curvo' | 'oti' | 'galeria-amarilla' | 'torre-vidrio' | 'agronomia' | 'zootecnia-patio' | 'invernadero' | 'oti-h033' | 'museo-natural' | 'museo-bruning' | 'hospital' | 'mercado' | 'supermercado';
// `plan: 'z'` agrega el pasillo de planta baja en el cuello y las dos escaleras de los patios (ver map/pavilion.ts).
type BuildingArt = {
  facade: Facade; height: number; plan?: 'z';
  roof?: 'slate' | 'terracota'; trim?: 'menta' | 'gris';
  /** Color del paño en `reticula`; sin valor, crema. */
  body?: 'amarillo' | 'blanco' | 'menta';
};

// Alturas de dibujo orientativas. No representan mediciones ni se muestran en las fichas.
export const buildingArt: Readonly<Record<string, BuildingArt | undefined>> = {
  // Esquina de Medicina Humana; el decanato se identifica por separado en H050.
  'osm-way-1209870900': { facade: 'mural', height: 3.9 },
  'osm-way-1209870901': { facade: 'medicina', height: 11.5, roof: 'slate' },
  'osm-way-1209870909': { facade: 'reticula', height: 10.8, trim: 'gris', roof: 'slate' }, // H050, decanato de Medicina Humana.
  'osm-way-1209870913': { facade: 'pabellon-rojo', height: 4.6 },
  // Frente ocre de F095 junto a la vía 498416241 (H064).
  'osm-way-1209870924': { facade: 'veterinaria', height: 11.4 },
  // Frente largo de Emiliano Niño (H038).
  'osm-way-1209870897': { facade: 'comedor', height: 11.6 },
  // Patio occidental. Correspondencia visual aproximada, sin identificación de dependencias.
  'osm-way-708346933': { facade: 'vestibulo', height: 10.8 },
  'osm-way-708346934': { facade: 'galeria-patio', height: 7.4 },
  'osm-way-708346927': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346929': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346928': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346932': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346941': { facade: 'reticula', height: 10.8, trim: 'gris' }, // Entomología, F014–F015.
  'osm-way-708346935': { facade: 'agronomia', height: 10.8 }, // H012A/B, tres pisos, F117–F119.
  'osm-way-708346930': { facade: 'zootecnia-patio', height: 10.8 }, // H007, tres pisos, indicación local.
  'osm-way-708346931': { facade: 'ciencias-biologicas', height: 10.8 }, // H008, F140–F142.
  'osm-way-708346946': { facade: 'reticula', height: 7.4, trim: 'gris' }, // Auditorio de Posgrado.
  'osm-way-708346947': { facade: 'bands', height: 15 },
  'osm-way-708346948': { facade: 'reticula', height: 11.4 }, // F252–F254, alas del patio.
  'osm-way-1209870916': { facade: 'reticula', height: 7.3 }, // Microbiología, F015.
  'osm-way-1209870922': { facade: 'reticula', height: 10.8, trim: 'menta' }, // Veterinaria H063, F103–F104.
  'osm-way-1209870925': { facade: 'zootecnia', height: 14.4 }, // H065, cuatro pisos y escalera exterior F130–F132.
  'osm-way-1209870926': { facade: 'biologicas-obra', height: 10.8 }, // H066, tres pisos indicados por el usuario.
  'osm-way-1209870927': { facade: 'franjas-verticales', height: 14.4 }, // H067, cuatro pisos y fotografías aportadas.
  'osm-way-1209870928': { facade: 'taller-acristalado', height: 7.2 }, // H068, dos pisos, F137 y F139.
  'osm-way-1209870929': { facade: 'ciencias-biologicas', height: 10.8 }, // H069, F140–F142.
  'osm-way-1209870895': { facade: 'arte-curvo', height: 7.2 }, // H036, dos pisos y escaleras F084, F088–F089.
  'osm-way-1209870896': { facade: 'oti', height: 7.2 }, // H037, dos pisos y fachada F067.
  'osm-way-1209870891': { facade: 'invernadero', height: 3.5 }, // H032, malla y cubierta inclinada.
  'osm-way-1209870892': { facade: 'oti-h033', height: 7.2, roof: 'slate' }, // H033, dos pisos.
  'campo-museo-historia-natural': { facade: 'museo-natural', height: 3.1, roof: 'terracota' },
  'osm-way-1209870930': { facade: 'quimica', height: 7.2 }, // H070, dos pisos, F138 y F139.
  // Panorámicas 360° del interior (agosto–octubre de 2021) y vista satelital, como referencia visual.
  // Las estructuras coinciden; los colores de 2021 pueden haber cambiado y quedan por confirmar.
  'osm-way-708346939': { facade: 'reticula', height: 7.2, trim: 'menta' }, // H016, plaza del busto.
  'osm-way-708346940': { facade: 'reticula', height: 7.2, trim: 'menta' }, // H017, plaza del busto.
  'osm-way-1209870893': { facade: 'reticula', height: 7.2, trim: 'menta' }, // H034.
  'osm-way-708346943': { facade: 'reticula', height: 10.8, trim: 'menta' }, // H020, escalera exterior.
  'osm-way-708346944': { facade: 'reticula', height: 7.6, trim: 'menta' }, // H021, auditorio.
  'osm-way-1209870894': { facade: 'reticula', height: 3.6, trim: 'gris', body: 'blanco' }, // H035, bloque bajo.
  'osm-way-708346938': { facade: 'galeria-amarilla', height: 10.8 }, // H015, tres pisos, F156.
  'osm-way-708346942': { facade: 'reticula', height: 10.8, trim: 'menta', body: 'amarillo' }, // H019.
  'osm-way-708346936': { facade: 'laboratorios-fisica', height: 10.8 }, // H013A/B, tres pisos, fotos F112–F113 y F120–F121.
  'osm-way-1209870935': { facade: 'torre-vidrio', height: 18, roof: 'slate' }, // H074, cinco pisos, F161.
  'osm-way-708346937': { facade: 'reticula', height: 10.8, trim: 'gris', body: 'blanco' }, // H014.
  'osm-way-708346945': { facade: 'reticula', height: 10.8, trim: 'gris', body: 'blanco' }, // H022.
  'osm-way-1209870917': { facade: 'reticula', height: 3.6, trim: 'gris', body: 'menta' }, // H058.
  'osm-way-1209870919': { facade: 'reticula', height: 10.8, trim: 'gris', body: 'blanco' }, // H060.
  'osm-way-1209870918': { facade: 'reticula', height: 10.8, trim: 'menta', body: 'blanco' }, // H059, FACHSE.
  'osm-way-1209870898': { facade: 'reticula', height: 10.8, trim: 'menta', body: 'blanco' }, // H039, FACHSE.
  'osm-way-1209870899': { facade: 'reticula', height: 10.8, trim: 'menta', body: 'blanco' }, // H040.
  'osm-way-1209870920': { facade: 'reticula', height: 10.8, trim: 'menta', body: 'amarillo' }, // H061.
  'osm-way-1209870921': { facade: 'reticula', height: 10.8, trim: 'menta', body: 'amarillo' }, // H062.
  'osm-way-1209870931': { facade: 'reticula', height: 10.8, trim: 'gris', body: 'blanco' }, // H071, FACFyM.
  'osm-way-1209870932': { facade: 'reticula', height: 14.4 }, // H072, cuatro pisos.
  'osm-way-1209870933': { facade: 'reticula', height: 10.8 }, // H073, tres pisos.
  'osm-way-708346924': { facade: 'reticula', height: 7.2 }, // H001, dos pisos.
  // Ingeniería Mecánica y Eléctrica: panorámica de agosto de 2025 desde la vía sur.
  'osm-way-708346949': { facade: 'reticula', height: 14.4 }, // H026.
  'osm-way-708346950': { facade: 'reticula', height: 14.4 }, // H027.
  'osm-way-708346951': { facade: 'reticula', height: 14.4 }, // H028.
  'osm-way-1209870972': { facade: 'fins', height: 14 },
  'osm-way-1209870942': { facade: 'portico', height: 4.2 },
  'osm-way-1209870969': { facade: 'portico', height: 4.4, roof: 'slate' },
  'osm-way-1209870979': { facade: 'portico', height: 6.3, roof: 'slate' },
  'osm-way-1209870978': { facade: 'warehouse', height: 5, roof: 'terracota' },
  'campo-arquitectura': { facade: 'lamas-horizontales', height: 19, roof: 'slate' },
  'campo-informatica-1': { facade: 'obra', height: 10.8 }, // En construcción; la altura es de maqueta.
  'campo-informatica-2': { facade: 'obra', height: 10.8 },
  'campo-local-suta': { facade: 'portico', height: 4.3 },
  'osm-way-91235681': { facade: 'templo', height: 12 },
  'campo-museo-bruning': { facade: 'museo-bruning', height: 10.4 },
  'osm-way-704106918': { facade: 'hospital', height: 10.8 }, // Hospital Belén.
  'osm-way-622445680': { facade: 'mercado', height: 6.2 }, // Mercado Modelo.
  'osm-way-708346905': { facade: 'supermercado', height: 7.6 }, // Metro, nodo OSM 5517572321.
};

// Patio de referencia entre los pabellones 1 y 2. Medidas de dibujo en metros
// desde el extremo oeste de la galería norte del primero, en los ejes de la Z.
export const pavilionCourtyard = {
  building: 'osm-way-708346927',
  trees: [
    { u: 4.6, v: 3.3, radius: 2.35, rise: 5.6 },
    { u: 4.8, v: 5.8, radius: 3.15, rise: 7.6 },
    { u: 4.5, v: 8.3, radius: 2.5, rise: 5.9 },
  ],
  benches: [[2.2, 4], [2.2, 7.6], [7.2, 4], [7.2, 7.6], [4.7, 1.6], [4.7, 10]],
} as const;

// Composición local orientativa en metros al este y al sur del quiebre del
// sendero OSM 1209870879. No son mediciones ni puntos para el directorio.
export const medicineCorner = {
  kiosk: [-12, -6],
  bust: [-16, 7],
  lawn: [[-23, -6], [-18, -6], [-18, -13], [8, -13], [8, -6], [-24, 27], [-45, 25], [-45, 9], [-23, 9]],
  plants: [
    { at: [-5, -8], radius: 2.8, rise: 4.1 },
    { at: [0, -8], radius: 2.6, rise: 4 },
    { at: [4, -10], radius: 2.4, rise: 3.6, palm: true },
    { at: [-5, -3], radius: 1.8, rise: 2.3, palm: true },
    { at: [-1, -4], radius: 1, rise: 1, shrub: true },
    { at: [-17, -4], radius: 1.3, rise: 1.2, red: true, shrub: true },
    { at: [-20, -4], radius: 1.2, rise: 1, red: true, shrub: true },
    { at: [-26, 12], radius: 2, rise: 2.4, palm: true },
    { at: [-33, 14], radius: 4.1, rise: 8.4 },
    { at: [-40, 17], radius: 4.5, rise: 9.8 },
    { at: [-33, 21], radius: 3.6, rise: 7.8 },
    { at: [-28, 19], radius: 2.5, rise: 4.2, palm: true },
    { at: [17, 3], radius: 3.7, rise: 7.3 },
  ],
} as const;

// Jardín de Veterinaria en metros de dibujo desde la esquina oriental del frente.
// u sigue la fachada hacia el oeste y v avanza hacia la vía.
export const veterinaryGarden = {
  trees: [
    { u: -17, v: -6, radius: 4.2, rise: 11.8 },
    { u: -12, v: -10, radius: 3.4, rise: 10.6 },
    { u: -10, v: -2, radius: 3.6, rise: 12.7 },
    { u: -5, v: -6, radius: 3.1, rise: 10.4 },
    { u: -2.2, v: 2.5, radius: 2.2, rise: 2.1, palm: true },
    { u: 5, v: 1.7, radius: 1, rise: 0.9, shrub: true },
    { u: 10, v: 2.1, radius: 1.5, rise: 1.4, shrub: true, red: true },
    { u: 12.4, v: 5, radius: 1.3, rise: 2.3, red: true },
    { u: 21, v: 3.2, radius: 1.2, rise: 1.1, shrub: true, red: true },
    { u: 23, v: 5.5, radius: 1.4, rise: 1.7, red: true },
  ],
};

export const entrance: LonLat = [-79.9066383, -6.706302];
// Centro de la rotonda de la Plaza del Saber: el sendero circular de OSM (way 1209870952) tiene unos 18 m de diámetro.
export const plazaDelSaber: LonLat = [-79.9066839, -6.7068911];
// Posición aproximada de la plaza señalada, no una medición del monumento.
export const plazaBanderas: LonLat = [-79.9063395, -6.7070466];

export const coliseumCourtId = 'osm-way-1209870944';
export const volleyballCourtId = 'osm-way-1582400540';

// Puerta de la Escuela de Posgrado sobre Av. Huamachuco, en el retranqueo del cerco OSM
// frente al acceso vehicular (way 1188723895). El eje vehicular entra a v = +3 m (lado SSE)
// y la caseta con ingreso peatonal queda hacia el lado NNW (-v). Arte aproximado.
export const posgradoGate: { position: LonLat; tangent: readonly [number, number] } = {
  position: [-79.9041317, -6.7077326],
  tangent: [0.9195, -0.3932],
};

// Recorrido de los buses de recojo de estudiantes, según indicación local (diciembre de 2026):
// entran por el acceso sur sobre la Panamericana Norte (1N, way 1188723894), bordean el sector
// sur hacia las losas y se detienen en el paradero al sur del almacén deportivo antes de salir
// por el mismo acceso sur. Las posiciones y proporciones de la portada y el paradero son aproximadas.
export const busStop: LonLat = [-79.9049948, -6.7080585];
export const busGate: { position: LonLat; tangent: readonly [number, number] } = {
  position: [-79.9035779, -6.7086644],
  tangent: [0.8663, -0.4996],
};

// Trazado aproximado de la captura anotada por el usuario. El cuadrángulo es
// transitable en la maqueta y reserva el paradero de llegada; falta la ruta del bus.
const arrivalSouth: LonLat = [-79.905483, -6.707616];
const arrivalGateSide: LonLat = [-79.905471, -6.707374];
export const busArrivalArea: readonly LonLat[] = [
  [-79.905749, -6.707626], [-79.905759, -6.707339], arrivalGateSide, arrivalSouth,
];

export const sportsJunction: LonLat = [-79.905285, -6.707687];
const sportsWestFork: LonLat = [-79.905312, -6.707979];
const sportsSouthFork: LonLat = [-79.905283, -6.708136];

export const sportsCourtEntrances: Readonly<Record<string, LonLat>> = {
  'osm-way-1582400539': [-79.905293, -6.708329],
  'osm-way-1582400538': [-79.9052783, -6.7081248],
  'osm-way-1209870943': [-79.905373, -6.708050],
  [volleyballCourtId]: [-79.9052858, -6.7077097],
  [coliseumCourtId]: arrivalGateSide,
};

export const pickupWalk: readonly LonLat[] = [
  sportsJunction, [-79.9052315, -6.7077217], [-79.9051343, -6.7077706],
  [-79.9050558, -6.7077895], [-79.9050253, -6.7078389], [-79.905000, -6.707879],
  [-79.904963, -6.707968], [-79.904962, -6.708027], [-79.9049658, -6.7080637],
];

export const sportsWalks: readonly (readonly LonLat[])[] = [
  pickupWalk,
  [sportsJunction, [-79.9052864, -6.7078558], sportsWestFork, sportsSouthFork, [-79.9052748, -6.7082425], sportsCourtEntrances['osm-way-1582400539']],
  [sportsWestFork, sportsCourtEntrances['osm-way-1209870943']],
  [sportsSouthFork, sportsCourtEntrances['osm-way-1582400538']],
  [sportsJunction, sportsCourtEntrances[volleyballCourtId]],
  [sportsJunction, [-79.9053805, -6.7076861], arrivalSouth, arrivalGateSide],
];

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

// Quiosco cerrado sobre la arena al norte del almacén deportivo, entre este, la losa de vóley
// y el sendero 1209870965. Arte aproximado sin ficha en el directorio; falta confirmarlo en campo.
export const closedKiosk: { position: LonLat; tangent: readonly [number, number] } = {
  position: [-79.9051864, -6.7078492],
  tangent: [0.334, 0.942],
};

// Levantamiento propio sobre la maqueta (diciembre de 2026). Arte aproximado, separado de OSM;
// falta confirmar en campo las medidas.

// Huellas OSM que en campo son dos edificios separados: cada una se corta en su escalón y entre
// las mitades queda un paso tan ancho como el sendero paralelo 1209870877 (~3,1 m con bordillo).
export const splitBuildings: Readonly<Record<string, readonly (readonly LonLat[])[] | undefined>> = {
  'osm-way-708346935': [
    [[-79.9093202, -6.7074327], [-79.9091523, -6.7074378], [-79.9091523, -6.7075805], [-79.9093657, -6.7075742], [-79.9093637, -6.7075035], [-79.9093222, -6.7075047]],
    [[-79.9091243, -6.7075081], [-79.9089469, -6.7075134], [-79.9089491, -6.7075936], [-79.9089142, -6.7075945], [-79.9089162, -6.7076654], [-79.9091243, -6.7076592]],
  ],
  'osm-way-708346936': [
    [[-79.909285, -6.7071458], [-79.9091235, -6.7071526], [-79.9091235, -6.7072956], [-79.9093331, -6.7072871], [-79.90933, -6.7072083], [-79.9092875, -6.7072099]],
    [[-79.9090954, -6.7072288], [-79.9089224, -6.707236], [-79.9089252, -6.7073103], [-79.9088864, -6.7073117], [-79.908889, -6.7073798], [-79.9090954, -6.7073713]],
  ],
};

// Pasos pavimentados entre las mitades, dibujados como el sendero. Sirven para explorar
// la maqueta; no están en OSM. El de 708346936 llega hasta el sendero 1209870876.
export const buildingPassages: readonly (readonly LonLat[])[] = [
  [[-79.9091095, -6.7071458], [-79.9091095, -6.7074225]],
  [[-79.9091383, -6.7074234], [-79.9091383, -6.7076654]],
];

// Sendero norte–sur 1209870877 (sus cuatro primeros vértices) con arbustos en el borde frente
// a cada edificio que da a él; scene.ts los reparte cada pocos metros.
export const hedgedFootways: readonly { id: string; vertices: readonly [number, number] }[] = [
  { id: 'osm-way-1209870877', vertices: [0, 3] },
];

// Arbustos a ambos lados del sendero 1209870876, entre los edificios 708346935 y 708346936,
// camino a las aulas. Se dibujan aunque queden junto al sendero.
export const walkwayPlants: readonly LandmarkTree[] = [
  // Lado norte, al pie de 708346936
  { position: [-79.9093373, -6.7073021], radius: 1.2, rise: 1.4 },
  { position: [-79.9093038, -6.7073039], radius: 1.1, rise: 1.3 },
  { position: [-79.9092586, -6.7073093], radius: 1.2, rise: 1.4 },
  { position: [-79.9092097, -6.7073407], radius: 1.1, rise: 1.3 },
  { position: [-79.9091636, -6.7073587], radius: 1.2, rise: 1.4 },
  { position: [-79.9090659, -6.7073821], radius: 1.0, rise: 1.2 },
  { position: [-79.9089999, -6.7073955], radius: 1.2, rise: 1.4 },
  { position: [-79.9089574, -6.7074045], radius: 1.1, rise: 1.3 },
  { position: [-79.908923, -6.7074027], radius: 1.1, rise: 1.3 },
  { position: [-79.9088226, -6.7074045], radius: 1.2, rise: 1.4 },
  // Lado sur, frente a 708346935, y la mata más grande junto a su ala este
  { position: [-79.9090949, -6.7074467], radius: 1.1, rise: 1.3 },
  { position: [-79.9090415, -6.707453], radius: 1.1, rise: 1.3 },
  { position: [-79.9089438, -6.7074773], radius: 1.7, rise: 1.7 },
  { position: [-79.9089257, -6.7074872], radius: 1.5, rise: 1.6 },
];

// Quiosco pequeño en el rincón al sur de 708346938, junto al final de la vía de servicio
// 1209870934. Modelo de fachada crema y ventanales oscuros, a partir de F159.
// La ficha conserva el ID histórico `quiosco-electronica`, pero apunta aquí por corrección local.
export const walkwayKiosk: { position: LonLat; tangent: readonly [number, number]; scale: number } = {
  position: [-79.9085467, -6.7074081],
  tangent: [0, 1],
  scale: 0.9,
};

// Parque frente a la Biblioteca (área verde OSM 1582400545), según una captura anotada y la
// indicación local (diciembre de 2026). Arte aproximado; falta confirmar en campo las medidas.

// Caminos del parque: una cruz centrada en el altar y un tramo por el borde este que lleva al
// bebedero y enlaza con el sendero 1209870965. Forman parte de la exploración de la maqueta.
export const parkPaths: readonly (readonly LonLat[])[] = [
  [[-79.9059716, -6.7072644], [-79.9059924, -6.7075051]],
  [[-79.9057989, -6.7075033], [-79.9059924, -6.7075051], [-79.9061932, -6.7075033]],
  [[-79.9057989, -6.7075033], [-79.9057998, -6.7077602]],
];

// Hornacina junto al vestíbulo de 708346933. Posición artística frente al muro norte.
export const courtyardShrine: LonLat = [-79.908469, -6.707616];

// Pequeño altar de la Virgen en el cruce de los caminos: vitrina sobre pedestal (observación
// plaza-virgencita del levantamiento). El pin de la ficha conserva su coordenada de campo.
export const virginShrine: { position: LonLat; tangent: readonly [number, number] } = {
  position: [-79.9059924, -6.7075051],
  tangent: [0, -1],
};

// Huellas OSM que ya no corresponden a un edificio y no se dibujan.
export const removedBuildings: Readonly<Record<string, string | undefined>> = {
  // Antes tenía un toldo; hoy solo queda un bebedero, más pequeño (ver drinkingFountain).
  'osm-way-1209870977': 'bebedero sin toldo',
};

// Bebedero en el extremo oeste de la antigua huella 1209870977, al final del camino del borde este.
export const drinkingFountain: { position: LonLat; tangent: readonly [number, number] } = {
  position: [-79.9057654, -6.7077396],
  tangent: [1, 0],
};

// Portón peatonal junto a la esquina oeste del Comedor: el sendero OSM 1209870923 cruza aquí el cerco
// hacia Emiliano Niño (nodo compartido con 1209870976). Por él salen los estudiantes a la fila del
// almuerzo, que se forma en la vereda frente al ingreso. La fila y su hora son ambientación.
export const comedorGate: LonLat = [-79.9097777, -6.7056594];

// Paso por suelo abierto detrás del Comedor, entre los nodos de los senderos OSM 1209870884 y 1209870976.
// Solo lo usa la animación para llegar al portón; no se dibuja ni entra en las indicaciones al visitante.
export const comedorApproach: readonly LonLat[] = [[-79.9091829, -6.7058018], [-79.909788, -6.7057999]];

// Composición orientativa del Parque Infantil de Lambayeque (relación OSM 1338542), en metros al
// este y al sur del centro de su recuadro. Se tomó de una vista satelital y de una panorámica de la
// esquina Junín con Emiliano Niño (febrero de 2025) como referencia visual: no son mediciones, no se
// copió ninguna imagen y la posición de los juegos queda por confirmar en campo.
export const childrenPark = {
  // Galería circular con techo anular y patio abierto al centro.
  rotunda: { center: [1, 2], outer: 12.5, inner: 8.6, height: 3.4 },
  // Losa multiuso en diagonal; `axis` es el lado largo, hacia el sureste.
  court: { center: [-16.5, 22.5], axis: [0.59, 0.81], half: [15, 8] },
  // Graderías de colores entre la losa y la galería, en el lado noreste de la losa.
  steps: { offset: 9, rows: 6, depth: 0.8 },
  // Concha acústica en el lado suroeste de la losa, abierta hacia las graderías.
  shell: { position: [-25.5, 28.5], tangent: [0.81, -0.59] },
  // Edificio de dos pisos de la esquina: planta baja con reja dorada y piso alto acristalado.
  hall: { position: [-31.5, 37.5], tangent: [1, 0] },
  walk: [[-2.5, -40], [-2.5, -11]],
  // Jardineras: elipses [este, sur, radio este, radio sur, giro en grados] y círculos [este, sur, radio].
  planters: [
    [-16.5, -18.5, 6.5, 4.2, -18], [11.5, -18.5, 5.5, 6.5, 12], [19, -11, 4.2, 3, -10],
    [-28, -23, 2.2, 9, 0], [17, -24, 2, 4, 0], [23.5, -26, 2.4, 4, 0],
  ],
  rounds: [[-18.5, -26, 2.6], [8.5, -29, 2], [13.5, -33.5, 2], [18, 24.5, 1.6], [23.5, 32.5, 1.6], [18.5, 32.5, 1.4], [18, 40, 1.4]],
  // Columpios junto a Junín y un tobogán: ubicación aproximada.
  swings: [[-31, -8], [-24.5, -8]],
  slide: { position: [-28, -1], tangent: [1, 0] },
  trees: [
    ...[-14, -7, 0, 7, 14, 21].map((south, index) => ({ at: [27 + (index % 2) * 4, south] as const, radius: 4.2, rise: 9 })),
    ...[-30, -18, -6, 6, 18].map((east) => ({ at: [east, -38.5] as const, radius: 3.4, rise: 7.5 })),
    { at: [-33, -30], radius: 3.6, rise: 7.6 }, { at: [-33, -16], radius: 3.2, rise: 7 },
    { at: [-8, -14], radius: 2.2, rise: 5 }, { at: [3, -14], radius: 2.2, rise: 5 },
    { at: [12, 16], radius: 2.6, rise: 5.5 }, { at: [-14, -6], radius: 2.4, rise: 5.4 },
    { at: [-33, -2], radius: 2, rise: 9.5 },
    { at: [-6, 41], radius: 2.6, rise: 5.6 }, { at: [30, 38], radius: 3, rise: 6.5 },
  ],
} as const;

// Composición orientativa de la Plaza de Armas de Lambayeque (relación OSM 1337429), en metros al
// este y al sur del centro de su recuadro. Referencia visual: vista satelital y panorámica de julio
// de 2025 desde 2 de Mayo con Bolívar. No son mediciones ni se copió ninguna imagen.
export const armsPlaza = {
  // Alcance de los paseos, contracción del contorno OSM para los jardines (deja la vereda
  // perimetral; el lado de 8 de Octubre es oblicuo) y radio de la explanada central.
  half: [36.5, 24.5], garden: [0.745, 0.74], hub: 10.5, path: 3.2,
  fountain: { radius: 3.6 },
  // Un obelisco por esquina, según la corrección del usuario; posiciones aproximadas.
  obelisks: [[-39.6, -26.2], [35.2, 26], [40, -26], [-40, 24]],
  // Árboles del cuadrante noroeste; la escena los refleja en los otros tres con pequeñas variaciones.
  trees: [
    { at: [-11, -19], radius: 5, rise: 9.5 }, { at: [-24, -20], radius: 4.4, rise: 8.6 },
    { at: [-31, -9], radius: 4.8, rise: 9 }, { at: [-18, -6.5], radius: 3.2, rise: 7 },
    { at: [-6, -14], radius: 2.4, rise: 9, palm: true }, { at: [-34, -3], radius: 1.4, rise: 1.4, shrub: true },
    { at: [-4, -22], radius: 1.4, rise: 1.4, shrub: true },
  ],
} as const;

type LocalBox = { u: readonly [number, number]; v: readonly [number, number]; height: number };

/** Esquinas en longitud y latitud de una caja dada en metros locales (u al este y v al sur del origen). */
function boxRing(origin: LonLat, [tx, ty]: readonly [number, number], { u, v }: LocalBox): LonLat[] {
  const [x, y] = toWorld(origin);
  return ([[u[0], v[0]], [u[1], v[0]], [u[1], v[1]], [u[0], v[1]]] as const)
    .map(([a, b]) => toLonLat([x + a * tx - b * ty, y + a * ty + b * tx]));
}

// Hospital Provincial Docente Belén: el lote es la way OSM 704106918. OSM no trae sus pabellones; la
// distribución se interpretó de una vista satelital como referencia visual y las alturas son de dibujo.
export const hospitalBelen = {
  origin: [-79.901883, -6.702426],
  tangent: [0.9885, 0.1512],
  // Frente a la Panamericana, bloque central, ala norte, dos pabellones bajos al sur y techo de ambulancias.
  blocks: [
    { u: [-45, -29], v: [-54, 40], height: 7.4 },
    { u: [-3, 44], v: [-29, 2], height: 10.8 },
    { u: [-6, 34], v: [-57, -33], height: 7.4 },
    { u: [-25, 26], v: [20, 31], height: 4.2 },
    { u: [-25, 30], v: [38, 50], height: 4.2 },
    { u: [35, 46], v: [22, 34], height: 4 },
  ],
  drive: [[8, 4], [50, 4], [48, 36], [31, 36], [31, 18], [8, 18]],
  ambulance: [40, 13],
  trees: [
    { at: [-19, -44], radius: 4, rise: 8.5 }, { at: [-15, -26], radius: 4.4, rise: 9 }, { at: [-20, -9], radius: 4, rise: 8 },
    { at: [-13, 7], radius: 3.6, rise: 7.5 }, { at: [-37, 49], radius: 2.6, rise: 6 },
  ],
} as const;

// Mercado Modelo de Lambayeque: contorno de la way OSM 622445680. Las naves y sus techos son una
// interpretación de una vista satelital; los toldos son ambientación, no puestos reales.
export const mercadoModelo = {
  origin: [-79.902345, -6.705229],
  tangent: [0.9836, 0.1801],
  blocks: [
    { u: [-13, 26], v: [-20, 30], height: 6.2 },
    { u: [31, 43], v: [-62, 60], height: 5 },
    { u: [-36, 26], v: [-61, -25], height: 5 },
    { u: [-38, 26], v: [36, 62], height: 5 },
    { u: [-31, -18], v: [-20, 30], height: 5 },
  ],
} as const;

// Metro: huella OSM 708346905 con el nodo 5517572321 adentro. Volumen genérico, sin logotipo.
export const metroStore = {
  origin: [-79.903349, -6.705202],
  tangent: [0.9998, 0.022],
  // Cuerpo principal y anexo del oeste. El frente se retira 3 m de la huella para no pisar la calzada dibujada.
  blocks: [
    { u: [-14.4, 19.6], v: [-14.3, 14.3], height: 7.6 },
    { u: [-21.6, -14.5], v: [-8.1, 14.3], height: 7.6 },
  ],
} as const;

// Paradero «Micros a Chiclayo», nodo OSM 6450783586. La caseta se retira 2.4 m del nodo para no pisar la calzada y es de dibujo.
export const chiclayoStop = { position: [-79.9031831, -6.7054947], setback: 2.4, tangent: [-0.161, 0.987] } as const;

// Lugares del entorno cuyo contorno es un lote (atrio o jardín): se pinta como suelo y los edificios van
// dentro, por volúmenes con el mismo ID para que cualquiera seleccione la ficha.
export const urbanVolumes: Readonly<Record<string, readonly { ring: readonly LonLat[]; height: number }[] | undefined>> = {
  'osm-way-91235681': [{
    height: 12,
    ring: [
      [-79.906531, -6.703421], [-79.90592, -6.703421], [-79.90592, -6.703488], [-79.905884, -6.703488],
      [-79.905884, -6.703578], [-79.90592, -6.703578], [-79.90592, -6.703644], [-79.906531, -6.703644],
    ],
  }],
  'campo-museo-bruning': [{
    // Cubo de las salas.
    height: 10.4,
    ring: [[-79.903939, -6.703998], [-79.903745, -6.704041], [-79.903776, -6.704181], [-79.903971, -6.704139]],
  }, {
    // Pabellón bajo del ingreso.
    height: 3.8,
    ring: [
      [-79.903999, -6.704193], [-79.903892, -6.704217], [-79.903879, -6.70416], [-79.903794, -6.704178],
      [-79.903814, -6.704265], [-79.903725, -6.704285], [-79.903743, -6.704363], [-79.904024, -6.704302],
    ],
  }],
  'osm-way-704106918': hospitalBelen.blocks.map((block) => (
    { height: block.height, ring: boxRing(hospitalBelen.origin, hospitalBelen.tangent, block) })),
  'osm-way-622445680': mercadoModelo.blocks.map((block) => (
    { height: block.height, ring: boxRing(mercadoModelo.origin, mercadoModelo.tangent, block) })),
  'osm-way-708346905': metroStore.blocks.map((block) => (
    { height: block.height, ring: boxRing(metroStore.origin, metroStore.tangent, block) })),
};

// Iglesia San Pedro de Lambayeque, en metros al este (u) y al sur (v) del origen. Fotos públicas y una
// vista satelital sirvieron solo de referencia visual; las medidas se ajustaron a la huella OSM y las
// alturas son de dibujo.
export const sanPedroTemple = {
  origin: [-79.9062, -6.703533],
  towers: { u: -32.2, v: 8.1 },
  nave: { u: [-28, 31], v: [-5, 5], height: 12 },
  aisle: { outer: 12.4, height: 8.4, door: -3.5 },
  apse: 35,
  dome: { u: 6.4, v: 0 },
  vaults: { nave: [-21.5, -15, -8.5, -2], choir: 18 },
  // Araucarias en las esquinas del atrio que dan a 2 de Mayo.
  trees: [
    { position: [-79.90657, -6.703663], radius: 2.2, rise: 11, pine: true },
    { position: [-79.90657, -6.703387], radius: 2.2, rise: 11, pine: true },
  ],
} as const;

// Museo Arqueológico Nacional Brüning, en metros locales: u a lo largo del cubo hacia el este y v hacia
// el sur. El nodo OSM 633941418 ubica el museo; la distribución se interpretó a partir de fotos públicas
// y una vista satelital como referencia visual. No son mediciones ni se copió ninguna imagen.
export const bruningMuseum = {
  origin: [-79.903858, -6.70409],
  tangent: [0.9763, 0.2164],
  tower: { u: [-11, 11], v: [-8, 8] },
  entrance: {
    porch: { u: [-12.8, -0.6], v: [14.6, 18.6] },
    hall: { u: [-12.8, 19], v: [18.6, 27] },
    link: { u: [-0.6, 9], v: [8.1, 18.6] },
  },
  pool: { u: [-10.6, -0.8], v: [8.2, 14] },
  terrace: { u: [-15.4, -0.6], v: [8.2, 27.6] },
  path: [[-26.1, 11.6], [-15.4, 14.4], [-15.4, 18.8], [-26.1, 16.4]],
  patio: [[11, -13.7], [29.1, -13.4], [32.3, 26], [19, 28.8], [19, 18.6], [11, 18.6]],
  statue: [-13.6, 10.6],
  trees: [
    { at: [24.5, 9], radius: 4, rise: 8.5 }, { at: [-23.6, -9], radius: 1.9, rise: 4.6 },
    { at: [-23.8, 1.5], radius: 1.9, rise: 4.8 }, { at: [-23.8, 32], radius: 2, rise: 4.8 },
  ],
} as const;
