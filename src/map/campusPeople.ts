import type { Point } from '../domain/campus.ts';
import { identifiedFootprints } from '../data/huellas-identificadas.ts';
import {
  buildingArt, busStop, closedKiosk, comedorApproach, courtyardShrine, drinkingFountain, entrance, posgradoGate,
  virginShrine, walkwayKiosk,
} from '../data/landmarks.ts';
import { walkPhase } from './models.ts';
import { preparePavilionPeople, type PavilionPeoplePlan } from './pavilionPeople.ts';
import { closestPointOnSegment, pointInRing, toWorld } from './projection.ts';
import { isDrawn, type Area, type ComedorFrontage, type Scene, type WallPiece } from './scene.ts';
import { createSeed, routeLength, samplePath } from './sprites.ts';
import { walkingSpeed, walkingStepMs } from './traffic.ts';
import { campusPeopleVisibleInWeather, weatherSpeedScale, type Weather } from './weather.ts';

/*
 * Estudiantes de ambientación fuera de los pabellones en Z. Entran y salen de las facultades y unidades
 * académicas, conversan en grupos junto a sus puertas y, durante el almuerzo, salen por el portón del
 * Comedor para hacer fila en la vereda de Emiliano Niño. De noche salen del campus por el acceso más
 * cercano. Simulación determinista y sin Canvas.
 *
 * Caminan por los senderos OSM, por el borde de las vías internas y por los pasos dibujados, siempre a la
 * derecha del sentido de marcha. Solo dejan la red en el tramo de suelo abierto entre el camino y una
 * puerta. Las puertas son de animación: no describen accesos, aulas, pisos ni horarios.
 */

export type CampusActivity = 'walking' | 'standing' | 'queue';

export type CampusPersonPose = {
  id: string;
  /** Coordenadas del mundo [este, sur]. */
  point: Point;
  /** Rumbo unitario en coordenadas del mundo. */
  tangent: Point;
  /** Fase de caminata para el sprite; 0 si está quieto. */
  phase: number;
  activity: CampusActivity;
};

type Segment = { a: number; b: number; offset: number; length: number; cost: number };
type Attach = { segment: number; point: Point; t: number };
type Network = { nodes: Point[]; segments: Segment[]; adjacency: number[][] };

export type CampusStop = {
  id: string;
  kind: 'study' | 'pavilion' | 'exit';
  buildingId?: string;
  /** Donde la persona aparece o desaparece: a 0,6 m de la fachada, frente al pasillo del pabellón o en el acceso. */
  door: Point;
  /** Suelo abierto desde la puerta hasta la red. */
  approach: readonly Point[];
  attach: Attach;
};

type Walk = { startMs: number; endMs: number; path: readonly Point[]; length: number; stepMs: number };

type Group = { center: Point; position: Point; others: readonly Point[]; glanceMs: number; shiftMs: number };

export type CampusActor = {
  id: string;
  kind: 'commuter' | 'group';
  home: string;
  cycleMs: number;
  offsetMs: number;
  /** Caminatas dentro del ciclo diurno; fuera de ellas la persona está dentro de un edificio. */
  walks: readonly Walk[];
  group?: Group;
  /** Salida nocturna hacia el acceso más cercano, desde que empieza la noche. */
  night: Walk;
};

type LunchGoer = {
  slot: number;
  departMs: number;
  stepMs: number;
  route: readonly Point[];
  length: number;
  serveMs: number;
  enter: readonly Point[];
  enterLength: number;
  exitMs: number;
  exit: readonly Point[];
  exitLength: number;
};

export type LunchPlan = {
  periodMs: number;
  /** Desfase del reloj: en el instante 0 de la animación la vuelta va por `-startMs`. */
  startMs: number;
  /** El Comedor empieza a recibir en este instante de cada vuelta. */
  openMs: number;
  serveMs: number;
  spacing: number;
  /** Cabeza de la fila frente al ingreso y punto donde se entra. */
  head: Point;
  door: Point;
  rounds: readonly (readonly LunchGoer[])[];
};

export type CampusPeoplePlan = {
  stops: readonly CampusStop[];
  actors: readonly CampusActor[];
  lunch?: LunchPlan;
  /** Milisegundos desde el inicio de la noche hasta que la última persona sale del campus. */
  nightExitMs: number;
};

// Además de las facultades y unidades académicas identificadas se estudia en la Biblioteca, el Centro de
// Idiomas y el edificio nuevo de Arquitectura.
const studyExtras = ['osm-way-1209870979', 'osm-way-1209870972', 'campo-arquitectura'];
const roadHighways = new Set(['service', 'residential', 'living_street', 'unclassified', 'pedestrian']);
const pathOffsets = [0.45, 0];
const roadOffsets = [1.85, 1.3, 0.8];
const bodyClearance = 0.35;
const doorGap = 0.6;
const maxApproach = 24;
const snapReach = 4;
const shortcutReach = 12;
const sampleStep = 0.4;
const nightStaggerMs = 9000;

const nightSpeed = 1.9;

// Cada vuelta del almuerzo dura cinco minutos de animación. Al cargar, la vuelta va por los 30 s: ya hay
// estudiantes camino al portón y la fila empieza a formarse.
const lunchPeriodMs = 300_000;
const lunchStartMs = -30_000;
const lunchOpenMs = 50_000;
const lunchServeMs = 6500;
const lunchAdvanceMs = 600;
const lunchMarginMs = 4000;
const lunchGoers = 12;
const lunchRounds = 3;
const queueSpacing = 0.95;
const queueLane = 1.0;
const exitLane = 2.0;

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function compact(points: readonly Point[]): Point[] {
  const result: Point[] = [];
  for (const point of points) {
    const last = result.at(-1);
    if (!last || distance(last, point) > 0.02) result.push(point);
  }
  return result;
}

/** Rejilla de cajas para consultar obstáculos y tramos cercanos sin recorrerlos todos. */
class Grid {
  private readonly cells = new Map<number, number[]>();
  private readonly size: number;
  constructor(size: number) {
    this.size = size;
  }

  private key(ix: number, iy: number) {
    return (ix + 4096) * 8192 + iy + 4096;
  }

  add(item: number, minX: number, minY: number, maxX: number, maxY: number) {
    for (let ix = Math.floor(minX / this.size); ix <= Math.floor(maxX / this.size); ix++) {
      for (let iy = Math.floor(minY / this.size); iy <= Math.floor(maxY / this.size); iy++) {
        const key = this.key(ix, iy);
        const cell = this.cells.get(key);
        if (cell) cell.push(item);
        else this.cells.set(key, [item]);
      }
    }
  }

