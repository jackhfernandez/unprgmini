import type { Point } from '../domain/campus.ts';
import { closestPointOnSegment, orientationCount, pointInRing, project } from './projection.ts';
import { bitmapFrame, sideFade, silhouette, streetStyle, veilAlpha, verticalFade, type BuildingSilhouette, type PaintItem, type Scene, type Theme } from './scene.ts';
import { offsetPolyline } from './sprites.ts';

/**
 * Casas y edificios de relleno en las calles de Lambayeque que rodean el campus. Son ambientación: se
 * reparten a lo largo de los ejes de OSM con una semilla fija y no corresponden a construcciones reales.
 */
export type House = {
  /** Frente izquierdo, frente derecho, fondo derecho y fondo izquierdo, vistos desde la calle. */
  ring: readonly [Point, Point, Point, Point];
  floors: number;
  height: number;
  /** Índice de color de fachada, sin significado. */
  tone: number;
  tank: boolean;
};

/** Casas contiguas de una misma acera; comparten profundidad para abaratar el orden de pintado. */
export type HouseRow = {
  id: string;
  houses: readonly House[];
  outline: readonly Point[];
  /** Vereda y suelo de los lotes, pintados debajo de los volúmenes. */
  ground: readonly Point[];
  /** Unitario a lo largo de la calle, de la primera casa a la última. */
  along: Point;
};

type HouseStreet = { points: readonly Point[]; halfWidth: number; primary: boolean; /** Una de las dos calzadas de la Panamericana. */ carriageway: boolean };

const houseTones = 8;
const floorHeight = 2.9;
const parapet = 0.6;
const sidewalk = 1.5;
const rowLimit = 6;
/** Hasta dónde se puebla, en metros desde el campus o un lugar detallado. */
const reach = 150;

function randomFrom(text: string) {
  let state = 2166136261;
  for (let index = 0; index < text.length; index++) state = Math.imul(state ^ text.charCodeAt(index), 16777619);
  return () => {
    state = state + 0x6d2b79f5 | 0;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0;
}

/** Dos polígonos simples se pisan si algún borde se cruza o uno contiene al otro. */
export function ringsOverlap(a: readonly Point[], b: readonly Point[]): boolean {
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      if (crosses(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true;
    }
  }
  return pointInRing(a[0], b) || pointInRing(b[0], a);
}

/** Dos rectángulos se pisan si ningún lado los separa. Mucho más barato que `ringsOverlap` para miles de lotes. */
function boxesOverlap(a: readonly Point[], b: readonly Point[]): boolean {
  for (const ring of [a, b]) {
    for (let index = 0; index < Math.min(2, ring.length - 1); index++) {
      const nx = ring[index][1] - ring[index + 1][1];
      const ny = ring[index + 1][0] - ring[index][0];
      let [minA, maxA, minB, maxB] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const [x, y] of a) {
        const value = x * nx + y * ny;
        if (value < minA) minA = value;
        if (value > maxA) maxA = value;
      }
      for (const [x, y] of b) {
        const value = x * nx + y * ny;
        if (value < minB) minB = value;
        if (value > maxB) maxB = value;
      }
      if (maxA <= minB || maxB <= minA) return false;
    }
  }
  return true;
}

type Bounds = [number, number, number, number];
const boundsOf = (ring: readonly Point[], pad = 0): Bounds => {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of ring) {
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return [left - pad, top - pad, right + pad, bottom + pad];
};

/** Rejilla de obstáculos: evita comparar cada lote con todo el barrio. */
function obstacleGrid(cell = 40) {
  const cells = new Map<number, { ring: readonly Point[]; bounds: Bounds; solid: boolean }[]>();
  const visit = ([left, top, right, bottom]: Bounds, use: (key: number) => boolean | void) => {
    for (let x = Math.floor(left / cell); x <= Math.floor(right / cell); x++) {
      for (let y = Math.floor(top / cell); y <= Math.floor(bottom / cell); y++) if (use(x * 4096 + y)) return true;
    }
    return false;
  };
  return {
    /** `solid` marca un lote cuyo borde ya cubren otros obstáculos: basta mirar si contiene la huella. */
    add(ring: readonly Point[], solid = false) {
      const entry = { ring, bounds: boundsOf(ring), solid };
      visit(entry.bounds, (key) => {
        const list = cells.get(key);
        if (list) list.push(entry);
        else cells.set(key, [entry]);
      });
    },
    hits(ring: readonly Point[]) {
      const box = boundsOf(ring);
      return visit(box, (key) => cells.get(key)?.some(({ ring: other, bounds, solid }) =>
        bounds[0] < box[2] && bounds[2] > box[0] && bounds[1] < box[3] && bounds[3] > box[1]
        && (solid ? pointInRing(ring[0], other) : boxesOverlap(ring, other))) ?? false);
    },
  };
}

