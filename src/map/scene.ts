import type { AreaKind, CampusFeature, LineKind, LonLat, Point } from '../domain/campus.ts';
import {
  armsPlaza, bruningMuseum, buildingArt, buildingPassages, busArrivalArea, busGate, busStop, childrenPark, closedKiosk, coliseumCourtId, comedorGate, courtyardShrine, drinkingFountain, entrance,
  hedgedFootways, hospitalBelen, landmarkTrees, medicineCorner, parkPaths, pavilionCourtyard, plazaBanderas, plazaDelSaber, posgradoGate, removedBuildings, sanPedroTemple, splitBuildings, sportsCourtEntrances,
  sportsWalks, urbanVolumes, veterinaryGarden, virginShrine, volleyballCourtId, walkwayKiosk, walkwayPlants,
} from '../data/landmarks.ts';
import { agronomyTrees, danceFloorId, ficsaGardenId, ficsaTrees, fieldAccesses, fieldSurfaces, fieldWalkways, flagsGardenId, groveClearings, groveId, waterGardenId, waterTower, type FieldSurface } from '../data/levantamiento.ts';
import {
  isStairExposed, pavilionBays, pavilionExposedWing, pavilionGallerySpec, pavilionLayout, stairFootprint, stairSize, toLocal, toPlan,
  type PavilionGallerySpec, type PavilionLayout, type PavilionWing, type Stair,
} from './pavilion.ts';
import { closestPointOnSegment, pointInRing, project, tilt, toWorld } from './projection.ts';
import { offsetPolyline, sampleRoute } from './sprites.ts';
import { drawModel, modelPolygons } from './models.ts';
import type { Block, Decal, Model } from './models.ts';
import type { Neighborhood } from './neighborhood.ts';
import { courtLayout, type CourtLayout } from './sports.ts';
import { coliseumExit, coliseumModel, practiceWallModel, southward, volleyballNetHeight, volleyballWidth } from './sportLandmarks.ts';
import {
  framePoint, museumFrame, museumStatueModel, paintMuseumEntrance, paintMuseumTower, paintMuseumYard, paintTemple, paintTempleYard,
} from './urbanLandmarks.ts';
import {
  ambulanceModel, chiclayoShelter, hospitalFrame, microModel, paintHospital, paintHospitalYard, paintMarket, paintPavedLot, paintStore,
  shelterModel, stopSignModel,
} from './cityServices.ts';
import {
  atmosphereVeils, groundDarkenVeil, shadowAlphaScale, treeSwayShift,
  type TimeOfDay, type TreeSway, type Weather,
} from './weather.ts';

// `part` es el orden del volumen en `urbanVolumes`.
export type Area = { id: string; kind: AreaKind; ring: Point[]; height: number; urban?: true; part?: number };
type Street = { id: string; points: Point[]; surface?: FieldSurface } & Extract<CampusFeature, { properties: { kind: LineKind } }>['properties'];
type Tree = { position: Point; radius: number; rise: number; palm?: boolean; pine?: boolean; shrub?: boolean; red?: boolean; whiteTrunk?: boolean };
const plazaPathId = 'osm-way-1209870952';
const childrenParkId = 'osm-relation-1338542';
const armsPlazaId = 'osm-relation-1337429';
const templeId = 'osm-way-91235681';
const museumId = 'campo-museo-bruning';
const hospitalId = 'osm-way-704106918';
const marketId = 'osm-way-622445680';
const storeId = 'osm-way-708346905';
const chiclayoStopId = 'campo-paradero-chiclayo';
const plazaPerimeterId = 'osm-way-369938579';
const streetLabels: Readonly<Record<string, LonLat>> = {
  'Juan XXIII': [-79.90543, -6.70626],
  '2 de Mayo': [-79.90665, -6.70548],
};

export function createScene(features: readonly CampusFeature[], drawnArea: readonly LonLat[], urbanFeatures: readonly CampusFeature[] = []) {
  const areas: Area[] = [];
  const streets: Street[] = [];
  const urbanIds = new Set(urbanFeatures.map(({ id }) => id));
  for (const feature of [...features, ...urbanFeatures]) {
    const { geometry, properties, id } = feature;
    if (geometry.type === 'Polygon' && !('highway' in properties) && properties.kind !== 'gate' && !removedBuildings[id]) {
      const { kind, height, levels } = properties;
      const drawnHeight = height ?? (levels ? levels * 3.6 : buildingArt[id]?.height ?? 6.5 + (Number(id.at(-1)) || 0) % 3 * 1.5);
      // Una huella OSM que en campo son varios edificios se dibuja por partes con el mismo ID.
      const parts = splitBuildings[id] ?? [geometry.coordinates[0].slice(0, -1)];
      const urban = urbanIds.has(id) ? { urban: true as const } : {};
      const volumes = urbanVolumes[id];
      if (volumes) {
        areas.push({ id, kind: 'green', ring: geometry.coordinates[0].slice(0, -1).map(toWorld), height: 0, ...urban });
        volumes.forEach(({ ring, height }, part) => areas.push({ id, kind, ring: ring.map(toWorld), height, part, ...urban }));
      } else {
        for (const part of parts) areas.push({ id, kind, ring: part.map(toWorld), height: drawnHeight, ...urban });
      }
    }
    if (geometry.type === 'LineString' && 'highway' in properties) {
      streets.push({ id, ...properties, points: geometry.coordinates.map(toWorld), surface: fieldSurfaces[id] });
    }
  }
  const campus = areas.find((area) => area.kind === 'campus');
  if (!campus) throw new Error('Falta el perímetro del campus en los datos.');
  const coverage = drawnArea.map(toWorld);
  const plazaPath = streets.find(({ id }) => id === plazaPathId)?.points;
  const plazaPerimeter = streets.find(({ id }) => id === plazaPerimeterId)?.points;
  const plaza = plazaPath && plazaPerimeter ? { path: plazaPath, perimeter: plazaPerimeter, center: toWorld(plazaDelSaber) } : undefined;
  const lineKeys = new Set<string>();
  const mapStreets = streets.filter(({ points, kind }) => {
    const forward = points.join(';');
    const backward = points.slice().reverse().join(';');
    const key = `${kind}:${forward < backward ? forward : backward}`;
    if (lineKeys.has(key)) return false;
    lineKeys.add(key);
    return true;
  });
  const sportsCourt = (id: string) => {
    const area = areas.find((area) => area.id === id && area.kind === 'court');
    return area && pointInRing(center(area.ring), coverage) ? courtLayout(area.ring) : undefined;
  };
  const coliseum = sportsCourt(coliseumCourtId);
  const volleyball = sportsCourt(volleyballCourtId);
  const arrivalArea = busArrivalArea.map(toWorld);
  // Pasos y caminos dibujados que no están en OSM: se pintan como senderos, pero no entran en `streets`.
  const passages: Street[] = [...buildingPassages, ...parkPaths].map((line, index): Street => ({
    id: `paso-${index + 1}`, kind: 'path', highway: 'footway', points: line.map(toWorld),
  })).concat(sportsWalks.map((line, index): Street => ({
    id: `paso-deportivo-${index + 1}`, kind: 'path', highway: 'footway', points: line.map(toWorld),
  }))).concat(fieldWalkways.map((line, index): Street => ({
    id: `paso-campo-${index + 1}`, kind: 'path', highway: 'footway', points: line.map(toWorld), surface: 'concreto',
  })));
  if (coliseum) {
    passages.push({
      id: 'paso-porton-coliseo', kind: 'path', highway: 'footway',
      points: [coliseumExit(coliseum)[1], toWorld(sportsCourtEntrances[coliseumCourtId])],
    });
  }
  // Veredas de ambientación. Se apoyan en los ejes OSM y no forman parte de
  // las indicaciones al visitante. Los cruces de la rotonda quedan transversales.
  const pavilionPaths = streets.filter(({ kind }) => kind === 'path').map(({ points }) => points);
  const approach = streets.find(({ id }) => id === 'osm-way-1181202671')?.points;
  const east = streets.find(({ id }) => id === 'osm-way-1582400543')?.points;
  const promenade = streets.find(({ id }) => id === 'osm-way-1209870948')?.points;
  const crossings: Point[][] = [];
  if (plaza && approach && plaza.path[12]) {
    const sidewalk = offsetPolyline(approach.slice().reverse(), -4.9);
    const [x, y] = plaza.center;
    const entry: Point[] = [...sidewalk.slice(0, -1), [x + 8, y - 23], plaza.path[12]];
    passages.push({ id: 'vereda-entrada', kind: 'path', highway: 'footway', points: entry });
    pavilionPaths.push(entry);
    crossings.push([[x + 7.9, y - 22], [x + 7.35, y - 13.6]], [[x, y + 15], [x, y + 22.5]]);
  }
  if (east && east.length >= 2 && promenade && promenade.length >= 2) {
    const sidewalk = offsetPolyline(east.slice(-2), 6);
    const junction = closestPointOnSegment(sidewalk[0], promenade.at(-2)!, promenade.at(-1)!);
    const path = [junction, sidewalk[1]];
    passages.push({ id: 'vereda-pabellon', kind: 'path', highway: 'footway', points: path });
    pavilionPaths.push([promenade.at(-2)!, ...path]);
  }
  // Explanada redonda alrededor del altar, en el cruce de los caminos del parque.
  const shrine = toWorld(virginShrine.position);
  const patches: Point[][] = [Array.from({ length: 20 }, (_, index): Point => {
    const angle = index / 20 * Math.PI * 2;
    return [shrine[0] + Math.cos(angle) * 5.5, shrine[1] + Math.sin(angle) * 5.5];
  })];
  // El Comedor da a Emiliano Niño: su fachada hace de cerco y una vereda la recorre desde el portón peatonal.
  const comedor = comedorFrontage(areas, toWorld(comedorGate));
  const sidewalks: Street[] = comedor
    ? [{ id: 'vereda-comedor', kind: 'path', highway: 'footway', surface: 'concreto', points: comedor.sidewalk }]
    : [];
  const trees = plantTrees(areas, [...streets, ...passages, ...sidewalks], coverage, plaza?.perimeter, [...patches, arrivalArea]);
  const tank = toWorld(waterTower);
  for (let index = trees.length - 1; index >= 0; index--) {
    if (Math.hypot(trees[index].position[0] - tank[0], trees[index].position[1] - tank[1]) < 8) trees.splice(index, 1);
  }
  const [flagsX, flagsY] = toWorld(plazaBanderas);
  for (const [dx, dy, rise] of [[-13, 2, 11], [-10, 8, 9], [9, 8, 11], [16, 5, 9], [3, 10, 8]]) {
    trees.push({ position: [flagsX + dx, flagsY + dy], radius: 3.1, rise, palm: true });
  }
  const pavilion = areas.find(({ id }) => id === pavilionCourtyard.building);
  const courtyard = pavilion && makePavilionCourtyard(pavilion);
  if (courtyard) trees.push(...courtyard.trees);
  const bend = streets.find(({ id }) => id === 'osm-way-1209870879')?.points.at(-2);
  const diagonal = streets.find(({ id }) => id === 'osm-way-369938651')?.points;
  let medicine: { kiosk: Point; bust: Point } | undefined;
  if (bend && diagonal && areas.some(({ id }) => buildingArt[id]?.facade === 'medicina')) {
    const local = ([east, south]: Point): Point => [bend[0] + east, bend[1] + south];
    medicine = { kiosk: local(medicineCorner.kiosk), bust: local(medicineCorner.bust) };
    areas.push({ id: 'jardin-medicina', kind: 'green', height: 0, ring: medicineCorner.lawn.map(local) });
    for (const { at, ...plant } of medicineCorner.plants) trees.push({ position: local(at), ...plant });
    passages.push(
      { id: 'vereda-medicina', kind: 'path', highway: 'footway', surface: 'concreto',
        points: [...offsetPolyline(diagonal.slice(10, 18), -6.4)] },
      { id: 'paseo-medicina', kind: 'path', highway: 'footway', surface: 'concreto',
        points: [local([-8, -14]), local([-8, 0]), local([-8, 8])] },
    );
  }
  // Jardín compuesto a mano después de la siembra automática para dejar libre el ingreso.
  const veterinary = areas.find(({ id }) => buildingArt[id]?.facade === 'veterinaria');
  if (veterinary) {
    const ring = veterinary.ring;
    const index = ring.findIndex(([x], i) => x - ring[(i + 1) % ring.length][0] > 18);
    if (index >= 0) {
      const [x, y] = ring[index];
      const [endX, endY] = ring[(index + 1) % ring.length];
      const angle = Math.atan2(endY - y, endX - x);
      const at = (u: number, v: number): Point => [
        x + u * Math.cos(angle) - v * Math.sin(angle), y + u * Math.sin(angle) + v * Math.cos(angle),
      ];
      areas.push({ id: 'jardin-veterinaria', kind: 'green', height: 0,
        ring: [at(-23, -14), at(-1, -14), at(0, 0), at(24, 0), at(24, 7), at(-23, 11)] });
      passages.push(
        { id: 'vereda-veterinaria', kind: 'path', highway: 'footway', points: [at(-23, 11), at(24, 7)] },
        { id: 'frente-veterinaria', kind: 'path', highway: 'footway', points: [at(17, 0), at(17, 7.6)] },
      );
      for (const { u, v, ...plant } of veterinaryGarden.trees) trees.push({ ...plant, position: at(u, v) });
    }
  }
  const walkway: Tree[] = [
    ...walkwayPlants.map(({ position, radius, rise }) => ({ position: toWorld(position), radius, rise, shrub: true })),
    ...hedgeFootways(areas, [...streets, ...passages]),
  ];
  if (plaza) {
    const [x, y] = plaza.center;
    for (const [east, south] of [[-7, 0.4], [7, 0.4], [-5.2, -4.6], [5.2, -4.6], [-1.6, -6.7], [1.8, -6.6]]) {
      trees.push({ position: [x + east, y + south], radius: 3.2, rise: 10.5, palm: true });
    }
    for (const east of [-3.2, 3.2]) {
      trees.push({ position: [x + east, y - 4.1], radius: 2.1, rise: 1.9, shrub: true });
    }
  }
  const perimeterWall = makePerimeterWall(campus.ring, mapStreets, sidewalks.map(({ points }) => points));
  const labels = Object.entries(streetLabels).map(([name, position]) => ({ name, position: toWorld(position) }));
  const accesses = fieldAccesses.map(({ position, kind }) => ({ position: toWorld(position), kind }))
    .filter(({ position }) => pointInRing(position, coverage));
  const urbanParks = areas.filter(({ urban, kind }) => urban && kind === 'green');
  // Parque Infantil: el arbolado se compone a mano porque queda fuera de la cobertura del campus.
  const childrenParkArea = urbanParks.find(({ id }) => id === childrenParkId);
  const childrenParkOrigin = childrenParkArea && boxCenter(childrenParkArea.ring);
  if (childrenParkOrigin) {
    const [x, y] = childrenParkOrigin;
    for (const { at: [east, south], ...plant } of childrenPark.trees) trees.push({ ...plant, position: [x + east, y + south] });
  }
  const armsPlazaArea = urbanParks.find(({ id }) => id === armsPlazaId);
  const armsPlazaOrigin = armsPlazaArea && boxCenter(armsPlazaArea.ring);
  if (armsPlazaOrigin) {
    const [x, y] = armsPlazaOrigin;
    const random = seed(armsPlazaId);
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      for (const { at: [east, south], ...plant } of armsPlaza.trees) {
        const jitter = plant.radius > 3 ? 0.8 : 0;
        trees.push({
          ...plant, radius: plant.radius * (0.9 + random() * 0.2),
          position: [x + sx * east + (random() - 0.5) * jitter, y + sy * south + (random() - 0.5) * jitter],
        });
      }
    }
  }
  // Iglesia San Pedro y Museo Brüning: arbolado puntual junto al atrio y dentro del lote.
  if (urbanParks.some(({ id }) => id === templeId)) {
    for (const { position, ...plant } of sanPedroTemple.trees) trees.push({ ...plant, position: toWorld(position) });
  }
  const museum = urbanParks.some(({ id }) => id === museumId) ? { statue: framePoint(museumFrame, ...bruningMuseum.statue) } : undefined;
  if (museum) {
    for (const { at, ...plant } of bruningMuseum.trees) trees.push({ ...plant, position: framePoint(museumFrame, at[0], at[1]) });
  }
  const hospital = urbanParks.some(({ id }) => id === hospitalId)
    ? { ambulance: framePoint(hospitalFrame, ...hospitalBelen.ambulance) } : undefined;
  if (hospital) {
    for (const { at, ...plant } of hospitalBelen.trees) trees.push({ ...plant, position: framePoint(hospitalFrame, at[0], at[1]) });
  }
  const chiclayoBusStop = urbanParks.some(({ id }) => id === chiclayoStopId) ? chiclayoShelter : undefined;
  return { campus, courtyard, medicine, museum, hospital, chiclayoBusStop, pavilionPaths, crossings, areas: areas.filter((area) => area !== campus), streets, mapStreets, coverage, labels, plaza, trees, walkway, passages, sidewalks, comedor, patches, coliseum, volleyball, arrivalArea, accesses, urbanParks, childrenParkOrigin, armsPlazaOrigin, perimeterWall };
}

export type ComedorFrontage = {
  id: string;
  /** Esquinas este y oeste de la fachada a Emiliano Niño. */
  east: Point;
  west: Point;
  length: number;
  /** Unitario de este a oeste a lo largo de la fachada. */
  along: Point;
  /** Unitario hacia la calle. */
  normal: Point;
  /** Punto a `fromEast` metros de la esquina este, desplazado `out` metros desde la fachada hacia la calle. */
  at: (fromEast: number, out: number) => Point;
  /** Centro del ingreso acristalado (bahías 5 a 7 de 11 del dibujo), en metros desde la esquina este. */
  doorFromEast: number;
  gate: Point;
  /** Portón proyectado sobre la línea de la fachada, en metros desde la esquina este. */
  gateFromEast: number;
  /** Eje de la vereda de 2,5 m: del portón a la esquina este, a 1,25 m de la fachada. */
  sidewalk: Point[];
};

/**
 * Frente largo del Comedor, el mismo que pinta su fachada. El ingreso da a Emiliano Niño, así que la fachada
 * hace de cerco: el muro se abre a lo largo de la vereda que va del portón peatonal a la esquina este.
 */
export function comedorFrontage(areas: readonly Area[], gate: Point): ComedorFrontage | undefined {
  const area = areas.find(({ id, kind }) => kind === 'building' && buildingArt[id]?.facade === 'comedor');
  if (!area) return undefined;
  const { ring } = area;
  const index = ring.findIndex(([x], i) => x - ring[(i + 1) % ring.length][0] > 40);
  if (index < 0) return undefined;
  const east = ring[index];
  const west = ring[(index + 1) % ring.length];
  const length = Math.hypot(west[0] - east[0], west[1] - east[1]);
  const along: Point = [(west[0] - east[0]) / length, (west[1] - east[1]) / length];
  let normal: Point = [-along[1], along[0]];
  const middle: Point = [(east[0] + west[0]) / 2 + normal[0] * 0.5, (east[1] + west[1]) / 2 + normal[1] * 0.5];
  if (pointInRing(middle, ring)) normal = [-normal[0], -normal[1]];
  const at = (fromEast: number, out: number): Point => [
    east[0] + along[0] * fromEast + normal[0] * out, east[1] + along[1] * fromEast + normal[1] * out,
  ];
  const gateFromEast = (gate[0] - east[0]) * along[0] + (gate[1] - east[1]) * along[1];
  return {
    id: area.id, east, west, length, along, normal, at, doorFromEast: length * 6 / 11, gate, gateFromEast,
    sidewalk: [gate, at(gateFromEast, 1.25), at(0, 1.25)],
  };
}

function makePavilionCourtyard(area: Area) {
  const layout = pavilionLayout(area.ring);
  const at = (u: number, v: number) => toPlan(layout, u, layout.neck.north + v);
  const rectangle = (u: number, v: number, width: number, depth: number) =>
    [at(u, v), at(u + width, v), at(u + width, v + depth), at(u, v + depth)];
  return {
    paving: rectangle(0, 0, layout.neck.start, 11.7),
    bed: rectangle(3, 2.3, 3.3, 7),
    lamp: at(11.3, 4.6),
    joints: [2, 8, 13, 20, 26].map((u) => [at(u, 0), at(u, 11.7)]),
    trees: pavilionCourtyard.trees.map(({ u, v, ...tree }) => ({ position: at(u, v), ...tree })),
    benches: pavilionCourtyard.benches.map(([u, v]) => ({
      position: at(u, v), tangent: v < 2 || v > 9 ? layout.along : layout.across,
    })),
  };
}

export type Scene = ReturnType<typeof createScene>;
export type Theme = 'day' | 'night';
export type MapMode = 'map' | 'model' | 'layers';

// Un edificio se dibuja si su centro cae en la cobertura: algunas huellas cruzan levemente el cerco OSM.
export function isDrawn(area: Area, scene: Scene): boolean {
  return !!area.urban || pointInRing(center(area.ring), scene.coverage);
}

const colors = {
  day: {
    grove: '#83956a', bareGround: '#b3a181',
    concrete: '#c9c4b1',
    campus: '#c6b99a', sand: '#dacaac', shade: '#65584b', border: '#7b6954',
    hatch: '#9c8b6e', green: '#9baa79', court: '#6e9891', road: '#60696e', minorRoad: '#848b89',
    coliseum: '#5896af', volleyball: '#aba897',
    path: '#eee1c8', curb: '#aba08a', stripe: '#d8c9a7', shadow: '#6f63514a',
    window: '#505d5e', glint: '#f0e4cc', foliage: '#54724f', foliageLight: '#90a374', redLeaf: '#843e3a', redLight: '#be6943',
    ochre: '#b68a50', facadeOchre: '#c49346', ochreShade: '#a47639', plaster: '#e2dac9', plasterShade: '#bdb4a4',
    mint: '#a3bda4', mintShade: '#799582', terracotta: '#a56453',
    slate: '#67767d', slateShade: '#45535a', stone: '#d4c9af', lamp: '#fff2d3', passage: '#3a342e',
    yellow: '#f4c84e', yellowShade: '#dca737', galleryWall: '#c2b191', door: '#513c32',
    galleryBack: '#636b68', galleryDark: '#3f4a4d', galleryGlow: 'rgba(255,232,175,0)',
    wallYellow: '#d6a94a', wallYellowShade: '#b98d38', wallBeige: '#e6d7b4', white: '#f2eee4', whiteShade: '#cdc8bc',
  },
  night: {
    grove: '#3a5448', bareGround: '#625e50',
    concrete: '#6b716a',
    campus: '#324750', sand: '#5b6055', shade: '#1d2a32', border: '#263941',
    hatch: '#495d64', green: '#425e52', court: '#406568', road: '#394c57', minorRoad: '#465760',
    coliseum: '#3e6881', volleyball: '#6e756b',
    path: '#89806a', curb: '#5e5e53', stripe: '#938269', shadow: '#14262c75',
    window: '#dfaa69', glint: '#afa080', foliage: '#3a5d55', foliageLight: '#597a66', redLeaf: '#512e39', redLight: '#845044',
    ochre: '#8e6948', facadeOchre: '#8e6948', ochreShade: '#6e533c', plaster: '#817c75', plasterShade: '#645e59',
    mint: '#5c7a6d', mintShade: '#456054', terracotta: '#66464b',
    slate: '#4e5e69', slateShade: '#364651', stone: '#777268', lamp: '#f4c983', passage: '#141b20',
    yellow: '#a67d37', yellowShade: '#806133', galleryWall: '#655947', door: '#342d2a',
    galleryBack: '#303b42', galleryDark: '#263139', galleryGlow: 'rgba(223,170,105,0.22)',
    wallYellow: '#8a6d3e', wallYellowShade: '#6f5733', wallBeige: '#8e8572', white: '#8a877f', whiteShade: '#6b6963',
  },
};

export type Palette = typeof colors.day;
const maxBitmapPixels = 5_800_000;

// El hospital y los demás lugares al este de Huamachuco llevan un margen corto: el mapa solo crece lo que
// ocupan y conserva la nitidez del campus.
const nearEdgeIds = new Set([museumId, hospitalId, marketId, storeId, chiclayoStopId]);

// Franjas en que las calles de contexto se desvanecen hacia los bordes del bitmap: unidades a los costados y
// fracción del alto arriba y abajo.
export const sideFade = 56;
export const verticalFade = 0.11;