  at([x, y]: Point): readonly number[] {
    return this.cells.get(this.key(Math.floor(x / this.size), Math.floor(y / this.size))) ?? [];
  }

  near([x, y]: Point, reach: number): number[] {
    const found = new Set<number>();
    for (let ix = Math.floor((x - reach) / this.size); ix <= Math.floor((x + reach) / this.size); ix++) {
      for (let iy = Math.floor((y - reach) / this.size); iy <= Math.floor((y + reach) / this.size); iy++) {
        for (const item of this.cells.get(this.key(ix, iy)) ?? []) found.add(item);
      }
    }
    return [...found];
  }
}

type Obstacles = {
  areas: { id: string; ring: readonly Point[]; margin: number }[];
  areaGrid: Grid;
  solids: { at: Point; radius: number }[];
  solidGrid: Grid;
  wall: readonly WallPiece[];
  wallGrid: Grid;
};

/** Edificios, canchas, troncos, arbustos, quioscos, monumentos y muro: lo que nadie debe atravesar. */
function collectObstacles(scene: Scene): Obstacles {
  const areas = scene.areas
    .filter((area) => (area.kind === 'building' || area.kind === 'court') && isDrawn(area, scene))
    .map((area) => ({ id: area.id, ring: area.ring, margin: area.kind === 'court' ? 1.2 : bodyClearance }));
  const areaGrid = new Grid(12);
  areas.forEach(({ ring, margin }, index) => {
    const xs = ring.map(([x]) => x);
    const ys = ring.map(([, y]) => y);
    areaGrid.add(index, Math.min(...xs) - margin, Math.min(...ys) - margin, Math.max(...xs) + margin, Math.max(...ys) + margin);
  });
  const solids: { at: Point; radius: number }[] = [
    ...[...scene.trees, ...scene.walkway].map(({ position, radius, shrub }) => ({
      at: position, radius: shrub ? radius * 0.85 + 0.3 : 0.85,
    })),
    { at: toWorld(closedKiosk.position), radius: 2 },
    { at: toWorld(walkwayKiosk.position), radius: 1.8 },
    { at: toWorld(courtyardShrine), radius: 1 },
    { at: toWorld(virginShrine.position), radius: 1.3 },
    { at: toWorld(drinkingFountain.position), radius: 0.9 },
    { at: toWorld(busStop), radius: 3 },
    ...(scene.medicine ? [{ at: scene.medicine.kiosk, radius: 1.6 }, { at: scene.medicine.bust, radius: 1.2 }] : []),
    ...(scene.courtyard ? [
      ...scene.courtyard.benches.map(({ position }) => ({ at: position, radius: 1 })),
      { at: scene.courtyard.lamp, radius: 0.5 },
    ] : []),
    ...(scene.plaza ? [{ at: scene.plaza.center, radius: 4 }] : []),
  ];
  const solidGrid = new Grid(8);
  solids.forEach(({ at: [x, y], radius }, index) => solidGrid.add(index, x - radius, y - radius, x + radius, y + radius));
  const wallGrid = new Grid(12);
  scene.perimeterWall.forEach(({ a, b }, index) => {
    wallGrid.add(index, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));
  });
  return { areas, areaGrid, solids, solidGrid, wall: scene.perimeterWall, wallGrid };
}

function nearRing(point: Point, ring: readonly Point[], margin: number): boolean {
  if (pointInRing(point, ring)) return true;
  if (margin <= 0) return false;
  for (let index = 0; index < ring.length; index++) {
    const near = closestPointOnSegment(point, ring[index], ring[(index + 1) % ring.length]);
    if (distance(point, near) < margin) return true;
  }
  return false;
}

/** Un punto donde no cabe una persona: dentro o al lado de un edificio o cancha, o sobre un objeto sólido. */
function isBlocked(obstacles: Obstacles, point: Point): boolean {
  for (const index of obstacles.areaGrid.at(point)) {
    const { ring, margin } = obstacles.areas[index];
    if (nearRing(point, ring, margin)) return true;
  }
  for (const index of obstacles.solidGrid.at(point)) {
    const { at, radius } = obstacles.solids[index];
    if (distance(point, at) < radius) return true;
  }
  return false;
}

function crossesWall(obstacles: Obstacles, a: Point, b: Point): boolean {
  const reach = distance(a, b) / 2 + 0.5;
  for (const index of obstacles.wallGrid.near(lerp(a, b, 0.5), reach)) {
    const piece = obstacles.wall[index];
    if (segmentsCross(a, b, piece.a, piece.b)) return true;
  }
  return false;
}

