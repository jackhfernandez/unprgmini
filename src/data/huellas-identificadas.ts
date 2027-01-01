import type { CampusFeature, LonLat, Place } from '../domain/campus.ts';
import { toWorld } from '../map/projection.ts';
import { splitBuildings } from './landmarks.ts';

// Vinculación del CSV del colaborador con los IDs de OSM. Los códigos del plano son permanentes.
type IdentifiedFootprint = readonly [code: string, osm: number, name: string, category: Place['category']];
const academic = 'Académico';
const faculty = 'Facultad';
const service = 'Servicio';
const admin = 'Administración';
const ficsa = 'Facultad de Ingeniería Civil, Sistemas y Arquitectura (FICSA)';
const zootecnia = 'Facultad de Ingeniería Zootecnia (FIZ)';
const bio = 'Facultad de Ciencias Biológicas';
const agricola = 'Facultad de Ingeniería Agrícola';
const agronomia = 'Facultad de Agronomía';
const faceac = 'Facultad de Ciencias Económicas, Administrativas y Contables (FACEAC)';
const derecho = 'Facultad de Derecho y Ciencias Políticas (FDCP)';
const enfermeria = 'Facultad de Enfermería';
const fime = 'Facultad de Ingeniería Mecánica y Eléctrica (FIME)';
const oti = 'Oficina de Tecnología de Información (OTI)';
const arte = 'Facultad de Ciencias Histórico Sociales y Educación — Arte (FACHSE)';
const med = 'Facultad de Medicina Humana';
const vet = 'Facultad de Medicina Veterinaria (FMV)';
const facfym = 'Facultad de Ciencias Físicas y Matemáticas (FACFyM)';

// Palabras con las que se busca cada sitio y que su nombre oficial no contiene.
const everydayNames: Record<string, readonly string[]> = {
  'Servicios Higiénicos': ['baño', 'baños', 'SSHH', 'SS.HH.'],
  [bio]: ['biología'],
  [faceac]: ['economía', 'contabilidad'],
};