/** Rectángulo de pantalla que cubre el bitmap base en un giro. */
export function bitmapFrame(scene: Scene, turn: number) {
  const reach = (rings: readonly (readonly Point[])[], sideways: number, vertical: number) => {
    const points = rings.flatMap((ring) => ring.map((point) => project(point, turn)));
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    return points.length
      ? { left: Math.min(...xs) - sideways, right: Math.max(...xs) + sideways, top: Math.min(...ys) - vertical, bottom: Math.max(...ys) + vertical }
      : { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  };
  const urban = scene.areas.filter((area) => area.urban);
  const main = reach([scene.campus.ring, ...urban.filter(({ id }) => !nearEdgeIds.has(id)).map(({ ring }) => ring)], 145, 115);
  const edge = reach(urban.filter(({ id }) => nearEdgeIds.has(id)).map(({ ring }) => ring), 26, 26);
  const left = Math.floor(Math.min(main.left, edge.left));
  const top = Math.floor(Math.min(main.top, edge.top));
  return {
    left, top,
    width: Math.ceil(Math.max(main.right, edge.right) - left),
    height: Math.ceil(Math.max(main.bottom, edge.bottom) - top),
  };
}

function trace(context: CanvasRenderingContext2D, points: readonly Point[], close = true) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  if (close) context.closePath();
}

function fill(context: CanvasRenderingContext2D, points: readonly Point[], color: string) {
  trace(context, points);
  context.fillStyle = color;
  context.fill();
}

function segment(context: CanvasRenderingContext2D, points: readonly Point[], color: string, width: number) {
  trace(context, points, false);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}

function center(points: readonly Point[]): Point {
  const result = points.reduce(([x, y], point) => [x + point[0], y + point[1]], [0, 0]);
  return [result[0] / points.length, result[1] / points.length];
}

function seed(id: string) {
  let value = Number(id.split('-').at(-1)) | 0;
  return () => {
    value = Math.imul(value, 1664525) + 1013904223 | 0;
    return (value >>> 0) / 4294967296;
  };
}

type Solid = { faces: { points: [number, number, number][]; normal: [number, number, number] }[]; rail?: [number, number, number][] };

function stairFrame(layout: PavilionLayout, stair: Stair, turn: number) {
  const angle = (turn + 1) * Math.PI / 4;
  const toScreen = ([a, b, z]: [number, number, number]) =>
    project(toPlan(layout, stair.center + stair.side * a, stair.facade + stair.side * b), turn, z);
  const facing = ([na, nb, nz]: [number, number, number]) => {
    const east = stair.side * (na * layout.along[0] + nb * layout.across[0]);
    const south = stair.side * (na * layout.along[1] + nb * layout.across[1]);
    return { toward: east * Math.sin(angle) + south * Math.cos(angle) + nz * tilt, right: east * Math.cos(angle) - south * Math.sin(angle) };
  };
  return { toScreen, facing };
}

// Escalera de ida y vuelta: tramo bajo de espaldas al pabellón, descanso a media altura y tramo alto de regreso.
function paintStair(context: CanvasRenderingContext2D, layout: PavilionLayout, stair: Stair, height: number, turn: number, palette: Palette, detailed: boolean) {
  const { flight, gap, run, landing } = stairSize;
  const half = flight + gap / 2;
  const inner = gap / 2;
  const floor = height / 2;
  const mid = floor / 2;
  const slab = 0.35;
  const rail = 0.9;
  const { toScreen, facing } = stairFrame(layout, stair, turn);
  const box = (a0: number, a1: number, b0: number, b1: number, z0: number, z1: number, top = true): Solid => ({
    faces: [
      ...(top ? [{ points: [[a0, b0, z1], [a1, b0, z1], [a1, b1, z1], [a0, b1, z1]], normal: [0, 0, 1] }] : []),
      { points: [[a0, b0, z0], [a0, b1, z0], [a0, b1, z1], [a0, b0, z1]], normal: [-1, 0, 0] },
      { points: [[a1, b0, z0], [a1, b1, z0], [a1, b1, z1], [a1, b0, z1]], normal: [1, 0, 0] },
      { points: [[a0, b0, z0], [a1, b0, z0], [a1, b0, z1], [a0, b0, z1]], normal: [0, -1, 0] },
      { points: [[a0, b1, z0], [a1, b1, z0], [a1, b1, z1], [a0, b1, z1]], normal: [0, 1, 0] },
    ] as Solid['faces'],
  });
  const low: Solid = {
    faces: [
      { points: [[-half, 0, 0], [-inner, 0, 0], [-inner, run, mid], [-half, run, mid]], normal: [0, -mid, run] },
      { points: [[-half, 0, 0], [-half, run, 0], [-half, run, mid]], normal: [-1, 0, 0] },
      { points: [[-inner, 0, 0], [-inner, run, 0], [-inner, run, mid]], normal: [1, 0, 0] },
      { points: [[-half, run, 0], [-inner, run, 0], [-inner, run, mid], [-half, run, mid]], normal: [0, 1, 0] },
    ],
    rail: [[-half, 0, rail], [-half, run, mid + rail]],
  };
  const high: Solid = {
    faces: [
      { points: [[inner, 0, floor], [half, 0, floor], [half, run, mid], [inner, run, mid]], normal: [0, mid, run] },
      { points: [[inner, 0, floor - slab], [half, 0, floor - slab], [half, run, mid - slab], [inner, run, mid - slab]], normal: [0, -mid, -run] },
      { points: [[half, 0, floor - slab], [half, run, mid - slab], [half, run, mid], [half, 0, floor]], normal: [1, 0, 0] },
      { points: [[inner, 0, floor - slab], [inner, run, mid - slab], [inner, run, mid], [inner, 0, floor]], normal: [-1, 0, 0] },
    ],
    rail: [[half, run, mid + rail], [half, 0, floor + rail]],
  };
  const rest = { ...box(-half, half, run, run + landing, mid - slab, mid), rail: [[-half, run, mid + rail], [-half, run + landing, mid + rail], [half, run + landing, mid + rail], [half, run, mid + rail]] } as Solid;
  const support = box(-0.65, 0.65, run + 0.18, run + landing - 0.18, 0, mid - slab, false);
  const depth = (solid: Solid) => {
    const points = solid.faces.flatMap((face) => face.points);
    return points.reduce((sum, point) => sum + toScreen([point[0], point[1], 0])[1], 0) / points.length;
  };
  for (const solid of [low, high, rest, support].sort((a, b) => depth(a) - depth(b))) {
    for (const face of solid.faces) {
      const { toward, right } = facing(face.normal);
      if (toward <= 0) continue;
      const sloped = face.normal[2] > 0;
      fill(context, face.points.map(toScreen), sloped ? palette.stone : right < 0 ? palette.yellow : palette.yellowShade);
      if (detailed && sloped && face.points.length === 4 && face !== rest.faces[0]) {
        const [a, b, c, d] = face.points;
        for (let step = 1; step < 9; step++) {
          const t = step / 9;
          const mix = (p: number[], q: number[]): [number, number, number] => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
          segment(context, [toScreen(mix(a, d)), toScreen(mix(b, c))], palette.curb, 0.14);
        }
      }
    }
    if (solid.rail) segment(context, solid.rail.map(toScreen), palette.galleryDark, detailed ? 0.2 : 0.32);
  }
}

/**
 * Ordena los índices de las fachadas visibles de un edificio (incluso cóncavos en L, U o Z)
 * de atrás hacia adelante según sus tramos en la vertical compartida en pantalla.
 */
export function orderWallFaces(base: readonly Point[], signedArea: number): number[] {
  type FaceEdge = { index: number; a: Point; b: Point; minX: number; maxX: number; midY: number };
  const visible: FaceEdge[] = [];
  for (let index = 0; index < base.length; index++) {
    const a = base[index];
    const b = base[(index + 1) % base.length];
    if ((b[0] - a[0]) * signedArea >= 0) continue;
    visible.push({
      index, a, b,
      minX: Math.min(a[0], b[0]),
      maxX: Math.max(a[0], b[0]),
      midY: (a[1] + b[1]) / 2,
    });
  }
  const count = visible.length;
  if (count <= 1) return visible.map(({ index }) => index);
  const outgoing: number[][] = Array.from({ length: count }, () => []);
  const indegree = new Int32Array(count);
  const yAt = ({ a, b }: FaceEdge, x: number) => a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      const x0 = Math.max(visible[i].minX, visible[j].minX);
      const x1 = Math.min(visible[i].maxX, visible[j].maxX);
      if (x1 <= x0 + 1e-4) continue;
      const mid = (x0 + x1) / 2;
      const yi = yAt(visible[i], mid);
      const yj = yAt(visible[j], mid);
      if (yi < yj - 1e-4) {
        outgoing[i].push(j);
        indegree[j]++;
      } else if (yj < yi - 1e-4) {
        outgoing[j].push(i);
        indegree[i]++;
      }
    }
  }
  const emitted = new Uint8Array(count);
  const result: number[] = [];
  for (let step = 0; step < count; step++) {
    let pick = -1;
    for (let i = 0; i < count; i++) {
      if (emitted[i] || indegree[i] !== 0) continue;
      if (pick < 0 || visible[i].midY < visible[pick].midY - 1e-6
        || (Math.abs(visible[i].midY - visible[pick].midY) <= 1e-6 && visible[i].index < visible[pick].index)) {
        pick = i;
      }
    }
    if (pick < 0) {
      for (let i = 0; i < count; i++) {
        if (emitted[i]) continue;
        if (pick < 0 || visible[i].midY < visible[pick].midY) pick = i;
      }
    }
    emitted[pick] = 1;
    result.push(visible[pick].index);
    for (const next of outgoing[pick]) indegree[next]--;
  }
  return result;
}