function segmentsCross(p: Point, q: Point, a: Point, b: Point): boolean {
  const d = (q[0] - p[0]) * (b[1] - a[1]) - (q[1] - p[1]) * (b[0] - a[0]);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / d;
  const u = ((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/** Tramo recto transitable: sin obstáculos cada 0,4 m y sin cruzar el muro. */
function clearWalk(obstacles: Obstacles, a: Point, b: Point): boolean {
  const steps = Math.max(1, Math.ceil(distance(a, b) / sampleStep));
  for (let step = 0; step <= steps; step++) {
    if (isBlocked(obstacles, lerp(a, b, step / steps))) return false;
  }
  return !crossesWall(obstacles, a, b);
}

/** El tramo admite caminar a `offset` metros de su eje en ambos sentidos. */
function clearOffset(obstacles: Obstacles, a: Point, b: Point, offset: number): boolean {
  const length = distance(a, b);
  const [nx, ny] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  for (const side of offset ? [1, -1] : [0]) {
    const shift = side * offset;
    const sa: Point = [a[0] + nx * shift, a[1] + ny * shift];
    const sb: Point = [b[0] + nx * shift, b[1] + ny * shift];
    if (!clearWalk(obstacles, sa, sb)) return false;
  }
  return true;
}

function eachSegment(points: readonly Point[], visit: (a: Point, b: Point) => void) {
  for (let index = 1; index < points.length; index++) visit(points[index - 1], points[index]);
}

/**
 * Red peatonal: senderos OSM, vías internas de servicio por su borde y pasos dibujados (sin los deportivos,
 * que usan los equipos). Cada tramo guarda el desvío lateral que admite y se descarta si no queda libre. Las
 * líneas se unen donde se cruzan, los extremos sueltos se enganchan al tramo más cercano y se añaden atajos
 * cortos por suelo abierto; queda solo el componente principal.
 */
function buildNetwork(scene: Scene, obstacles: Obstacles, extra: readonly (readonly Point[])[]): Network {
  const nodes: Point[] = [];
  const keys = new Map<string, number>();
  const node = (point: Point) => {
    const key = `${Math.round(point[0] * 100)},${Math.round(point[1] * 100)}`;
    let id = keys.get(key);
    if (id === undefined) {
      id = nodes.length;
      nodes.push(point);
      keys.set(key, id);
    }
    return id;
  };
  const segments: Segment[] = [];
  const add = (a: Point, b: Point, offsets: readonly number[], weight: number) => {
    const length = distance(a, b);
    if (length < 0.05) return;
    const offset = offsets.find((candidate) => clearOffset(obstacles, a, b, candidate));
    if (offset === undefined) return;
    const [ia, ib] = [node(a), node(b)];
    if (ia !== ib) segments.push({ a: ia, b: ib, offset, length, cost: length * weight });
  };
  for (const street of scene.streets) {
    const road = street.kind === 'road';
    if (road && !roadHighways.has(street.highway)) continue;
    eachSegment(street.points, (a, b) => {
      if (pointInRing(lerp(a, b, 0.5), scene.campus.ring)) add(a, b, road ? roadOffsets : pathOffsets, road ? 1.3 : 1);
    });
  }
  for (const passage of scene.passages) {
    if (passage.id.startsWith('paso-deportivo') || passage.id === 'paso-porton-coliseo') continue;
    eachSegment(passage.points, (a, b) => add(a, b, pathOffsets, 1));
  }
  for (const line of extra) eachSegment(line, (a, b) => add(a, b, pathOffsets, 1.15));

  // Cruces sin nodo común: un sendero que atraviesa una vía o un paso dibujado se une a él en el cruce.
  const grid = segmentGrid(nodes, segments);
  const crossings = new Map<number, Cut[]>();
  segments.forEach((segment, index) => {
    const [p, q] = [nodes[segment.a], nodes[segment.b]];
    for (const other of grid.near(lerp(p, q, 0.5), segment.length / 2 + 1)) {
      const peer = segments[other];
      if (other <= index || [peer.a, peer.b].some((id) => id === segment.a || id === segment.b)) continue;
      const hit = meeting(p, q, nodes[peer.a], nodes[peer.b], segment.length, peer.length);
      if (!hit) continue;
      const id = hit.t <= 0 ? segment.a : hit.t >= 1 ? segment.b : hit.u <= 0 ? peer.a : hit.u >= 1 ? peer.b : node(hit.point);
      if (hit.t > 0 && hit.t < 1) cutAt(crossings, index, hit.t, id);
      if (hit.u > 0 && hit.u < 1) cutAt(crossings, other, hit.u, id);
    }
  });
  applyCuts(nodes, segments, crossings);

  // Extremos sueltos: los pasos dibujados no comparten nodos con OSM.
  const degree = new Array<number>(nodes.length).fill(0);
  for (const { a, b } of segments) {
    degree[a]++;
    degree[b]++;
  }
  const near = segmentGrid(nodes, segments);
  const cuts = new Map<number, Cut[]>();
  const links: [number, number][] = [];
  for (let id = 0; id < degree.length; id++) {
    if (degree[id] !== 1) continue;
    let best: { gap: number; segment: number; t: number; point: Point } | undefined;
    for (const index of near.near(nodes[id], snapReach)) {
      const segment = segments[index];
      if (segment.a === id || segment.b === id) continue;
      const point = closestPointOnSegment(nodes[id], nodes[segment.a], nodes[segment.b]);
      const gap = distance(point, nodes[id]);
      if (gap > snapReach || (best && gap >= best.gap) || !clearWalk(obstacles, nodes[id], point)) continue;
      best = { gap, segment: index, t: distance(nodes[segment.a], point) / segment.length, point };
    }
    if (!best) continue;
    const { segment, t, point } = best;
    if (t * segments[segment].length < 0.3 || (1 - t) * segments[segment].length < 0.3) {
      links.push([id, t < 0.5 ? segments[segment].a : segments[segment].b]);
      continue;
    }
    const joint = node(point);
    cutAt(cuts, segment, t, joint);
    links.push([id, joint]);
  }
  applyCuts(nodes, segments, cuts);
  for (const [a, b] of links) {
    const length = distance(nodes[a], nodes[b]);
    if (length > 0.01) segments.push({ a, b, offset: 0, length, cost: length * 1.15 });
  }
  addShortcuts(nodes, segments, obstacles);
  // Solo la red principal: un tramo aislado no lleva a ninguna parte.
  const root = nodes.map((_, id) => id);
  const find = (id: number): number => {
    while (root[id] !== id) id = root[id] = root[root[id]];
    return id;
  };
  for (const { a, b } of segments) root[find(a)] = find(b);
  const sizes = new Map<number, number>();
  for (const { a } of segments) sizes.set(find(a), (sizes.get(find(a)) ?? 0) + 1);
  const main = [...sizes].reduce((best, entry) => (entry[1] > best[1] ? entry : best), [-1, 0])[0];
  const kept = segments.filter(({ a }) => find(a) === main);
  const adjacency = nodes.map((): number[] => []);
  kept.forEach(({ a, b }, index) => {
    adjacency[a].push(index);
    adjacency[b].push(index);
  });
  return { nodes, segments: kept, adjacency };
}

type Cut = { t: number; node: number };

/**
 * Atajos por suelo abierto entre caminos a menos de 12 m que la red solo une con un rodeo de más del triple
 * (más 20 m), si el paso queda libre. Así se llega, por ejemplo, de la vía del borde sur a los senderos.
 */
function addShortcuts(nodes: readonly Point[], segments: Segment[], obstacles: Obstacles) {
  const adjacency = new Map<number, number[]>();
  const connect = (index: number) => {
    for (const id of [segments[index].a, segments[index].b]) {
      const list = adjacency.get(id);
      if (list) list.push(index);
      else adjacency.set(id, [index]);
    }
  };
  segments.forEach((_, index) => connect(index));
  const ids = [...adjacency.keys()];
  const grid = new Grid(shortcutReach);
  for (const id of ids) grid.add(id, nodes[id][0], nodes[id][1], nodes[id][0], nodes[id][1]);
  const pairs: { a: number; b: number; gap: number }[] = [];
  for (const a of ids) {
    for (const b of grid.near(nodes[a], shortcutReach)) {
      const gap = distance(nodes[a], nodes[b]);
      if (b > a && gap > 0.3 && gap <= shortcutReach) pairs.push({ a, b, gap });
    }
  }
  pairs.sort((left, right) => left.gap - right.gap || left.a - right.a || left.b - right.b);
  // Costo por la red hasta `limit`, sin pasar de él.
  const reaches = (from: number, to: number, limit: number) => {
    const cost = new Map<number, number>([[from, 0]]);
    const open = [from];
    while (open.length) {
      let best = 0;
      for (let index = 1; index < open.length; index++) if (cost.get(open[index])! < cost.get(open[best])!) best = index;
      const id = open.splice(best, 1)[0];
      if (id === to) return true;
      for (const index of adjacency.get(id) ?? []) {
        const segment = segments[index];
        const next = segment.a === id ? segment.b : segment.a;
        const value = cost.get(id)! + segment.cost;
        if (value > limit || value >= (cost.get(next) ?? Infinity)) continue;
        if (!cost.has(next)) open.push(next);
        cost.set(next, value);
      }
    }
    return false;
  };
  for (const { a, b, gap } of pairs) {
    if (reaches(a, b, gap * 3 + 20) || !clearWalk(obstacles, nodes[a], nodes[b])) continue;
    segments.push({ a, b, offset: 0, length: gap, cost: gap * 1.15 });
    connect(segments.length - 1);
  }
}

function cutAt(cuts: Map<number, Cut[]>, segment: number, t: number, node: number) {
  const list = cuts.get(segment);
  if (list) list.push({ t, node });
  else cuts.set(segment, [{ t, node }]);
}

/** Parte cada tramo en los nodos indicados, conservando su desvío y su costo por metro. */
function applyCuts(nodes: readonly Point[], segments: Segment[], cuts: ReadonlyMap<number, readonly Cut[]>) {
  for (const [index, list] of cuts) {
    const original = segments[index];
    const chain = [original.a, ...[...list].sort((left, right) => left.t - right.t).map(({ node }) => node), original.b]
      .filter((id, step, all) => step === 0 || id !== all[step - 1]);
    const pieces = chain.slice(1).map((b, step): Segment => {
      const a = chain[step];
      const length = distance(nodes[a], nodes[b]);
      return { a, b, offset: original.offset, length, cost: original.cost * length / original.length };
    }).filter(({ length }) => length > 0.01);
    if (!pieces.length) continue;
    segments[index] = pieces[0];
    segments.push(...pieces.slice(1));
  }
}

/**
 * Encuentro de dos tramos: cruce propio o extremo de uno sobre el otro (a menos de 5 cm). `t` y `u` valen
 * 0 o 1 cuando el encuentro está en un extremo.
 */
function meeting(p: Point, q: Point, a: Point, b: Point, lengthPQ: number, lengthAB: number) {
  const d = (q[0] - p[0]) * (b[1] - a[1]) - (q[1] - p[1]) * (b[0] - a[0]);
  if (Math.abs(d) < 1e-9) return undefined;
  let t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / d;
  let u = ((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / d;
  const snap = (value: number, length: number) => (value * length < 0.05 ? 0 : (1 - value) * length < 0.05 ? 1 : value);
  if (t < -0.05 / lengthPQ || t > 1 + 0.05 / lengthPQ || u < -0.05 / lengthAB || u > 1 + 0.05 / lengthAB) return undefined;
  t = Math.max(0, Math.min(1, snap(t, lengthPQ)));
  u = Math.max(0, Math.min(1, snap(u, lengthAB)));
  if ((t === 0 || t === 1) && (u === 0 || u === 1)) return undefined;
  return { t, u, point: lerp(p, q, t) };
}

function segmentGrid(nodes: readonly Point[], segments: readonly Segment[]) {
  const grid = new Grid(16);
  segments.forEach(({ a, b }, index) => {
    const [pa, pb] = [nodes[a], nodes[b]];
    grid.add(index, Math.min(pa[0], pb[0]), Math.min(pa[1], pb[1]), Math.max(pa[0], pb[0]), Math.max(pa[1], pb[1]));
  });
  return grid;
}

/** Tramos de la red a menos de `reach` metros, del más cercano al más lejano. */
function nearbyAttachments(network: Network, grid: Grid, point: Point, reach: number) {
  const found: (Attach & { gap: number })[] = [];
  for (const index of grid.near(point, reach)) {
    const { a, b, length } = network.segments[index];
    const near = closestPointOnSegment(point, network.nodes[a], network.nodes[b]);
    const gap = distance(point, near);
    if (gap <= reach) found.push({ segment: index, point: near, t: distance(network.nodes[a], near) / length, gap });
  }
  return found.sort((left, right) => left.gap - right.gap);
}

type Tree = { cost: Float64Array; previous: Int32Array; via: Int32Array };

/** Dijkstra con montículo binario desde un punto enganchado a la red. */
function growTree(network: Network, from: Attach): Tree {
  const count = network.nodes.length;
  const cost = new Float64Array(count).fill(Infinity);
  const previous = new Int32Array(count).fill(-1);
  const via = new Int32Array(count).fill(-1);
  const heap: [number, number][] = [];
  const push = (item: [number, number]) => {
    heap.push(item);
    let index = heap.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heap[parent][0] <= heap[index][0]) break;
      [heap[parent], heap[index]] = [heap[index], heap[parent]];
      index = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < heap.length && heap[left][0] < heap[smallest][0]) smallest = left;
        if (right < heap.length && heap[right][0] < heap[smallest][0]) smallest = right;
        if (smallest === index) break;
        [heap[smallest], heap[index]] = [heap[index], heap[smallest]];
        index = smallest;
      }
    }
    return top;
  };
  const start = network.segments[from.segment];
  for (const [id, share] of [[start.a, from.t], [start.b, 1 - from.t]] as const) {
    const value = start.cost * share;
    if (value < cost[id]) {
      cost[id] = value;
      via[id] = from.segment;
      push([value, id]);
    }
  }
  while (heap.length) {
    const [value, id] = pop();
    if (value > cost[id]) continue;
    for (const index of network.adjacency[id]) {
      const segment = network.segments[index];
      const next = segment.a === id ? segment.b : segment.a;
      const candidate = value + segment.cost;
      if (candidate >= cost[next]) continue;
      cost[next] = candidate;
      previous[next] = id;
      via[next] = index;
      push([candidate, next]);
    }
  }
  return { cost, previous, via };
}

/** Costo por la red entre dos enganches (Infinity si no se alcanzan). */
function costBetween(network: Network, tree: Tree, from: Attach, to: Attach) {
  const end = network.segments[to.segment];
  if (from.segment === to.segment) return end.cost * Math.abs(to.t - from.t);
  return Math.min(tree.cost[end.a] + end.cost * to.t, tree.cost[end.b] + end.cost * (1 - to.t));
}

/** Camino por la red entre dos enganches, con el desvío lateral de cada tramo. */
function pathBetween(network: Network, tree: Tree, from: Attach, to: Attach) {
  const end = network.segments[to.segment];
  if (from.segment === to.segment) return { points: [from.point, to.point], offsets: [end.offset] };
  if (!Number.isFinite(costBetween(network, tree, from, to))) return undefined;
  let current = tree.cost[end.a] + end.cost * to.t <= tree.cost[end.b] + end.cost * (1 - to.t) ? end.a : end.b;
  const ids = [current];
  const offsets = [end.offset];
  while (tree.previous[current] >= 0) {
    offsets.unshift(network.segments[tree.via[current]].offset);
    current = tree.previous[current];
    ids.unshift(current);
  }
  offsets.unshift(network.segments[tree.via[current]].offset);
  return { points: [from.point, ...ids.map((id) => network.nodes[id]), to.point], offsets };
}

/** Desplaza cada tramo a la derecha del sentido de marcha y une los tramos con inglete. */
function keepRight(points: readonly Point[], offsets: readonly number[]): Point[] {
  const parts: { a: Point; b: Point; d: Point; offset: number; corner: Point }[] = [];
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index - 1], points[index]];
    const length = distance(a, b);
    if (length < 0.02) continue;
    const d: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const offset = offsets[index - 1] ?? 0;
    const shift: Point = [-d[1] * offset, d[0] * offset];
    parts.push({ a: [a[0] + shift[0], a[1] + shift[1]], b: [b[0] + shift[0], b[1] + shift[1]], d, offset, corner: b });
  }
  if (!parts.length) return [...points];
  const result: Point[] = [parts[0].a];
  for (let index = 1; index < parts.length; index++) {
    const [left, right] = [parts[index - 1], parts[index]];
    const cross = left.d[0] * right.d[1] - left.d[1] * right.d[0];
    if (left.offset === right.offset && left.offset > 0 && Math.abs(cross) > 0.05) {
      const s = ((right.a[0] - left.a[0]) * right.d[1] - (right.a[1] - left.a[1]) * right.d[0]) / cross;
      const meet: Point = [left.a[0] + left.d[0] * s, left.a[1] + left.d[1] * s];
      if (distance(meet, left.corner) <= left.offset * 2.5 + 0.3) {
        result.push(meet);
        continue;
      }
    }
    result.push(left.b, right.a);
  }
  result.push(parts.at(-1)!.b);
  return compact(result);
}

