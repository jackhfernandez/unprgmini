import { houseRows, type HouseRowData } from '../data/casas.ts';
import type { Point } from '../domain/campus.ts';
import { orientationCount, pointInRing, project, toWorld } from './projection.ts';
import { bitmapFrame, sideFade, silhouette, veilAlpha, verticalFade, type BuildingSilhouette, type PaintItem, type Scene, type Theme } from './scene.ts';
import { offsetPolyline } from './sprites.ts';

/**
 * Casas y edificios de relleno en las calles de Lambayeque que rodean el campus. Son ambientación, no
 * construcciones reales. Su sitio, tamaño y colores están guardados en `casas.ts`: aquí solo se dibujan.
 */
export type House = {
  /** Frente izquierdo, frente derecho, fondo derecho y fondo izquierdo, vistos desde la calle. */
  ring: readonly [Point, Point, Point, Point];
  floors: number;
  height: number;
  /** Índice en `facadeColors`. */
  color: number;
  /** Índice en `sideColors`: acabado de los costados y el fondo. */
  sides: number;
  tank: boolean;
  /** Si la vecina de la derecha o de la izquierda tapa entero ese costado. */
  joined: readonly [boolean, boolean];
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

export const floorHeight = 2.9;
export const parapet = 0.6;
export const sidewalk = 1.5;

function buildRow([lon, lat, heading, side, houses]: HouseRowData, index: number): HouseRow {
  const [x, y] = toWorld([lon, lat]);
  const angle = heading * Math.PI / 180;
  const along: Point = [Math.cos(angle), Math.sin(angle)];
  const at = (s: number, v: number): Point => [x + along[0] * s - along[1] * side * v, y + along[1] * s + along[0] * side * v];
  let from = 0;
  const lots = houses.map(([width, depth]) => ({ from, to: from += width, depth }));
  const deepest = Math.max(...houses.map(([, depth]) => depth));
  const covers = (other: HouseRowData[4][number] | undefined, [, depth, floors]: HouseRowData[4][number]) => !!other && other[1] >= depth && other[2] >= floors;
  return {
    id: `casas-${index}`, along,
    houses: houses.map((house, position) => {
      const { from, to, depth } = lots[position];
      const [, , floors, color, sides, tank] = house;
      return {
        ring: [at(from, 0), at(to, 0), at(to, depth), at(from, depth)], floors, height: floors * floorHeight + parapet, color, sides, tank: tank === 1,
        joined: [covers(houses[position + 1], house), covers(houses[position - 1], house)],
      };
    }),
    outline: [at(0, 0), at(from, 0), ...lots.slice().reverse().flatMap((lot) => [at(lot.to, lot.depth), at(lot.from, lot.depth)])],
    ground: [at(-0.6, -sidewalk), at(from + 0.6, -sidewalk), at(from + 0.6, deepest + 0.6), at(-0.6, deepest + 0.6)],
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

export type Bounds = [number, number, number, number];
export const boundsOf = (ring: readonly Point[], pad = 0): Bounds => {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of ring) {
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return [left - pad, top - pad, right + pad, bottom + pad];
};

/** Rectángulo alrededor de un tramo, alargado `half` en las puntas para cubrir los cruces. */
export function corridor(a: Point, b: Point, half: number): Point[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [ux, uy] = [(b[0] - a[0]) / length * half, (b[1] - a[1]) / length * half];
  return [[a[0] - ux - uy, a[1] - uy + ux], [b[0] + ux - uy, b[1] + uy + ux], [b[0] + ux + uy, b[1] + uy - ux], [a[0] - ux + uy, a[1] - uy - ux]];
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

/** Colores de fachada. Los dos últimos, crema y blanco, se usan poco. */
export const facadeColors = [
  '#8dc1d6', '#62b3aa', '#a3cfb1', '#b8c578', '#ebca66', '#d8a548', '#e49b60', '#efb693',
  '#c86d50', '#e4a1a7', '#cd7c92', '#b6a3cd', '#7296c3', '#a05557', '#e9dab4', '#eeeae0',
];
/** Costados y fondo: cinco tonos de ladrillo a la vista y cemento. El índice siguiente repite la pintura del frente. */
export const sideColors = ['#b9694a', '#c27a56', '#a95c43', '#b5714f', '#9f6149', '#b3aca0'];
const brickTones = 5;
const mix = (from: string, to: string, amount: number) => `#${[1, 3, 5].map((index) => {
  const [a, b] = [from, to].map((color) => parseInt(color.slice(index, index + 2), 16));
  return Math.round(a + (b - a) * amount).toString(16).padStart(2, '0');
}).join('')}`;
const wallsFor = (colors: readonly string[], veil: string, amount: number, dark: string) => colors.map((color) => {
  const wall = mix(color, veil, amount);
  return { wall, shade: mix(wall, dark, 0.24) };
});
const housePalette = {
  day: {
    facades: wallsFor(facadeColors, '#d8cbb2', 0.12, '#5f5247'), sides: wallsFor(sideColors, '#d8cbb2', 0.16, '#5f5247'), frame: '#bdb3a4', brick: '#6b372a47',
    roofs: ['#cfc6b6', '#c6bcab', '#d5ccba'], deck: '#b9afa0', window: '#5f6d70', door: '#6d4f3d', tank: '#6d7677', ground: '#cfc2a6', lit: false,
  },
  night: {
    facades: wallsFor(facadeColors, '#2e414b', 0.6, '#1d2a32'), sides: wallsFor(sideColors, '#2e414b', 0.6, '#1d2a32'), frame: '#56605f', brick: '#1a232a55',
    roofs: ['#5f6764', '#59615f', '#656c68'], deck: '#4f5857', window: '#34434b', door: '#33312f', tank: '#2a363c', ground: '#47544f', lit: true,
  },
};
const litWindow = '#d3a266';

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

function paintHouse(context: CanvasRenderingContext2D, house: House, turn: number, theme: Theme, detailed: boolean, hidden: readonly [boolean, boolean]) {
  const palette = housePalette[theme];
  const { height, floors } = house;
  const base = house.ring.map((point) => project(point, turn));
  const up = ([x, y]: Point, z: number): Point => [x, y - z];
  const area = base.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = base[(index + 1) % 4];
    return sum + x * nextY - y * nextX;
  }, 0);
  const width = Math.hypot(house.ring[1][0] - house.ring[0][0], house.ring[1][1] - house.ring[0][1]);
  for (let index = 0; index < 4; index++) {
    const a = base[index];
    const b = base[(index + 1) % 4];
    if ((b[0] - a[0]) * area >= 0 || (index === 1 && hidden[0]) || (index === 3 && hidden[1])) continue;
    const at = (t: number, z: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - z];
    const strip = (start: number, end: number, low: number, high: number) => [at(start, low), at(end, low), at(end, high), at(start, high)];
    // La cara 0 da a la calle. Los costados y el fondo quedan sin tarrajear casi siempre.
    const front = index === 0;
    const { wall, shade } = front ? palette.facades[house.color] : palette.sides[house.sides] ?? palette.facades[house.color];
    const lit = (b[1] - a[1]) * (b[0] - a[0]) < 0;
    quad(context, a, b, up(b, height), up(a, height), lit ? wall : shade);
    const panes: Point[][] = [];
    const glowing: Point[][] = [];
    if (front) {
      const bays = width > 10.5 ? 3 : 2;
      const half = 0.62 / width;
      // De lejos la puerta va con las ventanas.
      const doors = detailed ? [] as Point[][] : panes;
      for (let floor = 0; floor < floors; floor++) {
        const low = floor * floorHeight + 1.05;
        for (let bay = 0; bay < bays; bay++) {
          const middle = (bay + 0.5) / bays;
          if (!floor && bay === house.color % bays) doors.push(strip(middle - half, middle + half, 0, 2.2));
          else (palette.lit && (house.color * 7 + floor * 5 + bay * 3) % 11 < 4 ? glowing : panes).push(strip(middle - half * 1.3, middle + half * 1.3, low, low + 1.2));
        }
      }
      if (detailed) {
        fillAll(context, Array.from({ length: floors - 1 }, (_, floor) => strip(0, 1, (floor + 1) * floorHeight, (floor + 1) * floorHeight + 0.18)), shade);
        fillAll(context, doors, palette.door);
      }
    } else {
      if (detailed && house.sides < brickTones) {
        // Ladrillos sueltos más oscuros y, encima, vigas y columnas de concreto. A esta escala las hiladas no se distinguen.
        const length = Math.hypot(house.ring[(index + 1) % 4][0] - house.ring[index][0], house.ring[(index + 1) % 4][1] - house.ring[index][1]);
        const column = 0.28 / length;
        const brick = 0.95 / length;
        fillAll(context, Array.from({ length: floors * 7 }, (_, spot) => {
          const start = column + (spot * 37 + house.color * 13 + index * 29) % 89 / 89 * (1 - column * 2 - brick);
          const low = 0.2 + (spot * 53 + house.color * 31 + index * 17) % 83 / 83 * (height - 1.1);
          return strip(start, start + brick, low, low + 0.42);
        }), palette.brick);
        fillAll(context, [strip(0, column, 0, height), strip(1 - column, 1, 0, height),
          ...Array.from({ length: floors }, (_, floor) => strip(column, 1 - column, (floor + 1) * floorHeight - 0.26, (floor + 1) * floorHeight))], palette.frame);
      }
      // El fondo solo tiene una ventana chica por piso alto; los costados son medianeras ciegas.
      if (index === 2) for (let floor = 1; floor < floors; floor++) panes.push(strip(0.42, 0.42 + 1.1 / width, floor * floorHeight + 1.2, floor * floorHeight + 2.1));
    }
    fillAll(context, panes, palette.window);
    fillAll(context, glowing, litWindow);
  }
  const roof = base.map((point) => up(point, height));
  quad(context, roof[0], roof[1], roof[2], roof[3], palette.roofs[(house.color + house.sides) % 3]);
  // Azotea hundida tras el parapeto.
  const [cx, cy] = [(roof[0][0] + roof[2][0]) / 2, (roof[0][1] + roof[2][1]) / 2];
  const inner = roof.map(([x, y]): Point => [cx + (x - cx) * 0.88, cy + (y - cy) * 0.88]);
  quad(context, inner[0], inner[1], inner[2], inner[3], palette.deck);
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

/** Prepara las casas guardadas en `casas.ts` para dibujarlas en cada giro. */
export function createNeighborhood(scene: Scene): Neighborhood {
  // Los lugares del entorno traen sus calles; sin ellos se dibuja solo el campus.
  const reserved = scene.areas.filter(({ urban }) => urban).map(({ ring }) => ring);
  const frames = Array.from({ length: orientationCount }, (_, turn) => bitmapFrame(scene, turn));
  const rows = reserved.length ? houseRows.map(buildRow) : [];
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
        const views = turnView[index];
        const ordered = views.map((view, position) => ({
          ...view,
          // Un costado se omite solo si la vecina que lo tapa se pinta opaca.
          hidden: [view.house.joined[0] && views[position + 1].alpha === 1, view.house.joined[1] && views[position - 1].alpha === 1] as const,
        }));
        if (project(row.along, turn)[1] < 0) ordered.reverse();
        return {
          id: row.id, base, screenBox: [left, right, top - Math.max(...row.houses.map(({ height }) => height)), bottom],
          depth: project(middleOf(row.outline), turn)[1], veiled: ordered.every(({ veiled }) => veiled),
          paint: (context) => {
            context.save();
            for (const { house, alpha, hidden } of ordered) {
              if (alpha < 0.05) continue;
              context.globalAlpha = alpha;
              paintHouse(context, house, turn, theme, detailed, hidden);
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
