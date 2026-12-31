// Reparte las casas de ambientación en las calles de afuera y las guarda en src/data/casas.ts.
// Se ejecuta a mano (npm run data:casas) solo si cambian las calles o los lotes: el visor lee el resultado fijo.
// Volver a ejecutarlo reemplaza cualquier casa corregida a mano.
import { readFile, writeFile } from 'node:fs/promises';
import type { HouseData, HouseRowData } from '../src/data/casas.ts';
import type { CampusFeature, Point } from '../src/domain/campus.ts';
import { fieldBuildings, fieldGroves, fieldUrban } from '../src/data/levantamiento.ts';
import { boundsOf, corridor, facadeColors, floorHeight, parapet, sidewalk, type Bounds } from '../src/map/neighborhood.ts';
import { closestPointOnSegment, orientationCount, pointInRing, project, toLonLat } from '../src/map/projection.ts';
import { bitmapFrame, createScene, streetStyle } from '../src/map/scene.ts';

type HouseStreet = { points: readonly Point[]; halfWidth: number; primary: boolean; /** Una de las dos calzadas de la Panamericana. */ carriageway: boolean };

const rowLimit = 6;
/** Hasta dónde se puebla, en metros desde el campus o un lugar detallado. */
const reach = 150;
const tenth = (value: number) => Math.round(value * 10) / 10;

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

// Pocas fachadas blancas o crema, y nunca dos vecinas del mismo color.
function pickColor(random: () => number, previous?: number): number {
  const pale = 2;
  let color: number;
  do color = random() < 0.1 ? facadeColors.length - 1 - Math.floor(random() * pale) : Math.floor(random() * (facadeColors.length - pale));
  while (color === previous);
  return color;
}

// Lados y fondo: ladrillo a la vista en cinco tonos (0 a 4) casi siempre; a veces cemento (5) o la pintura del frente (6).
function pickSides(random: () => number): number {
  const chance = random();
  return chance < 0.86 ? Math.floor(random() * 5) : chance < 0.95 ? 5 : 6;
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

function placeHouses({ streets, paths, campus, reserved, inside }: {
  streets: readonly HouseStreet[];
  /** Senderos y plazas peatonales que se dejan libres. */
  paths: readonly (readonly Point[])[];
  campus: readonly Point[];
  /** Lotes de los lugares dibujados con detalle. */
  reserved: readonly (readonly Point[])[];
  /** Si una construcción de esa huella y altura cabe en los límites del mapa. */
  inside: (ring: readonly Point[], height: number) => boolean;
}): HouseRowData[] {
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

  const rows: HouseRowData[] = [];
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
        let current: HouseData[] = [];
        let start = 0;
        const close = () => {
          if (current.length) {
            const [lon, lat] = toLonLat(at(start, front));
            rows.push([Number(lon.toFixed(7)), Number(lat.toFixed(7)), Number((Math.atan2(along[1], along[0]) * 180 / Math.PI).toFixed(2)), side as 1 | -1, current]);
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
          const wanted = tenth(street.primary ? 8.5 + random() * 6 : 6.5 + random() * 4.5);
          const wantedDepth = tenth(11 + random() * 5);
          const chance = random();
          const color = pickColor(random, current.at(-1)?.[3]);
          const sides = pickSides(random);
          const tank = random() < 0.22 ? 1 : 0;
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
            if (!current.length) start = s;
            current.push([width, depth, floors, color, sides, tank]);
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

const load = async (name: string) => (JSON.parse(await readFile(new URL(`../src/data/${name}`, import.meta.url), 'utf8')) as { features: CampusFeature[] }).features;
const campusFeatures = await load('campus.geojson');
const perimeter = campusFeatures.find(({ properties }) => properties.kind === 'campus');
if (perimeter?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro del campus.');
const scene = createScene([...campusFeatures, ...fieldBuildings, ...fieldGroves], perimeter.geometry.coordinates[0], [...await load('lambayeque.geojson'), ...fieldUrban]);
const frames = Array.from({ length: orientationCount }, (_, turn) => bitmapFrame(scene, turn));
const outside = scene.mapStreets.filter(({ points }) => points.some((point) => !pointInRing(point, scene.campus.ring)));
const edge = 12;
const rows = placeHouses({
  streets: outside.filter(({ kind }) => kind === 'road').map((street) => {
    const { primary, casing } = streetStyle(street);
    return { points: street.points, halfWidth: casing / 2, primary, carriageway: street.highway === 'trunk' };
  }),
  paths: outside.filter(({ kind }) => kind === 'path').map(({ points }) => points),
  campus: scene.campus.ring,
  reserved: scene.areas.filter(({ urban }) => urban).map(({ ring }) => ring),
  // Cada casa cabe entera en el mapa en los ocho giros.
  inside: (ring, height) => frames.every(({ left, top, width, height: tall }, turn) => ring.every((point) => {
    const [x, y] = project(point, turn);
    return x > left + edge && x < left + width - edge && y - height > top + edge && y < top + tall - edge;
  })),
});

const target = new URL('../src/data/casas.ts', import.meta.url);
const source = await readFile(target, 'utf8');
const marker = 'export const houseRows: readonly HouseRowData[] = [';
const start = source.indexOf(marker);
if (start < 0) throw new Error('No se encontró houseRows en casas.ts.');
await writeFile(target, `${source.slice(0, start)}${marker}\n${rows.map((row) => `  ${JSON.stringify(row)},`).join('\n')}\n];\n`);
console.log(`${rows.flatMap((row) => row[4]).length} casas en ${rows.length} filas.`);