export const identifiedFootprints = [
  ['H001', 708346924, 'Servicios Higiénicos', service],
  ['H002', 708346925, ficsa, faculty],
  ['H003', 708346926, ficsa, faculty],
  ['H004', 708346927, 'Pabellón 1', academic],
  ['H005', 708346928, 'Pabellón 3', academic],
  ['H006', 708346929, 'Pabellón 2', academic],
  ['H007', 708346930, zootecnia, faculty],
  ['H008', 708346931, bio, faculty],
  ['H009', 708346932, 'Pabellón 4', academic],
  ['H010', 708346933, 'Edificio de Electrónica — FACFyM', academic],
  ['H011', 708346934, agricola, faculty],
  ['H012', 708346935, agronomia, faculty],
  ['H013', 708346936, 'Laboratorios de Física — FACFyM', academic],
  ['H014', 708346937, faceac, faculty],
  ['H015', 708346938, agricola, faculty],
  ['H016', 708346939, derecho, faculty],
  ['H017', 708346940, enfermeria, faculty],
  ['H018', 708346941, 'Laboratorio de Entomología — Facultad de Agronomía', academic],
  ['H019', 708346942, faceac, faculty],
  ['H020', 708346943, derecho, faculty],
  ['H021', 708346944, derecho, faculty],
  ['H022', 708346945, enfermeria, faculty],
  ['H023', 708346946, 'Auditorio de la Escuela de Posgrado', academic],
  ['H024', 708346947, 'Escuela de Posgrado', academic],
  ['H025', 708346948, fime, faculty],
  ['H026', 708346949, fime, faculty],
  ['H027', 708346950, fime, faculty],
  ['H028', 708346951, fime, faculty],
  ['H029', 708346952, 'Transportes (Buses)', service],
  ['H030', 708346953, 'Taller de Maquinaria Agrícola', academic],
  ['H031', 1209870874, ficsa, faculty],
  ['H032', 1209870891, 'Invernadero de la Facultad de Agronomía', academic],
  ['H033', 1209870892, oti, admin],
  ['H034', 1209870893, 'Unidad de Recursos Humanos', admin],
  ['H036', 1209870895, arte, faculty],
  ['H037', 1209870896, oti, admin],
  ['H038', 1209870897, 'Comedor Universitario', service],
  ['H039', 1209870898, arte, faculty],
  ['H040', 1209870899, arte, faculty],
  ['H041', 1209870900, med, faculty],
  ['H042', 1209870901, med, faculty],
  ['H043', 1209870902, 'Residuos de Aparatos Eléctricos y Electrónicos (RAEE)', service],
  ['H044', 1209870903, med, faculty],
  ['H047', 1209870906, arte, faculty],
  ['H048', 1209870907, arte, faculty],
  ['H049', 1209870908, med, faculty],
  ['H050', 1209870909, 'Decanato de la Facultad de Medicina Humana', faculty],
  ['H051', 1209870910, 'Grados y Títulos', admin],
  ['H052', 1209870911, arte, faculty],
  ['H053', 1209870912, arte, faculty],
  ['H054', 1209870913, 'Auditorio Francisco Aguinaga', academic],
  ['H055', 1209870914, 'Dirección de Responsabilidad Social Universitaria', admin],
  ['H056', 1209870915, 'Pabellón de servicios junto a la entrada', service],
  ['H057', 1209870916, 'Microbiología — Facultad de Ciencias Biológicas', academic],
  ['H058', 1209870917, 'Facultad de Agronomía — Sección Micro', academic],
  ['H059', 1209870918, arte, faculty],
  ['H060', 1209870919, faceac, faculty],
  ['H061', 1209870920, arte, faculty],
  ['H062', 1209870921, vet, faculty],
  ['H063', 1209870922, vet, faculty],
  ['H064', 1209870924, vet, faculty],
  ['H065', 1209870925, zootecnia, faculty],
  ['H066', 1209870926, 'Edificio de Ciencias Biológicas sin uso', faculty],
  ['H069', 1209870929, bio, faculty],
  ['H070', 1209870930, 'Facultad de Ingeniería Química e Industrias Alimentarias (FIQUIA)', faculty],
  ['H071', 1209870931, facfym, faculty],
  ['H072', 1209870932, ficsa, faculty],
  ['H073', 1209870933, ficsa, faculty],
  ['H074', 1209870935, agricola, faculty],
  ['H076', 1209870954, 'Editorial Universitaria', service],
  ['H079', 1209870969, 'Dirección de Bienestar Universitario', service],
  ['H080', 1209870972, 'Centro de Idiomas', service],
  ['H082', 1209870978, 'Gimnasio', service],
] as const satisfies readonly IdentifiedFootprint[];

// Facultades y oficinas repartidas en varios edificios. Si `id` ya es una ficha manual, esa ficha los reúne;
// si no, se crea. `also` suma fichas manuales que ocupan otro edificio del mismo grupo.
const groups: readonly { id: string; name: string; also?: readonly string[] }[] = [
  { id: 'facultad-ficsa', name: ficsa, also: ['ficsa'] },
  { id: 'facultad-zootecnia', name: zootecnia },
  { id: 'facultad-ciencias-biologicas', name: bio },
  { id: 'agronomia', name: agronomia },
  { id: 'faceac', name: faceac },
  { id: 'facultad-derecho', name: derecho },
  { id: 'facultad-enfermeria', name: enfermeria },
  { id: 'facultad-mecanica-electrica', name: fime },
  { id: 'fachse', name: arte },
  { id: 'facultad-medicina-humana', name: med, also: ['decanato-medicina-humana'] },
  { id: 'facultad-medicina-veterinaria', name: vet, also: ['medicina-veterinaria'] },
  { id: 'facultad-ingenieria-agricola', name: agricola, also: ['ingenieria-agricola'] },
  { id: 'oficina-tecnologia-informacion', name: oti },
  {
    id: 'ingenieria-computacion-informatica', name: 'Escuela Profesional de Ingeniería en Computación e Informática',
    also: ['informatica-bloque-1', 'informatica-bloque-2'],
  },
];

// Lugares que un visitante reconoce y sirven para ubicar un edificio sin nombre propio.
const references = [
  'entrada-juan-xxiii', 'rectorado', 'biblioteca', 'bienestar-universitario', 'centro-de-idiomas', 'posgrado',
  'almacen-deportivo', 'plaza-del-saber', 'paradero-buses', 'pabellon-1', 'pabellon-2', 'pabellon-3', 'pabellon-4',
  'arquitectura', 'comedor-universitario', 'edificio-electronica', 'museo-historia-natural', 'coliseo-deportivo',
  'edificio-h013', 'microbiologia-ciencias-biologicas', 'laboratorio-entomologia', 'responsabilidad-social',
];

