import type { Point } from '../domain/campus.ts';
import { project, tilt } from './projection.ts';

export type Heading = 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'n' | 'ne';
export type CarVariant = 'sedan' | 'mototaxi' | 'combi';
export type WalkFrame = 0 | 1 | 2 | 3;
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

export type SpriteGrid = {
  rows: readonly string[];
  width: number;
  height: number;
  anchor: Point;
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

const HEADINGS: readonly Heading[] = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
const CAR_VARIANTS: readonly CarVariant[] = ['sedan', 'mototaxi', 'combi'];

const HEADING_VECTORS: Readonly<Record<Heading, Point>> = {
  e: [1, 0],
  se: [1, 0.5],
  s: [0, 1],
  sw: [-1, 0.5],
  w: [-1, 0],
  nw: [-1, -0.5],
  n: [0, -1],
  ne: [1, -0.5],
};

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

/**
 * Convierte un desplazamiento en pantalla a uno de los ocho rumbos isométricos y cardinales.
 */
export function headingFromDelta(dx: number, dy: number, verticalTilt = tilt): Heading {
  if (dx === 0 && dy === 0) return 'se';
  const angle = Math.atan2(dy / verticalTilt, dx);
  const octant = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return HEADINGS[octant];
}

/**
 * Proyecta un vector tangente del mundo según el giro de la cámara y calcula su rumbo visual.
 */
export function worldHeading(tangent: Point, turn: number): Heading {
  const [dx, dy] = project(tangent, turn);
  return headingFromDelta(dx, dy);
}

/**
 * Cuadro del ciclo de caminata de cuatro pasos según el tiempo transcurrido.
 */
export function walkFrame(time: number, stepMs = 190): WalkFrame {
  return (((Math.floor(time / stepMs) % 4) + 4) % 4) as WalkFrame;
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

type BaseDirection = 'e' | 'se' | 's' | 'ne' | 'n';

const CAR_BASE_GRIDS: Record<CarVariant, Record<BaseDirection, { rows: readonly string[]; anchor: Point }>> = {
  sedan: {
    e: {
      anchor: [7, 5.5],
      rows: [
        '...RRRRRR.....',
        '..GggbggGG....',
        '.BBBBBBBBBBBB.',
        'TbbbbbbbbBBBBL',
        'dbWhbbbbbbWhdd',
        '..WW......WW..',
        '.ssssssssssss.',
      ],
    },
    se: {
      anchor: [6.5, 7.5],
      rows: [
        '....RRR.......',
        '..RRRRRRR.....',
        '.gRRRRGGG.....',
        '.ggBBGGGG.....',
        'TBBBBBBBBBB...',
        '.bbWhBBBBBBBL.',
        '..bWWbbbbddL..',
        '..ssbbbWhd....',
        '.....ssWWss...',
        '.......ssss...',
      ],
    },
    s: {
      anchor: [5, 7.5],
      rows: [
        '..RRRRRR..',
        '.bGGGGGGb.',
        '.GGGGGGGG.',
        '.BBBBBBBB.',
        'LBBBddBBBL',
        'dddddddddd',
        'WWbbbbbbWW',
        'WWssssssWW',
        '.ssssssss.',
      ],
    },
    ne: {
      anchor: [7.5, 7],
      rows: [
        '.......RRR....',
        '.....RRRRRRR..',
        '....GGGGRRBB..',
        '...BGGGGBBggBL',
        '..BBBBBBBBggb.',
        '.TbbbbBBBBWhb.',
        '.ddTbbWhbbWW..',
        '..ddbbWWss....',
        '....ssssss....',
      ],
    },
    n: {
      anchor: [5, 7.5],
      rows: [
        '..RRRRRR..',
        '.bGGGGGGb.',
        '.bGGGGGGb.',
        '.BBBBBBBB.',
        'TbbbddbbbT',
        'dddddddddd',
        'WWbbbbbbWW',
        'WWssssssWW',
        '.ssssssss.',
      ],
    },
  },
  mototaxi: {
    e: {
      anchor: [5.5, 6.5],
      rows: [
        '..RRRRRR...',
        '.RRRRRRGG..',
        '.gddddgGG..',
        'TBBBBBBBB..',
        '.bbbbbBBBB.',
        '.dWhbbbdWhL',
        '..WW....WW.',
        '.sssssssss.',
      ],
    },
    se: {
      anchor: [5.5, 7],
      rows: [
        '...RRRR....',
        '..RRRRRGG..',
        '.gdddGGGG..',
        'TBBddBBBB..',
        '.bWhBBBBBb.',
        '..WWbbdLdd.',
        '....ssWhs..',
        '.....sWWs..',
        '......sss..',
      ],
    },
    s: {
      anchor: [4, 7.5],
      rows: [
        '..RRRR..',
        '.RRRRRR.',
        '.GGGGGG.',
        '.BBBBBB.',
        '.BBLLBB.',
        '.dddddd.',
        'WWbWhbWW',
        'WWsWWsWW',
        '.ssssss.',
      ],
    },
    ne: {
      anchor: [5.5, 6.5],
      rows: [
        '....RRRR...',
        '...RRRRRR..',
        '..BBdddgGB.',
        '.TBBdddgGBL',
        '.dTbBBBWhb.',
        '..ddWhdWW..',
        '....WWss...',
        '...sssss...',
      ],
    },
    n: {
      anchor: [4, 7.5],
      rows: [
        '..RRRR..',
        '.RRRRRR.',
        '.RggggR.',
        '.BBBBBB.',
        'TBBBBBBT',
        '.dddddd.',
        'WWbbbbWW',
        'WWssssWW',
        '.ssssss.',
      ],
    },
  },
  combi: {
    e: {
      anchor: [8, 6.5],
      rows: [
        '.RRRRRRRRRRRRR..',
        '.RggbggbggbGGG..',
        '.RggbggbggbGGG..',
        'TBBBBBBBBBBBBBB.',
        'TbbbbbbbbbbbbbBL',
        'dbWhbbbbbbbbWhdd',
        '..WW........WW..',
        '.ssssssssssssss.',
      ],
    },
    se: {
      anchor: [7.5, 8.5],
      rows: [
        '....RRRRR.......',
        '..RRRRRRRRR.....',
        '.gRRRRRRRRGGG...',
        '.ggbggbRRGGGG...',
        'TBBBBBBBBBBBB...',
        '.bggbggBBBBBBB..',
        '.bbWhbbbbBBBBBL.',
        '..bWWbbbbbbddL..',
        '..ssbbbbWhddd...',
        '.....sssWWss....',
        '.......sssss....',
      ],
    },
    s: {
      anchor: [5, 8.5],
      rows: [
        '..RRRRRR..',
        '.RRRRRRRR.',
        '.GGGGGGGG.',
        '.GGGGGGGG.',
        '.BBBBBBBB.',
        'LbbbddbbbL',
        'dddddddddd',
        'WWbbbbbbWW',
        'WWssssssWW',
        '.ssssssss.',
      ],
    },
    ne: {
      anchor: [8.5, 8],
      rows: [
        '.......RRRRR....',
        '.....RRRRRRRRR..',
        '....GGGGGRRRRR..',
        '...BGGGGgRRRRRBL',
        '..BBBBBBBggbggB.',
        '.TbbbbBBBBBBWhb.',
        '.ddTbbbbbbbbWW..',
        '..ddbbbbWhdd....',
        '....bbbbWWssss..',
        '......ssssssss..',
      ],
    },
    n: {
      anchor: [5, 8.5],
      rows: [
        '..RRRRRR..',
        '.RRRRRRRR.',
        '.bGGGGGGb.',
        '.bGGGGGGb.',
        '.BBBBBBBB.',
        'TbbbddbbbT',
        'dddddddddd',
        'WWbbbbbbWW',
        'WWssssssWW',
        '.ssssssss.',
      ],
    },
  },
};

const PERSON_BASE_GRIDS: Record<BaseDirection, Record<WalkFrame, readonly string[]>> = {
  s: {
    0: ['..HHH..', '..FFF..', '.tTTTt.', '.tTTTt.', '..PPP..', '.PP.P..', '.SS..S.', '.sssss.'],
    1: ['..HHH..', '..FFF..', '..TTT..', '.tTTTt.', '..PPP..', '..PPP..', '..SSS..', '..sss..'],
    2: ['..HHH..', '..FFF..', '.tTTTt.', '.tTTTt.', '..PPP..', '..P.PP.', '.S..SS.', '.sssss.'],
    3: ['..HHH..', '..FFF..', '..TTT..', '.tTTTt.', '..PPP..', '..PPP..', '..SSS..', '..sss..'],
  },
  n: {
    0: ['..HHH..', '..HHH..', '.tTTTt.', '.tTTTt.', '..PPP..', '.PP.P..', '.SS..S.', '.sssss.'],
    1: ['..HHH..', '..HHH..', '..tTt..', '.tTTTt.', '..PPP..', '..PPP..', '..SSS..', '..sss..'],
    2: ['..HHH..', '..HHH..', '.tTTTt.', '.tTTTt.', '..PPP..', '..P.PP.', '.S..SS.', '.sssss.'],
    3: ['..HHH..', '..HHH..', '..tTt..', '.tTTTt.', '..PPP..', '..PPP..', '..SSS..', '..sss..'],
  },
  e: {
    0: ['..HHH..', '..HHF..', '..TTT..', '.tTTTt.', '..PPP..', '.P...P.', '.S...S.', '.sssss.'],
    1: ['..HHH..', '..HHF..', '..TTT..', '..TtT..', '..PPP..', '..PP...', '..SS...', '..sss..'],
    2: ['..HHH..', '..HHF..', '..TTT..', '..tTt..', '..PPP..', '.P..P..', 'SS..S..', '.sssss.'],
    3: ['..HHH..', '..HHF..', '..TTT..', '..TtT..', '..PPP..', '..PP...', '..SS...', '..sss..'],
  },
  se: {
    0: ['..HHH..', '..HFF..', '.tTTTt.', '..TTT..', '..PPP..', '.P...P.', '.S...S.', '.sssss.'],
    1: ['..HHH..', '..HFF..', '..TTT..', '..TtT..', '..PPP..', '..PP...', '..SS...', '..sss..'],
    2: ['..HHH..', '..HFF..', '.tTTTt.', '..TTT..', '..PPP..', '..P.P..', '.S..SS.', '.sssss.'],
    3: ['..HHH..', '..HFF..', '..TTT..', '..TtT..', '..PPP..', '..PP...', '..SS...', '..sss..'],
  },
  ne: {
    0: ['..HHH..', '..HHF..', '.tTTTt.', '..tTt..', '..PPP..', '.P...P.', '.S...S.', '.sssss.'],
    1: ['..HHH..', '..HHF..', '..tTt..', '..tTt..', '..PPP..', '..PP...', '..SS...', '..sss..'],
    2: ['..HHH..', '..HHF..', '.tTTTt.', '..tTt..', '..PPP..', '..P.P..', '.S..SS.', '.sssss.'],
    3: ['..HHH..', '..HHF..', '..tTt..', '..tTt..', '..PPP..', '..PP...', '..SS...', '..sss..'],
  },
};

function mirrorRows(rows: readonly string[]): string[] {
  return rows.map((row) => [...row].reverse().join(''));
}

function resolveDirection(heading: Heading): { base: BaseDirection; flip: boolean } {
  switch (heading) {
    case 'w': return { base: 'e', flip: true };
    case 'sw': return { base: 'se', flip: true };
    case 'nw': return { base: 'ne', flip: true };
    default: return { base: heading, flip: false };
  }
}

export function carSpriteGrid(variant: CarVariant, heading: Heading): SpriteGrid {
  const { base, flip } = resolveDirection(heading);
  const spec = CAR_BASE_GRIDS[variant][base];
  const rows = flip ? mirrorRows(spec.rows) : spec.rows;
  const width = rows[0].length;
  const height = rows.length;
  const anchor: Point = [flip ? width - spec.anchor[0] : spec.anchor[0], spec.anchor[1]];
  return { rows, width, height, anchor };
}

export function personSpriteGrid(heading: Heading, frame: WalkFrame): SpriteGrid {
  const { base, flip } = resolveDirection(heading);
  const raw = PERSON_BASE_GRIDS[base][frame];
  const rows = flip ? mirrorRows(raw) : raw;
  const width = rows[0].length;
  const height = rows.length;
  return { rows, width, height, anchor: [width / 2, height - 1] };
}

type CachedTile = {
  canvas: HTMLCanvasElement;
  anchor: Point;
};

const spriteCache = new Map<string, CachedTile>();

export function clearSpriteCache() {
  spriteCache.clear();
}

function createTileCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function paintGridPixels(
  context: CanvasRenderingContext2D,
  rows: readonly string[],
  colors: Readonly<Record<string, string | undefined>>,
  offsetX: number,
  offsetY: number,
  unit = 1,
) {
  for (let row = 0; row < rows.length; row++) {
    const line = rows[row];
    for (let col = 0; col < line.length; col++) {
      const token = line[col];
      if (token === '.') continue;
      const color = colors[token];
      if (!color) continue;
      context.fillStyle = color;
      context.fillRect(offsetX + col * unit, offsetY + row * unit, unit, unit);
    }
  }
}

function paintNightCarGlow(
  context: CanvasRenderingContext2D,
  grid: SpriteGrid,
  heading: Heading,
  palette: CarPalette,
  pad: number,
) {
  const [hx, hy] = HEADING_VECTORS[heading];
  const [px, py] = Math.abs(hx) >= Math.abs(hy) ? [0, 1] : [1, 0];

  for (let row = 0; row < grid.rows.length; row++) {
    const line = grid.rows[row];
    for (let col = 0; col < line.length; col++) {
      const token = line[col];
      if (token === 'L') {
        const cx = pad + col;
        const cy = pad + row;
        context.fillStyle = palette.beamSoft;
        for (let step = 2; step <= 4; step++) {
          const bx = Math.round(cx + hx * step);
          const by = Math.round(cy + hy * step);
          context.fillRect(bx, by, 1, 1);
          if (step >= 3) {
            context.fillRect(bx + px, by + py, 1, 1);
            context.fillRect(bx - px, by - py, 1, 1);
          }
        }
        context.fillStyle = palette.beam;
        for (let step = 1; step <= 2; step++) {
          context.fillRect(Math.round(cx + hx * step), Math.round(cy + hy * step), 1, 1);
        }
      } else if (token === 'T') {
        context.fillStyle = palette.tailGlow;
        context.fillRect(Math.round(pad + col - hx), Math.round(pad + row - hy), 1, 1);
      }
    }
  }

  // Cuando el vehículo va de espaldas ('n'), proyecta un halo suave delante del capó.
  if (heading === 'n') {
    context.fillStyle = palette.beamSoft;
    for (const col of [2, Math.max(2, grid.width - 3)]) {
      context.fillRect(pad + col, pad - 1, 1, 2);
      context.fillRect(pad + col - 1, pad - 2, 3, 1);
    }
  }
}

function carColorMap(palette: CarPalette): Record<string, string> {
  return {
    R: palette.roof,
    B: palette.body,
    b: palette.bodyDark,
    G: palette.glass,
    g: palette.glassSide,
    d: palette.trim,
    W: palette.wheel,
    h: palette.hubcap,
    L: palette.headlight,
    T: palette.taillight,
    s: palette.shadow,
  };
}

function personColorMap(palette: PersonPalette): Record<string, string> {
  return {
    H: palette.hair,
    F: palette.skin,
    T: palette.shirt,
    t: palette.shirtDark,
    P: palette.pants,
    S: palette.shoe,
    s: palette.shadow,
  };
}

function getCarTile(variant: CarVariant, heading: Heading, palette: CarPalette): CachedTile | null {
  const key = `car:${variant}:${heading}:${palette.key}:${palette.theme}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const grid = carSpriteGrid(variant, heading);
  const pad = palette.theme === 'night' ? 4 : 0;
  const canvas = createTileCanvas(grid.width + pad * 2, grid.height + pad * 2);
  const tileCtx = canvas?.getContext('2d');
  if (!canvas || !tileCtx) return null;

  tileCtx.imageSmoothingEnabled = false;
  if (palette.theme === 'night') paintNightCarGlow(tileCtx, grid, heading, palette, pad);
  paintGridPixels(tileCtx, grid.rows, carColorMap(palette), pad, pad, 1);

  const entry: CachedTile = { canvas, anchor: [grid.anchor[0] + pad, grid.anchor[1] + pad] };
  spriteCache.set(key, entry);
  return entry;
}

function getPersonTile(heading: Heading, frame: WalkFrame, palette: PersonPalette): CachedTile | null {
  const key = `person:${heading}:${frame}:${palette.key}:${palette.theme}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const grid = personSpriteGrid(heading, frame);
  const canvas = createTileCanvas(grid.width, grid.height);
  const tileCtx = canvas?.getContext('2d');
  if (!canvas || !tileCtx) return null;

  tileCtx.imageSmoothingEnabled = false;
  paintGridPixels(tileCtx, grid.rows, personColorMap(palette), 0, 0, 1);

  const entry: CachedTile = { canvas, anchor: grid.anchor };
  spriteCache.set(key, entry);
  return entry;
}

function resolveSnap(context: CanvasRenderingContext2D, dpr?: number): number {
  if (dpr && dpr > 0) return dpr;
  if (typeof context.getTransform === 'function') {
    const scaleX = context.getTransform().a;
    if (scaleX > 0) return scaleX;
  }
  return 1;
}

function snapCoord(value: number, snap: number): number {
  return Math.round(value * snap) / snap;
}

function blitTile(
  context: CanvasRenderingContext2D,
  tile: CachedTile,
  x: number,
  y: number,
  pixelUnit: number,
  snap: number,
) {
  context.imageSmoothingEnabled = false;
  const drawX = snapCoord(x - tile.anchor[0] * pixelUnit, snap);
  const drawY = snapCoord(y - tile.anchor[1] * pixelUnit, snap);
  const drawW = Math.max(1 / snap, snapCoord(tile.canvas.width * pixelUnit, snap));
  const drawH = Math.max(1 / snap, snapCoord(tile.canvas.height * pixelUnit, snap));
  context.drawImage(tile.canvas, drawX, drawY, drawW, drawH);
}

/**
 * Dibuja un vehículo en pixel art isométrico centrado en su punto de contacto (x, y).
 */
export function drawCar(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  heading: Heading,
  variant: CarVariant,
  palette: CarPalette,
  dpr?: number,
) {
  const pixelUnit = Math.max(0.45, scale * 0.52);
  const snap = resolveSnap(context, dpr);
  const tile = getCarTile(variant, heading, palette);
  if (tile) {
    blitTile(context, tile, x, y, pixelUnit, snap);
    return;
  }
  const grid = carSpriteGrid(variant, heading);
  context.imageSmoothingEnabled = false;
  const originX = snapCoord(x - grid.anchor[0] * pixelUnit, snap);
  const originY = snapCoord(y - grid.anchor[1] * pixelUnit, snap);
  paintGridPixels(context, grid.rows, carColorMap(palette), originX, originY, pixelUnit);
}

/**
 * Dibuja un peatón en pixel art con ciclo de caminata, orientado según su rumbo.
 */
export function drawPerson(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  heading: Heading,
  frame: WalkFrame,
  palette: PersonPalette,
  dpr?: number,
) {
  const pixelUnit = Math.max(0.42, scale * 0.5);
  const snap = resolveSnap(context, dpr);
  const tile = getPersonTile(heading, frame, palette);
  if (tile) {
    blitTile(context, tile, x, y, pixelUnit, snap);
    return;
  }
  const grid = personSpriteGrid(heading, frame);
  context.imageSmoothingEnabled = false;
  const originX = snapCoord(x - grid.anchor[0] * pixelUnit, snap);
  const originY = snapCoord(y - grid.anchor[1] * pixelUnit, snap);
  paintGridPixels(context, grid.rows, personColorMap(palette), originX, originY, pixelUnit);
}