function paintBuilding(context: CanvasRenderingContext2D, area: Area, turn: number, palette: Palette, detailed: boolean) {
  const art = buildingArt[area.id];
  const facade = art?.facade;
  if (facade === 'templo') return paintTemple(context, turn, palette, detailed);
  if (facade === 'museo-bruning') return (area.part ? paintMuseumEntrance : paintMuseumTower)(context, turn, palette, detailed);
  if (facade === 'hospital') return paintHospital(context, area.part ?? 0, turn, palette, detailed);
  if (facade === 'mercado') return paintMarket(context, area.part ?? 0, turn, palette, detailed);
  if (facade === 'supermercado') return paintStore(context, area.part ?? 0, turn, palette, detailed);
  const layout = art?.plan === 'z' ? pavilionLayout(area.ring) : undefined;
  // Una escalera queda delante si la fachada que la recibe mira a la cámara; si no, el pabellón la tapa.
  const exposed = (stair: Stair) => layout ? isStairExposed(layout, stair, turn) : false;
  for (const stair of layout?.stairs.filter((stair) => !exposed(stair)) ?? []) {
    if (layout) paintStair(context, layout, stair, area.height, turn, palette, detailed);
  }
  const base = area.ring.map((point) => project(point, turn));
  const top = area.ring.map((point) => project(point, turn, area.height));
  const signedArea = base.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = base[(index + 1) % base.length];
    return sum + x * nextY - y * nextX;
  }, 0);

  for (const index of orderWallFaces(base, signedArea)) {
    const next = (index + 1) % base.length;
    const [x, y] = base[index];
    const dx = base[next][0] - x;
    const dy = base[next][1] - y;
    const face = [base[index], base[next], top[next], top[index]];
    const length = Math.hypot(dx, dy / 0.55);
    const lit = dy > 0;
    const ochre = lit ? palette.facadeOchre : palette.ochreShade;
    const plaster = lit ? palette.plaster : palette.plasterShade;
    const slate = lit ? palette.slate : palette.slateShade;
    const body = art?.body === 'amarillo' ? (lit ? palette.yellow : palette.yellowShade)
      : art?.body === 'blanco' ? (lit ? palette.white : palette.whiteShade)
      : art?.body === 'menta' ? (lit ? palette.mint : palette.mintShade) : undefined;
    const wall = !facade ? (lit ? palette.concrete : palette.plasterShade) : facade === 'fins' ? ochre : body ?? plaster;
    fill(context, face, wall);
    const at = (along: number, z: number): Point => [x + dx * along, y + dy * along - z];
    const strip = (start: number, end: number, low: number, high: number, color: string) =>
      fill(context, [at(start, low), at(end, low), at(end, high), at(start, high)], color);
    const inset = Math.min(0.25, 0.8 / Math.max(1, length));
    const h = area.height;
    const [u0, v0] = layout ? toLocal(layout, area.ring[index]) : [0, 0];
    const [u1, v1] = layout ? toLocal(layout, area.ring[next]) : [0, 0];
    if (length > 3 && facade === 'biologicas-obra') {
      // H066: volumen blanco de vanos altos y ala de obra con paños crema.
      // Las caras del patio se asignan de forma aproximada a partir de la foto.
      const east = area.ring[next][0] - area.ring[index][0];
      const south = area.ring[next][1] - area.ring[index][1];
      const innerLong = south < -20;
      const innerWing = east < -15;
      const white = lit ? palette.white : palette.whiteShade;
      const cream = lit ? palette.plaster : palette.plasterShade;
      strip(0, 1, 0, h, white);
      if (innerLong || (!innerWing && Math.abs(east) > 10)) {
        strip(0, 1, 0, h * 0.34, cream);
        strip(0.06, 0.94, h * 0.72, h * 0.84, palette.galleryDark);
        if (detailed) {
          for (let i = 1; i < 5; i++) {
            const t = 0.06 + i * 0.88 / 5;
            strip(t - 0.008, t + 0.008, h * 0.72, h * 0.84, white);
          }
          for (const z of [0.43, 0.48, 0.53, 0.58]) {
            strip(0.04, 0.96, h * z, h * z + 0.07, palette.stone);
          }
        }
      } else if (innerWing) {
        // Dos galerías oscuras sin carpintería y un tramo crema con lamas.
        strip(0, 0.27, 0, h, cream);
        for (let floor = 0; floor < 3; floor++) {
          const low = floor * h / 3 + 0.55;
          const high = (floor + 1) * h / 3 - 0.45;
          strip(0.04, 0.23, low + 0.35, high, palette.galleryDark);
          strip(0.31, 0.95, low, high, palette.galleryDark);
          for (const post of [0.32, 0.56, 0.79, 0.94]) {
            strip(post - 0.012, post + 0.012, low, high, white);
          }
          if (detailed) for (let i = 1; i <= 2; i++) {
            const z = low + (high - low) * i / 3;
            strip(0.04, 0.23, z, z + 0.1, cream);
          }
        }
      }
    } else if (facade === 'obra') {
      // Estructura de concreto a la vista: ladrillo en la planta baja, medio muro en la segunda y la tercera abierta.
      const brick = (start: number, end: number, low: number, high: number) => {
        strip(start, end, low, high, palette.terracotta);
        if (!lit) strip(start, end, low, high, palette.shadow);
      };
      const frame = lit ? palette.concrete : palette.curb;
      const storey = h / 3;
      strip(0, 1, 0, h, palette.galleryDark);
      const bays = Math.max(2, Math.round(length / 5.5));
      for (let bay = 0; bay < bays; bay++) {
        const [start, end] = [bay / bays, (bay + 1) / bays];
        if (bay % 4 !== 1) brick(start, end, 0, storey);
        brick(start, end, storey, storey * (bay % 3 === 2 ? 2 : 1.45));
      }
      for (let floor = 1; floor <= 3; floor++) strip(0, 1, floor * storey - 0.5, floor * storey, frame);
      for (let post = 0; post <= bays; post++) {
        const along = Math.min(1 - 0.3 / length, Math.max(0.3 / length, post / bays));
        strip(along - 0.3 / length, along + 0.3 / length, 0, h, frame);
      }
    } else if (length > 3 && facade === 'invernadero') {
      // Malla gris translúcida representada con paños y montantes sobre un zócalo amarillo.
      strip(0, 1, 0, h, palette.galleryBack);
      strip(0, 1, 0, 0.8, lit ? palette.wallYellow : palette.wallYellowShade);
      const bays = Math.max(2, Math.round(length / 2.5));
      for (let bay = 0; bay <= bays; bay++) {
        const t = bay / bays;
        strip(Math.max(0, t - 0.08 / length), Math.min(1, t + 0.08 / length), 0.8, h, palette.slate);
      }
      strip(0, 1, h * 0.6, h * 0.6 + 0.12, palette.slate);
    } else if (length > 3 && facade === 'oti-h033') {
      const white = lit ? palette.white : palette.whiteShade;
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      strip(0, 1, 0, h, white);
      strip(0, 1, h - 0.85, h, yellow);
      strip(0.12, 0.9, 1, 2.8, palette.galleryDark);
      strip(0.12, 0.2, 0.1, 2.8, palette.galleryDark);
    } else if (length > 3 && facade === 'museo-natural') {
      // Letrero sugerido bajo la reja; no implica horarios ni apertura.
      strip(0, 1, 0, h, slate);
      strip(0.06, 0.94, 0.3, 1.05, lit ? palette.white : palette.whiteShade);
      strip(0.08, 0.92, 1.2, h - 0.35, palette.galleryDark);
      if (detailed) for (let bar = 1; bar < 12; bar++) {
        const t = 0.08 + 0.84 * bar / 12;
        strip(t, t + 0.07 / length, 1.2, h - 0.35, palette.slate);
      }
      strip(0.2, 0.8, 0.62, 0.72, palette.galleryDark);
    } else if (length > 3 && facade === 'zootecnia-patio') {
      // H007: marcos amarillos, paños crema casi ciegos y ventanas oscuras.
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      const bays = Math.max(1, Math.round(length / 5.5));
      strip(0, 1, 0, h, yellow);
      for (let floor = 0; floor < 3; floor++) {
        const z = floor * h / 3;
        for (let bay = 0; bay < bays; bay++) {
          const a = (bay + 0.06) / bays;
          const b = (bay + 0.94) / bays;
          strip(a, b, z + 0.17, z + 3.3, white);
          if (length > 10) strip(a + 0.04 / bays, b - 0.04 / bays, z + 2.2, z + 3.15, palette.galleryDark);
        }
      }
    } else if (length > 3 && facade === 'agronomia') {
      // H012: marcos y alero amarillos, paños crema, rejas y ventanas altas oscuras.
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      const bays = Math.max(1, Math.round(length / 5));
      strip(0, 1, 0, h, yellow);
      for (let floor = 0; floor < 3; floor++) {
        const z = floor * h / 3;
        for (let bay = 0; bay < bays; bay++) {
          const a = (bay + 0.06) / bays;
          const b = (bay + 0.94) / bays;
          strip(a, b, z + 0.16, z + 3.25, white);
          const low = floor === 0 ? z + 1.9 : z + 2.55;
          strip(a, b, low, z + 3.2, palette.galleryDark);
          if (detailed && floor < 2) for (let bar = 1; bar < 7; bar++) {
            const t = a + (b - a) * bar / 7;
            strip(t, t + 0.08 / length, low, z + 3.2, slate);
          }
          if (floor === 0 && bay % 2 === 0) strip(a + 0.04, a + 0.13, z + 0.16, z + 1.9, palette.terracotta);
        }
        if (floor === 0) strip(0, 1, z + 3.05, z + 3.6, yellow);
      }
    } else if (length > 3 && facade === 'torre-vidrio') {
      // H074: cuerpo amarillo y crema con un paño acristalado continuo de cinco pisos.
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      const east = area.ring[next][0] - area.ring[index][0];
      const south = area.ring[next][1] - area.ring[index][1];
      strip(0, 1, 0, h, yellow);
      if (Math.abs(south) > Math.abs(east)) {
        strip(0.08, 0.32, 0, h, white);
        strip(0.32, 0.82, 0.2, h - 1.2, palette.galleryDark);
        if (detailed) {
          for (let row = 1; row < 10; row++) {
            const z = 0.2 + (h - 1.4) * row / 10;
            strip(0.32, 0.82, z, z + 0.1, slate);
          }
          for (const t of [0.445, 0.57, 0.695]) strip(t, t + 0.007, 0.2, h - 1.2, slate);
        }
      } else {
        strip(0.27, 0.76, 0.45, h - 3.2, white);
        strip(0.85, 0.93, 0.5, h - 1.1, slate);
      }
    } else if (length > 3 && facade === 'galeria-amarilla') {
      // H015: tres niveles, galerías oscuras y antepechos amarillos continuos.
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      strip(0, 1, 0, h, yellow);
      for (let floor = 0; floor < 3; floor++) {
        const z = floor * h / 3;
        strip(0.06, 0.94, z + 0.2, z + 3.2, palette.galleryDark);
        if (floor === 0) strip(0.06, 0.94, z + 0.15, z + 1.25, white);
        else strip(0.02, 0.98, z + 0.1, z + 1.65, yellow);
        if (detailed) {
          for (const t of [0.33, 0.66]) strip(t - 0.012, t + 0.012, z + 1.65, z + 3.2, yellow);
          if (floor > 0) strip(0.06, 0.94, z + 1.7, z + 1.8, palette.galleryDark);
        }
      }
      strip(0, 1, h - 0.4, h, yellow);
    } else if (length > 3 && facade === 'oti') {
      // Dos niveles con marcos amarillos, antepechos crema y bandas grises horizontales.
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      strip(0, 1, 0, h, yellow);
      for (let floor = 0; floor < 2; floor++) {
        const z = floor * h / 2;
        strip(0.04, 0.96, z + 0.15, z + 3.05, white);
        strip(0.04, 0.96, z + 1.4, z + 3.0, palette.galleryDark);
        if (detailed) {
          const bays = Math.max(2, Math.round(length / 3.5));
          for (let bay = 1; bay < bays; bay++) {
            const t = bay / bays;
            strip(t - 0.012, t + 0.012, z + 0.15, z + 3.0, yellow);
            strip(t - 0.005, t + 0.005, z + 1.4, z + 3.0, white);
          }
          strip(0.04, 0.96, z + 2.15, z + 2.23, white);
        }
      }
      strip(0, 1, 3.35, 3.72, slate);
      strip(0, 1, h - 0.65, h, slate);
    } else if (length > 3 && facade === 'arte-curvo') {
      // H036: galería curva de dos niveles, paños crema y antepecho ocre.
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      strip(0, 1, 0, h, white);
      strip(0.05, 0.95, 1.55, 3.1, palette.galleryDark);
      strip(0.05, 0.95, 4.5, 6.85, palette.galleryDark);
      strip(0, 1, 3.55, 4.55, yellow);
      strip(0, 1, h - 0.35, h, yellow);
      if (detailed) for (let i = 1; i < 4; i++) {
        const t = i / 4;
        strip(t - 0.008, t + 0.008, 1.55, 3.1, white);
        strip(t - 0.008, t + 0.008, 4.5, 6.85, white);
      }
    } else if (length > 3 && facade === 'zootecnia') {
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      const lengthWorld = Math.hypot(
        area.ring[next][0] - area.ring[index][0],
        area.ring[next][1] - area.ring[index][1],
      );
      strip(0, 1, 0, h, yellow);
      for (let floor = 0; floor < 4; floor++) {
        const low = floor * h / 4 + 0.22;
        const high = (floor + 1) * h / 4 - 0.32;
        if (lengthWorld > 14) {
          for (let bay = 0; bay < 3; bay++) {
            const a = (bay + 0.05) / 3;
            const b = (bay + 0.95) / 3;
            strip(a, b, low, high, white);
            strip(a + 0.025, b - 0.025, low + 1.85, high - 0.15, palette.galleryDark);
          }
        } else {
          strip(0.32, 0.68, low + 1.65, high - 0.2, palette.galleryDark);
        }
      }
    } else if (length > 3 && (facade === 'laboratorios-fisica' || facade === 'ciencias-biologicas')) {
      // H013: marcos amarillos, paños crema y grises y ventanas altas con rejas.
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      const longSide = Math.hypot(
        area.ring[next][0] - area.ring[index][0],
        area.ring[next][1] - area.ring[index][1],
      ) > 15;
      strip(0, 1, 0, h, yellow);
      const bays = longSide ? Math.max(2, Math.round(length / 5)) : 1;
      for (let floor = 0; floor < 3; floor++) {
        const z = floor * h / 3;
        for (let bay = 0; bay < bays; bay++) {
          const left = (bay + 0.06) / bays;
          const right = (bay + 0.94) / bays;
          const panel = longSide && floor > 0 && (floor + bay) % 2 === 0 ? slate : white;
          strip(left, right, z + 0.15, z + 3.24, panel);
          if (longSide) {
            strip(left, right, z + 2.55, z + 3.3, palette.galleryDark);
            strip(left, right, z + 2.5, z + 2.62, slate);
            if (detailed) for (let bar = 1; bar < 7; bar++) {
              const t = left + (right - left) * bar / 7;
              strip(t, t + 0.08 / length, z + 2.62, z + 3.3, slate);
            }
          }
        }
      }
      if (facade === 'ciencias-biologicas' && area.id === 'osm-way-708346931'
        && area.ring[next][0] - area.ring[index][0] < -12) {
        // Rótulo sugerido; ubicación y correspondencia exacta de la escalera quedan por verificar.
        strip(0.28, 0.72, 6.8, 8.3, white);
        strip(0.34, 0.66, 7.65, 7.86, palette.galleryDark);
        strip(0.38, 0.62, 7.15, 7.36, palette.galleryDark);
      }
    } else if (length > 3 && (facade === 'taller-acristalado' || facade === 'quimica')) {
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      strip(0, 1, 0, h, yellow);
      const bays = Math.max(1, Math.round(length / 5));
      for (let bay = 0; bay < bays; bay++) {
        const left = (bay + 0.05) / bays;
        const right = (bay + 0.95) / bays;
        for (let floor = 0; floor < 2; floor++) {
          const z = floor * h / 2;
          strip(left, right, z + 0.2, z + 3.35, white);
          if (facade === 'taller-acristalado' && floor === 1) {
            strip(left, right, z + 0.12, z + 3.35, palette.galleryDark);
            if (detailed) for (let bar = 1; bar < 4; bar++) {
              const t = left + (right - left) * bar / 4;
              strip(t, t + 0.09 / length, z + 0.12, z + 3.35, slate);
            }
          } else if (facade === 'quimica') {
            strip(left, right, z + 2.15, z + 3.28, palette.galleryDark);
            if (floor === 1 && bay % 2 === 0) strip(left, right, z + 0.3, z + 2.1, slate);
          }
        }
      }
      if (facade === 'taller-acristalado' && length > 12) {
        strip(0.08, 0.23, h / 2, h - 0.25, slate);
        strip(0.11, 0.20, h / 2 + 0.5, h - 0.65, palette.galleryDark);
        strip(0.08, 0.23, 0, h / 2 - 0.1, palette.passage);
      }
    } else if (length > 3 && facade === 'franjas-verticales') {
      // H067: una cara acristalada con aletas; la contigua es una retícula casi ciega.
      // La pista pasa al sur: el tramo occidental-oriental de esa cara recibe los ventanales.
      const east = area.ring[next][0] - area.ring[index][0];
      const glazed = east > 15;
      const yellow = lit ? palette.wallYellow : palette.wallYellowShade;
      const white = lit ? palette.white : palette.whiteShade;
      strip(0, 1, 0, h, yellow);
      if (glazed) {
        strip(0.06, 0.94, 0.35, h - 0.35, white);
        for (let bay = 0; bay < 4; bay++) {
          const left = 0.1 + bay * 0.205;
          const right = left + 0.17;
          strip(left, right, 0.65, h - 0.8, palette.galleryDark);
          for (let fin = 1; fin <= 3; fin++) {
            const t = left + (right - left) * fin / 4;
            strip(t - 0.005, t + 0.005, 0.65, h - 0.8, slate);
            for (let floor = 1; floor < 4; floor++) {
              const z = floor * h / 4;
              strip(t - 0.012, t + 0.012, z - 0.32, z + 0.35, white);
            }
          }
        }
      } else {
        for (let floor = 0; floor < 4; floor++) {
          for (let bay = 0; bay < 3; bay++) {
            const left = 0.06 + bay * 0.3;
            strip(left, left + 0.26, floor * h / 4 + 0.3, (floor + 1) * h / 4 - 0.3, white);
          }
        }
        if (detailed) {
          // Bajantes grises observadas sobre el paño lateral.
          for (const t of [0.48, 0.76]) strip(t, t + 0.012, 0.4, h - 0.15, slate);
          strip(0.36, 0.58, h * 0.25, h * 0.31, palette.galleryDark);
          strip(0.36, 0.58, h * 0.50, h * 0.56, palette.galleryDark);
        }
      }
    } else if (length > 3 && facade === 'mural') {
      // Paño en gris hacia el jardín, con un motivo geométrico original.
      strip(0, 1, 0, 0.35, palette.slateShade);
      if (area.ring[next][0] - area.ring[index][0] > 15) {
        strip(0.06, 0.94, 0.35, h - 0.32, palette.slate);
        for (let i = 0; i < 5; i++) {
          const t = 0.06 + i * 0.176;
          fill(context, [at(t, 0.35), at(t + 0.08, 3.35), at(t + 0.176, 0.35)], palette.galleryDark);
          ellipse(context, ...at(t + 0.12, 2.1), Math.abs(dx) * 0.029, 0.6, palette.stone);
        }
      } else {
        strip(0.4, 0.6, 0, 2.5, palette.galleryDark);
      }
    } else if (length > 3 && facade === 'medicina') {
      const east = area.ring[next][0] - area.ring[index][0];
      const front = east > 18 && east < 24;
      const bays = Math.max(1, Math.round(length / 4.5));
      for (let bay = 0; bay < bays; bay++) {
        const a = (bay + 0.05) / bays;
        const b = (bay + 0.95) / bays;
        strip(a, b, 0.2, h - 0.25, ochre);
        for (const z of [0, 3.9, 7.8]) {
          strip(a, b, z + 2.1, z + 3.45, palette.galleryDark);
          strip(a, b, z + 3.47, z + 3.78, plaster);
          if (detailed) strip(a, b, z + 2.3, z + 2.61, palette.window);
        }
      }
      if (front) {
        strip(0.02, 0.27, 0.24, 8.9, ochre);
        ellipse(context, ...at(0.145, 4.8), Math.abs(dx) * 0.094, 1.94, palette.glint);
        ellipse(context, ...at(0.145, 4.8), Math.abs(dx) * 0.084, 1.75, '#34476c');
        strip(0.13, 0.16, 3.74, 5.86, palette.stone);
        strip(0.3, 0.54, 0, 3.7, palette.passage);
        strip(0.28, 0.56, 7.75, 8.92, palette.glint);
        strip(0.28, 0.31, 0, 8, plaster);
        strip(0.53, 0.56, 0, 8, plaster);
        segment(context, [at(0.55, 7.9), at(0.61, 9.25), at(0.67, 7.9)], palette.glint, 0.66);
      }
    } else if (length > 4 && facade === 'pabellon-rojo') {
      const red = palette.redLeaf;
      strip(0, 1, 0, 0.42, red);
      strip(0, 1, h - 0.65, h, red);
      strip(0, 0.04, 0, h, red);
      strip(0.96, 1, 0, h, red);
      if (length < 14) {
        strip(0.27, 0.43, 0, 2.62, palette.passage);
        strip(0.47, 0.63, 1.3, 2.62, palette.galleryDark);
        strip(0.78, 0.92, 3.15, 3.96, palette.galleryDark);
      } else {
        for (let bay = 0; bay < 6; bay++) strip((bay + 0.2) / 6, (bay + 0.8) / 6, 2.25, 3.55, palette.window);
      }
    } else if (length > 4 && facade === 'veterinaria') {
      const front = area.ring[index][0] - area.ring[next][0] > 18;
      const bays = front ? 4 : Math.max(1, Math.round(length / 5));
      for (let bay = 0; bay < bays; bay++) {
        const a = (bay + 0.06) / bays;
        const b = (bay + 0.94) / bays;
        for (let floor = 0; floor < 3; floor++) {
          const z = floor * h / 3;
          strip(a, b, z + 0.16, z + 3.54, ochre);
          strip(a, b, z + (floor ? 1.48 : 0.25), z + 3.54, palette.galleryDark);
          if (detailed) {
            strip(a, b, z + 1.58, z + 3.28, palette.window);
            strip((a + b) / 2, (a + b) / 2 + 0.14 / length, z + 0.25, z + 3.54, palette.curb);
          }
        }
      }
      if (front) {
        // Acceso en sombra bajo el panel enmarcado. Escudo y letras sugeridos.
        strip(0.53, 0.96, 0, 3.6, palette.passage);
        strip(0.72, 0.77, 0, 3.6, palette.plasterShade);
        strip(0.51, 0.98, 0, 0.28, palette.stone);
        strip(0.49, 1, 3.55, 8.74, palette.glint);
        strip(0.52, 0.97, 3.96, 8.38, ochre);
        ellipse(context, ...at(0.59, 6.2), Math.abs(dx) * 0.043, 1.17, palette.galleryDark);
        ellipse(context, ...at(0.59, 6.2), Math.abs(dx) * 0.022, 0.7, palette.glint);
        strip(0.66, 0.93, 6.72, 7.11, palette.lamp);
        strip(0.71, 0.88, 5.95, 6.34, palette.lamp);
        strip(0.75, 0.84, 5.18, 5.57, palette.lamp);
      }
    } else if (length > 4 && facade === 'comedor') {
      // La cara larga que va de este a oeste mira a Emiliano Niño.
      const front = area.ring[index][0] - area.ring[next][0] > 40;
      const bays = front ? 11 : Math.max(1, Math.round(length / 6));
      strip(0, 1, 0, h, ochre);
      for (let bay = 0; bay < bays; bay++) {
        const a = (bay + 0.07) / bays;
        const b = (bay + 0.93) / bays;
        const grille = front && (bay === 4 || bay === 7);
        for (let floor = 0; floor < 3; floor++) {
          const z = floor * h / 3;
          strip(a, b, z + 0.24, z + 3.55, grille && floor === 0 ? palette.concrete : grille ? palette.galleryBack : plaster);
          if (grille) {
            if (detailed) for (let i = 1; i < 7; i++) {
              const t = a + (b - a) * i / 7;
              strip(t, t + 0.16 / length, z + 0.24, z + 3.55, palette.curb);
              strip(a, b, z + i * 0.5, z + i * 0.5 + 0.11, palette.curb);
            }
          } else {
            strip(a, b, z + 1, z + 3.4, palette.galleryDark);
            strip(a, b, z + 1.2, z + 2.1, palette.window);
            strip(a, b, z + 2.06, z + 2.32, palette.slateShade);
          }
        }
      }
      if (front) {
        const left = 5 / bays;
        const right = 7 / bays;
        strip(left, right, 0, 3.5, palette.galleryDark);
        strip(left + 0.009, right - 0.009, 0.45, 3.2, palette.window);
        for (const post of [0.24, 0.5, 0.76]) {
          const t = left + (right - left) * post;
          strip(t - 0.002, t + 0.002, 0.45, 3.2, palette.slate);
        }
        strip(left, right, 0, 0.32, palette.stone);
        strip(left, right, 4, 9.3, palette.glint);
        strip(left + 0.075, right + 0.016, 7.6, 10.8, slate);
        // Dos líneas de rotulación sugeridas a escala de la maqueta.
        strip(0.47, 0.62, 5.5, 6.1, palette.galleryDark);
        strip(0.52, 0.57, 4.8, 5.2, palette.galleryDark);
      }
    } else if (length > 4 && facade === 'vestibulo') {
      // El tramo norte retranqueado termina en el vestíbulo, en el extremo oeste.
      const [east, south] = area.ring[index];
      const [endEast, endSouth] = area.ring[next];
      const lobby = endEast - east > 7 && length < 11 && Math.abs(endSouth - south) < 2;
      const frame = lit ? palette.curb : palette.concrete;
      const start = lobby ? 0.56 : inset;
      for (let floor = 0; floor < 3; floor++) {
        const z = floor * h / 3;
        strip(start, 1 - inset, z + 1.15, z + 2.85, palette.galleryDark);
        if (detailed) {
          strip(start, 1 - inset, z + 1.25, z + 2.6, palette.window);
          for (let t = start + 1.6 / length; t < 1 - inset; t += 1.6 / length) {
            strip(t - 0.07 / length, t, z + 1.15, z + 2.85, palette.passage);
          }
        }
        if (lobby) {
          strip(0, 0.54, z, z + h / 3, frame);
          strip(0.07, 0.47, z + 0.12, z + 3.08, palette.galleryDark);
          strip(0.1, 0.44, z + 0.18, z + 2.83, palette.window);
          strip(0.26, 0.28, z + 0.18, z + 2.83, palette.galleryDark);
          if (detailed) strip(0.11, 0.14, z + 0.55, z + 2.65, palette.glint);
        }
      }
    } else if (length > 4 && facade === 'galeria-patio') {
      const frame = lit ? palette.curb : palette.concrete;
      const gallery = area.ring[next][1] - area.ring[index][1] > 5;
      strip(0, 1, 0, h, frame);
      for (const z of [0, h / 2]) {
        if (gallery) {
          strip(inset, 1 - inset, z + 0.35, z + 3.25, palette.galleryDark);
          strip(inset, 1 - inset, z + 0.45, z + 2.45, palette.galleryBack);
          strip(inset, 1 - inset, z, z + 1, plaster);
          strip(inset, 1 - inset, z + 2.55, z + 2.77, palette.glint);
          const bays = Math.round(length / 3.6);
          for (let i = 1; i < bays; i++) {
            const t = i / bays;
            strip(t - 0.18 / length, t + 0.18 / length, z, z + 3.3, palette.plaster);
          }
        } else {
          strip(inset, 0.59, z + 0.35, z + 3.25, plaster);
          strip(0.65, 1 - inset, z + 0.35, z + 3.25, plaster);
          if (length > 8) strip(0.67, 0.77, z + 1.15, z + 3.1, palette.window);
        }
      }
    } else if (length > 4 && facade === 'fins') {
      // Las lamas claras ocupan el paño central; los extremos de la fachada quedan ocres.
      strip(0.18, 0.82, 0.5, h - 0.65, palette.window);
      const fins = Math.ceil(length * 0.64 / (detailed ? 1.0 : 1.8));
      for (let index = 1; index < fins; index++) {
        const fraction = 0.18 + 0.64 * index / fins;
        segment(context, [at(fraction, 0.5), at(fraction, h - 0.65)], plaster, detailed ? 0.34 : 0.58);
      }
    } else if (facade === 'gallery') {
      const yellow = lit ? palette.yellow : palette.yellowShade;
      const lengthwise = Math.abs(u1 - u0) > Math.abs(v1 - v0) && length > 7;
      const facesPatio = layout && [layout.neck.north, layout.neck.south].some((side) =>
        Math.abs(v0 - side) < 1 && Math.abs(v1 - side) < 1);
      if (lengthwise) {
        if (facesPatio && layout) {
          const wing: PavilionWing = Math.abs(v0 - layout.neck.north) < 1 && Math.abs(v1 - layout.neck.north) < 1 ? 'north' : 'south';
          const spec = pavilionGallerySpec(layout, h);
          const edge = patioEdgeForWing(area, layout, wing, turn);
          if (edge) {
            paintGalleryRecess(context, edge.at, edge.worldLength, spec, yellow, palette);
            paintGalleryForeground(context, edge.at, edge.worldLength, spec, yellow, palette.galleryDark, detailed, 0);
          }
        } else {
          strip(inset, 1 - inset, h * 0.22, h * 0.39, palette.window);
          strip(inset, 1 - inset, h * 0.64, h * 0.92, palette.window);
          strip(inset, 1 - inset, h * 0.39, h * 0.64, yellow);
          const bays = Math.floor(length / 4.4);
          for (let column = 1; column < bays; column++) {
            const fraction = column / bays;
            const half = 0.17 / length;
            strip(fraction - half, fraction + half, 0, h, yellow);
          }
        }
      } else {
        strip(0, 1, h * 0.42, h * 0.57, yellow);
        strip(0, inset, 0, h, yellow);
        strip(1 - inset, 1, 0, h, yellow);
        strip(inset, 1 - inset, h * 0.6, h * 0.88, palette.glint);
      }
      strip(0, 1, h * 0.93, h, yellow);
    } else if (length > 4 && facade === 'bands') {
      for (let floor = 0; floor < 4; floor++) {
        const bottom = (0.14 + floor * 0.23) * h;
        const top = bottom + h * (floor === 0 ? 0.08 : 0.13);
        strip(inset, 1 - inset, bottom, top, palette.window);
        if (detailed && floor > 0) {
          const middle = (bottom + top) / 2;
          segment(context, [at(inset, middle), at(1 - inset, middle)], palette.slate, 0.31);
        }
      }
      strip(0, 1, h * 0.95, h, ochre);
    } else if (length > 4 && facade === 'reticula') {
      const floors = Math.max(1, Math.round(h / 3.6));
      const floorHeight = h / floors;
      // Con paño de color propio, el remate gris enmarca en gris; sin él conserva el ocre original.
      const frame = art?.trim === 'menta' ? (lit ? palette.mint : palette.mintShade)
        : art?.trim === 'gris' && art.body ? slate : ochre;
      const bays = Math.max(1, Math.round(length / 4.6));
      for (let floor = 0; floor < floors; floor++) {
        const base = floor * floorHeight;
        strip(inset, 1 - inset, base + floorHeight * 0.50, base + floorHeight * 0.91, palette.window);
        strip(0, 1, base, base + floorHeight * 0.10, frame);
      }
      strip(0, 1, h - 0.4, h, frame);
      for (let bay = 0; bay <= bays; bay++) {
        const middle = bay / bays;
        const half = Math.min(inset, 0.25 / length);
        strip(Math.max(0, middle - half), Math.min(1, middle + half), 0, h, frame);
      }
      if (art?.trim === 'gris' && length > 8) {
        strip(inset, 1 - inset, floorHeight * 0.93, floorHeight * 1.09, slate);
      }
    } else if (length > 4 && facade === 'lamas-horizontales') {
      strip(0, 1, 0, h * 0.21, lit ? palette.slate : palette.slateShade);
      const longSide = Math.hypot(area.ring[next][0] - area.ring[index][0], area.ring[next][1] - area.ring[index][1]) > 22;
      const from = longSide ? 0.07 : 0.20;
      const to = longSide ? 0.94 : 0.80;
      for (let floor = 1; floor <= 4; floor++) {
        const bottom = h * (0.12 + floor * 0.18);
        strip(from, to, bottom, bottom + h * 0.10, palette.slateShade);
        if (longSide && detailed) {
          for (const slat of [0.02, 0.05, 0.08]) {
            segment(context, [at(from, bottom + h * slat), at(to, bottom + h * slat)], plaster, 0.22);
          }
        } else {
          strip(from, to, bottom, bottom + h * 0.035, palette.slate);
        }
      }
      if (!longSide) strip(0, 0.16, 0, h, lit ? palette.slate : palette.slateShade);
    } else if (length > 4 && facade === 'portico') {
      strip(inset, 1 - inset, h * 0.47, h * 0.81, palette.window);
      strip(0, 1, h * 0.87, h, ochre);
    } else if (length > 4 && facade === 'warehouse') {
      strip(inset, 1 - inset, h * 0.60, h * 0.88, palette.window);
    }
    if (detailed || facade === undefined) {
      const bays = Math.floor(length / (facade ? 3.8 : 5.5));
      for (let column = 1; column < bays; column++) {
        const fraction = column / bays;
        const half = 0.55 / length;
        if (facade === 'warehouse') strip(fraction - half * 0.35, fraction + half * 0.35, 0, h, ochre);
        if (facade === 'bands' || facade === 'portico') strip(fraction - half * 0.32, fraction + half * 0.32, 0.2, h * 0.95, ochre);
        if (!facade) {
          for (let level = 1.7; level + 1 < area.height; level += 3.5) {
            strip(fraction - half, fraction + half, level, level + (detailed ? 1.2 : 1.55), palette.window);
          }
        }
      }
    }
    if (layout) {
      // El cuello de la Z es un pasillo abierto en planta baja; el segundo piso lo cubre.
      const { start, end, north, south } = layout.neck;
      const crossing = Math.abs(u1 - u0) < 1.5 && Math.abs(v1 - v0) > 1 && Math.min(u0, u1) > start - 1 && Math.max(u0, u1) < end + 1;
      const from = Math.max(0, Math.min(1, (north - v0) / (v1 - v0)));
      const to = Math.max(0, Math.min(1, (south - v0) / (v1 - v0)));
      if (crossing && Math.abs(to - from) * length > 2) {
        const lo = Math.min(from, to) + 0.25 / length;
        const hi = Math.max(from, to) - 0.25 / length;
        strip(lo, hi, 0, area.height * 0.42, palette.passage);
        segment(context, [at(lo, area.height * 0.42), at(hi, area.height * 0.42)], palette.plaster, detailed ? 0.3 : 0.5);
      }
    }
  }

  if (facade === 'pabellon-rojo' && top.length === 4) {
    // Cumbrera longitudinal. Los hastiales cortos cierran los extremos de la cubierta.
    const peak = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 1.65];
    const west = peak(top[0], top[1]);
    const east = peak(top[2], top[3]);
    fill(context, [top[0], top[1], west], palette.plaster);
    fill(context, [top[2], top[3], east], palette.plaster);
    const slopes = [
      { points: [top[0], top[3], east, west], color: palette.redLight },
      { points: [top[1], top[2], east, west], color: palette.redLeaf },
    ];
    for (const slope of slopes.sort((a, b) => center(a.points)[1] - center(b.points)[1])) {
      fill(context, slope.points, slope.color);
      segment(context, [...slope.points, slope.points[0]], palette.redLeaf, 0.36);
    }
    return;
  }
  if (facade === 'agronomia' && area.ring[0][0] < toWorld([-79.9092, -6.7075])[0]
    && orderWallFaces(base, signedArea).includes(2)) {
    // Escalera exterior gris del bloque occidental de H012, hacia el patio de H007.
    const [east, south] = toWorld([-79.909245, -6.707581]);
    const point = (x: number, y: number, z: number): Point => project([east + x, south + y], turn, z);
    for (let floor = 0; floor < 2; floor++) {
      const bottom = floor * 3.6;
      const from = floor % 2 === 0 ? -2.4 : 2.4;
      const to = -from;
      fill(context, [
        point(from, 1.8, bottom), point(to, 1.8, bottom + 3.6),
        point(to, 1.8, bottom + 4.3), point(from, 1.8, bottom + 0.7),
      ], palette.slate);
      fill(context, [
        point(to, -0.6, bottom + 3.6), point(to, 1.8, bottom + 3.6),
        point(to, 1.8, bottom + 4.3), point(to, -0.6, bottom + 4.3),
      ], palette.slateShade);
      segment(context, [point(from, 1.8, bottom + 0.8), point(to, 1.8, bottom + 4.4)], palette.galleryDark, 0.18);
    }
  }
  if (facade === 'arte-curvo' && orderWallFaces(base, signedArea).some((index) => index >= 1 && index <= 5)) {
    // Dos tramos rectos exteriores hacia H061, con posiciones aproximadas.
    for (const [longitude, latitude] of [[-79.909798, -6.706176], [-79.909604, -6.706128]]) {
      const [east, south] = toWorld([longitude, latitude]);
      const point = (x: number, y: number, z: number): Point => project([east + x, south + y], turn, z);
      fill(context, [point(-1, 3, 0), point(-1, -1.5, 3.6), point(1, -1.5, 3.6), point(1, 3, 0)], palette.stone);
      fill(context, [point(-1, 3, 0), point(-1, -1.5, 3.6), point(-1, -1.5, 4.3), point(-1, 3, 0.7)], palette.slate);
      segment(context, [point(-1, 3, 0.8), point(-1, -1.5, 4.4)], palette.galleryDark, 0.18);
      if (detailed) for (let step = 1; step < 12; step++) {
        const t = step / 12;
        segment(context, [point(-1, 3 - 4.5 * t, 3.6 * t), point(1, 3 - 4.5 * t, 3.6 * t)], palette.curb, 0.12);
      }
    }
  }
  if (facade === 'zootecnia' && orderWallFaces(base, signedArea).includes(2)) {
    // Escalera exterior de tres tramos y descansos dentro del retranqueo occidental de H065.
    // Ubicación y tamaño son aproximados; se conserva la huella OSM sin modificar.
    const [east, south] = toWorld([-79.909648, -6.707868]);
    const point = (x: number, y: number, z: number): Point => project([east + x, south + y], turn, z);
    const panel = (points: readonly (readonly [number, number, number])[], color: string) =>
      fill(context, points.map(([x, y, z]) => point(x, y, z)), color);
    panel([[-1, -2.7, 0], [0.3, -2.7, 0], [0.3, -2.7, 12.5], [-1, -2.7, 12.5]], palette.plasterShade);
    for (let floor = 0; floor < 3; floor++) {
      const bottom = floor * 3.6;
      const from = floor % 2 === 0 ? -2.5 : 2.5;
      const to = -from;
      panel([[-1.8, from, bottom], [-1.8, to, bottom + 3.6], [-1.8, to, bottom + 4.25], [-1.8, from, bottom + 0.65]], palette.slate);
      panel([[-1.8, to, bottom + 3.6], [0.8, to, bottom + 3.6], [0.8, to, bottom + 4.25], [-1.8, to, bottom + 4.25]], palette.slateShade);
      segment(context, [point(-1.8, from, bottom + 0.72), point(-1.8, to, bottom + 4.32)], palette.galleryDark, 0.17);
    }
    panel([[-2.2, -3, 13.25], [1.1, -3, 13.25], [1.1, 3, 13.25], [-2.2, 3, 13.25]], palette.white);
  }
  if (facade === 'invernadero' && area.ring.length === 4) {
    // Cumbrera sobre el eje largo de la huella; conserva las paredes de malla.
    const [a, b, c, d] = area.ring;
    const midpoint = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const [left, right, ridgeA, ridgeB]: [Point[], Point[], Point, Point] = ab > bc
      ? [[a, b], [d, c], midpoint(a, d), midpoint(b, c)]
      : [[b, c], [a, d], midpoint(a, b), midpoint(d, c)];
    const ridge = [project(ridgeA, turn, area.height + 1.7), project(ridgeB, turn, area.height + 1.7)];
    for (const side of [left, right]) {
      const ends = side.map((point) => project(point, turn, area.height));
      fill(context, [ends[0], ends[1], ridge[1], ridge[0]], palette.galleryBack);
      segment(context, [ends[0], ridge[0], ridge[1], ends[1]], palette.slate, 0.22);
    }
    return;
  }
  const roof = art?.roof === 'slate' ? palette.slate : art?.roof === 'terracota' ? palette.terracotta
    : facade === 'obra' ? palette.concrete : facade ? palette.plaster : palette.stone;
  fill(context, top, roof);
  segment(context, [...top, top[0]], art?.roof === 'slate' ? palette.slateShade : palette.border, 0.9);
  if (detailed) {
    const [roofX, roofY] = center(top);
    const rim = top.map(([x, y]): Point => [x * 0.94 + roofX * 0.06, y * 0.94 + roofY * 0.06]);
    segment(context, [...rim, rim[0]], palette.glint, 0.4);
  }
  if (facade === 'obra') {
    // Columnas que esperan el siguiente piso.
    for (const [index, start] of area.ring.entries()) {
      const end = area.ring[(index + 1) % area.ring.length];
      const posts = Math.max(2, Math.round(Math.hypot(end[0] - start[0], end[1] - start[1]) / 5.5));
      for (let post = 0; post < posts; post++) {
        const at: Point = [start[0] + (end[0] - start[0]) * post / posts, start[1] + (end[1] - start[1]) * post / posts];
        segment(context, [project(at, turn, area.height), project(at, turn, area.height + 1.3)], palette.ochreShade, 0.35);
      }
    }
  }
  for (const stair of layout?.stairs.filter(exposed) ?? []) {
    if (layout) paintStair(context, layout, stair, area.height, turn, palette, detailed);
  }
}