function nearestReference(place: Place, candidates: readonly Place[]): Place['near'] {
  if (!place.position) return undefined;
  const [x, y] = toWorld(place.position);
  let near: Place['near'];
  for (const { name, position } of candidates) {
    if (!position) continue;
    const [rx, ry] = toWorld(position);
    const meters = Math.round(Math.hypot(rx - x, ry - y) / 10) * 10;
    if (!near || meters < near.meters) near = { name, meters };
  }
  return near;
}

function groupBuildings(places: readonly Place[]): Place[] {
  const landmarks = places.filter(({ id }) => references.includes(id));
  const extra: Place[] = [];
  const members = new Map<string, readonly string[]>();
  const located = new Map<string, Place['near']>();
  for (const { id, name, also = [] } of groups) {
    const buildings = places.filter((place) => also.includes(place.id) || (place.code && place.name === name));
    if (!buildings.length) continue;
    const ids = buildings.map((place) => place.id);
    for (const place of buildings) located.set(place.id, nearestReference(place, landmarks));
    members.set(id, ids);
    if (places.some((place) => place.id === id)) continue;
    extra.push({
      id, name, category: buildings[0].category, members: ids,
      aliases: [...new Set(buildings.flatMap(({ aliases }) => aliases).filter((alias) => !/^H\d{3}[AB]?$/.test(alias)))],
      description: 'Sus edificios se identificaron sobre el plano de huellas. Falta confirmar qué oficina o aula funciona en cada uno.',
      source: { label: 'Identificación local en el plano de huellas · OpenStreetMap' },
    });
  }
  return [...places.map((place) => {
    const near = located.get(place.id);
    const ids = members.get(place.id);
    return near || ids ? { ...place, ...(near ? { near } : {}), ...(ids ? { members: ids } : {}) } : place;
  }), ...extra];
}

// Punto interior de un polígono simple. El promedio de los vértices puede caer en el patio de una U.
function interiorPoint(ring: readonly LonLat[]): LonLat | undefined {
  const latitudes = [...new Set(ring.map(([, latitude]) => latitude))].sort((a, b) => a - b);
  let widest = 0;
  let point: LonLat | undefined;
  for (let row = 1; row < latitudes.length; row++) {
    const latitude = (latitudes[row - 1] + latitudes[row]) / 2;
    const crossings: number[] = [];
    for (let index = 0; index < ring.length; index++) {
      const [ax, ay] = ring[index];
      const [bx, by] = ring[(index + 1) % ring.length];
      if ((ay > latitude) !== (by > latitude)) crossings.push(ax + (bx - ax) * (latitude - ay) / (by - ay));
    }
    crossings.sort((a, b) => a - b);
    for (let index = 1; index < crossings.length; index += 2) {
      const width = crossings[index] - crossings[index - 1];
      if (width <= widest) continue;
      widest = width;
      point = [(crossings[index] + crossings[index - 1]) / 2, latitude];
    }
  }
  return point;
}