type Router = {
  network: Network;
  grid: Grid;
  /** Camino caminable de una parada a otra, de puerta a puerta. */
  leg: (from: CampusStop, to: CampusStop) => readonly Point[] | undefined;
  /** Costo por la red entre dos paradas (Infinity si no hay camino). */
  cost: (from: CampusStop, to: CampusStop) => number;
  /** Camino por la red (sin los tramos de puerta) entre dos enganches. */
  between: (from: Attach, to: Attach) => Point[] | undefined;
};

function makeRouter(network: Network): Router {
  const grid = segmentGrid(network.nodes, network.segments);
  const trees = new Map<string, Tree>();
  const treeFor = (attach: Attach) => {
    const key = `${attach.segment}:${attach.t.toFixed(4)}`;
    let tree = trees.get(key);
    if (!tree) {
      tree = growTree(network, attach);
      trees.set(key, tree);
    }
    return tree;
  };
  const between = (from: Attach, to: Attach) => {
    const path = pathBetween(network, treeFor(from), from, to);
    return path && keepRight(path.points, path.offsets);
  };
  return {
    network, grid, between,
    cost: (from, to) => costBetween(network, treeFor(from.attach), from.attach, to.attach),
    leg: (from, to) => {
      const middle = between(from.attach, to.attach);
      return middle && compact([...from.approach, ...middle, ...[...to.approach].reverse()]);
    },
  };
}