type GalleryEdge = {
  index: number;
  at: (along: number, z: number) => Point;
  worldLength: number;
  lit: boolean;
  inset: number;
  bayCount: number;
  bayRange: (index: number) => readonly [number, number];
};

function patioEdgeForWing(area: Area, layout: PavilionLayout, wing: PavilionWing, turn: number): GalleryEdge | null {
  const targetV = wing === 'north' ? layout.neck.north : layout.neck.south;
  const spec = pavilionGallerySpec(layout, area.height);
  for (let index = 0; index < area.ring.length; index++) {
    const next = (index + 1) % area.ring.length;
    const [u0, v0] = toLocal(layout, area.ring[index]);
    const [u1, v1] = toLocal(layout, area.ring[next]);
    if (Math.abs(v0 - targetV) >= 1 || Math.abs(v1 - targetV) >= 1 || Math.abs(u1 - u0) <= 7) continue;
    const minU = Math.min(u0, u1);
    const maxU = Math.max(u0, u1);
    if (wing === 'north' && maxU > layout.neck.start + 1) continue;
    if (wing === 'south' && minU < layout.neck.end - 1) continue;
    const pStart = u0 <= u1 ? area.ring[index] : area.ring[next];
    const pEnd = u0 <= u1 ? area.ring[next] : area.ring[index];
    const projA = project(area.ring[index], turn);
    const projB = project(area.ring[next], turn);
    const lit = projB[1] - projA[1] > 0;
    const [sx, sy] = project(pStart, turn);
    const [ex, ey] = project(pEnd, turn);
    const dx = ex - sx;
    const dy = ey - sy;
    const worldLength = Math.max(1, Math.hypot(pEnd[0] - pStart[0], pEnd[1] - pStart[1]));
    const inset = Math.min(0.25, 0.8 / worldLength);
    const bayCount = Math.max(1, Math.floor(worldLength / spec.pierSpacing));
    const bayWidth = worldLength / bayCount;
    const margin = Math.min(0.8, Math.max(0.45, spec.pierWidth * 1.4));
    const at = (along: number, z: number): Point => [sx + dx * along, sy + dy * along - z];
    const bayRange = (bayIndex: number): readonly [number, number] => {
      const lo = Math.max(inset, (bayIndex * bayWidth + margin) / worldLength);
      const hi = Math.min(1 - inset, ((bayIndex + 1) * bayWidth - margin) / worldLength);
      return [lo, hi];
    };
    return { index, at, worldLength, lit, inset, bayCount, bayRange };
  }
  return null;
}

// Alturas compartidas por los vanos del fondo y la iluminación nocturna.
const transom = { bottom: 2.15, top: 2.85 };

function paintGalleryRecess(
  context: CanvasRenderingContext2D,
  at: (along: number, z: number) => Point,
  worldLength: number,
  spec: PavilionGallerySpec,
  yellow: string,
  palette: Palette,
) {
  const strip = (start: number, end: number, low: number, high: number, color: string) =>
    fill(context, [at(start, low), at(end, low), at(end, high), at(start, high)], color);
  const inset = Math.min(0.25, 0.8 / worldLength);
  const bayCount = Math.max(1, Math.floor(worldLength / spec.pierSpacing));
  const bayWidth = worldLength / bayCount;
  const margin = Math.min(0.8, Math.max(0.45, spec.pierWidth * 1.4));
  // Galerías abiertas alineadas a z = 0 (planta baja) y z = floorZ (segundo piso).
  strip(inset, 1 - inset, 0, spec.floor0OpeningTop, palette.galleryWall);
  strip(inset, 1 - inset, 0, 0.1, palette.stone);
  strip(inset, 1 - inset, spec.floorZ, spec.openingTop, palette.galleryWall);
  strip(inset, 1 - inset, spec.floorZ, spec.floorZ + 0.08, palette.stone);
  for (let bay = 0; bay < bayCount; bay++) {
    const s0 = Math.max(inset, (bay * bayWidth + margin) / worldLength);
    const s1 = Math.min(1 - inset, ((bay + 1) * bayWidth - margin) / worldLength);
    if (s1 <= s0) continue;
    const mid = (s0 + s1) / 2;
    const halfDoor = Math.min(0.9 / worldLength, (s1 - s0) * 0.4);
    for (const z of [0, spec.floorZ]) {
      strip(mid - halfDoor, mid + halfDoor, z + 0.06, z + transom.bottom, palette.door);
      strip(s0, s1, z + transom.bottom, z + transom.top, palette.window);
      strip(mid - 0.07 / worldLength, mid + 0.07 / worldLength, z + transom.bottom, z + transom.top, palette.curb);
    }
  }
  strip(0, 1, spec.floorZ - spec.slabThickness, spec.floorZ, yellow);
}

function paintGalleryForeground(
  context: CanvasRenderingContext2D,
  at: (along: number, z: number) => Point,
  worldLength: number,
  spec: PavilionGallerySpec,
  yellow: string,
  railColor: string,
  detailed: boolean,
  minRailWidth: number,
) {
  const strip = (start: number, end: number, low: number, high: number, color: string) =>
    fill(context, [at(start, low), at(end, low), at(end, high), at(start, high)], color);
  const inset = Math.min(0.25, 0.8 / worldLength);
  const bayCount = Math.max(1, Math.floor(worldLength / spec.pierSpacing));
  const parapetTop = spec.floorZ + 0.61;
  const railZ = spec.floorZ + spec.railHeight;
  strip(inset, 1 - inset, spec.floorZ, parapetTop, yellow);
  context.save();
  context.lineCap = 'butt';
  if (detailed) {
    const pickets = Math.max(2, Math.floor((worldLength * (1 - 2 * inset)) / 1.1));
    for (let index = 1; index < pickets; index++) {
      const s = inset + (1 - 2 * inset) * (index / pickets);
      segment(context, [at(s, parapetTop), at(s, railZ)], railColor, Math.max(0.1, minRailWidth * 0.55));
    }
  }
  segment(context, [at(inset, railZ), at(1 - inset, railZ)], railColor, Math.max(detailed ? 0.2 : 0.26, minRailWidth));
  context.restore();
  const half = spec.pierWidth / (2 * worldLength);
  for (let column = 1; column < bayCount; column++) {
    const fraction = column / bayCount;
    strip(fraction - half, fraction + half, 0, spec.height, yellow);
  }
}

function paintStairForegroundRails(
  context: CanvasRenderingContext2D,
  layout: PavilionLayout,
  stair: Stair,
  height: number,
  turn: number,
  palette: Palette,
  detailed: boolean,
  scale: number,
) {
  const { flight, gap, run, landing } = stairSize;
  const half = flight + gap / 2;
  const floor = height / 2;
  const mid = floor / 2;
  const rail = 0.9;
  const width = Math.max(detailed ? 0.2 : 0.32, 0.55 / Math.max(0.7, scale));
  const { toScreen, facing } = stairFrame(layout, stair, turn);
  const rails: readonly { normal: [number, number, number]; points: [number, number, number][] }[] = [
    { normal: [-1, 0, 0], points: [[-half, 0, rail], [-half, run, mid + rail]] },
    { normal: [-1, 0, 0], points: [[-half, run, mid + rail], [-half, run + landing, mid + rail]] },
    { normal: [0, 1, 0], points: [[-half, run + landing, mid + rail], [half, run + landing, mid + rail]] },
    { normal: [1, 0, 0], points: [[half, run + landing, mid + rail], [half, run, mid + rail]] },
    { normal: [1, 0, 0], points: [[half, run, mid + rail], [half, 0, floor + rail]] },
  ];
  for (const item of rails) {
    if (facing(item.normal).toward <= 0) continue;
    const [a, b] = item.points;
    const below = ([u, v, z]: [number, number, number], drop: number) => toScreen([u, v, z - drop]);
    fill(context, [below(a, rail), below(b, rail), below(b, 0.25), below(a, 0.25)], palette.yellow);
    segment(context, item.points.map(toScreen), palette.galleryDark, width);
  }
}

/**
 * Polígonos proyectados del propio pabellón (techo y muros exteriores pintados por delante de la
 * galería expuesta) para recortar el overlay nocturno, los estudiantes de galería y los pilares.
 */
export function pavilionOwnOccluders(
  area: Area,
  layout: PavilionLayout,
  wing: PavilionWing,
  turn: number,
): Point[][] {
  const base = area.ring.map((point) => project(point, turn));
  const top = area.ring.map((point) => project(point, turn, area.height));
  const signedArea = base.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = base[(index + 1) % base.length];
    return sum + x * nextY - y * nextX;
  }, 0);
  const edge = patioEdgeForWing(area, layout, wing, turn);
  const ordered = orderWallFaces(base, signedArea);
  const pos = edge ? ordered.indexOf(edge.index) : -1;
  const frontWalls = pos >= 0
    ? ordered.slice(pos + 1).map((index) => {
        const next = (index + 1) % base.length;
        return [base[index], base[next], top[next], top[index]];
      })
    : [];
  return [top, ...frontWalls];
}

export type PavilionEntry = {
  id: string;
  area: Area;
  layout: PavilionLayout;
  height: number;
};

/** Pabellones en Z visibles con su plano geométrico y altura de dibujo compartidos. */
export function pavilionAreas(scene: Scene): PavilionEntry[] {
  return scene.areas
    .filter((area) => area.kind === 'building' && buildingArt[area.id]?.plan === 'z' && isDrawn(area, scene))
    .map((area) => ({ id: area.id, area, layout: pavilionLayout(area.ring), height: area.height }));
}

/**
 * Ajusta en modo noche la iluminación interior de los vanos de la galería expuesta antes de dibujar
 * a los estudiantes: atenúa las aulas ya evacuadas y proyecta un resplandor cálido en las ocupadas.
 * Espera `context` en coordenadas de mundo proyectadas (`translate(offsetX, offsetY); scale(scale, scale)`).
 */
export function paintPavilionBayOverlay(
  context: CanvasRenderingContext2D,
  area: Area,
  layout: PavilionLayout,
  height: number,
  turn: number,
  scale: number,
  litNightBays: ReadonlySet<string>,
) {
  void scale;
  const wing = pavilionExposedWing(layout, turn);
  if (!wing) return;
  const edge = patioEdgeForWing(area, layout, wing, turn);
  if (!edge) return;
  const palette = colors.night;
  const spec = pavilionGallerySpec(layout, height);
  const bays = pavilionBays(layout, height).filter((bay) => bay.wing === wing);
  const strip = (start: number, end: number, low: number, high: number, color: string) =>
    fill(context, [edge.at(start, low), edge.at(end, low), edge.at(end, high), edge.at(start, high)], color);
  for (const bay of bays) {
    const index = Number(bay.id.split('-').at(-1));
    const [s0, s1] = edge.bayRange(index);
    if (s1 <= s0) continue;
    const baseZ = bay.floor === 0 ? 0 : spec.floorZ;
    const topZ = baseZ + transom.top;
    if (litNightBays.has(bay.id)) {
      strip(s0, s1, baseZ, baseZ + 0.34, palette.galleryGlow);
    } else {
      strip(s0, s1, baseZ + transom.bottom, topZ, palette.galleryDark);
    }
  }
}

/**
 * Caja en coordenadas de mundo proyectadas que contiene todo lo que pinta `paintPavilionForeground`:
 * la huella y las escaleras desde el suelo hasta el techo, con margen para el grosor de los trazos.
 * Permite rasterizar esos primeros planos una vez por giro y escala en lugar de repintarlos en cada cuadro.
 */
export function pavilionForegroundBounds(area: Area, layout: PavilionLayout, height: number, turn: number) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const point of [...area.ring, ...layout.stairs.flatMap((stair) => stairFootprint(layout, stair))]) {
    for (const z of [0, height + 1]) {
      const [x, y] = project(point, turn, z);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  const pad = 2;
  return { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad };
}

/**
 * Pinta únicamente los elementos frontales del pabellón en Z que ocluyen parcialmente a las personas
 * dentro de la galería expuesta o subiendo la escalera expuesta (antepecho, baranda, pilares y pasamanos).
 * Espera `context` en coordenadas de mundo proyectadas (`translate(offsetX, offsetY); scale(scale, scale)`).
 */
export function paintPavilionForeground(
  context: CanvasRenderingContext2D,
  area: Area,
  layout: PavilionLayout,
  height: number,
  turn: number,
  scale: number,
  theme: Theme,
  detailed: boolean,
  part: 'all' | 'gallery' | 'stairs' = 'all',
) {
  const palette = colors[theme];
  if (part !== 'stairs') {
    const wing = pavilionExposedWing(layout, turn);
    if (wing) {
      const edge = patioEdgeForWing(area, layout, wing, turn);
      if (edge) {
        const spec = pavilionGallerySpec(layout, height);
        const yellow = edge.lit ? palette.yellow : palette.yellowShade;
        const minRailWidth = 0.55 / Math.max(0.7, scale);
        paintGalleryForeground(context, edge.at, edge.worldLength, spec, yellow, palette.galleryDark, detailed, minRailWidth);
      }
    }
  }
  if (part !== 'gallery') {
    for (const stair of layout.stairs) {
      if (isStairExposed(layout, stair, turn)) {
        paintStairForegroundRails(context, layout, stair, height, turn, palette, detailed, scale);
      }
    }
  }
}

export function streetStyle(street: Pick<Street, 'highway' | 'kind'>) {
  const primary = ['primary', 'secondary', 'trunk', 'tertiary'].includes(street.highway);
  const path = street.kind === 'path';
  const width = path ? 2.5 : primary ? 11 : 5.5;
  return { primary, path, width, casing: width + (path ? 0.6 : 2.2) };
}

// `patches` son explanadas peatonales: se pintan con el bordillo y el piso de los senderos.
function paintStreets(
  context: CanvasRenderingContext2D, streets: readonly Street[], turn: number, palette: Palette, patches: readonly (readonly Point[])[] = [],
) {
  // Aplicar la inclinación también al ancho evita que una calzada tape
  // el sendero paralelo al girar la cámara.
  context.save();
  context.scale(1, tilt);
  const ground = (point: Point): Point => {
    const [x, y] = project(point, turn);
    return [x, y / tilt];
  };
  const lines = streets.map((street) => ({
    ...streetStyle(street), surface: street.surface, points: street.points.map(ground),
  }));
  const areas = patches.map((patch) => patch.map(ground));
  for (const path of [true, false]) {
    const group = lines.filter((line) => line.path === path);
    for (const { points, casing } of group) segment(context, points, palette.curb, casing);
    if (path) for (const area of areas) segment(context, [...area, area[0]], palette.curb, 0.6);
    for (const { points, width, primary, surface } of group) {
      const pavement = surface === 'concreto' ? palette.concrete : undefined;
      segment(context, points, pavement ?? (path ? palette.path : primary ? palette.road : palette.minorRoad), width);
    }
    if (path) for (const area of areas) fill(context, area, palette.path);
    if (!path) {
      context.setLineDash([4, 7]);
      for (const { points, primary } of group) if (primary) segment(context, points, palette.stripe, 0.7);
      context.setLineDash([]);
    }
  }
  context.restore();
}

function ellipse(context: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, rotation = 0) {
  context.beginPath();
  context.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
}

function boxCenter(points: readonly Point[]): Point {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** Óvalo en metros locales [este, sur], girado `degrees` grados. */
function oval(x: number, y: number, rx: number, ry: number, degrees = 0, count = 22): Point[] {
  const turn = degrees * Math.PI / 180;
  return Array.from({ length: count }, (_, index): Point => {
    const angle = index / count * Math.PI * 2;
    const [ex, ey] = [Math.cos(angle) * rx, Math.sin(angle) * ry];
    return [x + ex * Math.cos(turn) - ey * Math.sin(turn), y + ex * Math.sin(turn) + ey * Math.cos(turn)];
  });
}

function paintUrbanPark(context: CanvasRenderingContext2D, park: Area, turn: number, palette: Palette, flat: boolean) {
  if (park.id === templeId) return paintTempleYard(context, park.ring, turn, palette, flat);
  if (park.id === museumId) return paintMuseumYard(context, park.ring, turn, palette, flat);
  if (park.id === hospitalId) return paintHospitalYard(context, park.ring, turn, palette, flat);
  if ([marketId, storeId, chiclayoStopId].includes(park.id)) return paintPavedLot(context, park.ring, turn, palette);
  const [cx, cy] = boxCenter(park.ring);
  const ring = park.ring.map(([x, y]): Point => [cx + (x - cx) * 0.82, cy + (y - cy) * 0.86]);
  const points = ring.map((point) => project(point, turn));
  const plaza = park.id === armsPlazaId;
  fill(context, points, plaza ? palette.path : park.id === childrenParkId ? palette.concrete : palette.green);
  segment(context, [...points, points[0]], palette.border, 1.2);
  const at = (x: number, y: number, z = 0) => project([cx + x, cy + y], turn, z);
  if (plaza) {
    const [gx, gy] = armsPlaza.garden;
    paintArmsPlazaGround(context, points, park.ring.map(([x, y]): Point => [(x - cx) * gx, (y - cy) * gy]), at, palette, flat);
  }
  else if (park.id === childrenParkId) paintChildrenParkGround(context, ring, at, turn, palette, flat);
}

/** Paseos de la Plaza de Armas: ejes y diagonales desde la explanada central hasta el borde de los jardines. */
export function armsPlazaWalks(beds: readonly Point[]): Point[][] {
  const width = armsPlaza.path / 2;
  // Distancia desde el centro hasta el borde de los jardines en la dirección (ux, uy).
  const edge = (ux: number, uy: number) => {
    let best = Infinity;
    beds.forEach(([ax, ay], index) => {
      const [bx, by] = beds[(index + 1) % beds.length];
      const [ex, ey] = [bx - ax, by - ay];
      const denominator = ux * ey - uy * ex;
      if (Math.abs(denominator) < 1e-9) return;
      const t = (ax * ey - ay * ex) / denominator;
      const s = (ax * uy - ay * ux) / denominator;
      if (t > 0 && s >= 0 && s <= 1) best = Math.min(best, t);
    });
    return best;
  };
  const walks: Point[][] = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const length = Math.hypot(dx, dy);
    const [ux, uy] = [dx / length, dy / length];
    const reach = edge(ux, uy) + 0.8;
    const start = armsPlaza.hub - 0.4;
    walks.push([
      [ux * start - uy * width, uy * start + ux * width], [ux * reach - uy * width, uy * reach + ux * width],
      [ux * reach + uy * width, uy * reach - ux * width], [ux * start + uy * width, uy * start - ux * width],
    ]);
  }
  return walks;
}

function paintArmsPlazaGround(
  context: CanvasRenderingContext2D, outline: readonly Point[], beds: readonly Point[], at: (x: number, y: number, z?: number) => Point,
  palette: Palette, flat: boolean,
) {
  const local = (shape: readonly Point[], z = 0) => shape.map(([x, y]) => at(x, y, z));
  const hub = Array.from({ length: 28 }, (_, index): Point => {
    const angle = index / 28 * Math.PI * 2;
    return [Math.cos(angle) * armsPlaza.hub, Math.sin(angle) * armsPlaza.hub];
  });
  const walks = armsPlazaWalks(beds);
  // Jardines con sardinel rojo; la explanada y los paseos se pavimentan encima.
  const garden = local(beds);
  fill(context, garden, palette.green);
  segment(context, [...garden, garden[0]], palette.redLeaf, 0.7);
  const paved = [hub, ...walks].map((shape) => local(shape));
  for (const shape of paved) fill(context, shape, palette.path);
  for (const [a, b, c, d] of paved.slice(1)) {
    segment(context, [a, b], palette.redLeaf, 0.6);
    segment(context, [c, d], palette.redLeaf, 0.6);
  }
  segment(context, [...paved[0], paved[0][0]], palette.redLeaf, 0.6);
  // Losetas crema y terracota solo en el pavimento: unión con la misma orientación (regla nonzero).
  const area = (shape: readonly Point[]) => shape.reduce((sum, [x, y], index) => {
    const [nx, ny] = shape[(index + 1) % shape.length];
    return sum + x * ny - nx * y;
  }, 0);
  const oriented = (shape: readonly Point[], positive: boolean) => (area(shape) > 0) === positive ? shape : [...shape].reverse();
  context.save();
  context.beginPath();
  for (const [shape, positive] of [[outline, true], [garden, false], ...paved.map((shape) => [shape, true] as const)] as const) {
    oriented(shape, positive).forEach((point, index) => context[index ? 'lineTo' : 'moveTo'](...point));
    context.closePath();
  }
  context.clip();
  for (let x = -44; x <= 44; x += 2.4) for (let y = -30; y <= 30; y += 2.4) {
    if ((Math.round(x / 2.4) + Math.round(y / 2.4)) % 2) continue;
    fill(context, local([[x - 0.45, y], [x, y - 0.45], [x + 0.45, y], [x, y + 0.45]]), palette.redLight);
  }
  context.restore();
  // Fuente octogonal.
  const octagon = (radius: number, z = 0) => local(Array.from({ length: 8 }, (_, index): Point => {
    const angle = (index + 0.5) / 8 * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }), z);
  const { radius } = armsPlaza.fountain;
  fill(context, octagon(radius + 0.6), palette.stone);
  if (!flat) {
    const top = octagon(radius + 0.6, 0.55);
    fill(context, top, palette.plaster);
  }
  fill(context, octagon(radius, flat ? 0 : 0.55), palette.coliseum);
}

function paintChildrenParkGround(
  context: CanvasRenderingContext2D, ring: readonly Point[], at: (x: number, y: number, z?: number) => Point,
  turn: number, palette: Palette, flat: boolean,
) {
  const local = (shape: readonly Point[], z = 0) => shape.map(([x, y]) => at(x, y, z));
  const { rotunda, court, steps, planters, rounds, walk, swings, slide } = childrenPark;
  for (const [x, y, rx, ry, degrees] of planters) {
    const shape = local(oval(x, y, rx, ry, degrees));
    fill(context, shape, palette.green);
    segment(context, [...shape, shape[0]], palette.curb, 0.6);
  }
  for (const [x, y, radius] of rounds) {
    const shape = local(oval(x, y, radius, radius));
    fill(context, shape, palette.green);
    segment(context, [...shape, shape[0]], palette.curb, 0.6);
  }
  segment(context, local(walk), palette.path, 3.2);
  // Explanada alrededor de la galería y piso del patio central.
  const [rx, ry] = rotunda.center;
  fill(context, local(oval(rx, ry, rotunda.outer + 2.2, rotunda.outer + 2.2, 0, 32)), palette.path);
  fill(context, local(oval(rx, ry, rotunda.outer, rotunda.outer, 0, 32)), palette.curb);
  fill(context, local(oval(rx, ry, rotunda.inner, rotunda.inner, 0, 32)), palette.stone);
  // Losa multiuso con líneas de básquet y graderías de colores en su lado noreste.
  const [ux, uy] = court.axis;
  const [vx, vy] = [uy, -ux];
  const [ox, oy] = court.center;
  const courtAt = (u: number, v: number, z = 0) => at(ox + u * ux + v * vx, oy + u * uy + v * vy, z);
  const rect = (u0: number, u1: number, v0: number, v1: number, z = 0) =>
    [courtAt(u0, v0, z), courtAt(u1, v0, z), courtAt(u1, v1, z), courtAt(u0, v1, z)];
  const [halfU, halfV] = court.half;
  fill(context, rect(-halfU, halfU, -halfV, halfV), palette.volleyball);
  const lines = (shape: Point[]) => segment(context, [...shape, shape[0]], palette.glint, 0.45);
  lines(rect(-13.5, 13.5, -6.8, 6.8));
  segment(context, [courtAt(0, -6.8), courtAt(0, 6.8)], palette.glint, 0.45);
  lines(Array.from({ length: 16 }, (_, index) => courtAt(Math.cos(index / 8 * Math.PI) * 1.8, Math.sin(index / 8 * Math.PI) * 1.8)));
  for (const end of [-1, 1]) lines(rect(end * 13.5, end * 8, -2.4, 2.4));
  const risers = [palette.redLight, palette.ochre, palette.yellow, palette.green, palette.coliseum, palette.redLeaf];
  for (let row = 0; row < steps.rows; row++) {
    const near = steps.offset + row * steps.depth;
    const low = row * 0.32;
    const high = low + 0.32;
    fill(context, [courtAt(-13, near, low), courtAt(13, near, low), courtAt(13, near, high), courtAt(-13, near, high)], risers[row % risers.length]);
    fill(context, rect(-13, 13, near, near + steps.depth, high), palette.curb);
  }
  // Juegos: columpios rojos sobre arena y un tobogán amarillo.
  for (const [x, y] of swings) {
    fill(context, local(oval(x, y, 3.6, 2.2)), palette.sand);
    if (flat) continue;
    for (const end of [-2.6, 2.6]) segment(context, [at(x + end, y - 1.1), at(x + end, y, 2.6), at(x + end, y + 1.1)], palette.redLight, 0.7);
    segment(context, [at(x - 2.6, y, 2.6), at(x + 2.6, y, 2.6)], palette.redLight, 0.8);
    for (const seat of [-1.2, 1.2]) {
      segment(context, [at(x + seat, y, 2.6), at(x + seat, y, 0.6)], palette.slate, 0.3);
      segment(context, [at(x + seat - 0.35, y, 0.6), at(x + seat + 0.35, y, 0.6)], palette.door, 0.8);
    }
  }
  const [sx, sy] = slide.position;
  const [tx, ty] = slide.tangent;
  fill(context, local(oval(sx, sy, 3, 2.4)), palette.sand);
  if (!flat) {
    const slideAt = (u: number, v: number, z: number) => at(sx + u * tx - v * ty, sy + u * ty + v * tx, z);
    for (const v of [-0.45, 0.45]) segment(context, [slideAt(-1.6, v, 0), slideAt(-1.6, v, 2)], palette.slate, 0.4);
    fill(context, [slideAt(-1.9, -0.6, 2), slideAt(-1.1, -0.6, 2), slideAt(-1.1, 0.6, 2), slideAt(-1.9, 0.6, 2)], palette.ochre);
    fill(context, [slideAt(-1.1, -0.45, 2), slideAt(2.2, -0.45, 0.25), slideAt(2.2, 0.45, 0.25), slideAt(-1.1, 0.45, 2)], palette.yellow);
  }
  // Reja perimetral baja.
  if (!flat) {
    const fence = ring;
    for (let index = 0; index < fence.length; index++) {
      const a = fence[index];
      const b = fence[(index + 1) % fence.length];
      const posts = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.5));
      for (let step = 0; step < posts; step++) {
        const point: Point = [a[0] + (b[0] - a[0]) * step / posts, a[1] + (b[1] - a[1]) * step / posts];
        segment(context, [project(point, turn), project(point, turn, 1.3)], palette.slateShade, 0.4);
      }
      segment(context, [project(a, turn, 1.3), project(b, turn, 1.3)], palette.slateShade, 0.35);
    }
  }
}