/** Rectángulo alrededor de un tramo, alargado `half` en las puntas para cubrir los cruces. */
function corridor(a: Point, b: Point, half: number): Point[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [ux, uy] = [(b[0] - a[0]) / length * half, (b[1] - a[1]) / length * half];
  return [[a[0] - ux - uy, a[1] - uy + ux], [b[0] + ux - uy, b[1] + uy + ux], [b[0] + ux + uy, b[1] + uy - ux], [a[0] - ux + uy, a[1] - uy - ux]];
}

function placeHouses({ streets, paths, campus, reserved, inside }: {
  streets: readonly HouseStreet[];
  /** Senderos y plazas peatonales que se dejan libres. */
  paths: readonly (readonly Point[])[];
  campus: readonly Point[];
  /** Lotes de los lugares dibujados con detalle. */
  reserved: readonly (readonly Point[])[];
  /** Si una construcción de esa huella y altura cabe en los límites del mapa. */
  inside: (ring: readonly Point[], height: number) => boolean;
}): HouseRow[] {
  const blocked = obstacleGrid();
  for (const { points, halfWidth } of streets) {
    for (let index = 1; index < points.length; index++) blocked.add(corridor(points[index - 1], points[index], halfWidth + sidewalk - 0.2));
  }
  for (const points of paths) {
    for (let index = 1; index < points.length; index++) blocked.add(corridor(points[index - 1], points[index], 3));
  }
  // El margen deja la vereda propia de cada lugar y evita apoyar casas contra el muro del campus.
  // Frente a esos lugares, a menos de 30 m, el barrio se queda bajo.
  const lowRise = obstacleGrid();
  for (const [rings, margin] of [[reserved, 5], [[campus], 6]] as const) {
    for (const ring of rings) {
      blocked.add(ring, true);
      ring.forEach((point, index) => {
        const next = ring[(index + 1) % ring.length];
        blocked.add(corridor(point, next, margin));
        lowRise.add(corridor(point, next, 30));
      });
    }
  }

  // El separador entre las dos calzadas de la Panamericana queda libre.
  const carriageways = streets.filter(({ carriageway }) => carriageway);
  const beside = obstacleGrid();
  for (const { points } of carriageways) {
    for (let index = 1; index < points.length; index++) beside.add(corridor(points[index - 1], points[index], 45));
  }
  const inMedian = (point: Point) => {
    if (!beside.hits([point])) return false;
    const near = carriageways.flatMap(({ points }) => {
      let best: Point | undefined;
      let distance = 45;
      for (let index = 1; index < points.length; index++) {
        const [x, y] = closestPointOnSegment(point, points[index - 1], points[index]);
        const span = Math.hypot(x - point[0], y - point[1]);
        if (span < distance) [best, distance] = [[(x - point[0]) / span, (y - point[1]) / span], span];
      }
      return best ? [best] : [];
    });
    return near.some((a, index) => near.slice(index + 1).some((b) => a[0] * b[0] + a[1] * b[1] < -0.5));
  };

  // Solo se puebla lo cercano. La respuesta se guarda por cuadros de 12 m: basta para decidir dónde acaba el barrio.
  const landmarks = [campus, ...reserved].map((ring) => ({ ring, bounds: boundsOf(ring, reach) }));
  const known = new Map<number, boolean>();
  const isNear = ([x, y]: Point) => {
    const [column, line] = [Math.round(x / 12), Math.round(y / 12)];
    const key = column * 4096 + line;
    let near = known.get(key);
    if (near === undefined) {
      const spot: Point = [column * 12, line * 12];
      near = landmarks.some(({ ring, bounds: [left, top, right, bottom] }) => spot[0] > left && spot[0] < right && spot[1] > top && spot[1] < bottom && ring.some((a, index) => {
        const [cx, cy] = closestPointOnSegment(spot, a, ring[(index + 1) % ring.length]);
        return Math.hypot(cx - spot[0], cy - spot[1]) < reach;
      }));
      known.set(key, near);
    }
    return near;
  };

  const rows: HouseRow[] = [];
  // Las avenidas primero: sus lotes ocupan las esquinas.
  const ordered = streets.map((street, index) => ({ street, index })).sort((a, b) => Number(b.street.primary) - Number(a.street.primary) || a.index - b.index);
  for (const { street, index: streetIndex } of ordered) {
    for (let step = 1; step < street.points.length; step++) {
      const a = street.points[step - 1];
      const b = street.points[step];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 6) continue;
      const along: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
      for (const side of [1, -1]) {
        const random = randomFrom(`${streetIndex}:${step}:${side}`);
        const out: Point = [-along[1] * side, along[0] * side];
        const front = street.halfWidth + sidewalk;
        const at = (s: number, v: number): Point => [a[0] + along[0] * s + out[0] * v, a[1] + along[1] * s + out[1] * v];
        let current: { house: House; from: number; to: number; depth: number }[] = [];
        const close = () => {
          if (current.length) {
            const from = current[0].from;
            const to = current.at(-1)!.to;
            const deepest = Math.max(...current.map(({ depth }) => depth));
            rows.push({
              id: `casas-${rows.length}`, along, houses: current.map(({ house }) => house),
              outline: [at(from, front), at(to, front), ...current.slice().reverse().flatMap((lot) => [at(lot.to, front + lot.depth), at(lot.from, front + lot.depth)])],
              ground: [at(from - 0.6, street.halfWidth), at(to + 0.6, street.halfWidth), at(to + 0.6, front + deepest + 0.6), at(from - 0.6, front + deepest + 0.6)],
            });
          }
          current = [];
        };
        for (let s = 0; s < length - 5;) {
          // Si no cabe el lote más chico, tampoco los demás.
          if (!isNear(at(s, front)) || blocked.hits([at(s + 0.05, front), at(s + 5.95, front), at(s + 5.95, front + 7), at(s + 0.05, front + 7)]) || !inside([at(s, front)], floorHeight)) {
            close();
            s += 2;
            continue;
          }
          const wanted = street.primary ? 8.5 + random() * 6 : 6.5 + random() * 4.5;
          const wantedDepth = 11 + random() * 5;
          const chance = random();
          const tone = Math.floor(random() * houseTones);
          const tank = random() < 0.22;
          let placed = false;
          for (const [width, depth] of [[wanted, wantedDepth], [wanted, 9.5], [6, 9.5], [6, 7]]) {
            if (s + width > length) continue;
            const ring: [Point, Point, Point, Point] = [at(s, front), at(s + width, front), at(s + width, front + depth), at(s, front + depth)];
            const tall = street.primary ? (chance < 0.3 ? 1 : chance < 0.72 ? 2 : chance < 0.93 ? 3 : 4) : chance < 0.42 ? 1 : chance < 0.9 ? 2 : 3;
            const floors = tall > 2 && lowRise.hits([at(s + width / 2, front)]) ? 2 : tall;
            const height = floors * floorHeight + parapet;
            // Cinco centímetros hacia adentro: las casas vecinas comparten medianera sin contar como choque.
            const probe = [at(s + 0.05, front), at(s + width - 0.05, front), at(s + width - 0.05, front + depth), at(s + 0.05, front + depth)];
            if (blocked.hits(probe) || !inside(ring, height) || inMedian(at(s + width / 2, front + depth / 2))) continue;
            blocked.add(probe);
            current.push({ house: { ring, floors, height, tone, tank }, from: s, to: s + width, depth });
            s += width;
            placed = true;
            break;
          }
          if (!placed) {
            close();
            s += 2;
          } else if (current.length === rowLimit) close();
          // Algún lote sin construir o pasaje entre casas.
          if (placed && random() < 0.05) {
            close();
            s += 4;
          }
        }
        close();
      }
    }
  }
  return rows;
}

