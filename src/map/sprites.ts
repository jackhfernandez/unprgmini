import type { Point } from '../domain/campus.ts';

export type CarVariant = 'sedan' | 'mototaxi' | 'combi';
export type SpriteTheme = 'day' | 'night';

export type CarPalette = {
  key: string;
  theme: SpriteTheme;
  body: string;
  bodyDark: string;
  roof: string;
  glass: string;
  glassSide: string;
  trim: string;
  wheel: string;
  hubcap: string;
  headlight: string;
  taillight: string;
  beam: string;
  beamSoft: string;
  tailGlow: string;
  shadow: string;
};

export type PersonPalette = {
  key: string;
  theme: SpriteTheme;
  hair: string;
  skin: string;
  shirt: string;
  shirtDark: string;
  pants: string;
  shoe: string;
  shadow: string;
};

export type RouteSample = {
  position: Point;
  tangent: Point;
};

export type RouteOptions = {
  reverse?: boolean;
  roundTrip?: boolean;
  laneOffset?: number;
};

const CAR_VARIANTS: readonly CarVariant[] = ['sedan', 'mototaxi', 'combi'];

/**
 * Generador pseudoaleatorio determinista a partir de un identificador textual.
 */
export function createSeed(id: string): () => number {
  let value = 2166136261;
  for (let index = 0; index < id.length; index++) {
    value ^= id.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return () => {
    value = Math.imul(value, 1664525) + 1013904223 | 0;
    return (value >>> 0) / 4294967296;
  };
}

const lengthCache = new WeakMap<readonly Point[], number[]>();
const offsetCache = new WeakMap<readonly Point[], Map<number, Point[]>>();

function cumulativeLengths(points: readonly Point[]): number[] {
  let cached = lengthCache.get(points);
  if (cached) return cached;
  cached = [0];
  let total = 0;
  for (let index = 1; index < points.length; index++) {
    const dx = points[index][0] - points[index - 1][0];
    const dy = points[index][1] - points[index - 1][1];
    total += Math.hypot(dx, dy);
    cached.push(total);
  }
  lengthCache.set(points, cached);
  return cached;
}

/**
 * Desplaza una polilínea lateralmente hacia el lado derecho del sentido de marcha.
 */
export function offsetPolyline(points: readonly Point[], offset: number): readonly Point[] {
  if (!offset || points.length < 2) return points;
  let byOffset = offsetCache.get(points);
  if (!byOffset) {
    byOffset = new Map();
    offsetCache.set(points, byOffset);
  }
  const existing = byOffset.get(offset);
  if (existing) return existing;

  const normals: Point[] = [];
  for (let index = 0; index < points.length - 1; index++) {
    const dx = points[index + 1][0] - points[index][0];
    const dy = points[index + 1][1] - points[index][1];
    const length = Math.hypot(dx, dy) || 1;
    normals.push([(-dy / length) || 0, (dx / length) || 0]);
  }

  const shifted: Point[] = points.map((point, index) => {
    const prev = normals[Math.max(0, index - 1)];
    const next = normals[Math.min(normals.length - 1, index)];
    const mx = prev[0] + next[0];
    const my = prev[1] + next[1];
    const mag = Math.hypot(mx, my);
    if (mag < 1e-4) return [point[0] + next[0] * offset, point[1] + next[1] * offset];
    const nx = mx / mag;
    const ny = my / mag;
    const dot = Math.max(0.65, nx * next[0] + ny * next[1]);
    const miter = Math.min(1.5, 1 / dot) * offset;
    return [point[0] + nx * miter, point[1] + ny * miter];
  });
  byOffset.set(offset, shifted);
  return shifted;
}

/**
 * Muestrea posición y dirección unitaria a velocidad constante a lo largo de una ruta.
 */
export function sampleRoute(
  points: readonly Point[] | undefined,
  time: number,
  duration: number,
  options: RouteOptions = {},
): RouteSample | null {
  if (!points || points.length < 2 || duration <= 0) return null;
  const { reverse = false, roundTrip = false, laneOffset = 0 } = options;

  let phase = (((time / duration) % 1) + 1) % 1;
  let backward = reverse;
  if (roundTrip) {
    if (phase >= 0.5) {
      backward = !reverse;
      phase = (1 - phase) * 2;
    } else {
      phase = phase * 2;
    }
  } else if (reverse) {
    phase = 1 - phase;
  }

  const effectiveOffset = backward ? -laneOffset : laneOffset;
  const path = offsetPolyline(points, effectiveOffset);
  const lengths = cumulativeLengths(path);
  const total = lengths[lengths.length - 1];
  if (total <= 0) return { position: path[0], tangent: [1, 0] };

  const distance = phase * total;
  let segment = 0;
  while (segment < lengths.length - 2 && lengths[segment + 1] < distance) {
    segment++;
  }

  const a = path[segment];
  const b = path[segment + 1];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const segLen = Math.hypot(dx, dy);
  const fraction = segLen > 0 ? (distance - lengths[segment]) / segLen : 0;
  const position: Point = [a[0] + dx * fraction, a[1] + dy * fraction];

  let tx = dx;
  let ty = dy;
  if (segLen <= 1e-6) {
    for (let index = 0; index < path.length - 1; index++) {
      const sdx = path[index + 1][0] - path[index][0];
      const sdy = path[index + 1][1] - path[index][1];
      if (Math.hypot(sdx, sdy) > 1e-6) {
        tx = sdx;
        ty = sdy;
        break;
      }
    }
  }
  const tLen = Math.hypot(tx, ty) || 1;
  const sign = backward ? -1 : 1;
  return { position, tangent: [(sign * tx / tLen) || 0, (sign * ty / tLen) || 0] };
}

type PaintSwatch = {
  id: string;
  day: { body: string; bodyDark: string; roof: string };
  night: { body: string; bodyDark: string; roof: string };
};

const CAR_SWATCHES: readonly PaintSwatch[] = [
  {
    id: 'ladrillo',
    day: { body: '#b85642', bodyDark: '#873a2b', roof: '#d47864' },
    night: { body: '#7c3f37', bodyDark: '#592a25', roof: '#94544b' },
  },
  {
    id: 'marfil',
    day: { body: '#e0d1ae', bodyDark: '#b3a17c', roof: '#f3ebd3' },
    night: { body: '#8f8875', bodyDark: '#6b6557', roof: '#a8a18c' },
  },
  {
    id: 'azul',
    day: { body: '#4b7a8a', bodyDark: '#335562', roof: '#6f9ead' },
    night: { body: '#375866', bodyDark: '#263e49', roof: '#517685' },
  },
  {
    id: 'ocre',
    day: { body: '#d49d44', bodyDark: '#9d7029', roof: '#e8bc6b' },
    night: { body: '#8c6934', bodyDark: '#664b23', roof: '#a37e44' },
  },
  {
    id: 'verde',
    day: { body: '#58825e', bodyDark: '#3d5e43', roof: '#7aa680' },
    night: { body: '#3c5945', bodyDark: '#2a4031', roof: '#52735c' },
  },
  {
    id: 'plata',
    day: { body: '#aeb6ba', bodyDark: '#7a8388', roof: '#cfd7db' },
    night: { body: '#6c777f', bodyDark: '#4f585f', roof: '#859199' },
  },
];

const SHIRT_SWATCHES: readonly { id: string; day: [string, string]; night: [string, string] }[] = [
  { id: 'azul', day: ['#436570', '#314b54'], night: ['#3b5965', '#2a414a'] },
  { id: 'terracota', day: ['#ad6652', '#824939'], night: ['#7d4d42', '#5b3730'] },
  { id: 'mostaza', day: ['#bd8f42', '#8f692c'], night: ['#866736', '#614a25'] },
  { id: 'oliva', day: ['#5b7a52', '#42593b'], night: ['#445d42', '#314430'] },
  { id: 'vino', day: ['#7d5267', '#593848'], night: ['#5e4051', '#442c3a'] },
  { id: 'turquesa', day: ['#4a827d', '#345c58'], night: ['#39635f', '#274643'] },
  { id: 'cobalto', day: ['#4b6a91', '#354d6b'], night: ['#3b5473', '#2a3d54'] },
];

const HAIR_SWATCHES = ['#2a201a', '#4a3121', '#6b472d', '#1e2226'] as const;
const SKIN_SWATCHES = ['#d4a88c', '#c28e6e', '#e3bda2', '#a87354'] as const;
const PANTS_SWATCHES = ['#2f3b44', '#403a36', '#564a3d', '#334650'] as const;

export function pickCarStyle(id: string, preferredVariant?: CarVariant): { variant: CarVariant; colorIndex: number } {
  const rand = createSeed(id);
  const roll = rand();
  const variant = preferredVariant ?? CAR_VARIANTS[Math.floor(roll * CAR_VARIANTS.length) % CAR_VARIANTS.length];
  const colorIndex = Math.floor(rand() * CAR_SWATCHES.length) % CAR_SWATCHES.length;
  return { variant, colorIndex };
}

export function carPalette(theme: SpriteTheme, colorIndex: number, variant: CarVariant): CarPalette {
  const swatch = CAR_SWATCHES[((colorIndex % CAR_SWATCHES.length) + CAR_SWATCHES.length) % CAR_SWATCHES.length];
  const tone = swatch[theme];
  const night = theme === 'night';
  // Las combis llevan techo claro característico encima de la franja de color.
  const roof = variant === 'combi' ? (night ? '#9a968a' : '#eee5cf') : tone.roof;
  return {
    key: `${swatch.id}-${variant}`,
    theme,
    body: tone.body,
    bodyDark: tone.bodyDark,
    roof,
    glass: night ? '#384c59' : '#96bcc7',
    glassSide: night ? '#273842' : '#587882',
    trim: night ? '#1b242a' : '#353b3e',
    wheel: night ? '#13191d' : '#24292c',
    hubcap: night ? '#606d75' : '#a7b0b5',
    headlight: night ? '#fff6c8' : '#f4e7bd',
    taillight: night ? '#ff584b' : '#c6463b',
    beam: '#ffe89968',
    beamSoft: '#f4c98330',
    tailGlow: '#ff483b44',
    shadow: night ? '#0e1b208c' : '#5c524458',
  };
}

export function pickPersonStyle(id: string): {
  shirtIndex: number;
  hairIndex: number;
  skinIndex: number;
  pantsIndex: number;
} {
  const rand = createSeed(id);
  return {
    shirtIndex: Math.floor(rand() * SHIRT_SWATCHES.length) % SHIRT_SWATCHES.length,
    hairIndex: Math.floor(rand() * HAIR_SWATCHES.length) % HAIR_SWATCHES.length,
    skinIndex: Math.floor(rand() * SKIN_SWATCHES.length) % SKIN_SWATCHES.length,
    pantsIndex: Math.floor(rand() * PANTS_SWATCHES.length) % PANTS_SWATCHES.length,
  };
}

export function personPalette(theme: SpriteTheme, id: string): PersonPalette {
  const style = pickPersonStyle(id);
  const shirtSwatch = SHIRT_SWATCHES[style.shirtIndex];
  const [shirt, shirtDark] = shirtSwatch[theme];
  const night = theme === 'night';
  return {
    key: `${shirtSwatch.id}-${style.hairIndex}-${style.skinIndex}-${style.pantsIndex}`,
    theme,
    hair: HAIR_SWATCHES[style.hairIndex],
    skin: night ? '#a68572' : SKIN_SWATCHES[style.skinIndex],
    shirt,
    shirtDark,
    pants: night ? '#242e35' : PANTS_SWATCHES[style.pantsIndex],
    shoe: night ? '#151c21' : '#262423',
    shadow: night ? '#0e1b2080' : '#5c524452',
  };
}

export type ShuttlePlan = {
  route: readonly Point[] | undefined;
  /** Distancia en metros desde el inicio de la ruta hasta el paradero. */
  stopAt: number;
  /** Velocidad de crucero en metros por segundo. */
  speed: number;
  /** Distancia de frenado y arranque en metros. */
  brake: number;
  /** Tiempo detenido en el paradero, en milisegundos. */
  dwell: number;
  /** Cada cuánto vuelve a entrar un bus, en milisegundos. */
  period: number;
  offset?: number;
  laneOffset?: number;
};

export function routeLength(points: readonly Point[] | undefined): number {
  if (!points || points.length < 2) return 0;
  const lengths = cumulativeLengths(points);
  return lengths[lengths.length - 1];
}

export type ShuttleTiming = {
  total: number;
  brake: number;
  ramp: number;
  cruiseIn: number;
  arriveMs: number;
  departMs: number;
};

export function shuttleTiming(plan: ShuttlePlan): ShuttleTiming | null {
  const total = routeLength(plan.route);
  if (total <= 0) return null;
  const v = plan.speed;
  const brake = Math.min(plan.brake, plan.stopAt, Math.max(0, total - plan.stopAt));
  const ramp = brake > 0 ? 2 * brake / v : 0;
  const cruiseIn = Math.max(0, plan.stopAt - brake) / v;
  const arriveMs = (cruiseIn + ramp) * 1000;
  const departMs = arriveMs + plan.dwell;
  return { total, brake, ramp, cruiseIn, arriveMs, departMs };
}

/**
 * Distancia recorrida por un bus que entra, frena hasta el paradero, espera y sale.
 * Devuelve null cuando el bus ya salió de la ruta y aún no empieza la siguiente vuelta.
 */
export function shuttleDistance(plan: ShuttlePlan, time: number): number | null {
  const timing = shuttleTiming(plan);
  if (!timing) return null;
  const { total, brake, ramp, cruiseIn } = timing;
  const v = plan.speed;
  const dwell = plan.dwell / 1000;
  const t = ((((time + (plan.offset ?? 0)) % plan.period) + plan.period) % plan.period) / 1000;

  let distance: number;
  if (t < cruiseIn) distance = v * t;
  else if (t < cruiseIn + ramp) {
    const s = t - cruiseIn;
    distance = plan.stopAt - brake + v * s - v * v * s * s / (4 * brake);
  } else if (t < cruiseIn + ramp + dwell) distance = plan.stopAt;
  else {
    const s = t - cruiseIn - ramp - dwell;
    distance = s < ramp
      ? plan.stopAt + v * v * s * s / (4 * brake)
      : plan.stopAt + brake + v * (s - ramp);
  }
  return distance < total ? distance : null;
}

export function shuttleSample(plan: ShuttlePlan, time: number): RouteSample | null {
  const distance = shuttleDistance(plan, time);
  if (distance === null || !plan.route) return null;
  const total = routeLength(plan.route);
  return sampleRoute(plan.route, Math.min(distance / total, 0.99999), 1, { laneOffset: plan.laneOffset ?? 0 });
}

export type QueuePerson = {
  id: string;
  position: Point;
  tangent: Point;
  state: 'arriving' | 'waiting' | 'boarding';
  moving: boolean;
  /** Tiempo de caminata en milisegundos para la fase de zancada. */
  walkTime: number;
};

function lerpPoint(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function unitDirection(from: Point, to: Point, fallback: Point): Point {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  return len > 1e-6 ? [dx / len, dy / len] : fallback;
}

/**
 * Cola determinista en el paradero sincronizada con el reloj del bus universitario:
 * las personas esperan en la vereda mirando hacia la vía, suben una a una por la puerta
 * delantera derecha mientras el bus está detenido y la fila se vuelve a formar antes del
 * siguiente paso.
 */
export function shuttleQueue(
  plan: ShuttlePlan,
  stop: Point,
  time: number,
  count = 6,
): QueuePerson[] {
  const timing = shuttleTiming(plan);
  if (!timing || !plan.route || count <= 0 || plan.period <= 0) return [];
  const stopSample = sampleRoute(plan.route, Math.min(plan.stopAt / timing.total, 0.99999), 1, {
    laneOffset: plan.laneOffset ?? 0,
  });
  if (!stopSample) return [];

  const [tx, ty] = stopSample.tangent;
  const rx = -ty;
  const ry = tx;
  const towardRoad: Point = [ty, -tx];
  const busPos = stopSample.position;
  // Puerta delantera del lado derecho del bus (u ≈ 4.8, v ≈ 2.1 en busModel).
  const busDoor: Point = [busPos[0] + 4.8 * tx + 2.1 * rx, busPos[1] + 4.8 * ty + 2.1 * ry];

  // Coloca la fila sobre la vereda entre la caseta y el borde de la calzada, sin pisar la pista.
  const stopToBus = (busPos[0] - stop[0]) * towardRoad[0] + (busPos[1] - stop[1]) * towardRoad[1];
  const sidewalkShift = Math.min(3.0, Math.max(0, stopToBus - 4.8));
  const base: Point = [stop[0] + towardRoad[0] * sidewalkShift, stop[1] + towardRoad[1] * sidewalkShift];
  const spacing = 1.25;
  const frontU = 3.6;
  const slotAt = (u: number): Point => [base[0] + tx * u, base[1] + ty * u];
  const slots: Point[] = Array.from({ length: count }, (_, index) => slotAt(frontU - index * spacing));
  const approach = slotAt(frontU - (count + 1.8) * spacing);

  const cycleMs = (((time + (plan.offset ?? 0)) % plan.period) + plan.period) % plan.period;
  const { arriveMs, departMs } = timing;
  const people: QueuePerson[] = [];

  if (cycleMs >= arriveMs && cycleMs < departMs) {
    const dwellElapsed = cycleMs - arriveMs;
    const openDelay = Math.min(800, plan.dwell * 0.08);
    const closeMargin = Math.min(800, plan.dwell * 0.08);
    const boardWindow = Math.max(1, plan.dwell - openDelay - closeMargin);

    if (dwellElapsed < openDelay) {
      for (let index = 0; index < count; index++) {
        people.push({
          id: `paradero-persona-${index}`,
          position: slots[index],
          tangent: towardRoad,
          state: 'waiting',
          moving: false,
          walkTime: 0,
        });
      }
      return people;
    }

    if (dwellElapsed >= openDelay + boardWindow) return [];

    const boardElapsed = dwellElapsed - openDelay;
    const slotMs = boardWindow / count;
    const active = Math.min(count - 1, Math.floor(boardElapsed / slotMs));
    const local = boardElapsed - active * slotMs;
    const walkMs = slotMs * 0.92;
    const stepUpMs = Math.min(750, slotMs * 0.45);

    if (local < walkMs) {
      const frac = local / walkMs;
      people.push({
        id: `paradero-persona-${active}`,
        position: lerpPoint(slots[0], busDoor, frac),
        tangent: unitDirection(slots[0], busDoor, towardRoad),
        state: 'boarding',
        moving: true,
        walkTime: local,
      });
    }

    for (let index = active + 1; index < count; index++) {
      const fromSlot = slots[index - active];
      const toSlot = slots[index - active - 1];
      const frac = stepUpMs > 0 ? Math.min(1, local / stepUpMs) : 1;
      const moving = frac < 1;
      people.push({
        id: `paradero-persona-${index}`,
        position: lerpPoint(fromSlot, toSlot, frac),
        tangent: moving ? [tx, ty] : towardRoad,
        state: 'waiting',
        moving,
        walkTime: moving ? local : 0,
      });
    }
    return people;
  }

  // Fuera de la espera del bus: la fila se vuelve a formar gradualmente antes del siguiente paso.
  const waitWindow = Math.max(1, plan.period - plan.dwell);
  const sinceDepart = (((cycleMs - departMs) % plan.period) + plan.period) % plan.period;
  const reformStart = Math.min(8000, waitWindow * 0.08);
  const reformEnd = Math.min(waitWindow * 0.55, Math.max(reformStart + count * 4000, waitWindow * 0.48));
  const walkInMs = Math.min(3500, Math.max(500, (reformEnd - reformStart) / (count + 1)));
  const span = Math.max(1, reformEnd - reformStart - walkInMs);

  for (let index = 0; index < count; index++) {
    const arriveAt = reformStart + (count > 1 ? (index / (count - 1)) * span : 0);
    if (sinceDepart < arriveAt) continue;
    const elapsed = sinceDepart - arriveAt;
    if (elapsed < walkInMs) {
      const frac = elapsed / walkInMs;
      people.push({
        id: `paradero-persona-${index}`,
        position: lerpPoint(approach, slots[index], frac),
        tangent: [tx, ty],
        state: 'arriving',
        moving: true,
        walkTime: elapsed,
      });
    } else {
      people.push({
        id: `paradero-persona-${index}`,
        position: slots[index],
        tangent: towardRoad,
        state: 'waiting',
        moving: false,
        walkTime: 0,
      });
    }
  }
  return people;
}

/** Distancia a lo largo de la ruta hasta el punto de la ruta más cercano a `target`. */
export function distanceAlong(points: readonly Point[] | undefined, target: Point): number {
  if (!points || points.length < 2) return 0;
  const lengths = cumulativeLengths(points);
  let best = Infinity;
  let along = 0;
  for (let index = 0; index < points.length - 1; index++) {
    const [ax, ay] = points[index];
    const [bx, by] = points[index + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const length2 = dx * dx + dy * dy;
    const t = length2 > 0 ? Math.max(0, Math.min(1, ((target[0] - ax) * dx + (target[1] - ay) * dy) / length2)) : 0;
    const distance = Math.hypot(ax + dx * t - target[0], ay + dy * t - target[1]);
    if (distance < best) {
      best = distance;
      along = lengths[index] + Math.sqrt(length2) * t;
    }
  }
  return along;
}