export type WallPiece = { a: Point; b: Point; normal: Point };
export const perimeterWallHeight = 3;

/**
 * Muro del campus sobre el perímetro OSM, en tramos cortos para ordenarlos por profundidad. Se abre en
 * la entrada, los portones y donde una calle o un sendero cruza el perímetro. Tampoco se levanta junto a
 * `frontages`, las veredas de una fachada que hace de cerco (el Comedor). `normal` apunta afuera.
 */
export function makePerimeterWall(
  ring: readonly Point[], streets: readonly Street[], frontages: readonly (readonly Point[])[] = [],
): WallPiece[] {
  const openings: { at: Point; radius: number }[] = [
    { at: toWorld(entrance), radius: 12.5 },
    { at: toWorld(posgradoGate.position), radius: 7 },
    { at: toWorld(busGate.position), radius: 6 },
  ];
  ring.forEach((a, index) => {
    const b = ring[(index + 1) % ring.length];
    for (const street of streets) {
      if (street.kind !== 'road' && street.kind !== 'path') continue;
      for (let k = 1; k < street.points.length; k++) {
        const p = street.points[k - 1];
        const q = street.points[k];
        const d = (q[0] - p[0]) * (b[1] - a[1]) - (q[1] - p[1]) * (b[0] - a[0]);
        if (!d) continue;
        const t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / d;
        const u = ((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / d;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        openings.push({ at: [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])], radius: street.kind === 'road' ? 5 : 2.2 });
      }
    }
  });
  const closed = (point: Point) => openings.some(({ at, radius }) => Math.hypot(point[0] - at[0], point[1] - at[1]) < radius);
  const fronted = (point: Point) => frontages.some((line) => line.slice(1).some((end, index) => {
    const [x, y] = closestPointOnSegment(point, line[index], end);
    return Math.hypot(point[0] - x, point[1] - y) < 3.2;
  }));
  const pieces: WallPiece[] = [];
  ring.forEach((a, index) => {
    const b = ring[(index + 1) % ring.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 0.05) return;
    let normal: Point = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
    const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (pointInRing([middle[0] + normal[0] * 0.5, middle[1] + normal[1] * 0.5], ring)) normal = [-normal[0], -normal[1]];
    const count = Math.ceil(length / 6);
    for (let step = 0; step < count; step++) {
      const start: Point = [a[0] + (b[0] - a[0]) * step / count, a[1] + (b[1] - a[1]) * step / count];
      const end: Point = [a[0] + (b[0] - a[0]) * (step + 1) / count, a[1] + (b[1] - a[1]) * (step + 1) / count];
      const middle: Point = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
      if (closed(start) || closed(end) || closed(middle) || fronted(middle)) continue;
      pieces.push({ a: start, b: end, normal });
    }
  });
  return pieces;
}

/** Cuánto mira un tramo hacia la cámara: positivo si su cara exterior queda de frente. */
export function wallFacing(piece: WallPiece, turn: number): number {
  return project(piece.normal, turn)[1] - project([0, 0], turn)[1];
}

function paintWallPiece(context: CanvasRenderingContext2D, piece: WallPiece, turn: number, palette: Palette) {
  const facing = wallFacing(piece, turn);
  const height = perimeterWallHeight;
  const band = 0.6;
  const thick = 0.35;
  // Los tramos del frente taparían el campus: se dejan casi transparentes.
  context.save();
  if (facing > 0.02) context.globalAlpha = 0.16;
  const side = project(piece.normal, turn)[0] - project([0, 0], turn)[0];
  const lit = facing > 0 ? side < 0 : side > 0;
  const [nx, ny] = piece.normal;
  const shift = facing > 0 ? thick / 2 : -thick / 2;
  const a: Point = [piece.a[0] + nx * shift, piece.a[1] + ny * shift];
  const b: Point = [piece.b[0] + nx * shift, piece.b[1] + ny * shift];
  fill(context, [project(a, turn), project(b, turn), project(b, turn, height - band), project(a, turn, height - band)],
    lit ? palette.wallYellow : palette.wallYellowShade);
  fill(context, [project(a, turn, height - band), project(b, turn, height - band), project(b, turn, height), project(a, turn, height)],
    palette.wallBeige);
  // Zócalo gris al pie del muro.
  fill(context, [project(a, turn), project(b, turn), project(b, turn, 0.35), project(a, turn, 0.35)], lit ? palette.slate : palette.slateShade);
  const back = (point: Point): Point => [point[0] - nx * shift * 2, point[1] - ny * shift * 2];
  fill(context, [project(a, turn, height), project(b, turn, height), project(back(b), turn, height), project(back(a), turn, height)], palette.stone);
  context.restore();
}