/** Edificios donde la animación hace entrar y salir estudiantes. */
export function studyBuildingIds(): Set<string> {
  const ids = new Set(studyExtras);
  for (const [, osm, name, category] of identifiedFootprints) {
    const id = `osm-way-${osm}`;
    if ((category !== 'Facultad' && category !== 'Académico') || buildingArt[id]?.plan === 'z' || /sin uso/i.test(name)) continue;
    ids.add(id);
  }
  return ids;
}

/**
 * Puerta de animación de una huella: punto a 0,6 m de una fachada con espacio libre delante, unido a la red
 * por suelo abierto. Se prefiere el centro de la cara y el sendero más cercano.
 */
function findDoor(area: Area, part: number, router: Router, obstacles: Obstacles): CampusStop | undefined {
  const { ring } = area;
  let best: (CampusStop & { score: number }) | undefined;
  for (let index = 0; index < ring.length; index++) {
    const [a, b] = [ring[index], ring[(index + 1) % ring.length]];
    const length = distance(a, b);
    if (length < 2.4) continue;
    let normal: Point = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    const middle = lerp(a, b, 0.5);
    if (pointInRing([middle[0] + normal[0] * 0.3, middle[1] + normal[1] * 0.3], ring)) normal = [-normal[0], -normal[1]];
    for (const fraction of [0.5, 0.32, 0.68, 0.18, 0.82]) {
      if (length * Math.min(fraction, 1 - fraction) < 1) continue;
      const base = lerp(a, b, fraction);
      const door: Point = [base[0] + normal[0] * doorGap, base[1] + normal[1] * doorGap];
      const front: Point = [base[0] + normal[0] * 2, base[1] + normal[1] * 2];
      if (isBlocked(obstacles, door) || !clearWalk(obstacles, door, front)) continue;
      for (const attach of nearbyAttachments(router.network, router.grid, door, maxApproach)) {
        const score = attach.gap + (router.network.segments[attach.segment].offset > 0.45 ? 4 : 0)
          + Math.abs(fraction - 0.5) * 2;
        if (best && score >= best.score) break;
        if (!clearWalk(obstacles, door, attach.point)) continue;
        best = {
          id: `${area.id}#${part}`, kind: 'study', buildingId: area.id, door,
          approach: compact([door, attach.point]), attach, score,
        };
        break;
      }
    }
  }
  if (!best) return undefined;
  const { score: _score, ...stop } = best;
  return stop;
}