export function extendDirectory(places: readonly Place[], features: readonly CampusFeature[]): Place[] {
  const byId = new Map(features.map((feature) => [feature.id, feature]));
  const appendix: Place[] = [];
  const codes = new Map<string, string[]>();
  for (const [code, osm, name, category] of identifiedFootprints) {
    const featureId = `osm-way-${osm}`;
    const feature = byId.get(featureId);
    if (feature?.geometry.type !== 'Polygon' || feature.properties.kind !== 'building') continue;
    const parts = splitBuildings[featureId];
    const aliases = parts ? [code, `${code}A`, `${code}B`] : [code];
    codes.set(featureId, aliases);
    if (places.some((place) => place.featureId === featureId)) continue;
    const position = interiorPoint(parts?.[0] ?? feature.geometry.coordinates[0]);
    const description = code === 'H032'
      ? 'Invernadero de Agronomía con estructura de malla y cubierta inclinada. El rótulo dice «Invernadero 2» y menciona el anexo del laboratorio de Fitopatología.'
      : code === 'H033'
      ? 'Bloque de dos pisos de la Oficina de Tecnología de Información, identificado localmente. Junto a él se representa el Museo de Historia Natural.'
      : code === 'H007'
      ? 'Bloque de tres pisos de Ingeniería Zootecnia, identificado localmente frente al patio de Agronomía. Presenta marcos amarillos, paños claros y ventanas oscuras.'
      : code === 'H012'
      ? 'Dos bloques de tres pisos identificados como Agronomía. Las fotos muestran marcos amarillos, paños crema, ventanas altas con rejas y una escalera exterior gris junto al patio.'
      : code === 'H074'
      ? 'Bloque de cinco pisos de Ingeniería Agrícola, identificado por el usuario. Tiene una franja vertical acristalada oscura; el Quiosco queda enfrente.'
      : code === 'H015'
      ? 'Bloque de tres pisos identificado localmente con Ingeniería Agrícola. La foto muestra galerías, antepechos amarillos y una escalera exterior gris. El cartel de obra cercano menciona FACFyM y no identifica por sí solo el bloque.'
      : code === 'H037'
      ? 'Bloque de dos pisos de la Oficina de Tecnología de Información, identificado localmente frente a H036. La fachada fotografiada tiene columnas amarillas, paños crema, ventanas y bandas grises horizontales.'
      : code === 'H036'
      ? 'Bloque de Arte de dos pisos, identificado localmente. Tiene una fachada curva, galerías y escaleras exteriores frente a H061.'
      : code === 'H008' || code === 'H069'
      ? `Bloque identificado localmente como Ciencias Biológicas (${code}). Las fotos muestran fachadas amarillas, crema y gris oscuro, y el letrero de la facultad. La conexión con el bloque vecino está pendiente de revisar.`
      : code === 'H070'
      ? 'Bloque de dos pisos de la Facultad de Ingeniería Química e Industrias Alimentarias, según la identificación local. Las fotos muestran marcos amarillos, paños claros y ventanas altas oscuras.'
      : code === 'H065'
      ? 'Bloque de cuatro pisos identificado localmente con Ingeniería Zootecnia. Las fotos muestran marcos amarillos, paños crema y una escalera exterior con antepechos grises.'
      : code === 'H013'
      ? 'Dos bloques de tres pisos identificados como laboratorios de Física. Las fotos muestran marcos amarillos, paños crema y grises, escaleras exteriores y rampas o rebajes azules junto al patio.'
      : parts ? `Identificación local de los dos bloques ${code}A y ${code}B.`
      : `Identificación local en el plano de huellas (${code}).`;
    appendix.push({
      id: `edificio-${code.toLowerCase()}`, name, code, category, aliases: [...aliases, ...everydayNames[name] ?? []], position,
      ...(position ? { featureId } : {}),
      description,
      ...(['H012', 'H013', 'H008', 'H069'].includes(code) ? { accessibility: 'Se observan rampas o rebajes azules en el patio; no se ha verificado la accesibilidad de un recorrido completo.' } : {}),
      source: { label: code === 'H032' || code === 'H033' ? `Identificación local ${code} y fotografías adjuntas · OpenStreetMap` : code === 'H007' ? 'Identificación local H007 y fotografías del patio · OpenStreetMap' : code === 'H012' ? 'Identificación local H012 y fotografías F117–F119 · OpenStreetMap' : code === 'H074' ? 'Identificación local H074 y fotografía F161 · OpenStreetMap' : code === 'H015' ? 'Identificación local H015 y fotografía F156 · OpenStreetMap' : code === 'H037' ? 'Identificación local H037 y fotografía F067 · OpenStreetMap' : code === 'H036' ? 'Identificación local H036 y fotografías F084, F088 y F089 · OpenStreetMap' : code === 'H008' || code === 'H069' ? `Identificación local ${code} y fotografías F140–F142 · OpenStreetMap` : code === 'H070' ? 'Identificación local H070 y fotografías F138–F139 · OpenStreetMap' : code === 'H065' ? 'Identificación local H065 y fotografías F130–F132 · OpenStreetMap' : code === 'H013' ? 'Identificación local H013 y fotografías F112, F113, F120 y F121 · OpenStreetMap' : `CSV de identificación local · ${code} · OpenStreetMap`, url: `https://www.openstreetmap.org/way/${osm}` },
    });
  }
  return groupBuildings([...places.map((place) => {
    const aliases = place.featureId && codes.get(place.featureId);
    return aliases ? { ...place, code: aliases[0], aliases: [...place.aliases, ...aliases] } : place;
  }), ...appendix]);
}