function plantTrees(
  areas: readonly Area[], streets: readonly Street[], coverage: readonly Point[], plaza?: readonly Point[], patches: readonly (readonly Point[])[] = [],
) {
  const obstacles = areas.filter(({ kind }) => kind === 'building' || kind === 'court');
  const ways = streets.map((street) => ({
    clearance: streetStyle(street).casing / (2 * tilt) + 1,
    segments: street.points.slice(1).map((point, index) => [street.points[index], point] as const),
  }));
  const isClear = (position: Point) => {
    if (!pointInRing(position, coverage)) return false;
    if (plaza && pointInRing(position, plaza)) return false;
    if (patches.some((patch) => {
      const [cx, cy] = center(patch);
      // Claro amplio: las copas altas taparían el altar desde casi todos los giros.
      const reach = Math.max(...patch.map(([px, py]) => Math.hypot(px - cx, py - cy))) + 5;
      return Math.hypot(position[0] - cx, position[1] - cy) < reach;
    })) return false;
    if (obstacles.some(({ ring }) => pointInRing(position, ring))) return false;
    const [x, y] = position;
    return !ways.some(({ clearance, segments }) => segments.some(([a, b]) => {
      if (x < Math.min(a[0], b[0]) - clearance || x > Math.max(a[0], b[0]) + clearance
        || y < Math.min(a[1], b[1]) - clearance || y > Math.max(a[1], b[1]) + clearance) return false;
      const [nearX, nearY] = closestPointOnSegment(position, a, b);
      return Math.hypot(x - nearX, y - nearY) < clearance;
    }));
  };
  const trees: Tree[] = [];
  for (const area of areas.filter(({ kind, urban }) => kind === 'green' && !urban)) {
    if (area.id === flagsGardenId || area.id === waterGardenId || area.id === ficsaGardenId) continue; // Vegetación manual o arbolado existente.
    const xs = area.ring.map(([x]) => x);
    const ys = area.ring.map(([, y]) => y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const width = Math.max(...xs) - left;
    const height = Math.max(...ys) - top;
    const wooded = area.id === groveId;
    const random = seed(wooded ? 'arboleda-551192085' : area.id);
    if (wooded) {
      // Copas anchas con tamaños irregulares, separadas por claros y fuera de las veredas.
      for (let y = top + 7; y < top + height; y += 10) {
        for (let x = left + 6; x < left + width; x += 11) {
          const position: Point = [x + (random() - 0.5) * 7, y + (random() - 0.5) * 6];
          const radius = 3.8 + random() * 3.4;
          if (pointInRing(position, area.ring) && isClear(position)) {
            trees.push({ position, radius, rise: 6.5 + radius + random() * 2, whiteTrunk: random() > 0.25 });
          }
        }
      }
      continue;
    }
    const count = Math.min(120, Math.floor(width * height / 155));
    for (let index = 0; index < count; index++) {
      const position: Point = [left + random() * width, top + random() * height];
      const radius = 2.2 + random() * 2.8;
      if (!pointInRing(position, area.ring) || !isClear(position)) continue;
      trees.push({ position, radius, rise: 4.5 + radius });
    }
  }
  for (const tree of landmarkTrees) {
    const position = toWorld(tree.position);
    if (isClear(position)) trees.push({ position, radius: tree.radius, rise: tree.rise });
  }
  for (const tree of agronomyTrees) {
    const position = toWorld(tree.position);
    if (isClear(position)) trees.push({ ...tree, position });
  }
  for (const tree of ficsaTrees) {
    const position = toWorld(tree.position);
    if (isClear(position)) trees.push({ ...tree, position });
  }
  return trees;
}

// Arbustos al borde de un sendero, solo frente a los edificios que dan a él: cada 3,2 m y a 2,2 m
// del eje, fuera de las huellas y lejos de los demás senderos y calles.
function hedgeFootways(areas: readonly Area[], streets: readonly Street[]): Tree[] {
  const buildings = areas.filter(({ kind }) => kind === 'building');
  const inBuilding = (point: Point) => buildings.some(({ ring }) => pointInRing(point, ring));
  const hedges: Tree[] = [];
  for (const { id, vertices: [first, last] } of hedgedFootways) {
    const way = streets.find((street) => street.id === id);
    if (!way) continue;
    const others = streets.filter((street) => street !== way);
    const crowded = (point: Point) => others.some((street) => street.points.slice(1).some((end, index) => {
      const near = closestPointOnSegment(point, street.points[index], end);
      return Math.hypot(point[0] - near[0], point[1] - near[1]) < streetStyle(street).casing / 2 + 1.2;
    }));
    const points = way.points.slice(first, last + 1);
    for (let index = 1; index < points.length; index++) {
      const [ax, ay] = points[index - 1];
      const [bx, by] = points[index];
      const length = Math.hypot(bx - ax, by - ay);
      if (!length) continue;
      const [tx, ty] = [(bx - ax) / length, (by - ay) / length];
      for (let along = 1.6; along < length - 1; along += 3.2) {
        for (const side of [-1, 1]) {
          const at = (offset: number): Point => [ax + tx * along - ty * side * offset, ay + ty * along + tx * side * offset];
          const position = at(2.2);
          if (![3.5, 5, 6.5, 8].some((offset) => inBuilding(at(offset))) || inBuilding(position) || crowded(position)) continue;
          const size = hedges.length % 3;
          hedges.push({ position, radius: 0.8 + size * 0.12, rise: 1.1 + size * 0.1, shrub: true });
        }
      }
    }
  }
  return hedges;
}

function treeCanopy(x: number, y: number, tree: Tree, turn: number, swayX = 0, swayY = 0) {
  const { radius, rise, palm, pine, position } = tree;
  if (pine) {
    // Pisos de ramas estrechos, con el tronco visible entre los niveles.
    return Array.from({ length: 6 }, (_, index) => {
      const fraction = index / 5;
      const sway = 0.35 + fraction * 0.65;
      return {
        x: x + swayX * sway, y: y - rise * (0.35 + fraction * 0.62) + swayY * sway,
        rx: radius * (1 - fraction * 0.78), ry: 0.38 + radius * 0.1, rotation: 0,
      };
    });
  }
  if (palm) {
    return Array.from({ length: 7 }, (_, index) => {
      const angle = index / 7 * Math.PI * 2 + position[0];
      const [dx, dy] = project([Math.cos(angle) * radius, Math.sin(angle) * radius], turn, -0.8);
      return {
        x: x + swayX + dx * 0.5, y: y - rise + swayY + dy * 0.5,
        rx: Math.hypot(dx, dy) * 0.59, ry: 0.38, rotation: Math.atan2(dy, dx),
      };
    });
  }
  return [
    { x: x + swayX, y: y - rise + swayY, rx: radius, ry: radius * 0.84, rotation: 0 },
    { x: x + swayX * 1.15 - radius * 0.20, y: y - rise + swayY * 1.15 - radius * 0.24, rx: radius * 0.72, ry: radius * 0.60, rotation: 0 },
  ];
}

export function projectTrees(trees: readonly Tree[], turn: number, sway?: TreeSway) {
  return trees.map((tree) => {
    const [x, y] = project(tree.position, turn);
    const [swayX, swayY] = sway && sway.strength !== 0 ? treeSwayShift(tree, sway, turn) : [0, 0];
    return { ...tree, x, y, swayX, swayY, canopy: treeCanopy(x, y, tree, turn, swayX, swayY) };
  }).sort((a, b) => a.y - b.y);
}

function paintTrees(context: CanvasRenderingContext2D, trees: ReturnType<typeof projectTrees>, palette: Palette) {
  for (const { x, y, radius, rise, palm, shrub, red, canopy, whiteTrunk, swayX, swayY } of trees) {
    const swaying = swayX !== 0 || swayY !== 0;
    ellipse(context, x + 2.4 + (swaying ? swayX * 0.12 : 0), y + 0.3 + (swaying ? swayY * 0.08 : 0), radius, radius * 0.45, palette.shadow);
    context.fillStyle = palm ? palette.stone : palette.border;
    if (!shrub) {
      const trunk = Math.max(0.84, radius * 0.17);
      if (swaying) {
        const half = trunk / 2;
        const topX = x + swayX;
        const topY = y - rise + swayY;
        fill(context, [[x - half, y], [x + half, y], [topX + half, topY], [topX - half, topY]], palm ? palette.stone : palette.border);
        if (whiteTrunk) {
          const wx = x + swayX * 0.16;
          const wy = y + (-rise + swayY) * 0.16;
          fill(context, [[x - half, y], [x + half, y], [wx + half, wy], [wx - half, wy]], palette.plaster);
        }
      } else {
        context.fillRect(x - trunk / 2, y - rise, trunk, rise);
        if (whiteTrunk) {
          context.fillStyle = palette.plaster;
          context.fillRect(x - trunk / 2, y - rise * 0.16, trunk, rise * 0.16);
        }
      }
    }
    const light = red ? palette.redLight : palette.foliageLight;
    const dark = red ? palette.redLeaf : palette.foliage;
    canopy.forEach((leaf, index) => ellipse(context, leaf.x, leaf.y, leaf.rx, leaf.ry,
      index % 2 ? light : dark, leaf.rotation));
  }
}

// Monumento de la Plaza del Saber: arte aproximado a partir de fotos.
const monumentBronze = '#3f4446';

// Figura y mástiles sin banderas: arte esquemático basado en las fotos.
function flagsMonumentModel(palette: Palette): Model {
  return {
    footprint: { u: [-1.3, 1.3], v: [-1.3, 1.3] },
    blocks: [
      { u: [-1.3, 1.3], v: [-1.3, 1.3], z: [0, 0.35], layer: 0, color: palette.stone },
      { u: [-0.85, 0.85], v: [-0.85, 0.85], z: [0.35, 2.4], layer: 1, color: palette.plasterShade },
      { u: [-1, 1], v: [-1, 1], z: [2.4, 2.7], layer: 2, color: palette.plaster },
      { u: [-0.38, 0.38], v: [-0.28, 0.28], z: [2.7, 4.25], layer: 3, color: monumentBronze },
      { u: [-0.23, 0.23], v: [-0.22, 0.22], z: [4.25, 4.7], layer: 4, color: monumentBronze },
    ],
  };
}

function flagMastModel(palette: Palette): Model {
  return {
    footprint: { u: [-0.35, 0.35], v: [-0.35, 0.35] },
    blocks: [
      { u: [-0.35, 0.35], v: [-0.35, 0.35], z: [0, 0.3], layer: 0, color: palette.slateShade },
      { u: [-0.06, 0.06], v: [-0.06, 0.06], z: [0.3, 7.5], layer: 1, color: palette.plaster },
    ],
  };
}

/** Torre cilíndrica y depósito ensanchado, representados como polígonos isométricos. */
function paintWaterTower(context: CanvasRenderingContext2D, world: Point, turn: number, theme: Theme) {
  const circle = (radius: number, z: number) => Array.from({ length: 24 }, (_, i) => {
    const angle = i * Math.PI * 2 / 24;
    return project([world[0] + Math.cos(angle) * radius, world[1] + Math.sin(angle) * radius], turn, z);
  });
  const cylinder = (radius: number, bottom: number, top: number, light: string, dark: string) => {
    const low = circle(radius, bottom);
    const high = circle(radius, top);
    const faces = low.map((point, index) => ({
      points: [point, low[(index + 1) % 24], high[(index + 1) % 24], high[index]],
      depth: (point[1] + low[(index + 1) % 24][1]) / 2,
    })).sort((a, b) => a.depth - b.depth);
    faces.forEach((face, index) => fill(context, face.points, index < 12 ? dark : light));
    fill(context, high, light);
  };
  const light = theme === 'night' ? '#93958b' : '#e5e3d3';
  const dark = theme === 'night' ? '#646d6d' : '#babeb1';
  const ochre = theme === 'night' ? '#92764d' : '#d1a34d';
  cylinder(2.5, 0, 16, light, dark);
  cylinder(4.1, 15.7, 16.3, '#343d42', '#283137');
  cylinder(4.1, 16.3, 16.8, ochre, ochre);
  cylinder(4.1, 16.8, 19.8, light, dark);
  cylinder(4.1, 19.8, 20.2, ochre, ochre);
  const [x, y] = project(world, turn, 18.2);
  context.save();
  context.fillStyle = theme === 'night' ? '#8eb5d9' : '#14549a';
  context.font = 'bold 1.35px sans-serif';
  context.textAlign = 'center';
  context.fillText('UNPRG', x, y + 1.8);
  context.restore();
}

function monumentModel(palette: Palette): Model {
  const bronze = monumentBronze;
  const gold = '#c9a443';
  const relief = (face: 'left' | 'right'): Decal[] => [
    { face, span: [-3.95, -1.35], z: [0.22, 0.72], color: bronze },
    { face, span: [1.35, 3.95], z: [0.22, 0.72], color: bronze },
  ];
  const figure = (u: number, lean: number): Block => ({
    u: [u - 0.55, u + 0.55], v: [-0.45, 0.45], z: [0.95, 3.9],
    inset: { front: 0.25 + lean, back: 0.25 - lean, left: 0.12, right: 0.12 }, layer: 1, color: bronze,
  });
  return {
    footprint: { u: [-4.2, 4.2], v: [-1.6, 1.6] },
    blocks: [
      {
        u: [-4.2, 4.2], v: [-1.25, 1.25], z: [0, 0.95], inset: { front: 0.05, back: 0.05, left: 0.05, right: 0.05 },
        layer: 0, color: palette.plaster, decals: [...relief('right'), ...relief('left')],
      },
      {
        u: [-1.05, 1.05], v: [-1.75, 1.75], z: [0, 0.55], layer: 0, color: palette.stone,
        decals: [{ face: 'right', span: [-0.45, 0.45], z: [0.08, 0.5], color: bronze }],
      },
      figure(-2.05, 0.18),
      figure(2.05, -0.18),
      { u: [-0.8, -0.38], v: [-0.22, 0.22], z: [0.95, 3.25], layer: 1, color: bronze },
      { u: [0.38, 0.8], v: [-0.22, 0.22], z: [0.95, 3.25], layer: 1, color: bronze },
      { u: [-0.8, 0.8], v: [-0.22, 0.22], z: [0.95, 1.4], layer: 1, color: bronze },
      { u: [-0.32, 0.32], v: [-0.12, 0.12], z: [1.55, 2.7], inset: { left: 0.02, right: 0.02 }, layer: 2, color: gold },
      { u: [-1.35, 1.35], v: [-0.38, 0.38], z: [3.35, 3.7], inset: { front: 0.1, back: 0.1 }, layer: 3, color: gold },
    ],
  };
}

// Paradero de los buses universitarios (arte aproximado).
function busStopModel(palette: Palette): Model {
  const blue = '#347dac';
  const steel = '#344e63';
  const blocks: Block[] = [
    { u: [-6, 6], v: [-1.65, 1.65], z: [0, 0.18], layer: 0, color: palette.stone },
    { u: [-5.8, -0.45], v: [1.12, 1.34], z: [0.18, 2.76], layer: 1, color: palette.plaster,
      decals: [
        { face: 'left', span: [-5.8, -0.45], z: [1.42, 1.5], color: palette.curb },
        { face: 'left', span: [-2.3, -0.55], z: [0.46, 2.6], color: palette.glint },
        { face: 'left', span: [-2.1, -0.75], z: [2.05, 2.22], color: '#994d38' },
        { face: 'left', span: [-1.9, -0.95], z: [0.52, 0.94], color: blue },
      ] },
    { u: [0.4, 5.8], v: [0.55, 1.12], z: [0.44, 0.69], layer: 1, color: palette.slate },
  ];
  for (const u of [-5.8, -3.1, -0.45, 0.4, 3.1, 5.8]) {
    blocks.push({ u: [u - 0.09, u + 0.09], v: [1, 1.18], z: [0.18, 2.96], layer: 2, color: steel });
  }
  for (let i = 0; i <= 5; i++) {
    const u = 0.4 + i * 1.08;
    blocks.push({ u: [u - 0.07, u + 0.07], v: [-1.42, -1.28], z: [0.18, 1.25], layer: 2, color: blue });
  }
  for (const z of [0.61, 1.2]) {
    blocks.push({ u: [0.33, 5.87], v: [-1.44, -1.26], z: [z, z + 0.12], layer: 3, color: blue });
  }
  blocks.push(
    { u: [-6, -0.28], v: [-1.6, 1.52], z: [2.76, 3.02], layer: 4, color: '#a65e49' },
    { u: [0.22, 6], v: [-1.6, 1.52], z: [2.92, 3.12], layer: 4, color: palette.curb },
  );
  return { footprint: { u: [-6, 6], v: [-1.65, 1.65] }, blocks };
}

function wallWing(v0: number, v1: number, height: number, palette: Palette): Block {
  const decals: Decal[] = (['front', 'back'] as const).flatMap((face): Decal[] => [
    { face, span: [v0, v1], z: [0, 0.34], color: palette.slateShade },
    { face, span: [v0, v1], z: [height - 0.24, height], color: palette.plaster },
  ]);
  return { u: [-0.35, 0.35], v: [v0, v1], z: [0, height], layer: 1, color: palette.facadeOchre, decals };
}

// Puerta de la Escuela de Posgrado UNPRG sobre Av. Huamachuco (arte aproximado).
// +u mira a Av. Huamachuco, +v hacia el SSE (calzada vehicular) y -v hacia el NNW (caseta y ala ocre).
export function posgradoGateModel(theme: Theme): Model {
  const palette = colors[theme];
  const night = theme === 'night';
  const ochre = palette.facadeOchre;
  const portalGrey = night ? '#3d4a52' : '#555e63';
  const iron = night ? '#20292f' : '#323a3f';
  const signText = night ? '#d8cfb8' : '#f2ece0';
  const lintelBottom = 4.3;
  const lintelTop = 5.15;
  const crownTop = 6.45;

  const fenceBar = (v: number): Block => ({
    u: [-0.07, 0.07], v: [v - 0.06, v + 0.06], z: [0.14, 2.52], layer: 1, color: iron,
  });
  // Bloques de letrero "ESCUELA DE POSGRADO UNPRG" de izquierda (+v) a derecha (-v).
  const signDecals: Decal[] = [
    { face: 'front', span: [2.85, 5.5], z: [4.56, 4.9], color: signText },
    { face: 'front', span: [1.55, 2.35], z: [4.56, 4.9], color: signText },
    { face: 'front', span: [-2.35, 1.05], z: [4.56, 4.9], color: signText },
    { face: 'front', span: [-5.55, -3.2], z: [4.56, 4.9], color: signText },
  ];
  const guardDecals: Decal[] = [
    // Franja superior ocre rodeando la caseta
    { face: 'front', span: [-5.65, -2.2], z: [2.52, 3.25], color: ochre },
    { face: 'back', span: [-5.65, -2.2], z: [2.52, 3.25], color: ochre },
    { face: 'left', span: [-1.5, 0.45], z: [2.52, 3.25], color: ochre },
    { face: 'right', span: [-1.5, 0.45], z: [2.52, 3.25], color: ochre },
    // Zócalo oscuro
    { face: 'front', span: [-5.65, -2.2], z: [0.14, 0.4], color: palette.slateShade },
    { face: 'back', span: [-5.65, -2.2], z: [0.14, 0.4], color: palette.slateShade },
    { face: 'right', span: [-1.5, 0.45], z: [0.14, 0.4], color: palette.slateShade },
    // Ventana ancha frontal con parteluces, ventana lateral y trasera
    { face: 'front', span: [-5.1, -2.75], z: [1.18, 2.3], color: palette.window },
    { face: 'front', span: [-4.38, -4.26], z: [1.18, 2.3], color: palette.plasterShade },
    { face: 'front', span: [-3.6, -3.48], z: [1.18, 2.3], color: palette.plasterShade },
    { face: 'right', span: [-1.0, 0.12], z: [1.18, 2.3], color: palette.window },
    { face: 'back', span: [-4.95, -2.9], z: [1.22, 2.28], color: palette.window },
  ];

  return {
    footprint: { u: [-0.8, 0.95], v: [-10.2, 8.8] },
    blocks: [
      // Vereda bajo la zona peatonal y caseta; la pista vehicular (+0.25..+5.75) queda despejada.
      { u: [-1.55, 0.65], v: [-6.5, -0.16], z: [0, 0.14], layer: 0, color: palette.stone },
      // Muro perimetral izquierdo (SSE)
      wallWing(6.65, 8.8, 2.65, palette),
      // Pilar izquierdo del pórtico (respaldo ocre y frente gris con el mismo centro en v)
      { u: [-0.55, 0.08], v: [5.95, 6.65], z: [0, lintelBottom], layer: 1, color: ochre },
      { u: [0.08, 0.95], v: [5.95, 6.65], z: [0, lintelBottom], layer: 1, color: portalGrey },
      // Hoja metálica abierta replegada al interior del pilar izquierdo
      { u: [-2.15, -0.55], v: [5.78, 5.95], z: [0.12, 2.45], layer: 1, color: iron },
      // Parante intermedio entre el acceso vehicular y el paso peatonal
      { u: [-0.08, 0.24], v: [-0.16, 0.15], z: [0, lintelBottom], layer: 1, color: iron },
      // Reja metálica peatonal con paso intermedio
      fenceBar(-0.42), fenceBar(-0.78), fenceBar(-1.62), fenceBar(-1.98),
      { u: [-0.08, 0.08], v: [-0.9, -0.3], z: [2.42, 2.58], layer: 1, color: iron },
      { u: [-0.08, 0.08], v: [-2.1, -1.5], z: [2.42, 2.58], layer: 1, color: iron },
      // Caseta de vigilancia a la derecha bajo el pórtico
      {
        u: [-1.5, 0.45], v: [-5.65, -2.2], z: [0.14, 3.25], layer: 1,
        color: palette.plaster, faces: { top: palette.stone }, decals: guardDecals,
      },
      // Pilar derecho del pórtico (respaldo ocre y frente gris con el mismo centro en v)
      { u: [-0.55, 0.08], v: [-6.4, -5.7], z: [0, lintelBottom], layer: 1, color: ochre },
      { u: [0.08, 0.95], v: [-6.4, -5.7], z: [0, lintelBottom], layer: 1, color: portalGrey },
      // Machón ocre que prolonga la portada a la derecha y muro perimetral NNW
      {
        u: [-0.55, 0.35], v: [-7.85, -6.4], z: [0, lintelBottom], layer: 1, color: ochre,
        decals: [
          { face: 'front', span: [-7.85, -6.4], z: [0, 0.34], color: palette.slateShade },
          { face: 'back', span: [-7.85, -6.4], z: [0, 0.34], color: palette.slateShade },
        ],
      },
      wallWing(-10.2, -7.85, 2.65, palette),
      // Dintel superior gris oscuro con letrero y respaldo ocre alineado en v
      { u: [-0.55, 0.08], v: [-6.4, 6.65], z: [lintelBottom, lintelTop], layer: 2, color: ochre },
      {
        u: [0.08, 0.98], v: [-6.4, 6.65], z: [lintelBottom, lintelTop], layer: 2,
        color: portalGrey, decals: signDecals,
      },
      { u: [-0.55, 0.35], v: [-7.85, -6.4], z: [lintelBottom, lintelTop], layer: 2, color: ochre },
      // Remate alto ocre continuo sobre el pórtico y su machón derecho
      { u: [-0.55, 0.35], v: [-7.85, 6.65], z: [lintelTop, crownTop], layer: 3, color: ochre },
    ],
  };
}

// Portada del acceso sur de buses sobre la Panamericana Norte (1N, arte aproximado).
// +u mira hacia la 1N, +v hacia el SSE (ala izquierda) y -v hacia el NNW (torreón con escudo y caseta gris).
export function busGateModel(theme: Theme): Model {
  const palette = colors[theme];
  const night = theme === 'night';
  const ochre = palette.facadeOchre;
  const guardGrey = night ? '#2c373f' : '#434d53';
  const guardRoof = night ? '#39464f' : '#556168';
  const iron = night ? '#20292f' : '#323a3f';
  const emblemRim = night ? '#b8a067' : '#e5d49c';
  const emblemBlue = night ? '#2a567a' : '#3b74a6';
  const emblemCore = night ? '#c8b279' : '#f3e7be';
  const beamBottom = 4.9;
  const beamTop = 5.75;
  const towerTop = 7.25;

  const plinthDecals = (v0: number, v1: number): Decal[] => [
    { face: 'front', span: [v0, v1], z: [0, 0.35], color: palette.slateShade },
    { face: 'back', span: [v0, v1], z: [0, 0.35], color: palette.slateShade },
  ];
  const towerDecals: Decal[] = [
    // Escudo ovalado UNPRG en la cara frontal hacia la 1N
    { face: 'front', span: [-5.36, -4.44], z: [5.32, 6.84], color: emblemRim },
    { face: 'front', span: [-5.24, -4.56], z: [5.48, 6.68], color: emblemBlue },
    { face: 'front', span: [-5.04, -4.76], z: [5.74, 6.38], color: emblemCore },
    { face: 'front', span: [-5.6, -4.2], z: [7.06, towerTop], color: emblemRim },
    { face: 'back', span: [-5.6, -4.2], z: [7.06, towerTop], color: emblemRim },
  ];
  const guardDecals: Decal[] = [
    { face: 'front', span: [-6.95, -5.95], z: [1.35, 2.38], color: palette.window },
    { face: 'right', span: [-0.65, 0.45], z: [1.35, 2.38], color: palette.window },
    { face: 'back', span: [-6.95, -5.95], z: [1.35, 2.38], color: palette.window },
  ];

  return {
    footprint: { u: [-0.8, 0.9], v: [-10.0, 9.0] },
    blocks: [
      // Vereda bajo la caseta y el ingreso peatonal; la calzada del bus (-4.2..+4.2) queda libre.
      { u: [-1.4, 0.85], v: [-8.25, -4.2], z: [0, 0.14], layer: 0, color: palette.stone },
      // Muro perimetral izquierdo (SSE) y pilar ocre izquierdo
      wallWing(5.0, 9.0, 2.75, palette),
      { u: [-0.55, 0.55], v: [4.2, 5.0], z: [0, beamBottom], layer: 1, color: ochre, decals: plinthDecals(4.2, 5.0) },
      // Hoja del portón abierta hacia adentro junto al pilar izquierdo
      { u: [-2.35, -0.55], v: [4.04, 4.2], z: [0.12, 2.4], layer: 1, color: iron },
      // Torreón ocre derecho (tramo inferior)
      { u: [-0.65, 0.65], v: [-5.6, -4.2], z: [0, beamBottom], layer: 1, color: ochre, decals: plinthDecals(-5.6, -4.2) },
      // Caseta gris oscuro y su alero plano (comparten el mismo centro u,v para ordenarse en conjunto)
      { u: [-1.25, 0.75], v: [-7.25, -5.65], z: [0.14, 2.95], layer: 1, color: guardGrey, decals: guardDecals },
      { u: [-1.45, 0.95], v: [-7.35, -5.55], z: [2.95, 3.35], layer: 1, color: guardRoof },
      // Reja peatonal y techo junto a la caseta
      { u: [-0.07, 0.07], v: [-7.58, -7.46], z: [0.14, 2.55], layer: 1, color: iron },
      { u: [-0.07, 0.07], v: [-8.04, -7.92], z: [0.14, 2.55], layer: 1, color: iron },
      { u: [-0.45, 0.45], v: [-8.25, -7.25], z: [2.95, 3.35], layer: 1, color: guardRoof },
      // Muro perimetral derecho (NNW)
      wallWing(-10.0, -8.25, 2.75, palette),
      // Dintel ocre con esquina superior izquierda achaflanada sobre el paso vehicular
      {
        u: [-0.55, 0.55], v: [-4.2, 5.0], z: [beamBottom, beamTop],
        inset: { right: 0.45 }, layer: 2, color: ochre,
      },
      // Remate alto del torreón con escudo UNPRG
      { u: [-0.65, 0.65], v: [-5.6, -4.2], z: [beamBottom, towerTop], layer: 2, color: ochre, decals: towerDecals },
    ],
  };
}

// Hornacina de piedra del patio. El arco y la imagen miran hacia la explanada.
function courtyardShrineModel(palette: Palette): Model {
  const stone = palette.slateShade;
  const niche: Decal[] = [
    { face: 'front', span: [-0.4, 0.4], z: [0.57, 1.92], color: palette.passage },
    { face: 'front', span: [-0.26, 0.26], z: [1.91, 2.06], color: palette.passage },
    { face: 'front', span: [-0.29, 0.29], z: [0.63, 1.14], color: '#80a4bc' },
    { face: 'front', span: [-0.19, 0.19], z: [1.12, 1.71], color: palette.lamp },
    { face: 'front', span: [-0.11, 0.11], z: [0.63, 1.2], color: palette.glint },
    { face: 'front', span: [-0.1, 0.1], z: [1.35, 1.57], color: '#ca936a' },
  ];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const v = side * (i % 2 ? 0.47 : 0.55);
      niche.push({ face: 'front', span: [v - 0.07, v + 0.07], z: [0.62 + i * 0.3, 0.78 + i * 0.3], color: palette.curb });
    }
  }
  return {
    footprint: { u: [-0.5, 0.5], v: [-0.8, 0.8] },
    blocks: [
      { u: [-0.5, 0.5], v: [-0.8, 0.8], z: [0, 0.48], layer: 0, color: palette.border,
        decals: [{ face: 'front', span: [-0.3, 0.3], z: [0.06, 0.38], color: palette.plaster }] },
      { u: [-0.38, 0.38], v: [-0.64, 0.64], z: [0.48, 2.07], layer: 1, color: stone, decals: niche },
      { u: [-0.4, 0.4], v: [-0.65, 0.65], z: [2.07, 2.36], layer: 2, color: stone, inset: { left: 0.3, right: 0.3 } },
    ],
  };
}

// Altar de la Virgen: pedestal claro con una vitrina y la imagen dentro (arte aproximado).
function shrineModel(palette: Palette): Model {
  const glass = '#a9c6cf';
  return {
    footprint: { u: [-0.8, 0.8], v: [-0.8, 0.8] },
    blocks: [
      { u: [-0.85, 0.85], v: [-0.85, 0.85], z: [0, 0.2], layer: 0, color: palette.stone },
      { u: [-0.55, 0.55], v: [-0.55, 0.55], z: [0.2, 1.1], inset: { front: 0.05, back: 0.05, left: 0.05, right: 0.05 }, layer: 1, color: palette.plaster },
      {
        u: [-0.45, 0.45], v: [-0.45, 0.45], z: [1.1, 2.05], layer: 2, color: glass,
        decals: [
          { face: 'front', span: [-0.16, 0.16], z: [1.18, 1.9], color: '#3f6fb3' },
          { face: 'front', span: [-0.08, 0.08], z: [1.62, 1.84], color: '#f3eee2' },
          { face: 'left', span: [-0.12, 0.12], z: [1.18, 1.9], color: '#3f6fb3' },
          { face: 'right', span: [-0.12, 0.12], z: [1.18, 1.9], color: '#3f6fb3' },
        ],
      },
      { u: [-0.55, 0.55], v: [-0.55, 0.55], z: [2.05, 2.4], inset: { front: 0.45, back: 0.45, left: 0.45, right: 0.45 }, layer: 3, color: palette.plaster },
    ],
  };
}

// Bebedero sin toldo: pedestal de concreto con poza metálica y dos caños (arte aproximado).
function fountainModel(palette: Palette): Model {
  const steel = '#9aa5aa';
  const tap = (u: number): Block => ({ u: [u - 0.06, u + 0.06], v: [-0.06, 0.06], z: [0.9, 1.08], layer: 2, color: '#59666c' });
  return {
    footprint: { u: [-0.8, 0.8], v: [-0.4, 0.4] },
    blocks: [
      { u: [-0.8, 0.8], v: [-0.4, 0.4], z: [0, 0.82], layer: 0, color: palette.stone },
      { u: [-0.75, 0.75], v: [-0.36, 0.36], z: [0.82, 0.92], layer: 1, color: steel },
      tap(-0.4), tap(0.4),
    ],
  };
}

function medicineBustModel(palette: Palette): Model {
  const stone = palette.galleryDark;
  const bronze = palette.ochreShade;
  return {
    footprint: { u: [-2.4, 2.4], v: [-3.4, 3.4] },
    blocks: [
      { u: [-2.4, 2.4], v: [-3.4, 3.4], z: [0, 0.4], layer: 0, color: palette.plaster },
      { u: [-1.6, 1.6], v: [-2.1, 2.1], z: [0.4, 1.1], layer: 1, color: stone,
        decals: [{ face: 'front', span: [-0.5, 0.5], z: [0.55, 0.95], color: palette.ochre }] },
      { u: [-1.1, 1.1], v: [-1.3, 1.3], z: [1.1, 3.45], layer: 2, color: stone,
        inset: { left: 0.52, right: 0.52, front: 0.42, back: 0.42 } },
      { u: [-0.52, 0.52], v: [-0.82, 0.82], z: [3.45, 4.24], layer: 3, color: bronze,
        inset: { left: 0.41, right: 0.41 } },
      { u: [-0.48, 0.51], v: [-0.44, 0.44], z: [4.24, 5.34], layer: 4, color: palette.ochre },
      { u: [-0.57, 0.38], v: [-0.48, 0.48], z: [5.08, 5.56], layer: 5, color: bronze },
    ],
  };
}

/** Galería circular del Parque Infantil: columnas bajo un techo anular con el patio abierto. */
function paintRotunda(context: CanvasRenderingContext2D, middle: Point, turn: number, palette: Palette) {
  const { outer, inner, height } = childrenPark.rotunda;
  const count = 32;
  const angles = Array.from({ length: count }, (_, index) => index / count * Math.PI * 2);
  const at = (angle: number, radius: number, z: number) =>
    project([middle[0] + Math.cos(angle) * radius, middle[1] + Math.sin(angle) * radius], turn, z);
  const facing = (angle: number) => project([middle[0] + Math.cos(angle), middle[1] + Math.sin(angle)], turn)[1] - project(middle, turn)[1];
  const columns = Array.from({ length: 16 }, (_, index) => (index + 0.5) / 16 * Math.PI * 2)
    .flatMap((angle) => [outer - 0.5, inner + 0.4].map((radius) => ({ ground: at(angle, radius, 0), top: at(angle, radius, height - 0.4) })))
    .sort((a, b) => a.ground[1] - b.ground[1]);
  for (const { ground, top } of columns) {
    segment(context, [ground, top], palette.plasterShade, 1.25);
    segment(context, [[ground[0] - 0.2, ground[1]], [top[0] - 0.2, top[1]]], palette.plaster, 0.55);
  }
  const band = (radius: number, outward: boolean, color: string) => {
    for (let index = 0; index < count; index++) {
      const a = angles[index];
      const b = angles[(index + 1) % count];
      const side = facing((a + b) / 2 + (b < a ? Math.PI : 0));
      if (outward ? side <= 0 : side >= 0) continue;
      fill(context, [at(a, radius, height - 0.5), at(b, radius, height - 0.5), at(b, radius, height), at(a, radius, height)], color);
    }
  };
  band(inner, false, palette.ochreShade);
  band(outer, true, palette.ochre);
  context.beginPath();
  angles.forEach((angle, index) => context[index ? 'lineTo' : 'moveTo'](...at(angle, outer, height)));
  context.closePath();
  [...angles].reverse().forEach((angle, index) => context[index ? 'lineTo' : 'moveTo'](...at(angle, inner, height)));
  context.closePath();
  context.fillStyle = palette.plaster;
  context.fill('evenodd');
  segment(context, [...angles, 0].map((angle) => at(angle, outer - 0.3, height)), palette.stone, 0.4);
}

/** Concha acústica: escenario bajo una cubierta escalonada abierta hacia la losa (u). */
function shellModel(palette: Palette): Model {
  return {
    footprint: { u: [-3.2, 2.6], v: [-6.2, 6.2] },
    blocks: [
      { u: [-2.8, 2.4], v: [-5.8, 5.8], z: [0, 0.9], layer: 0, color: palette.stone,
        decals: [{ face: 'front', span: [-5.6, 5.6], z: [0.1, 0.8], color: palette.plasterShade }] },
      { u: [-3.2, -2.5], v: [-6.2, 6.2], z: [0, 4.6], layer: 1, color: palette.plaster },
      { u: [-3.2, 2.4], v: [-6.2, -5.6], z: [0.9, 4.4], layer: 1, color: palette.plaster },
      { u: [-3.2, 2.4], v: [5.6, 6.2], z: [0.9, 4.4], layer: 1, color: palette.plaster },
      ...[0, 1, 2, 3, 4].map((step): Block => ({
        u: [-3.2, 2.6 - step * 1.1], v: [-6.4 + step * 1.25, 6.4 - step * 1.25], z: [4.4 + step * 0.42, 4.82 + step * 0.42],
        layer: 2 + step, color: step % 2 ? palette.ochreShade : palette.ochre, faces: { top: palette.sand },
      })),
    ],
  };
}