/** Frente al pasillo de planta baja de cada ala, donde entran los estudiantes de los pabellones. */
function pavilionStops(plan: PavilionPeoplePlan, router: Router, obstacles: Obstacles): CampusStop[] {
  const stops: CampusStop[] = [];
  for (const pavilion of plan.pavilions) {
    for (const wing of ['north', 'south'] as const) {
      const actors = plan.actors.filter((actor) => actor.pavilionId === pavilion.id && actor.wing === wing && actor.kind === 'arrival');
      const actor = actors.find(({ floor }) => floor === 0) ?? actors[0];
      const patio = actor?.daySegments.find(({ stage }) => stage === 'patio')?.path;
      if (!patio || patio.length < 3) continue;
      const [last, before] = [patio.at(-1)!, patio.at(-2)!];
      const door = lerp(last, before, Math.min(0.9, doorGap / Math.max(0.01, distance(last, before))));
      const [attach] = nearbyAttachments(router.network, router.grid, patio[0], 2);
      if (!attach || isBlocked(obstacles, door)) continue;
      stops.push({
        id: `${pavilion.id}#${wing}`, kind: 'pavilion', buildingId: pavilion.id, door,
        approach: compact([door, ...patio.slice(0, -1).reverse(), attach.point]), attach,
      });
    }
  }
  return stops;
}

/** Accesos por los que se entra y se sale del campus a pie. */
function exitStops(router: Router, obstacles: Obstacles, comedor: ComedorFrontage | undefined): CampusStop[] {
  const exits: CampusStop[] = [];
  const footway = (point: Point, reach: number) => nearbyAttachments(router.network, router.grid, point, reach)
    .find(({ segment, point: near }) => router.network.segments[segment].offset <= 0.45 && clearWalk(obstacles, point, near));
  const main = footway(toWorld(entrance), 14);
  if (main) exits.push({ id: 'acceso-principal', kind: 'exit', door: main.point, approach: [main.point], attach: main });
  if (comedor) {
    const [gate] = nearbyAttachments(router.network, router.grid, comedor.gate, 0.05);
    const door = comedor.at(comedor.gateFromEast, 1.7);
    if (gate && clearWalk(obstacles, door, comedor.gate)) {
      exits.push({ id: 'porton-comedor', kind: 'exit', door, approach: compact([door, comedor.gate]), attach: gate });
    }
  }
  const posgrado = toWorld(posgradoGate.position);
  const side = footway(posgrado, 10) ?? nearbyAttachments(router.network, router.grid, posgrado, 10)
    .find(({ point }) => clearWalk(obstacles, posgrado, point));
  if (side) exits.push({ id: 'puerta-posgrado', kind: 'exit', door: side.point, approach: [side.point], attach: side });
  return exits;
}