/** Contorno en pantalla de una casa con el techo a `height` metros. */
export function houseHull(ring: readonly Point[], height: number, turn: number): Point[] {
  const base = ring.map((point) => project(point, turn));
  const points = [...base, ...base.map(([x, y]): Point => [x, y - height])].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const chain: Point[] = [];
    for (const point of list) {
      while (chain.length > 1) {
        const [p, q] = [chain[chain.length - 2], chain[chain.length - 1]];
        if ((q[0] - p[0]) * (point[1] - p[1]) - (q[1] - p[1]) * (point[0] - p[0]) > 0) break;
        chain.pop();
      }
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return [...half(points), ...half(points.reverse())];
}

// Deja asomar el borde del techo sobre la vereda de un lugar sin contarlo como tapado.
const veilTolerance = 1.2;

/**
 * Una casa cubre un lugar detallado si, desde ese giro, su volumen pisa el suelo del lote. Como las huellas no se
 * tocan, todo el suelo que pisa el volumen queda detrás de ella.
 */
function houseCovers(house: House, turn: number, places: readonly { ring: readonly Point[]; bounds: readonly number[] }[]): boolean {
  const hull = houseHull(house.ring, house.height - veilTolerance, turn);
  const [left, top, right, bottom] = boundsOf(hull);
  return places.some(({ ring, bounds }) => bounds[0] < right && bounds[2] > left && bounds[1] < bottom && bounds[3] > top && ringsOverlap(hull, ring));
}

/** Tramos por donde pasan vehículos, con el ancho de una calzada, como zonas de suelo. */
function routeGrounds(routes: readonly (readonly Point[])[]): Point[][] {
  return routes.flatMap((points) => points.slice(1).map((point, index) => corridor(points[index], point, 3.6)));
}

function projectPlaces(rings: readonly (readonly Point[])[], turn: number) {
  return rings.map((ring) => {
    const projected = ring.map((point) => project(point, turn));
    return { ring: projected, bounds: boundsOf(projected) };
  });
}

type Tones = { wall: string; shade: string; roof: string; deck: string }[];
const walls = ['#e4d8c1', '#dcc7a4', '#ccd3cb', '#dab99f', '#c8d1d4', '#e9e2d5', '#d6c495', '#cba792'];
const mix = (from: string, to: string, amount: number) => `#${[1, 3, 5].map((index) => {
  const [a, b] = [from, to].map((color) => parseInt(color.slice(index, index + 2), 16));
  return Math.round(a + (b - a) * amount).toString(16).padStart(2, '0');
}).join('')}`;
const tonesFor = (veil: string, amount: number): Tones => walls.map((color) => {
  const wall = mix(color, veil, amount);
  return { wall, shade: mix(wall, amount > 0.3 ? '#1d2a32' : '#7d6f60', 0.24), roof: mix(amount > 0.3 ? '#6b6d67' : '#d9cfbc', wall, 0.45), deck: mix(amount > 0.3 ? '#585d5a' : '#c4b8a3', wall, 0.3) };
});
const housePalette = {
  day: { tones: tonesFor('#d8cbb2', 0.18), window: '#7d8582', door: '#8a6f58', tank: '#737b7b', ground: '#cfc2a6', lit: false },
  night: { tones: tonesFor('#33464f', 0.62), window: '#46545a', door: '#46403a', tank: '#2a363c', ground: '#47544f', lit: true },
} as const;
const litWindow = '#c99a62';

const quad = (context: CanvasRenderingContext2D, a: Point, b: Point, c: Point, d: Point, color: string) => {
  context.beginPath();
  context.moveTo(a[0], a[1]);
  context.lineTo(b[0], b[1]);
  context.lineTo(c[0], c[1]);
  context.lineTo(d[0], d[1]);
  context.closePath();
  context.fillStyle = color;
  context.fill();
};

// Los vanos de una cara van en un solo trazo: son miles y rellenarlos uno por uno encarece cada giro.
const fillAll = (context: CanvasRenderingContext2D, shapes: readonly (readonly Point[])[], color: string) => {
  if (!shapes.length) return;
  context.beginPath();
  for (const [first, ...rest] of shapes) {
    context.moveTo(first[0], first[1]);
    for (const [x, y] of rest) context.lineTo(x, y);
    context.closePath();
  }
  context.fillStyle = color;
  context.fill();
};

function paintHouse(context: CanvasRenderingContext2D, house: House, turn: number, theme: Theme, detailed: boolean) {
  const palette = housePalette[theme];
  const { wall, shade, roof: rim, deck } = palette.tones[house.tone];
  const base = house.ring.map((point) => project(point, turn));
  const { height, floors } = house;
  const up = ([x, y]: Point, z: number): Point => [x, y - z];
  const area = base.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = base[(index + 1) % 4];
    return sum + x * nextY - y * nextX;
  }, 0);
  for (let index = 0; index < 4; index++) {
    const a = base[index];
    const b = base[(index + 1) % 4];
    if ((b[0] - a[0]) * area >= 0) continue;
    const lit = (b[1] - a[1]) * (b[0] - a[0]) < 0;
    quad(context, a, b, up(b, height), up(a, height), lit ? wall : shade);
    // Solo la fachada y el fondo llevan vanos; los costados son medianeras ciegas.
    if (index % 2) continue;
    const at = (t: number, z: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - z];
    const width = Math.hypot(house.ring[1][0] - house.ring[0][0], house.ring[1][1] - house.ring[0][1]);
    const bays = width > 10.5 ? 3 : 2;
    const panes: Point[][] = [];
    const glowing: Point[][] = [];
    // De lejos la puerta va con las ventanas.
    const doors = detailed ? [] as Point[][] : panes;
    for (let floor = 0; floor < floors; floor++) {
      const low = floor * floorHeight + 1.05;
      const door = index === 0 && floor === 0;
      for (let bay = 0; bay < bays; bay++) {
        const middle = (bay + 0.5) / bays;
        const half = 0.62 / width;
        if (door && bay === house.tone % bays) doors.push([at(middle - half, 0), at(middle + half, 0), at(middle + half, 2.2), at(middle - half, 2.2)]);
        else {
          const glow = palette.lit && (house.tone * 7 + floor * 5 + bay * 3) % 11 < 4;
          (glow ? glowing : panes).push([at(middle - half * 1.3, low), at(middle + half * 1.3, low), at(middle + half * 1.3, low + 1.2), at(middle - half * 1.3, low + 1.2)]);
        }
      }
      if (detailed && floor) quad(context, at(0, floor * floorHeight), at(1, floor * floorHeight), at(1, floor * floorHeight + 0.18), at(0, floor * floorHeight + 0.18), shade);
    }
    fillAll(context, panes, palette.window);
    fillAll(context, glowing, litWindow);
    if (detailed) fillAll(context, doors, palette.door);
  }
  const roof = base.map((point) => up(point, height));
  quad(context, roof[0], roof[1], roof[2], roof[3], rim);
  // Azotea hundida tras el parapeto.
  const [cx, cy] = [(roof[0][0] + roof[2][0]) / 2, (roof[0][1] + roof[2][1]) / 2];
  const inner = roof.map(([x, y]): Point => [cx + (x - cx) * 0.88, cy + (y - cy) * 0.88]);
  quad(context, inner[0], inner[1], inner[2], inner[3], deck);
  if (house.tank && detailed) {
    const [x, y] = [cx + (roof[2][0] - cx) * 0.5, cy + (roof[2][1] - cy) * 0.5];
    context.fillStyle = palette.tank;
    context.beginPath();
    context.ellipse(x, y, 0.75, 0.42, 0, 0, Math.PI * 2);
    context.rect(x - 0.75, y - 1.3, 1.5, 1.3);
    context.fill();
    context.beginPath();
    context.ellipse(x, y - 1.3, 0.75, 0.42, 0, 0, Math.PI * 2);
    context.fill();
  }
}