/** Edificio de la esquina Junín con Emiliano Niño: reja dorada abajo y piso alto acristalado. */
function parkHallModel(palette: Palette): Model {
  const faces = ['front', 'back', 'left', 'right'] as const;
  const railing = (face: (typeof faces)[number]): Decal[] => {
    const half = face === 'front' || face === 'back' ? 4.7 : 4.2;
    const bars = Array.from({ length: Math.round(half * 2 / 0.7) - 1 }, (_, index): Decal => {
      const at = -half + 0.7 * (index + 1);
      return { face, span: [at - 0.05, at + 0.05], z: [0.2, 2.5], color: palette.yellowShade };
    });
    return [
      { face, span: [-half + 0.2, half - 0.2], z: [0.05, 2.75], color: palette.galleryDark },
      ...bars,
      { face, span: [-half + 0.2, half - 0.2], z: [2.3, 2.42], color: palette.yellowShade },
      { face, span: [-half + 0.2, half - 0.2], z: [0.2, 0.3], color: palette.yellowShade },
    ];
  };
  const glazing = (face: (typeof faces)[number]): Decal[] => {
    const half = face === 'front' || face === 'back' ? 4.7 : 4.2;
    const mullions = Array.from({ length: 5 }, (_, index): Decal => {
      const at = -half + (index + 1) * half * 2 / 6;
      return { face, span: [at - 0.07, at + 0.07], z: [3.75, 5.75], color: palette.plaster };
    });
    return [
      { face, span: [-half + 0.3, half - 0.3], z: [3.75, 5.75], color: palette.window },
      { face, span: [-half + 0.3, half - 0.3], z: [4.75, 4.85], color: palette.plaster },
      ...mullions,
    ];
  };
  return {
    footprint: { u: [-4.4, 4.4], v: [-4.9, 4.9] },
    blocks: [
      { u: [-4.2, 4.2], v: [-4.7, 4.7], z: [0, 3], layer: 0, color: palette.plaster, decals: faces.flatMap(railing) },
      { u: [-4.5, 4.5], v: [-5, 5], z: [3, 3.4], layer: 1, color: palette.plasterShade, faces: { top: palette.plaster } },
      { u: [-4.2, 4.2], v: [-4.7, 4.7], z: [3.4, 6.1], layer: 2, color: palette.plaster, decals: faces.flatMap(glazing) },
      { u: [-4.4, 4.4], v: [-4.9, 4.9], z: [6.1, 6.5], layer: 3, color: palette.plasterShade, faces: { top: palette.stone },
        inset: { front: 0.3, back: 0.3, left: 0.3, right: 0.3 } },
    ],
  };
}

/** Obelisco blanco sobre basamento oscuro escalonado. */
function obeliskModel(palette: Palette): Model {
  return {
    footprint: { u: [-1.5, 1.5], v: [-1.5, 1.5] },
    blocks: [
      { u: [-1.5, 1.5], v: [-1.5, 1.5], z: [0, 0.45], layer: 0, color: palette.slateShade },
      { u: [-1.1, 1.1], v: [-1.1, 1.1], z: [0.45, 1.25], layer: 1, color: palette.galleryDark, faces: { top: palette.slateShade } },
      { u: [-0.75, 0.75], v: [-0.75, 0.75], z: [1.25, 1.7], layer: 2, color: palette.plasterShade, faces: { top: palette.plaster } },
      { u: [-0.55, 0.55], v: [-0.55, 0.55], z: [1.7, 6.6], layer: 3, color: palette.plaster,
        inset: { front: 0.22, back: 0.22, left: 0.22, right: 0.22 } },
      { u: [-0.33, 0.33], v: [-0.33, 0.33], z: [6.6, 7.3], layer: 4, color: palette.plaster,
        inset: { front: 0.33, back: 0.33, left: 0.33, right: 0.33 } },
    ],
  };
}

/** Pedestal escalonado en el centro de la fuente octogonal. */
function fountainPedestalModel(palette: Palette): Model {
  return {
    footprint: { u: [-0.9, 0.9], v: [-0.9, 0.9] },
    blocks: [
      { u: [-0.8, 0.8], v: [-0.8, 0.8], z: [0.4, 1.3], layer: 0, color: palette.plasterShade },
      { u: [-1.5, 1.5], v: [-1.5, 1.5], z: [1.3, 1.6], layer: 1, color: palette.stone, faces: { top: palette.coliseum },
        inset: { front: -0.1, back: -0.1, left: -0.1, right: -0.1 } },
      { u: [-0.35, 0.35], v: [-0.35, 0.35], z: [1.6, 2.4], layer: 2, color: palette.plasterShade },
      { u: [-0.7, 0.7], v: [-0.7, 0.7], z: [2.4, 2.6], layer: 3, color: palette.stone, faces: { top: palette.coliseum } },
      { u: [-0.12, 0.12], v: [-0.12, 0.12], z: [2.6, 3.1], layer: 4, color: palette.glint },
    ],
  };
}

function copyKioskModel(palette: Palette): Model {
  return {
    footprint: { u: [-1.65, 1.65], v: [-3, 3] },
    blocks: [
      { u: [-1.6, 1.6], v: [-2.85, 2.85], z: [0, 1.16], layer: 0, color: palette.ochreShade },
      { u: [-1.7, 1.92], v: [-3, 3], z: [1.16, 1.35], layer: 1, color: palette.stone },
      { u: [-1.6, 1.48], v: [-2.78, 2.78], z: [1.35, 2.6], layer: 2, color: palette.galleryDark },
      { u: [-2, 2.2], v: [-3.45, 3.45], z: [2.6, 3.08], layer: 3, color: palette.glint,
        decals: [{ face: 'front', span: [-0.8, 0.8], z: [2.68, 2.98], color: palette.foliage }] },
      { u: [-2, 2.2], v: [-3.45, 3.45], z: [3.08, 3.72], layer: 4, color: palette.plaster,
        inset: { front: 1.2, back: 1.2, left: 1.4, right: 1.4 } },
    ],
  };
}

function closedKioskModel(theme: Theme, palette: Palette): Model {
  const night = theme === 'night';
  const shutter = night ? '#4c5961' : '#859096';
  const slat = night ? '#313c43' : '#58646b';
  const hood = night ? '#3c4951' : '#667278';
  const roof = night ? '#5d4745' : '#9c6252';
  const slats: Decal[] = [0.52, 0.84, 1.16, 1.48, 1.8].map((z) => ({
    face: 'front',
    span: [-1.52, 1.52],
    z: [z, z + 0.07],
    color: slat,
  }));
  const sideSlats: Decal[] = [1.18, 1.48, 1.78].map((z) => ({
    face: 'left',
    span: [-0.85, 0.85],
    z: [z, z + 0.06],
    color: slat,
  }));
  return {
    footprint: { u: [-1.65, 1.65], v: [-2.2, 2.2] },
    blocks: [
      { u: [-1.65, 1.65], v: [-2.25, 2.25], z: [0, 0.16], layer: 0, color: palette.stone },
      {
        u: [-1.45, 1.45],
        v: [-2.0, 2.0],
        z: [0.16, 2.45],
        layer: 1,
        color: palette.plaster,
        decals: [
          // Persiana metálica bajada al frente
          { face: 'front', span: [-1.55, 1.55], z: [0.22, 2.04], color: shutter },
          { face: 'front', span: [-1.62, 1.62], z: [2.04, 2.28], color: hood },
          { face: 'front', span: [-1.55, 1.55], z: [0.22, 0.34], color: slat },
          ...slats,
          // Ventanilla lateral también cerrada con persiana
          { face: 'left', span: [-0.88, 0.88], z: [0.95, 1.98], color: shutter },
          { face: 'left', span: [-0.94, 0.94], z: [1.98, 2.16], color: hood },
          ...sideSlats,
        ],
      },
      {
        u: [-1.75, 1.95],
        v: [-2.3, 2.3],
        z: [2.45, 2.75],
        inset: { front: 0.08, back: 0.08, left: 0.08, right: 0.08 },
        layer: 2,
        color: roof,
      },
    ],
  };
}

// El modelo y sus polígonos proyectados se comparten entre el dibujo y la selección por toque.
function walkwayKioskModel(palette: Palette): Model {
  return {
    footprint: { u: [-1.65, 1.65], v: [-2.2, 2.2] },
    blocks: [
      { u: [-1.65, 1.65], v: [-2.2, 2.2], z: [0, 0.18], layer: 0, color: palette.stone },
      {
        u: [-1.5, 1.5], v: [-2.0, 2.0], z: [0.18, 2.45], layer: 1, color: palette.plaster,
        decals: [
          { face: 'front', span: [-1.8, 1.8], z: [0.85, 2.2], color: palette.galleryDark },
          { face: 'front', span: [-1.84, 1.84], z: [0.78, 0.9], color: palette.concrete },
          { face: 'front', span: [-0.06, 0.06], z: [0.85, 2.2], color: palette.slate },
          { face: 'right', span: [-0.75, 0.4], z: [0.18, 2.15], color: palette.galleryDark },
          { face: 'left', span: [-1.2, 1.2], z: [0.85, 2.2], color: palette.galleryDark },
        ],
      },
      { u: [-1.7, 1.7], v: [-2.2, 2.2], z: [2.45, 2.66], layer: 2, color: palette.wallYellow, faces: { top: palette.stone } },
    ],
  };
}

export function walkwayKioskPolygons(turn: number, theme: Theme = 'day') {
  const [x, y] = project(toWorld(walkwayKiosk.position), turn);
  return modelPolygons(walkwayKioskModel(colors[theme]), {
    x, y, turn, scale: walkwayKiosk.scale, tangent: walkwayKiosk.tangent,
  });
}

function sportsPolygons(scene: Scene, turn: number, theme: Theme) {
  const { coliseum, volleyball } = scene;
  const projectModel = (court: CourtLayout, model: Model) => {
    const [x, y] = project(court.center, turn);
    return modelPolygons(model, { x, y, scale: 1, turn, tangent: southward(court.along) });
  };
  return [
    coliseum && coliseum.width > 8 && coliseum.length > 14
      ? projectModel(coliseum, coliseumModel(coliseum, theme === 'night')) : [],
    volleyball && volleyball.width > 4 ? projectModel(volleyball, practiceWallModel(volleyball, theme === 'night')) : [],
  ];
}

function paintVolleyball(context: CanvasRenderingContext2D, court: CourtLayout, turn: number, palette: Palette, net: boolean) {
  const { center: [x, y], along, across, length, width } = court;
  const end = length * 0.38;
  const side = width * volleyballWidth / 2;
  const at = (u: number, v: number, z = 0) => project([
    x + along[0] * u + across[0] * v,
    y + along[1] * u + across[1] * v,
  ], turn, z);
  segment(context, [at(-end, -side), at(end, -side), at(end, side), at(-end, side), at(-end, -side)], palette.glint, 0.36);
  for (const u of [-end / 3, 0, end / 3]) {
    segment(context, [at(u, -side), at(u, side)], palette.glint, 0.28);
  }
  if (!net) return;
  for (const v of [-side, side]) {
    segment(context, [at(0, v), at(0, v, volleyballNetHeight + 0.18)], palette.slateShade, 0.28);
  }
  const lower = volleyballNetHeight - 0.85;
  const top = [at(0, -side, volleyballNetHeight), at(0, side, volleyballNetHeight)];
  const bottom = [at(0, -side, lower), at(0, side, lower)];
  fill(context, [...top, bottom[1], bottom[0]], palette.shadow);
  segment(context, top, palette.glint, 0.24);
  segment(context, bottom, palette.slate, 0.16);
  for (let index = 1; index < 10; index++) {
    const v = (index / 5 - 1) * side;
    segment(context, [at(0, v, lower), at(0, v, volleyballNetHeight)], palette.glint, 0.09);
  }
}

function paintLamp(context: CanvasRenderingContext2D, [x, y]: Point, palette: Palette, radius = 3) {
  ellipse(context, x, y, radius, radius * 2 / 3, '#f4c98345');
  ellipse(context, x, y, 0.8, 0.6, palette.lamp);
}

function paintMainEntrance(context: CanvasRenderingContext2D, turn: number, theme: Theme, palette: Palette) {
  const gate = toWorld(entrance);
  const gatePoint = (east: number, z = 0, south = 0): Point => project([gate[0] + east, gate[1] + south], turn, z);
  const arch = Array.from({ length: 15 }, (_, index) => {
    const x = (index - 7) * 1.65;
    return gatePoint(x, 2.3 + 4.6 * Math.sin(Math.PI * index / 14));
  });
  segment(context, [gatePoint(-11.55), ...arch, gatePoint(11.55)], palette.ochre, 1.05);
  for (const height of [0.45, 0.9, 1.35, 1.8]) {
    segment(context, [gatePoint(-11, height), gatePoint(11, height)], palette.glint, 0.26);
  }
  fill(context, [gatePoint(-1.85), gatePoint(1.85), gatePoint(1.85, 4.9), gatePoint(-1.85, 4.9)], palette.ochre);
  fill(context, [gatePoint(-2.1, 3), gatePoint(2.1, 3), gatePoint(2.1, 6.5), gatePoint(-2.1, 6.5)], palette.plaster);
  segment(context, [gatePoint(0, 4), gatePoint(0, 5.35)], '#416f91', 0.8);
  if (theme === 'night') {
    paintLamp(context, gatePoint(-10, 4), palette);
    paintLamp(context, gatePoint(10, 4), palette);
  }
}

export type DepthItem = {
  id: string;
  base: readonly Point[];
  screenBox: readonly [number, number, number, number];
  depth: number;
  /** Se dibuja casi transparente porque cubre una ubicación que debe quedar visible. */
  veiled?: boolean;
};

type Box = readonly [number, number, number, number];

function boxOf(points: readonly Point[], pad = 0): Box {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return [minX - pad, maxX + pad, minY - pad, maxY + pad];
}

function modelFootprint(world: Point, model: Model, scale: number, turn: number, tangent: Point): { base: Point[]; screenBox: Box; depth: number } {
  const [tx, ty] = tangent;
  const [u0, u1] = model.footprint.u;
  const [v0, v1] = model.footprint.v;
  const at = (u: number, v: number, z = 0): Point => project([
    world[0] + (u * tx - v * ty) * scale,
    world[1] + (u * ty + v * tx) * scale,
  ], turn, z * scale);
  const maxZ = model.blocks.reduce((high, block) => Math.max(high, block.z[1]), 0);
  const base = [at(u1, v1), at(u1, v0), at(u0, v0), at(u0, v1)];
  const top = [at(u1, v1, maxZ), at(u1, v0, maxZ), at(u0, v0, maxZ), at(u0, v1, maxZ)];
  return { base, screenBox: boxOf([...base, ...top], 0.5), depth: project(world, turn)[1] };
}

function treeDepthItem(id: string, tree: ReturnType<typeof projectTrees>[number]): DepthItem {
  const swaying = tree.swayX !== 0 || tree.swayY !== 0;
  const trunkHalf = !tree.shrub && swaying ? Math.max(0.5, tree.radius * 0.085) : 0.5;
  const points: Point[] = [[tree.x - trunkHalf, tree.y], [tree.x + trunkHalf, tree.y - tree.rise]];
  if (swaying) {
    points.push(
      [tree.x + trunkHalf, tree.y],
      [tree.x + tree.swayX - trunkHalf, tree.y - tree.rise + tree.swayY],
      [tree.x + tree.swayX + trunkHalf, tree.y - tree.rise + tree.swayY],
    );
  }
  for (const leaf of tree.canopy) {
    const reach = Math.max(leaf.rx, leaf.ry);
    points.push([leaf.x - reach, leaf.y - reach], [leaf.x + reach, leaf.y + reach]);
  }
  return { id, base: [[tree.x, tree.y]], screenBox: boxOf(points), depth: tree.y };
}

// Ubicaciones que no deben quedar tapadas: por ahora, la portada principal.
export const veilAlpha = 0.2;

function entranceDepthItem(turn: number): DepthItem {
  const gate = toWorld(entrance);
  const base: Point[] = [project([gate[0] - 11.55, gate[1]], turn), project([gate[0] + 11.55, gate[1]], turn)];
  const top: Point[] = [project([gate[0] - 11.55, gate[1]], turn, 7.2), project([gate[0] + 11.55, gate[1]], turn, 7.2)];
  return { id: 'entrance', base, screenBox: boxOf([...base, ...top], 1.2), depth: project(gate, turn)[1] };
}

/** Un ocluyente se vela si está delante de una ubicación clave y su caja de pantalla la pisa. */
export function coversKeyPlace(item: DepthItem, keyPlaces: readonly DepthItem[]): boolean {
  const [minX, maxX, minY, maxY] = item.screenBox;
  return keyPlaces.some(({ screenBox: [left, right, upper, lower], depth }) =>
    item.depth > depth && minX < right && maxX > left && minY < lower && maxY > upper);
}

function yRangeAtX(base: readonly Point[], x: number): readonly [number, number] | null {
  if (base.length === 1) return Math.abs(base[0][0] - x) <= 1e-6 ? [base[0][1], base[0][1]] : null;
  let minY = Infinity, maxY = -Infinity;
  const edges = base.length === 2 ? 1 : base.length;
  for (let index = 0; index < edges; index++) {
    const a = base[index];
    const b = base[(index + 1) % base.length];
    if ((a[0] <= x && b[0] >= x) || (b[0] <= x && a[0] >= x)) {
      if (Math.abs(b[0] - a[0]) <= 1e-9) {
        if (a[1] < minY) minY = a[1];
        if (b[1] < minY) minY = b[1];
        if (a[1] > maxY) maxY = a[1];
        if (b[1] > maxY) maxY = b[1];
      } else {
        const y = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return minY <= maxY ? [minY, maxY] : null;
}

function closestPointOnBase(point: Point, base: readonly Point[]): Point {
  if (base.length === 1) return base[0];
  let best = base[0];
  let bestDist = Infinity;
  const edges = base.length === 2 ? 1 : base.length;
  for (let index = 0; index < edges; index++) {
    const near = closestPointOnSegment(point, base[index], base[(index + 1) % base.length]);
    const dist = (near[0] - point[0]) ** 2 + (near[1] - point[1]) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = near;
    }
  }
  return best;
}

/**
 * Ordena todos los volúmenes 3D (edificios, estructuras deportivas, árboles y mobiliario)
 * de atrás hacia adelante comparando sus bases proyectadas cuando sus cajas de pantalla se cruzan.
 */
export function orderSceneItems<T extends DepthItem>(items: readonly T[]): T[] {
  const count = items.length;
  if (count <= 1) return [...items];
  const eps = 1e-4;
  const baseBoxes = items.map((item) => boxOf(item.base));
  const byMinX = Array.from({ length: count }, (_, index) => index)
    .sort((a, b) => items[a].screenBox[0] - items[b].screenBox[0]);

  const comparePair = (i: number, j: number): -1 | 0 | 1 => {
    const a = items[i];
    const b = items[j];
    const ba = baseBoxes[i];
    const bb = baseBoxes[j];
    const x0 = Math.max(ba[0], bb[0]);
    const x1 = Math.min(ba[1], bb[1]);
    if (x0 <= x1 + eps) {
      const samples: number[] = [];
      if (a.base.length === 1) samples.push(a.base[0][0]);
      else if (b.base.length === 1) samples.push(b.base[0][0]);
      else if (x1 - x0 <= eps) samples.push((x0 + x1) / 2);
      else {
        const breaks = [x0, x1];
        for (const [x] of a.base) if (x > x0 + eps && x < x1 - eps) breaks.push(x);
        for (const [x] of b.base) if (x > x0 + eps && x < x1 - eps) breaks.push(x);
        breaks.sort((p, q) => p - q);
        for (let k = 1; k < breaks.length; k++) {
          if (breaks[k] - breaks[k - 1] > eps) samples.push((breaks[k - 1] + breaks[k]) / 2);
        }
      }
      let aBehind = false;
      let bBehind = false;
      for (const x of samples) {
        const ra = yRangeAtX(a.base, x);
        const rb = yRangeAtX(b.base, x);
        if (!ra || !rb) continue;
        if (ra[1] < rb[0] - eps) aBehind = true;
        else if (rb[1] < ra[0] - eps) bBehind = true;
      }
      if (aBehind && !bBehind) return -1;
      if (bBehind && !aBehind) return 1;
      return 0;
    }
    if (a.base.length === 1 && b.base.length === 1) {
      if (a.base[0][1] < b.base[0][1] - eps) return -1;
      if (a.base[0][1] > b.base[0][1] + eps) return 1;
      return 0;
    }
    if (a.base.length === 1) {
      const near = closestPointOnBase(a.base[0], b.base);
      if (a.base[0][1] < near[1] - eps) return -1;
      if (a.base[0][1] > near[1] + eps) return 1;
      return 0;
    }
    if (b.base.length === 1) {
      const near = closestPointOnBase(b.base[0], a.base);
      if (near[1] < b.base[0][1] - eps) return -1;
      if (near[1] > b.base[0][1] + eps) return 1;
      return 0;
    }
    let bestDist = Infinity;
    let ay = a.depth;
    let by = b.depth;
    for (const point of a.base) {
      const near = closestPointOnBase(point, b.base);
      const dist = (near[0] - point[0]) ** 2 + (near[1] - point[1]) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        ay = point[1];
        by = near[1];
      }
    }
    for (const point of b.base) {
      const near = closestPointOnBase(point, a.base);
      const dist = (near[0] - point[0]) ** 2 + (near[1] - point[1]) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        ay = near[1];
        by = point[1];
      }
    }
    if (ay < by - eps) return -1;
    if (ay > by + eps) return 1;
    return 0;
  };

  const outgoing: number[][] = Array.from({ length: count }, () => []);
  const indegree = new Int32Array(count);
  for (let p = 0; p < count; p++) {
    const i = byMinX[p];
    const boxI = items[i].screenBox;
    for (let q = p + 1; q < count; q++) {
      const j = byMinX[q];
      const boxJ = items[j].screenBox;
      if (boxJ[0] > boxI[1]) break;
      if (boxI[3] < boxJ[2] || boxJ[3] < boxI[2]) continue;
      const relation = comparePair(i, j);
      if (relation < 0) {
        outgoing[i].push(j);
        indegree[j]++;
      } else if (relation > 0) {
        outgoing[j].push(i);
        indegree[i]++;
      }
    }
  }

  const emitted = new Uint8Array(count);
  const result: T[] = [];
  for (let step = 0; step < count; step++) {
    let pick = -1;
    for (let i = 0; i < count; i++) {
      if (emitted[i] || indegree[i] !== 0) continue;
      if (pick < 0 || items[i].depth < items[pick].depth - 1e-6
        || (Math.abs(items[i].depth - items[pick].depth) <= 1e-6 && i < pick)) {
        pick = i;
      }
    }
    if (pick < 0) {
      for (let i = 0; i < count; i++) {
        if (emitted[i]) continue;
        if (pick < 0 || items[i].depth < items[pick].depth - 1e-6
          || (Math.abs(items[i].depth - items[pick].depth) <= 1e-6 && i < pick)) {
          pick = i;
        }
      }
    }
    emitted[pick] = 1;
    result.push(items[pick]);
    for (const next of outgoing[pick]) indegree[next]--;
  }
  return result;
}

export type PaintItem = DepthItem & { paint: (context: CanvasRenderingContext2D) => void };