function walkFrom(path: readonly Point[], startMs: number, speed: number): Walk {
  const length = routeLength(path);
  return {
    startMs, endMs: startMs + length / speed * 1000, path, length,
    stepMs: walkingStepMs * walkingSpeed / speed,
  };
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

/**
 * Estudiantes que van de su facultad a otra, a un pabellón, a la Biblioteca o al acceso, y vuelven. De día no
 * usan el portón del Comedor: por él se sale a la fila del almuerzo.
 */
function planCommuters(study: readonly CampusStop[], visits: readonly CampusStop[], exits: readonly CampusStop[], router: Router) {
  const dayExits = exits.filter(({ id }) => id !== 'porton-comedor');
  const actors: CampusActor[] = [];
  study.forEach((home, index) => {
    const random = createSeed(`campus-people:${home.id}`);
    const speed = 1.45 + random() * 0.3;
    const roll = random();
    const reachable = visits.filter((stop) => stop !== home && stop.buildingId !== home.buildingId)
      .map((stop) => ({ stop, cost: router.cost(home, stop) }))
      .filter(({ cost }) => cost >= 45 && cost <= 240);
    const outside = dayExits.map((stop) => ({ stop, cost: router.cost(home, stop) })).filter(({ cost }) => cost <= 420)
      .sort((left, right) => left.cost - right.cost)[0];
    const pavilions = reachable.filter(({ stop }) => stop.kind === 'pavilion');
    const destination = roll < 0.2 && outside ? outside.stop
      : roll < 0.45 && pavilions.length ? pick(pavilions, random).stop
        : reachable.length ? pick(reachable, random).stop : outside?.stop;
    if (!destination) return;
    const going = router.leg(home, destination);
    const back = router.leg(destination, home);
    if (!going || !back) return;
    const visitMs = (destination.kind === 'exit' ? 40_000 : 25_000) + random() * 30_000;
    const homeMs = 35_000 + random() * 40_000;
    const first = walkFrom(going, 0, speed);
    const second = walkFrom(back, first.endMs + visitMs, speed);
    const cycleMs = second.endMs + homeMs;
    actors.push({
      id: `facultad-${index}`, kind: 'commuter', home: home.id, cycleMs, offsetMs: random() * cycleMs,
      walks: [first, second], night: nightWalk(home, exits, router, random),
    });
  });
  return actors;
}

/** De noche cada cual sale por el acceso más cercano, a paso rápido como en los pabellones. */
function nightWalk(home: CampusStop, exits: readonly CampusStop[], router: Router, random: () => number, delayMs = 0): Walk {
  const nearest = exits.map((stop) => ({ stop, cost: router.cost(home, stop) }))
    .filter(({ cost }) => Number.isFinite(cost)).sort((left, right) => left.cost - right.cost)[0];
  const path = nearest && router.leg(home, nearest.stop);
  return walkFrom(path ?? [home.door], delayMs + Math.round(random() * nightStaggerMs), nightSpeed);
}

/** Grupos de dos o tres estudiantes conversando junto a la puerta, fuera del paso. */
function planGroups(study: readonly CampusStop[], exits: readonly CampusStop[], router: Router, obstacles: Obstacles) {
  const actors: CampusActor[] = [];
  const ordered = [...study].sort((left, right) => left.door[0] - right.door[0] || left.door[1] - right.door[1]);
  const free = (point: Point) => !isBlocked(obstacles, point)
    && nearbyAttachments(router.network, router.grid, point, 1.3).length === 0;
  ordered.forEach((stop, rank) => {
    if (rank % 5 !== 2) return;
    const random = createSeed(`campus-group:${stop.id}`);
    const [door, toward] = [stop.door, stop.approach[1] ?? stop.door];
    const length = distance(door, toward);
    if (length < 2.5) return;
    const d: Point = [(toward[0] - door[0]) / length, (toward[1] - door[1]) / length];
    const size = rank % 2 ? 3 : 2;
    const radius = 0.55;
    for (const side of [1, -1]) {
      const base = lerp(door, toward, Math.min(0.5, 2.2 / length));
      const center: Point = [base[0] - d[1] * side * 1.8, base[1] + d[0] * side * 1.8];
      const angle0 = random() * Math.PI * 2;
      const members = Array.from({ length: size }, (_, member): Point => {
        const angle = angle0 + member * Math.PI * 2 / size;
        return [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius];
      });
      if (!members.every(free) || !free(center) || !clearWalk(obstacles, center, door)) continue;
      const home: CampusStop = { ...stop, door: center, approach: [center, ...stop.approach.slice(1)] };
      members.forEach((position, member) => {
        const delayMs = member * 1400;
        actors.push({
          id: `grupo-${rank}-${member}`, kind: 'group', home: stop.id, cycleMs: 1, offsetMs: 0, walks: [],
          group: {
            center, position, others: members.filter((_, other) => other !== member),
            glanceMs: 4200 + random() * 4800, shiftMs: random() * 9000,
          },
          night: nightWalk({ ...home, approach: [position, center, ...stop.approach.slice(1)] }, exits, router, random, delayMs),
        });
      });
      return;
    }
  });
  return actors;
}

/**
 * Almuerzo: en cada vuelta doce estudiantes salen de facultades y pabellones, cruzan el portón del Comedor y
 * esperan en la vereda. El Comedor recibe a uno cada 6,5 s desde `openMs`; tras comer vuelven a clase o se van
 * por el acceso principal. Cada recorrido cabe entre la vuelta anterior y la siguiente.
 */
function planLunch(
  comedor: ComedorFrontage | undefined, origins: readonly CampusStop[], exits: readonly CampusStop[], router: Router,
): LunchPlan | undefined {
  if (!comedor) return undefined;
  const [gate] = nearbyAttachments(router.network, router.grid, comedor.gate, 0.05);
  if (!gate) return undefined;
  const { at, doorFromEast, gateFromEast } = comedor;
  const head = at(doorFromEast, queueLane);
  const door = at(doorFromEast, 0.35);
  const enter = [head, door];
  const enterLength = distance(head, door);
  // Se entra por el lado este del portón y se sale por el oeste, por fuera de la fila.
  const arrivalTail = [at(gateFromEast - 0.45, queueLane), head];
  const exitTail = [door, at(doorFromEast, exitLane), at(gateFromEast + 0.45, exitLane)];
  const tailLength = routeLength([comedor.gate, ...arrivalTail]);
  const mainExit = exits.find(({ id }) => id === 'acceso-principal');
  const candidates = origins.flatMap((stop) => {
    const middle = router.between(stop.attach, gate);
    if (!middle) return [];
    const route = compact([...stop.approach, ...middle, ...arrivalTail]);
    const walkMs = (routeLength(route) - tailLength) / walkingSpeed * 1000;
    return walkMs <= (stop.kind === 'pavilion' ? 280_000 : 200_000) ? [{ stop, route }] : [];
  });
  const back = (destination: CampusStop) => {
    const middle = router.between(gate, destination.attach);
    return middle && compact([...exitTail, ...middle, ...[...destination.approach].reverse()]);
  };
  const rounds = Array.from({ length: lunchRounds }, (_, round) => {
    const random = createSeed(`comedor:${round}`);
    const pavilions = candidates.filter(({ stop }) => stop.kind === 'pavilion');
    const faculties = candidates.filter(({ stop }) => stop.kind !== 'pavilion');
    const goers: LunchGoer[] = [];
    let previousServe = -Infinity;
    while (goers.length < lunchGoers && (pavilions.length || faculties.length)) {
      const slot = goers.length;
      // Uno de cada cuatro viene de los pabellones.
      const source = slot % 4 === 1 && pavilions.length ? pavilions : faculties.length ? faculties : pavilions;
      const [{ stop, route }] = source.splice(Math.floor(random() * source.length), 1);
      const length = routeLength(route);
      const atGateMs = 12_000 + slot * 3300 + random() * 900;
      const departMs = atGateMs - (length - tailLength) / walkingSpeed * 1000;
      const arriveMs = departMs + length / walkingSpeed * 1000;
      const serveMs = Math.max(previousServe + lunchServeMs, arriveMs + 800, lunchOpenMs);
      const exitMs = serveMs + enterLength / walkingSpeed * 1000 + 45_000 + random() * 30_000;
      const leaves = random() < 0.3 && mainExit ? [mainExit, stop] : [stop];
      const exit = leaves.map(back).find((path) => path
        && exitMs + routeLength(path) / walkingSpeed * 1000 <= lunchPeriodMs * 2 - lunchMarginMs);
      if (!exit || departMs < lunchMarginMs - lunchPeriodMs) continue;
      previousServe = serveMs;
      goers.push({
        slot, departMs, stepMs: walkingStepMs, route, length, serveMs,
        enter, enterLength, exitMs, exit, exitLength: routeLength(exit),
      });
    }
    return goers;
  });
  return {
    periodMs: lunchPeriodMs, startMs: lunchStartMs, openMs: lunchOpenMs, serveMs: lunchServeMs, spacing: queueSpacing,
    head, door, rounds,
  };
}

/** Red peatonal de la animación y obstáculos que la condicionan. */
function campusNetwork(scene: Scene) {
  const obstacles = collectObstacles(scene);
  return { obstacles, network: buildNetwork(scene, obstacles, [comedorApproach.map(toWorld)]) };
}

export function prepareCampusPeople(scene: Scene, pavilionPlan: PavilionPeoplePlan = preparePavilionPeople(scene)): CampusPeoplePlan {
  const { obstacles, network } = campusNetwork(scene);
  const router = makeRouter(network);
  const targets = studyBuildingIds();
  const parts = new Map<string, number>();
  const study: CampusStop[] = [];
  for (const area of scene.areas) {
    if (area.kind !== 'building' || !targets.has(area.id) || !isDrawn(area, scene)) continue;
    const part = parts.get(area.id) ?? 0;
    parts.set(area.id, part + 1);
    const stop = findDoor(area, part, router, obstacles);
    if (stop) study.push(stop);
  }
  const pavilions = pavilionStops(pavilionPlan, router, obstacles);
  const exits = exitStops(router, obstacles, scene.comedor);
  const commuters = planCommuters(study, [...study, ...pavilions], exits, router);
  const groups = planGroups(study, exits, router, obstacles);
  const actors = [...commuters, ...groups];
  const lunch = planLunch(scene.comedor, [...study, ...pavilions], exits, router);
  const nightExitMs = actors.reduce((latest, { night }) => Math.max(latest, night.endMs), 0);
  return { stops: [...study, ...pavilions, ...exits], actors, lunch, nightExitMs };
}

/** Todos los IDs que puede dibujar `campusPeopleFrame`, para preparar sus paletas. */
export function campusPersonIds(plan: CampusPeoplePlan): string[] {
  const ids = plan.actors.map(({ id }) => id);
  plan.lunch?.rounds.forEach((round, variant) => round.forEach((_, slot) => ids.push(`comedor-${variant}-${slot}`)));
  return ids;
}

function poseOnWalk(id: string, walk: Walk, time: number, activity: CampusActivity = 'walking'): CampusPersonPose | undefined {
  const sample = samplePath(walk.path, (time - walk.startMs) / (walk.endMs - walk.startMs || 1) * walk.length);
  if (!sample) return undefined;
  return { id, point: sample.position, tangent: unit(sample.tangent), phase: walkPhase(time, walk.stepMs), activity };
}

function unit([x, y]: Point): Point {
  const length = Math.hypot(x, y);
  return length > 1e-6 ? [x / length, y / length] : [1, 0];
}

function groupPose(actor: CampusActor, group: Group, time: number): CampusPersonPose {
  // Cada tanto mira a otro integrante en vez del centro del grupo.
  const turn = Math.floor((time + group.shiftMs) / group.glanceMs);
  const target = turn % 3 === 2 ? group.others[turn % group.others.length] : group.center;
  return {
    id: actor.id, point: group.position, phase: 0, activity: 'standing',
    tangent: unit([target[0] - group.position[0], target[1] - group.position[1]]),
  };
}

function lunchPose(id: string, goer: LunchGoer, previous: readonly LunchGoer[], plan: LunchPlan, time: number): CampusPersonPose | undefined {
  if (time < goer.departMs) return undefined;
  if (time < goer.serveMs) {
    const walked = (time - goer.departMs) / 1000 * walkingSpeed;
    let admitted = 0;
    let advancing = false;
    for (const ahead of previous) {
      const progress = (time - ahead.serveMs) / lunchAdvanceMs;
      admitted += Math.max(0, Math.min(1, progress));
      if (progress > 0 && progress < 1) advancing = true;
    }
    const target = goer.length - (goer.slot - admitted) * plan.spacing;
    const along = Math.min(walked, target);
    const sample = samplePath(goer.route, along);
    if (!sample) return undefined;
    const moving = walked < target - 0.01 || advancing;
    return {
      id, point: sample.position, tangent: unit(sample.tangent),
      phase: moving ? walkPhase(time, goer.stepMs) : 0, activity: moving && walked < target - 0.01 ? 'walking' : 'queue',
    };
  }
  const enterEnd = goer.serveMs + goer.enterLength / walkingSpeed * 1000;
  if (time < enterEnd) {
    return poseOnWalk(id, { startMs: goer.serveMs, endMs: enterEnd, path: goer.enter, length: goer.enterLength, stepMs: goer.stepMs }, time);
  }
  const exitEnd = goer.exitMs + goer.exitLength / walkingSpeed * 1000;
  if (time < goer.exitMs || time >= exitEnd) return undefined;
  return poseOnWalk(id, { startMs: goer.exitMs, endMs: exitEnd, path: goer.exit, length: goer.exitLength, stepMs: goer.stepMs }, time);
}

/** Vuelta del almuerzo en curso y las vecinas: se sale antes de que abra y se vuelve después. */
export function lunchRoundAt(plan: LunchPlan, elapsedMs: number) {
  const shifted = elapsedMs - plan.startMs;
  const index = Math.floor(shifted / plan.periodMs);
  return { index, time: shifted - index * plan.periodMs };
}

export function campusPeopleFrame(
  plan: CampusPeoplePlan, elapsedMs: number, theme: 'day' | 'night', nightElapsedMs: number, weather: Weather = 'despejado',
): CampusPersonPose[] {
  const speed = weatherSpeedScale(weather);
  const effectiveElapsed = elapsedMs * speed;
  const effectiveNight = nightElapsedMs * speed;
  const people: CampusPersonPose[] = [];
  if (theme === 'night') {
    const time = Math.max(0, effectiveNight);
    if (time >= plan.nightExitMs) return people;
    for (const actor of plan.actors) {
      if (time < actor.night.startMs || time >= actor.night.endMs) continue;
      const pose = poseOnWalk(actor.id, actor.night, time);
      if (pose) people.push(pose);
    }
    return people;
  }
  for (const actor of plan.actors) {
    if (actor.group) {
      if (weather === 'lluvia') continue;
      people.push(groupPose(actor, actor.group, effectiveElapsed));
      continue;
    }
    if (!campusPeopleVisibleInWeather(actor.id, weather)) continue;
    const local = ((effectiveElapsed + actor.offsetMs) % actor.cycleMs + actor.cycleMs) % actor.cycleMs;
    const walk = actor.walks.find(({ startMs, endMs }) => local >= startMs && local < endMs);
    const pose = walk && poseOnWalk(actor.id, walk, local);
    if (pose) people.push(pose);
  }
  const lunch = plan.lunch;
  if (lunch?.rounds.length) {
    const { index, time } = lunchRoundAt(lunch, effectiveElapsed);
    for (const shift of [-1, 0, 1]) {
      const round = index + shift;
      const variant = ((round % lunch.rounds.length) + lunch.rounds.length) % lunch.rounds.length;
      const goers = lunch.rounds[variant];
      const local = time - shift * lunch.periodMs;
      goers.forEach((goer, slot) => {
        const pose = lunchPose(`comedor-${variant}-${slot}`, goer, goers.slice(0, slot), lunch, local);
        if (pose) people.push(pose);
      });
    }
  }
  return people;
}