export type HouseView = { house: House; veiled: boolean; alpha: number };
export type Neighborhood = {
  rows: readonly HouseRow[];
  /** Suelo que las casas no deben tapar: el campus, los lotes detallados y la vereda del Comedor. */
  keyGrounds: readonly (readonly Point[])[];
  /** Casas por fila en un giro: cuáles se velan porque tapan un lugar y cuánto se desvanecen junto al borde. */
  view: (turn: number) => readonly (readonly HouseView[])[];
  paintGround: (context: CanvasRenderingContext2D, turn: number, theme: Theme) => void;
  items: (turn: number, theme: Theme, detailed: boolean) => PaintItem[];
  /** Casas sin velar que tapan alguno de esos recorridos; las demás no ocultan a nadie y no se revisan en cada cuadro. */
  silhouettes: (turn: number, routes: readonly (readonly Point[])[]) => BuildingSilhouette[];
};

const middleOf = (ring: readonly Point[]): Point => {
  const [x, y] = ring.reduce(([sumX, sumY], point) => [sumX + point[0], sumY + point[1]], [0, 0]);
  return [x / ring.length, y / ring.length];
};

/** Reparte las casas en las calles de afuera, solo donde caben enteras en el mapa en los ocho giros. */
export function createNeighborhood(scene: Scene): Neighborhood {
  // Los lugares del entorno traen sus calles; sin ellos se dibuja solo el campus.
  const reserved = scene.areas.filter(({ urban }) => urban).map(({ ring }) => ring);
  const frames = Array.from({ length: orientationCount }, (_, turn) => bitmapFrame(scene, turn));
  const outside = scene.mapStreets.filter(({ points }) => points.some((point) => !pointInRing(point, scene.campus.ring)));
  const edge = 12;
  const rows = reserved.length ? placeHouses({
    streets: outside.filter(({ kind }) => kind === 'road').map((street) => {
      const { primary, casing } = streetStyle(street);
      return { points: street.points, halfWidth: casing / 2, primary, carriageway: street.highway === 'trunk' };
    }),
    paths: outside.filter(({ kind }) => kind === 'path').map(({ points }) => points),
    campus: scene.campus.ring,
    reserved,
    inside: (ring, height) => frames.every(({ left, top, width, height: tall }, turn) => ring.every((point) => {
      const [x, y] = project(point, turn);
      return x > left + edge && x < left + width - edge && y - height > top + edge && y < top + tall - edge;
    })),
  }) : [];
  const keyGrounds: Point[][] = [scene.campus.ring, ...reserved, ...scene.sidewalks.map(({ points }) =>
    [...offsetPolyline(points.slice(1), 1.2), ...offsetPolyline(points.slice(1), -1.2).slice().reverse()])];

  const views: HouseView[][][] = [];
  const view = (turn: number) => views[turn] ??= (() => {
    const places = projectPlaces(keyGrounds, turn);
    const { left, top, width, height } = frames[turn];
    return rows.map(({ houses }) => houses.map((house): HouseView => {
      const veiled = houseCovers(house, turn, places);
      const [x, y] = project(middleOf(house.ring), turn);
      const margin = Math.min((x - left) / sideFade, (left + width - x) / sideFade, (y - top) / (height * verticalFade), (top + height - y) / (height * verticalFade));
      const fade = Math.max(0, Math.min(1, margin));
      return { house, veiled, alpha: veiled ? Math.min(fade, veilAlpha) : fade };
    }));
  })();

  return {
    rows, keyGrounds, view,
    paintGround(context, turn, theme) {
      for (const { ground } of rows) {
        const [a, b, c, d] = ground.map((point) => project(point, turn));
        quad(context, a, b, c, d, housePalette[theme].ground);
      }
    },
    items(turn, theme, detailed) {
      const turnView = view(turn);
      return rows.map((row, index): PaintItem => {
        const base = row.outline.map((point) => project(point, turn));
        const [left, top, right, bottom] = boundsOf(base);
        // Dentro de la fila se pinta primero la casa más lejana.
        const ordered = project(row.along, turn)[1] < 0 ? turnView[index].slice().reverse() : turnView[index];
        return {
          id: row.id, base, screenBox: [left, right, top - Math.max(...row.houses.map(({ height }) => height)), bottom],
          depth: project(middleOf(row.outline), turn)[1], veiled: ordered.every(({ veiled }) => veiled),
          paint: (context) => {
            context.save();
            for (const { house, alpha } of ordered) {
              if (alpha < 0.05) continue;
              context.globalAlpha = alpha;
              paintHouse(context, house, turn, theme, detailed);
            }
            context.restore();
          },
        };
      });
    },
    silhouettes(turn, routes) {
      const lanes = projectPlaces(routeGrounds(routes), turn);
      return view(turn).flatMap((views, row) => views.flatMap(({ house, veiled, alpha }, index) => {
        if (veiled || alpha < 0.5 || !houseCovers(house, turn, lanes)) return [];
        const base = house.ring.map((point) => project(point, turn));
        return [silhouette(`${rows[row].id}:${index}`, project(middleOf(house.ring), turn)[1],
          Math.max(...base.map(([, y]) => y)), [houseHull(house.ring, house.height, turn)])];
      }));
    },
  };
}