function collectSceneItems(
  scene: Scene, turn: number, theme: Theme, detailed: boolean, trees: ReturnType<typeof projectTrees>,
  sway?: TreeSway, palette: Palette = colors[theme],
): PaintItem[] {
  const items: PaintItem[] = [];
  const addModel = (
    id: string, world: Point, model: Model, scale: number, tangent: Point, extra?: (context: CanvasRenderingContext2D) => void,
  ) => {
    const [x, y] = project(world, turn);
    items.push({
      id,
      ...modelFootprint(world, model, scale, turn, tangent),
      paint: (context) => {
        drawModel(context, model, { x, y, scale, turn, tangent }, { shadow: palette.shadow });
        extra?.(context);
      },
    });
  };
  const addGate = (
    id: string,
    gate: { position: LonLat; tangent: readonly [number, number] },
    model: Model,
    lamps: readonly [number, number, number][],
  ) => {
    const world = toWorld(gate.position);
    const [tx, ty] = gate.tangent;
    addModel(id, world, model, 1, gate.tangent, theme === 'night' ? (context) => {
      for (const [u, v, z] of lamps) {
        paintLamp(context, project([world[0] + u * tx - v * ty, world[1] + u * ty + v * tx], turn, z), palette, 2.8);
      }
    } : undefined);
  };

  for (const area of scene.areas) {
    if (area.kind !== 'building' || !isDrawn(area, scene)) continue;
    const base = area.ring.map((point) => project(point, turn));
    const top = area.ring.map((point) => project(point, turn, area.height));
    // Las torres de la iglesia sobresalen del techo de la nave.
    const pad = area.id === templeId ? 15 : area.id === hospitalId ? 8 : area.id === marketId || area.id === storeId ? 3 : buildingArt[area.id]?.plan === 'z' ? 4 : 0;
    items.push({
      id: area.id, base, screenBox: boxOf([...base, ...top], pad), depth: project(center(area.ring), turn)[1],
      paint: (context) => paintBuilding(context, area, turn, palette, detailed),
    });
  }
  const keyPlaces = [entranceDepthItem(turn)];
  const addTree = (id: string, tree: ReturnType<typeof projectTrees>[number]) => {
    const item = treeDepthItem(id, tree);
    const veiled = coversKeyPlace(item, keyPlaces);
    items.push({
      ...item, veiled,
      paint: (context) => {
        if (!veiled) return paintTrees(context, [tree], palette);
        context.save();
        context.globalAlpha = veilAlpha;
        paintTrees(context, [tree], palette);
        context.restore();
      },
    });
  };
  trees.forEach((tree, index) => addTree(`tree:${index}`, tree));
  projectTrees(scene.walkway, turn, sway).forEach((tree, index) => addTree(`walkway:${index}`, tree));
  if (scene.coliseum && scene.coliseum.width > 8 && scene.coliseum.length > 14) {
    const model = coliseumModel(scene.coliseum, theme === 'night');
    const tangent = southward(scene.coliseum.along);
    const [x, y] = project(scene.coliseum.center, turn);
    const polygons = modelPolygons(model, { x, y, scale: 1, turn, tangent });
    items.push({
      id: 'coliseum',
      ...modelFootprint(scene.coliseum.center, model, 1, turn, tangent),
      paint: (context) => { for (const { points, color } of polygons) fill(context, points, color); },
    });
  }
  if (scene.volleyball && scene.volleyball.width > 4) {
    const model = practiceWallModel(scene.volleyball, theme === 'night');
    const tangent = southward(scene.volleyball.along);
    const [x, y] = project(scene.volleyball.center, turn);
    const polygons = modelPolygons(model, { x, y, scale: 1, turn, tangent });
    items.push({
      id: 'practice-wall',
      ...modelFootprint(scene.volleyball.center, model, 1, turn, tangent),
      paint: (context) => { for (const { points, color } of polygons) fill(context, points, color); },
    });
  }
  if (scene.courtyard) {
    const planterLamp: Model = {
      footprint: { u: [-0.84, 0.84], v: [-0.84, 0.84] },
      blocks: [
        { u: [-0.54, 0.54], v: [-0.54, 0.54], z: [0, 0.87], layer: 0, color: palette.concrete,
          inset: { front: -0.36, back: -0.36, left: -0.36, right: -0.36 }, faces: { top: palette.border } },
        { u: [-0.09, 0.09], v: [-0.09, 0.09], z: [0.87, 4.2], layer: 1, color: palette.galleryDark },
        { u: [-0.28, 0.28], v: [-0.28, 0.28], z: [4.2, 4.8], layer: 2, color: palette.lamp },
      ],
    };
    const lamp = scene.courtyard.lamp;
    addModel('patio-lamp', lamp, planterLamp, 1, [1, 0], theme === 'night' ? (context) => {
      paintLamp(context, project(lamp, turn, 4.5), palette, 2.6);
    } : undefined);
    const bench: Model = {
      footprint: { u: [-1.18, 1.18], v: [-0.28, 0.28] },
      blocks: [
        { u: [-0.94, -0.72], v: [-0.26, 0.26], z: [0, 0.48], color: palette.curb, layer: 0 },
        { u: [0.72, 0.94], v: [-0.26, 0.26], z: [0, 0.48], color: palette.curb, layer: 0 },
        { u: [-1.18, 1.18], v: [-0.32, 0.32], z: [0.48, 0.72], color: palette.slateShade, faces: { top: palette.curb }, layer: 1 },
      ],
    };
    scene.courtyard.benches.forEach(({ position, tangent }, index) =>
      addModel(`patio-bench-${index}`, position, bench, 1, tangent));
  }
  if (scene.medicine) {
    addModel('medicine-bust', scene.medicine.bust, medicineBustModel(palette), 1.25, [0.74, 0.673]);
    addModel('copy-kiosk', scene.medicine.kiosk, copyKioskModel(palette), 1, [0, 1]);
  }
  scene.perimeterWall.forEach((piece, index) => {
    const base = [project(piece.a, turn), project(piece.b, turn)];
    const top = [project(piece.a, turn, perimeterWallHeight), project(piece.b, turn, perimeterWallHeight)];
    items.push({
      id: `muro-${index}`, base, screenBox: boxOf([...base, ...top], 0.6), depth: (base[0][1] + base[1][1]) / 2,
      paint: (context) => paintWallPiece(context, piece, turn, palette),
    });
  });
  if (scene.armsPlazaOrigin) {
    const [x, y] = scene.armsPlazaOrigin;
    armsPlaza.obelisks.forEach(([east, south], index) =>
      addModel(`plaza-obelisco-${index}`, [x + east, y + south], obeliskModel(palette), 1, [1, 0]));
    addModel('plaza-fuente', [x, y], fountainPedestalModel(palette), 1, [1, 0]);
  }
  if (scene.childrenParkOrigin) {
    const [x, y] = scene.childrenParkOrigin;
    const local = ([east, south]: readonly [number, number]): Point => [x + east, y + south];
    const { rotunda, shell, hall } = childrenPark;
    const middle = local(rotunda.center);
    const rim = Array.from({ length: 24 }, (_, index): Point => {
      const angle = index / 24 * Math.PI * 2;
      return [middle[0] + Math.cos(angle) * rotunda.outer, middle[1] + Math.sin(angle) * rotunda.outer];
    });
    const base = rim.map((point) => project(point, turn));
    const top = rim.map((point) => project(point, turn, rotunda.height));
    items.push({
      id: 'parque-galeria', base, screenBox: boxOf([...base, ...top], 1), depth: project(middle, turn)[1],
      paint: (context) => paintRotunda(context, middle, turn, palette),
    });
    addModel('parque-concha', local(shell.position), shellModel(palette), 1, shell.tangent);
    addModel('parque-esquina', local(hall.position), parkHallModel(palette), 1, hall.tangent);
  }
  if (scene.museum) addModel('museo-escultura', scene.museum.statue, museumStatueModel(palette), 1.15, [...bruningMuseum.tangent]);
  if (scene.hospital) addModel('hospital-ambulancia', scene.hospital.ambulance, ambulanceModel(palette), 1, [...hospitalBelen.tangent]);
  if (scene.chiclayoBusStop) {
    const { shelter, sign, micro, tangent } = scene.chiclayoBusStop;
    addModel('paradero-chiclayo', shelter, shelterModel(palette), 1.4, tangent);
    addModel('paradero-chiclayo-senal', sign, stopSignModel(palette), 1.4, tangent);
    addModel('paradero-chiclayo-micro', micro, microModel(palette), 1.3, tangent);
  }
  if (scene.plaza) addModel('monument', scene.plaza.center, monumentModel(palette), 1.3, [1, 0]);
  const water = toWorld(waterTower);
  const waterBase = Array.from({ length: 12 }, (_, index): Point => {
    const angle = index * Math.PI * 2 / 12;
    return project([water[0] + 4.1 * Math.cos(angle), water[1] + 4.1 * Math.sin(angle)], turn);
  });
  const waterTop = waterBase.map(([x, y]): Point => [x, y - 20.2]);
  items.push({
    id: 'tanque-agua', base: waterBase, screenBox: boxOf([...waterBase, ...waterTop], 1),
    depth: project(water, turn)[1], paint: (context) => paintWaterTower(context, water, turn, theme),
  });
  const [flagsX, flagsY] = toWorld(plazaBanderas);
  addModel('monumento-banderas', [flagsX, flagsY], flagsMonumentModel(palette), 1, [1, 0]);
  for (let index = 0; index < 6; index++) {
    addModel(`mastil-banderas-${index}`, [flagsX - 7.5 + index * 3, flagsY - 3], flagMastModel(palette), 1, [1, 0]);
  }
  addModel('courtyard-shrine', toWorld(courtyardShrine), courtyardShrineModel(palette), 1.6, [0, -1]);
  addModel('virgin-shrine', toWorld(virginShrine.position), shrineModel(palette), 1.7, virginShrine.tangent);
  addModel('drinking-fountain', toWorld(drinkingFountain.position), fountainModel(palette), 1.4, drinkingFountain.tangent);
  addModel('bus-stop', toWorld(busStop), busStopModel(palette), 1.25, [0.334, 0.942]);
  addModel('closed-kiosk', toWorld(closedKiosk.position), closedKioskModel(theme, palette), 1.2, closedKiosk.tangent);
  addModel('walkway-kiosk', toWorld(walkwayKiosk.position), walkwayKioskModel(palette), walkwayKiosk.scale, walkwayKiosk.tangent);
  addGate('posgrado-gate', posgradoGate, posgradoGateModel(theme), [[0.5, 6.3, 4.4], [0.5, -6.05, 4.4]]);
  addGate('bus-gate', busGate, busGateModel(theme), [[0.35, 4.6, 5.1], [0.35, -4.9, 5.1]]);
  items.push({ ...keyPlaces[0], paint: (context) => paintMainEntrance(context, turn, theme, palette) });
  if (theme === 'night' && scene.plaza) {
    const [east, south] = scene.plaza.center;
    for (const [index, lampWorld] of ([[east + 10.6, south - 0.6], [east - 10.6, south + 0.6]] as Point[]).entries()) {
      const ground = project(lampWorld, turn);
      const glow = project(lampWorld, turn, 4);
      items.push({
        id: `plaza-lamp:${index}`,
        base: [ground],
        screenBox: [glow[0] - 3, glow[0] + 3, glow[1] - 2, ground[1]],
        depth: ground[1],
        paint: (context) => paintLamp(context, glow, palette),
      });
    }
  }
  return items;
}

function scaleShadowAlpha(color: string, scale: number): string {
  if (scale >= 1) return color;
  if (color.startsWith('#') && color.length === 9) {
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    const a = parseInt(color.slice(7, 9), 16) / 255;
    return `rgba(${r}, ${g}, ${b}, ${(a * scale).toFixed(4)})`;
  }
  return color;
}

/**
 * Devuelve todos los elementos 3D de la escena en su orden exacto de pintado (atrás hacia adelante)
 * para un giro y tema dados; usado por `renderBase` y las pruebas de regresión.
 */
export function sceneDrawOrder(
  scene: Scene, turn: number, theme: Theme = 'day', trees?: ReturnType<typeof projectTrees>, sway?: TreeSway, neighborhood?: Neighborhood,
): DepthItem[] {
  return orderSceneItems([
    ...collectSceneItems(scene, turn, theme, false, trees ?? projectTrees(scene.trees, turn, sway), sway),
    ...neighborhood?.items(turn, theme, false) ?? [],
  ]);
}

export function renderBase(
  scene: Scene, turn: number, theme: Theme, density: number, mode: MapMode,
  trees?: ReturnType<typeof projectTrees>, route?: readonly Point[],
  options?: { timeOfDay?: TimeOfDay; weather?: Weather; sway?: TreeSway; neighborhood?: Neighborhood },
) {
  const projectedTrees = trees ?? projectTrees(scene.trees, turn, options?.sway);
  const palette = colors[theme];
  const hasAtmosphere = mode !== 'layers' && (options?.timeOfDay !== undefined || options?.weather !== undefined);
  const timeOfDay: TimeOfDay = options?.timeOfDay ?? (theme === 'night' ? 'noche' : 'dia');
  const weather: Weather = options?.weather ?? 'despejado';
  const shadowScale = hasAtmosphere ? shadowAlphaScale(timeOfDay, weather) : 1;
  const effectivePalette = shadowScale < 1 ? { ...palette, shadow: scaleShadowAlpha(palette.shadow, shadowScale) } : palette;
  const allPoints = scene.campus.ring.map((point) => project(point, turn));
  const { left, top, width, height } = bitmapFrame(scene, turn);
  const resolution = Math.min(density, Math.sqrt(maxBitmapPixels / ((width + 1) * (height + 1))));
  const detailed = density >= 2.4;

  const bitmap = document.createElement('canvas');
  bitmap.width = Math.ceil(width * resolution);
  bitmap.height = Math.ceil(height * resolution);
  const context = bitmap.getContext('2d');
  if (!context) return null;
  context.setTransform(resolution, 0, 0, resolution, -left * resolution, -top * resolution);
  context.lineJoin = 'round';
  context.lineCap = 'round';

  // La maqueta en isla y la Radiografía no llevan casas: allí solo va geometría abierta y lugares.
  const neighborhood = mode === 'map' ? options?.neighborhood : undefined;

  if (mode === 'model') {
    fill(context, allPoints.map(([x, y]) => [x + 9, y + 16]), palette.shadow);
    fill(context, allPoints.map(([x, y]) => [x, y + 9]), palette.shade);
    for (let index = 0; index < allPoints.length; index++) {
      const a = allPoints[index];
      const b = allPoints[(index + 1) % allPoints.length];
      fill(context, [a, b, [b[0], b[1] + 9], [a[0], a[1] + 9]], palette.shade);
    }
  } else {
    const contextPalette = { ...palette, road: palette.minorRoad, minorRoad: palette.curb, curb: palette.campus };
    neighborhood?.paintGround(context, turn, theme);
    paintStreets(context, scene.mapStreets.filter(({ kind }) => kind === 'road'), turn, contextPalette);
    // Solo atenúa las calles de contexto en el límite del recorte, antes de dibujar el campus.
    const fade = context.createLinearGradient(0, top, 0, top + height);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(verticalFade, 'black');
    fade.addColorStop(1 - verticalFade, 'black');
    fade.addColorStop(1, 'transparent');
    context.globalCompositeOperation = 'destination-in';
    context.fillStyle = fade;
    context.fillRect(left - 1, top - 1, width + 2, height + 2);
    // A los costados basta una franja: el hospital y el museo quedan cerca del borde y las avenidas siguen.
    context.globalCompositeOperation = 'destination-out';
    for (const [edge, inside] of [[left, left + sideFade], [left + width, left + width - sideFade]]) {
      const side = context.createLinearGradient(edge, 0, inside, 0);
      side.addColorStop(0, 'black');
      side.addColorStop(1, 'transparent');
      context.fillStyle = side;
      context.fillRect(Math.min(edge, inside) - 1, top - 1, sideFade + 2, height + 2);
    }
    context.globalCompositeOperation = 'source-over';
  }
  for (const park of scene.urbanParks) paintUrbanPark(context, park, turn, palette, mode === 'layers');
  fill(context, allPoints, palette.campus);

  context.save();
  trace(context, allPoints);
  context.clip();
  for (let x = left - height; x < left + width; x += 9) {
    segment(context, [[x, top], [x + height, top + height]], palette.hatch, 0.55);
  }

  const coverage = scene.coverage.map((point) => project(point, turn));
  fill(context, coverage, palette.sand);
  context.save();
  trace(context, coverage);
  context.clip();

  const random = seed('ground-103');
  context.fillStyle = palette.shadow;
  for (let index = 0; index < width * height / 65; index++) {
    context.fillRect(left + Math.floor(random() * width), top + Math.floor(random() * height), 1, 1);
  }
  const greenery = scene.areas.filter((area) => !area.urban && (area.kind === 'green' || area.kind === 'court'));
  for (const area of greenery) {
    const points = area.ring.map((point) => project(point, turn));
    const isColiseum = area.id === coliseumCourtId;
    const volleyball = area.id === volleyballCourtId ? scene.volleyball : undefined;
    const ground = area.id === danceFloorId ? (theme === 'night' ? '#735d5b' : '#b98882')
      : area.id === groveId ? palette.grove
      : area.kind === 'green' ? palette.green : isColiseum ? palette.coliseum : volleyball ? palette.volleyball : palette.court;
    fill(context, points, ground);
    segment(context, [...points, points[0]], palette.curb, 0.7);
    if (area.id === groveId) {
      for (const clearing of groveClearings) {
        fill(context, clearing.map((point) => project(toWorld(point), turn)), palette.bareGround);
      }
    } else if (volleyball) {
      paintVolleyball(context, volleyball, turn, palette, mode !== 'layers');
    } else if (area.kind === 'court' && area.id !== danceFloorId && area.ring.length === 4) {
      const middle = center(points);
      const size = isColiseum ? 0.66 : 0.9;
      const lines = points.map(([x, y]): Point => [middle[0] * (1 - size) + x * size, middle[1] * (1 - size) + y * size]);
      segment(context, [...lines, lines[0]], palette.glint, 0.5);
      const half = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      segment(context, [half(lines[0], lines[1]), half(lines[2], lines[3])], palette.glint, 0.46);
      ellipse(context, middle[0], middle[1], 1.1, 0.68, palette.glint);
    }
  }
  if (scene.plaza) {
    fill(context, scene.plaza.perimeter.map((point) => project(point, turn)), palette.campus);
    fill(context, scene.plaza.path.map((point) => project(point, turn)), palette.green);
  }
  if (scene.courtyard) {
    const { paving, bed } = scene.courtyard;
    fill(context, paving.map((point) => project(point, turn)), palette.path);
    if (detailed) for (const line of scene.courtyard.joints) {
      segment(context, line.map((point) => project(point, turn)), palette.stone, 0.2);
    }
    const border = bed.map((point) => project(point, turn));
    fill(context, border, palette.green);
    segment(context, [...border, border[0]], palette.curb, 0.32);
  }
  const routePalette = mode === 'layers' ? { ...palette, path: theme === 'night' ? '#9fd5c8' : '#f9f1d5', curb: '#507b75' } : palette;
  paintStreets(context, [...scene.mapStreets, ...scene.passages], turn, routePalette, scene.patches);
  // Continuidad visual de la vereda sobre el pavimento, sin señalización inventada.
  for (const crossing of scene.crossings) {
    segment(context, crossing.map((point) => project(point, turn)), routePalette.concrete, 2.1);
  }
  for (const access of scene.accesses) {
    const [x, y] = project(access.position, turn);
    const size = access.kind === 'rampa' ? 1.75 : 1.28;
    ellipse(context, x, y, size, size * 0.7, '#317cb1');
    ellipse(context, x, y, size * 0.38, size * 0.32, '#eff5e8');
  }
  context.restore();
  context.restore();
  // La vereda del Comedor cubre el borde de Emiliano Niño: va sobre la calzada y fuera del recorte del campus.
  paintStreets(context, scene.sidewalks, turn, routePalette);
  // El recorrido se dibuja en el suelo, antes de todos los volúmenes.
  if (route && route.length > 1) {
    const points = route.map((point) => project(point, turn));
    segment(context, points, theme === 'night' ? '#1d2a32' : '#fff1cb', 3.8);
    segment(context, points, theme === 'night' ? '#90e3d2' : '#176b61', 2.4);
  }

  const buildings = scene.areas.filter((area) => area.kind === 'building' && isDrawn(area, scene));
  if (mode === 'layers') {
    for (const area of buildings) {
      const ring = area.ring.map((point) => project(point, turn));
      fill(context, ring, buildingArt[area.id] ? palette.ochre : palette.stone);
      segment(context, [...ring, ring[0]], palette.border, 0.45);
    }
    return { bitmap, left, top, unitsPerPixel: 1 / resolution };
  }

  const groundVeil = hasAtmosphere ? groundDarkenVeil(weather) : null;
  if (groundVeil) {
    context.save();
    context.globalCompositeOperation = 'source-atop';
    context.fillStyle = groundVeil;
    context.fillRect(left, top, width, height);
    context.restore();
  }

  for (const area of buildings) {
    fill(context, area.ring.map((point) => {
      const [x, y] = project(point, turn);
      return [x + area.height * 0.55, y + area.height * 0.3];
    }), effectivePalette.shadow);
  }

  // Todos los volúmenes 3D (edificios, árboles, estructuras deportivas, quioscos y portadas)
  // se intercalan en un solo pase de profundidad para conservar la perspectiva en los ocho giros.
  const items = collectSceneItems(scene, turn, theme, detailed, projectedTrees, options?.sway, effectivePalette);
  if (neighborhood) items.push(...neighborhood.items(turn, theme, detailed));
  for (const item of orderSceneItems(items)) {
    item.paint(context);
  }
  if (hasAtmosphere) {
    const veils = atmosphereVeils(timeOfDay, weather);
    if (veils.length) {
      for (const veil of veils) {
        context.globalCompositeOperation = veil.composite ?? 'source-atop';
        context.fillStyle = veil.color;
        context.fillRect(left, top, width, height);
      }
      context.globalCompositeOperation = 'source-over';
    }
  }
  return { bitmap, left, top, unitsPerPixel: 1 / resolution };
}

/**
 * Para cada objeto en el suelo, cuántos edificios (en su orden de pintado) deben pintarse antes que él.
 * Un edificio va detrás del objeto si su base proyectada corta la vertical del objeto por encima de su
 * punto de apoyo; se miran el centro y los dos bordes del objeto.
 */
export function propSlots(bases: readonly (readonly Point[])[], props: readonly { x: number; y: number; radius: number }[]): number[] {
  return props.map(({ x, y, radius }) => {
    let slot = 0;
    bases.forEach((base, index) => {
      const behind = [x - radius, x, x + radius].some((column) => base.some(([ax, ay], vertex) => {
        const [bx, by] = base[(vertex + 1) % base.length];
        if ((ax > column) === (bx > column)) return false;
        return ay + (by - ay) * (column - ax) / (bx - ax) < y;
      }));
      if (behind) slot = index + 1;
    });
    return slot;
  });
}

export function animatedPosition(points: readonly Point[] | undefined, time: number, duration: number): Point | null {
  return sampleRoute(points, time, duration)?.position ?? null;
}

export type BuildingSilhouette = {
  id: string;
  depth: number;
  maxBaseY: number;
  polygons: readonly (readonly Point[])[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export function silhouette(id: string, depth: number, maxBaseY: number, polygons: readonly (readonly Point[])[]): BuildingSilhouette {
  const points = polygons.flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return { id, depth, maxBaseY, polygons, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/**
 * Siluetas proyectadas de los edificios y muros para ocultar sprites que pasan detrás.
 */
export function buildingSilhouettes(scene: Scene, turn: number): BuildingSilhouette[] {
  const result: BuildingSilhouette[] = [];
  for (const area of scene.areas) {
    if (area.kind !== 'building' || !isDrawn(area, scene)) continue;
    const base = area.ring.map((point) => project(point, turn));
    const top = area.ring.map((point) => project(point, turn, area.height));
    const signedArea = base.reduce((sum, [x, y], index) => {
      const [nextX, nextY] = base[(index + 1) % base.length];
      return sum + x * nextY - y * nextX;
    }, 0);
    const polygons: Point[][] = [top];
    for (let index = 0; index < base.length; index++) {
      const next = (index + 1) % base.length;
      if ((base[next][0] - base[index][0]) * signedArea < 0) {
        polygons.push([base[index], base[next], top[next], top[index]]);
      }
    }
    const maxBaseY = Math.max(...base.map(([, y]) => y));
    result.push(silhouette(area.id, project(center(area.ring), turn)[1], maxBaseY, polygons));
  }
  const sports = [
    scene.coliseum ? { id: 'coliseum', world: scene.coliseum.center } : null,
    scene.volleyball ? { id: 'practice-wall', world: scene.volleyball.center } : null,
  ];
  const models = sportsPolygons(scene, turn, 'day');
  models.forEach((polygons, index) => {
    const meta = sports[index];
    if (!polygons.length || !meta) return;
    const all = polygons.flatMap(({ points }) => points);
    const depth = project(meta.world, turn)[1];
    result.push(silhouette(meta.id, depth, Math.max(...all.map(([, y]) => y)), polygons.map(({ points }) => points)));
  });
  return result;
}

export function isOccludedByBuildings(worldPos: Point, turn: number, silhouettes: readonly BuildingSilhouette[]): boolean {
  const projected = project(worldPos, turn);
  const [px, py] = projected;
  for (const building of silhouettes) {
    if (px < building.minX || px > building.maxX || py < building.minY || py > building.maxY) continue;
    if (building.polygons.some((polygon) => pointInRing(projected, polygon))) return true;
  }
  return false;
}

/**
 * Igual que `isOccludedByBuildings`, pero ignora el edificio propio (`excludeId`) y cualquier volumen
 * cuya base proyectada quede por detrás de `pointDepth` para no ocultar personas en galerías o pisos altos.
 */
export function isOccludedByOtherBuildings(
  point: Point,
  turn: number,
  silhouettes: readonly BuildingSilhouette[],
  excludeId: string,
  pointDepth?: number,
  z = 0,
): boolean {
  const projected = project(point, turn, z);
  const [px, py] = projected;
  const depth = pointDepth ?? project(point, turn)[1];
  for (const building of silhouettes) {
    if (building.id === excludeId) continue;
    if (building.maxBaseY <= depth + 1e-4) continue;
    if (px < building.minX || px > building.maxX || py < building.minY || py > building.maxY) continue;
    if (building.polygons.some((polygon) => pointInRing(projected, polygon))) return true;
  }
  return false;
}
