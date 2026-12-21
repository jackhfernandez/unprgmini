import type { Point } from '../domain/campus.ts';
import { project, tilt } from './projection.ts';
import type { CarPalette, CarVariant, PersonPalette } from './sprites.ts';

// Modelos 3D de bajo polígono para carros y peatones. Cada modelo es una lista de
// bloques convexos en coordenadas locales: u avanza hacia el frente, v hacia la
// derecha y z hacia arriba, en metros del mapa (exagerados para que se lean).
// Se proyectan con la misma proyección isométrica que los edificios, así que
// conservan la perspectiva en cualquier rumbo y giro de cámara.

type Range = readonly [number, number];
type Vec3 = readonly [number, number, number];

export type Face = 'top' | 'front' | 'back' | 'left' | 'right';

export type Decal = {
  face: Exclude<Face, 'top'>;
  /** Tramo horizontal sobre la cara: v en caras frontal/trasera, u en laterales. */
  span: Range;
  z: Range;
  color: string;
};

export type Block = {
  u: Range;
  v: Range;
  z: Range;
  /** Recorte de la cara superior respecto de la base; admite valores negativos. */
  inset?: { front?: number; back?: number; left?: number; right?: number };
  layer: number;
  color: string;
  /** Color propio de algunas caras, por ejemplo vidrio en la cabina. */
  faces?: Partial<Record<Face, string>>;
  decals?: readonly Decal[];
};

export type Model = {
  blocks: readonly Block[];
  /** Huella para la sombra en el suelo. */
  footprint: { u: Range; v: Range };
  lights?: { front: Range; v: readonly number[]; z: number };
};

export type Pose = {
  /** Punto de contacto en pantalla. */
  x: number;
  y: number;
  scale: number;
  turn: number;
  /** Rumbo unitario en coordenadas del mundo (este, sur). */
  tangent: Point;
};

type Polygon = { points: Point[]; color: string };

// --- Color ---------------------------------------------------------------------

const parsedColors = new Map<string, [number, number, number, number]>();
const shadeCache = new Map<string, Map<number, string>>();

function parseColor(color: string): [number, number, number, number] {
  const cached = parsedColors.get(color);
  if (cached) return cached;
  const hex = color.replace('#', '');
  const value = (index: number) => Number.parseInt(hex.slice(index, index + 2), 16);
  const parsed: [number, number, number, number] = [value(0), value(2), value(4), hex.length >= 8 ? value(6) / 255 : 1];
  parsedColors.set(color, parsed);
  return parsed;
}

export function shade(color: string, factor: number): string {
  let byFactor = shadeCache.get(color);
  if (!byFactor) {
    byFactor = new Map();
    shadeCache.set(color, byFactor);
  }
  const key = Math.round(factor * 1000);
  const cached = byFactor.get(key);
  if (cached) return cached;
  const [r, g, b, a] = parseColor(color);
  const channel = (value: number) => Math.max(0, Math.min(255, Math.round(value * factor)));
  const result = `rgba(${channel(r)},${channel(g)},${channel(b)},${a})`;
  byFactor.set(key, result);
  return result;
}

// --- Geometría -----------------------------------------------------------------

function viewAngle(turn: number) {
  return (turn + 1) * Math.PI / 4;
}

const viewTrig = Array.from({ length: 8 }, (_, turn) => {
  const angle = viewAngle(turn);
  return { sin: Math.sin(angle), cos: Math.cos(angle) };
});

/** Profundidad hacia el espectador: crece hacia la parte baja de la pantalla. */
export function viewDepth([east, south]: Point, turn: number): number {
  const { sin, cos } = viewTrig[turn];
  return east * sin + south * cos;
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(a: Vec3): Vec3 {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
}

/** Ocho vértices del bloque en el mundo: base (0-3) y techo (4-7), en orden frente-derecha, frente-izquierda, atrás-izquierda, atrás-derecha. */
function blockCorners(block: Block, tangent: Point): Vec3[] {
  const [tx, ty] = tangent;
  const nx = -ty;
  const ny = tx;
  const toWorld = (u: number, v: number, z: number): Vec3 => [u * tx + v * nx, u * ty + v * ny, z];
  const { front = 0, back = 0, left = 0, right = 0 } = block.inset ?? {};
  const [u0, u1] = block.u;
  const [v0, v1] = block.v;
  const [z0, z1] = block.z;
  return [
    toWorld(u1, v1, z0), toWorld(u1, v0, z0), toWorld(u0, v0, z0), toWorld(u0, v1, z0),
    toWorld(u1 - front, v1 - right, z1), toWorld(u1 - front, v0 + left, z1),
    toWorld(u0 + back, v0 + left, z1), toWorld(u0 + back, v1 - right, z1),
  ];
}

// Vértices de cada cara; para las laterales el orden es base, techo, techo, base.
const FACE_INDICES: Readonly<Record<Face, readonly number[]>> = {
  top: [4, 5, 6, 7],
  front: [0, 4, 5, 1],
  back: [2, 6, 7, 3],
  left: [1, 5, 6, 2],
  right: [3, 7, 4, 0],
};
const FACES: readonly Face[] = ['top', 'front', 'back', 'left', 'right'];
const FACE_ORDER: Readonly<Record<Face, readonly [number, number, number, number]>> = {
  top: [4, 5, 6, 7],
  front: [0, 4, 5, 1],
  back: [2, 6, 7, 3],
  left: [1, 5, 6, 2],
  right: [3, 7, 4, 0],
};

export function visibleFaces(block: Block, tangent: Point, turn: number): Face[] {
  const corners = blockCorners(block, tangent);
  const viewer = towardViewer(turn);
  return FACES.filter((face) => {
    const normal = faceNormal(corners, face);
    return dot(normal, viewer) > 1e-6;
  });
}

function faceNormal(corners: readonly Vec3[], face: Face): Vec3 {
  const indices = FACE_ORDER[face];
  const a = corners[indices[0]];
  const b = corners[indices[1]];
  const c = corners[indices[2]];
  const d = corners[indices[3]];
  // Diagonales del cuadrilátero: funciona también con caras inclinadas o degeneradas en una arista.
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
  const vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const fx = (a[0] + b[0] + c[0] + d[0]) / 4;
  const fy = (a[1] + b[1] + c[1] + d[1]) / 4;
  const fz = (a[2] + b[2] + c[2] + d[2]) / 4;
  let sx = 0, sy = 0, sz = 0;
  for (const corner of corners) {
    sx += corner[0];
    sy += corner[1];
    sz += corner[2];
  }
  const bx = sx / corners.length;
  const by = sy / corners.length;
  const bz = sz / corners.length;
  if (nx * (fx - bx) + ny * (fy - by) + nz * (fz - bz) < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const length = Math.hypot(nx, ny, nz) || 1;
  return [nx / length, ny / length, nz / length];
}

const viewerCache = new Map<number, Vec3>();
const lightCache = new Map<number, Vec3>();

function towardViewer(turn: number): Vec3 {
  let viewer = viewerCache.get(turn);
  if (!viewer) {
    const { sin, cos } = viewTrig[turn];
    viewer = [sin, cos, tilt];
    viewerCache.set(turn, viewer);
  }
  return viewer;
}

function lightDirection(turn: number): Vec3 {
  // Luz desde arriba a la izquierda de la pantalla, igual que las fachadas claras de los edificios.
  let light = lightCache.get(turn);
  if (!light) {
    const { sin, cos } = viewTrig[turn];
    const screenRight: Vec3 = [cos, -sin, 0];
    const towardScreenBottom: Vec3 = [sin, cos, 0];
    light = normalize([
      -0.55 * screenRight[0] + 0.45 * towardScreenBottom[0],
      -0.55 * screenRight[1] + 0.45 * towardScreenBottom[1],
      0.85,
    ]);
    lightCache.set(turn, light);
  }
  return light;
}

function brightness(normal: Vec3, light: Vec3): number {
  return 0.6 + 0.48 * Math.max(0, dot(normal, light));
}

function toScreen(point: Vec3, pose: Pose): Point {
  const [x, y] = project([point[0], point[1]], pose.turn, point[2]);
  return [pose.x + x * pose.scale, pose.y + y * pose.scale];
}

function decalCorners(block: Block, decal: Decal, corners: readonly Vec3[]): Vec3[] {
  // Interpola sobre la cara: s recorre el tramo horizontal y t la altura.
  const [z0, z1] = block.z;
  const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const indices = FACE_INDICES[decal.face];
  const [bottomA, topA, topB, bottomB] = indices.map((index) => corners[index]);
  const range = decal.face === 'front' || decal.face === 'back' ? block.v : block.u;
  // Recorrido de la cara en la base: desde bottomA hasta bottomB.
  const startValue = decal.face === 'front' ? range[1] : decal.face === 'back' ? range[0] : decal.face === 'left' ? range[1] : range[0];
  const endValue = decal.face === 'front' ? range[0] : decal.face === 'back' ? range[1] : decal.face === 'left' ? range[0] : range[1];
  const along = (value: number) => (value - startValue) / (endValue - startValue);
  const height = (value: number) => (value - z0) / (z1 - z0);
  const point = (s: number, t: number) => lerp(lerp(bottomA, bottomB, s), lerp(topA, topB, s), t);
  const [s0, s1] = [along(decal.span[0]), along(decal.span[1])];
  const [t0, t1] = [height(decal.z[0]), height(decal.z[1])];
  return [point(s0, t0), point(s0, t1), point(s1, t1), point(s1, t0)];
}

type PreparedBlock = {
  block: Block;
  index: number;
  corners: Vec3[];
  screen: Point[];
  box: readonly [number, number, number, number];
  depth: number;
};

/**
 * Ordena los bloques de un modelo por capa y, dentro de cada capa, mediante separación por ejes
 * locales (u, v, z) respecto a la dirección de la cámara para evitar solapamientos invertidos.
 */
export function orderModelBlocks(blocks: readonly Block[], pose: Pose): readonly Block[] {
  return prepareOrderedBlocks(blocks, pose).map(({ block }) => block);
}

function prepareOrderedBlocks(blocks: readonly Block[], pose: Pose): PreparedBlock[] {
  const viewer = towardViewer(pose.turn);
  const [tx, ty] = pose.tangent;
  const du = tx * viewer[0] + ty * viewer[1];
  const dv = -ty * viewer[0] + tx * viewer[1];
  const eps = 1e-4;
  const behind = (a: Block, b: Block) =>
    (du > 1e-6 && a.u[1] <= b.u[0] + eps)
    || (du < -1e-6 && a.u[0] >= b.u[1] - eps)
    || (dv > 1e-6 && a.v[1] <= b.v[0] + eps)
    || (dv < -1e-6 && a.v[0] >= b.v[1] - eps)
    || a.z[1] <= b.z[0] + eps;

  const byLayer = new Map<number, PreparedBlock[]>();
  blocks.forEach((block, index) => {
    const corners = blockCorners(block, pose.tangent);
    const screen = corners.map((corner) => toScreen(corner, pose));
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of screen) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const centerU = (block.u[0] + block.u[1]) / 2;
    const centerV = (block.v[0] + block.v[1]) / 2;
    const depth = viewDepth([centerU * tx - centerV * ty, centerU * ty + centerV * tx], pose.turn);
    const item: PreparedBlock = { block, index, corners, screen, box: [minX, maxX, minY, maxY], depth };
    const group = byLayer.get(block.layer);
    if (group) group.push(item);
    else byLayer.set(block.layer, [item]);
  });

  const result: PreparedBlock[] = [];
  for (const layer of [...byLayer.keys()].sort((a, b) => a - b)) {
    const group = byLayer.get(layer)!;
    const count = group.length;
    if (count <= 1) {
      result.push(...group);
      continue;
    }
    const outgoing: number[][] = Array.from({ length: count }, () => []);
    const indegree = new Int32Array(count);
    for (let i = 0; i < count; i++) {
      const a = group[i];
      for (let j = i + 1; j < count; j++) {
        const b = group[j];
        if (a.box[1] < b.box[0] || b.box[1] < a.box[0] || a.box[3] < b.box[2] || b.box[3] < a.box[2]) continue;
        const aBeforeB = behind(a.block, b.block);
        const bBeforeA = behind(b.block, a.block);
        if (aBeforeB && !bBeforeA) {
          outgoing[i].push(j);
          indegree[j]++;
        } else if (bBeforeA && !aBeforeB) {
          outgoing[j].push(i);
          indegree[i]++;
        }
      }
    }
    const emitted = new Uint8Array(count);
    for (let step = 0; step < count; step++) {
      let pick = -1;
      for (let i = 0; i < count; i++) {
        if (emitted[i] || indegree[i] !== 0) continue;
        if (pick < 0 || group[i].depth < group[pick].depth - 1e-6
          || (Math.abs(group[i].depth - group[pick].depth) <= 1e-6 && group[i].index < group[pick].index)) {
          pick = i;
        }
      }
      if (pick < 0) {
        for (let i = 0; i < count; i++) {
          if (emitted[i]) continue;
          if (pick < 0 || group[i].depth < group[pick].depth - 1e-6
            || (Math.abs(group[i].depth - group[pick].depth) <= 1e-6 && group[i].index < group[pick].index)) {
            pick = i;
          }
        }
      }
      emitted[pick] = 1;
      result.push(group[pick]);
      for (const next of outgoing[pick]) indegree[next]--;
    }
  }
  return result;
}

/** Convierte el modelo en polígonos de pantalla ya ordenados para pintar. */
export function modelPolygons(model: Model, pose: Pose): Polygon[] {
  const light = lightDirection(pose.turn);
  const viewer = towardViewer(pose.turn);
  const ordered = prepareOrderedBlocks(model.blocks, pose);

  const polygons: Polygon[] = [];
  for (const { block, corners, screen } of ordered) {
    for (const face of FACES) {
      const normal = faceNormal(corners, face);
      if (dot(normal, viewer) <= 1e-6) continue;
      const factor = brightness(normal, light);
      const base = block.faces?.[face] ?? block.color;
      const indices = FACE_ORDER[face];
      polygons.push({
        points: [screen[indices[0]], screen[indices[1]], screen[indices[2]], screen[indices[3]]],
        color: shade(base, factor),
      });
      for (const decal of block.decals ?? []) {
        if (decal.face !== face) continue;
        polygons.push({
          points: decalCorners(block, decal, corners).map((corner) => toScreen(corner, pose)),
          color: shade(decal.color, Math.min(1.15, factor + 0.08)),
        });
      }
    }
  }
  return polygons;
}

function fillPolygon(context: CanvasRenderingContext2D, points: readonly Point[], color: string) {
  context.fillStyle = color;
  context.beginPath();
  points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.closePath();
  context.fill();
}

function groundQuad(pose: Pose, u: Range, v: Range, shift: Point = [0, 0]): Point[] {
  const [tx, ty] = pose.tangent;
  const corner = (a: number, b: number): Point => {
    const [x, y] = project([a * tx - b * ty + shift[0], a * ty + b * tx + shift[1]], pose.turn);
    return [pose.x + x * pose.scale, pose.y + y * pose.scale];
  };
  return [corner(u[1], v[1]), corner(u[1], v[0]), corner(u[0], v[0]), corner(u[0], v[1])];
}

function groundPolygon(pose: Pose, points: readonly Point[]): Point[] {
  const [tx, ty] = pose.tangent;
  return points.map(([u, v]) => {
    const [x, y] = project([u * tx - v * ty, u * ty + v * tx], pose.turn);
    return [pose.x + x * pose.scale, pose.y + y * pose.scale];
  });
}

type ModelDrawOptions = { shadow: string; night?: boolean; beam?: string; beamSoft?: string };

export function drawModel(context: CanvasRenderingContext2D, model: Model, pose: Pose, options: ModelDrawOptions) {
  drawModelGround(context, model, pose, options);
  for (const polygon of modelPolygons(model, pose)) fillPolygon(context, polygon.points, polygon.color);
}

/** Sombra y haz de luz en el suelo: se pintan antes que el volumen del modelo. */
function drawModelGround(context: CanvasRenderingContext2D, model: Model, pose: Pose, options: ModelDrawOptions) {
  // Sombra suave en el suelo, desplazada hacia la parte baja derecha como la de los árboles.
  const angle = viewAngle(pose.turn);
  const extent = Math.min(1, Math.max(0.25, (model.footprint.u[1] - model.footprint.u[0]) / 4));
  const shift: Point = [
    (0.45 * Math.cos(angle) + 0.35 * Math.sin(angle)) * extent,
    (-0.45 * Math.sin(angle) + 0.35 * Math.cos(angle)) * extent,
  ];
  const padU = 0.2 * extent;
  const padV = 0.15 * extent;
  fillPolygon(context, groundQuad(pose, [model.footprint.u[0] - padU, model.footprint.u[1] + padU], [model.footprint.v[0] - padV, model.footprint.v[1] + padV], shift), options.shadow);

  if (options.night && model.lights && options.beam && options.beamSoft) {
    // Haz de luz en el suelo: un trapecio que se abre hacia adelante, más intenso cerca del carro.
    const [, front] = model.lights.front;
    const near = Math.max(0.5, Math.abs(model.lights.v[0] ?? 0) + 0.4);
    fillPolygon(context, groundPolygon(pose, [[front, near], [front + 7.5, near + 2.2], [front + 7.5, -near - 2.2], [front, -near]]), options.beamSoft);
    fillPolygon(context, groundPolygon(pose, [[front, near], [front + 3.8, near + 1], [front + 3.8, -near - 1], [front, -near]]), options.beam);
  }
}

// --- Carros --------------------------------------------------------------------

function wheel(u: number, side: 1 | -1, halfWidth: number, palette: CarPalette, radius = 0.55, width = 0.62): Block {
  const outer = side * halfWidth;
  const inner = outer - side * width;
  return {
    u: [u - radius, u + radius],
    v: side > 0 ? [inner, outer] : [outer, inner],
    z: [0, radius * 1.9],
    inset: { front: radius * 0.35, back: radius * 0.35 },
    layer: 0,
    color: palette.wheel,
    decals: [{ face: side > 0 ? 'right' : 'left', span: [u - radius * 0.4, u + radius * 0.4], z: [radius * 0.55, radius * 1.3], color: palette.hubcap }],
  };
}

function sedan(palette: CarPalette): Model {
  const half = 1.15;
  return {
    footprint: { u: [-2.6, 2.6], v: [-half, half] },
    lights: { front: [-2.6, 2.6], v: [-0.75, 0.75], z: 0.65 },
    blocks: [
      wheel(1.6, 1, half - 0.03, palette, 0.34, 0.36), wheel(1.6, -1, half - 0.03, palette, 0.34, 0.36),
      wheel(-1.6, 1, half - 0.03, palette, 0.34, 0.36), wheel(-1.6, -1, half - 0.03, palette, 0.34, 0.36),
      {
        u: [-2.6, 2.6], v: [-half, half], z: [0.3, 0.96], inset: { front: 0.22, back: 0.12, left: 0.05, right: 0.05 },
        layer: 1, color: palette.body,
        decals: [
          { face: 'front', span: [0.46, 0.94], z: [0.58, 0.76], color: palette.headlight },
          { face: 'front', span: [-0.94, -0.46], z: [0.58, 0.76], color: palette.headlight },
          { face: 'front', span: [-0.38, 0.38], z: [0.44, 0.68], color: palette.trim },
          { face: 'back', span: [0.52, 0.96], z: [0.6, 0.78], color: palette.taillight },
          { face: 'back', span: [-0.96, -0.52], z: [0.6, 0.78], color: palette.taillight },
          { face: 'right', span: [-2.52, 2.52], z: [0.3, 0.43], color: palette.trim },
          { face: 'left', span: [-2.52, 2.52], z: [0.3, 0.43], color: palette.trim },
        ],
      },
      {
        u: [-1.7, 0.85], v: [-1.04, 1.04], z: [0.96, 1.44], inset: { front: 0.58, back: 0.4, left: 0.14, right: 0.14 },
        layer: 2, color: palette.glass, faces: { left: palette.glassSide, right: palette.glassSide },
        decals: [
          { face: 'right', span: [-0.34, -0.22], z: [0.96, 1.44], color: palette.body },
          { face: 'left', span: [-0.34, -0.22], z: [0.96, 1.44], color: palette.body },
        ],
      },
      { u: [-1.3, 0.27], v: [-0.9, 0.9], z: [1.44, 1.54], layer: 3, color: palette.roof },
    ],
  };
}

function combi(palette: CarPalette): Model {
  const half = 1.25;
  return {
    footprint: { u: [-3.1, 3.1], v: [-half, half] },
    lights: { front: [-3.1, 3.1], v: [-0.85, 0.85], z: 0.65 },
    blocks: [
      wheel(2.05, 1, half - 0.03, palette, 0.36, 0.4), wheel(2.05, -1, half - 0.03, palette, 0.36, 0.4),
      wheel(-2.0, 1, half - 0.03, palette, 0.36, 0.4), wheel(-2.0, -1, half - 0.03, palette, 0.36, 0.4),
      {
        u: [-3.1, 3.1], v: [-half, half], z: [0.32, 1.32], inset: { front: 0.1 },
        layer: 1, color: palette.body,
        decals: [
          { face: 'front', span: [0.52, 1.02], z: [0.62, 0.82], color: palette.headlight },
          { face: 'front', span: [-1.02, -0.52], z: [0.62, 0.82], color: palette.headlight },
          { face: 'front', span: [-0.4, 0.4], z: [0.46, 0.72], color: palette.trim },
          { face: 'back', span: [0.66, 1.05], z: [0.72, 0.96], color: palette.taillight },
          { face: 'back', span: [-1.05, -0.66], z: [0.72, 0.96], color: palette.taillight },
          { face: 'right', span: [-3.02, 3.02], z: [1.0, 1.13], color: palette.roof },
          { face: 'left', span: [-3.02, 3.02], z: [1.0, 1.13], color: palette.roof },
        ],
      },
      {
        u: [-3.1, 3.0], v: [-1.22, 1.22], z: [1.32, 1.96], inset: { front: 0.36, left: 0.04, right: 0.04 },
        layer: 2, color: palette.glass, faces: { left: palette.glassSide, right: palette.glassSide },
        decals: [-1.7, -0.25, 1.2].flatMap((u): Decal[] => [
          { face: 'right', span: [u - 0.08, u + 0.08], z: [1.32, 1.96], color: palette.roof },
          { face: 'left', span: [u - 0.08, u + 0.08], z: [1.32, 1.96], color: palette.roof },
        ]),
      },
      { u: [-3.1, 2.64], v: [-1.18, 1.18], z: [1.96, 2.18], inset: { front: 0.1, back: 0.04, left: 0.04, right: 0.04 }, layer: 3, color: palette.roof },
    ],
  };
}

function mototaxi(palette: CarPalette): Model {
  const half = 0.9;
  const post = (u: number, v: number): Block => ({ u: [u - 0.06, u + 0.06], v: [v - 0.06, v + 0.06], z: [0.88, 1.78], layer: 2, color: palette.trim });
  return {
    footprint: { u: [-1.65, 1.9], v: [-half, half] },
    lights: { front: [-1.65, 1.9], v: [0], z: 0.82 },
    blocks: [
      { u: [1.45, 1.92], v: [-0.13, 0.13], z: [0, 0.58], inset: { front: 0.12, back: 0.12 }, layer: 0, color: palette.wheel },
      wheel(-0.92, 1, half, palette, 0.3, 0.3), wheel(-0.92, -1, half, palette, 0.3, 0.3),
      {
        u: [0.54, 1.78], v: [-0.25, 0.25], z: [0.44, 0.92], inset: { front: 0.3 },
        layer: 1, color: palette.body,
        decals: [{ face: 'front', span: [-0.12, 0.12], z: [0.7, 0.86], color: palette.headlight }],
      },
      {
        u: [-1.65, 0.6], v: [-half + 0.03, half - 0.03], z: [0.34, 0.88], inset: { back: 0.06 },
        layer: 1, color: palette.body,
        decals: [
          { face: 'back', span: [0.54, 0.75], z: [0.54, 0.7], color: palette.taillight },
          { face: 'back', span: [-0.75, -0.54], z: [0.54, 0.7], color: palette.taillight },
        ],
      },
      post(0.56, 0.8), post(0.56, -0.8), post(-1.56, 0.8), post(-1.56, -0.8),
      { u: [-0.48, 0.32], v: [-0.66, 0.66], z: [0.88, 1.32], layer: 2, color: palette.trim },
      { u: [0.56, 0.92], v: [-0.22, 0.22], z: [0.92, 1.5], layer: 2, color: palette.bodyDark },
      { u: [0.6, 0.88], v: [-0.16, 0.16], z: [1.5, 1.76], layer: 3, color: '#c99b7c' },
      { u: [-1.72, 0.74], v: [-0.96, 0.96], z: [1.78, 1.92], inset: { front: -0.08 }, layer: 4, color: palette.roof },
    ],
  };
}

const carBuilders: Readonly<Record<CarVariant, (palette: CarPalette) => Model>> = { sedan, combi, mototaxi };
const carModelCache = new Map<string, Model>();

export function carModel(variant: CarVariant, palette: CarPalette): Model {
  const key = `${variant}:${palette.key}:${palette.theme}`;
  let model = carModelCache.get(key);
  if (!model) {
    model = carBuilders[variant](palette);
    carModelCache.set(key, model);
  }
  return model;
}

export function drawCarModel(context: CanvasRenderingContext2D, pose: Pose, variant: CarVariant, palette: CarPalette) {
  drawModel(context, carModel(variant, palette), pose, {
    shadow: palette.shadow,
    night: palette.theme === 'night',
    beam: palette.beam,
    beamSoft: palette.beamSoft,
  });
}

/** Como `drawCarModel`, pero estampa el volumen desde la caché de sprites de vehículos. */
export function drawCarSprite(
  context: CanvasRenderingContext2D, pose: Pose, variant: CarVariant, palette: CarPalette, rasterScale = pose.scale,
) {
  drawModelSprite(context, `car:${variant}:${palette.key}:${palette.theme}`, carModel(variant, palette), pose, {
    shadow: palette.shadow,
    night: palette.theme === 'night',
    beam: palette.beam,
    beamSoft: palette.beamSoft,
  }, rasterScale);
}

// --- Peatones ------------------------------------------------------------------

/** Fase continua de la caminata en radianes; un paso completo dura dos pasos de pie. */
export function walkPhase(time: number, stepMs = 190): number {
  return (time / (stepMs * 2)) * Math.PI * 2;
}

/**
 * Modelo de peatón para una fase de caminata. Las piernas y los brazos oscilan
 * hacia adelante y atrás en el sentido de la marcha, sin abrirse hacia los lados.
 */
export function personModel(palette: PersonPalette, phase: number): Model {
  const swing = Math.sin(phase);
  const stride = 0.22 * swing;
  const bob = 0.03 * Math.abs(Math.cos(phase));
  const hip = 0.74 + bob;
  const leg = (side: 1 | -1, foot: number): Block => ({
    // El pie se desplaza en u y la cadera queda fija: el bloque se inclina como una pierna.
    u: [foot - 0.11, foot + 0.11],
    v: side > 0 ? [0.02, 0.2] : [-0.2, -0.02],
    z: [0, hip],
    inset: { front: foot, back: -foot },
    layer: 0,
    color: palette.pants,
    decals: [
      { face: 'front', span: side > 0 ? [0.02, 0.2] : [-0.2, -0.02], z: [0, 0.14], color: palette.shoe },
      { face: side > 0 ? 'right' : 'left', span: [foot - 0.11, foot + 0.11], z: [0, 0.14], color: palette.shoe },
      { face: side > 0 ? 'left' : 'right', span: [foot - 0.11, foot + 0.11], z: [0, 0.14], color: palette.shoe },
      { face: 'back', span: side > 0 ? [0.02, 0.2] : [-0.2, -0.02], z: [0, 0.14], color: palette.shoe },
    ],
  });
  const arm = (side: 1 | -1, hand: number): Block => ({
    // La mano oscila y el hombro queda fijo.
    u: [hand - 0.1, hand + 0.1],
    v: side > 0 ? [0.27, 0.41] : [-0.41, -0.27],
    z: [hip + 0.08, hip + 0.62],
    inset: { front: hand, back: -hand },
    layer: 1,
    color: palette.shirt,
    decals: [
      { face: side > 0 ? 'right' : 'left', span: [hand - 0.1, hand + 0.1], z: [hip + 0.08, hip + 0.2], color: palette.skin },
      { face: 'front', span: side > 0 ? [0.27, 0.41] : [-0.41, -0.27], z: [hip + 0.08, hip + 0.2], color: palette.skin },
      { face: 'back', span: side > 0 ? [0.27, 0.41] : [-0.41, -0.27], z: [hip + 0.08, hip + 0.2], color: palette.skin },
    ],
  });
  const head = hip + 0.65;
  return {
    footprint: { u: [-0.22, 0.22], v: [-0.34, 0.34] },
    blocks: [
      leg(1, stride), leg(-1, -stride),
      arm(1, -stride * 0.8), arm(-1, stride * 0.8),
      { u: [-0.17, 0.17], v: [-0.28, 0.28], z: [hip - 0.05, hip + 0.64], inset: { left: 0.02, right: 0.02 }, layer: 1, color: palette.shirt, faces: { back: palette.shirtDark } },
      {
        u: [-0.16, 0.16], v: [-0.16, 0.16], z: [head, head + 0.28], layer: 2, color: palette.skin,
        faces: { back: palette.hair },
        decals: [
          { face: 'left', span: [-0.16, -0.02], z: [head + 0.08, head + 0.28], color: palette.hair },
          { face: 'right', span: [-0.16, -0.02], z: [head + 0.08, head + 0.28], color: palette.hair },
          { face: 'front', span: [-0.16, 0.16], z: [head + 0.21, head + 0.28], color: palette.hair },
        ],
      },
      { u: [-0.17, 0.15], v: [-0.17, 0.17], z: [head + 0.28, head + 0.35], inset: { front: 0.03, back: 0.03, left: 0.03, right: 0.03 }, layer: 3, color: palette.hair },
    ],
  };
}

export function drawPersonModel(context: CanvasRenderingContext2D, pose: Pose, phase: number, palette: PersonPalette) {
  drawModel(context, personModel(palette, phase), pose, { shadow: palette.shadow });
}

/** Paso de baile ambiental: brazos abiertos y alternados, sin representar una danza específica. */
export function dancerModel(palette: PersonPalette, phase: number): Model {
  const base = personModel(palette, phase);
  const swing = Math.sin(phase);
  const arm = (side: 1 | -1): Block => {
    const lift = 0.16 * side * swing;
    const outer = side * (0.48 + 0.12 * Math.cos(phase));
    return {
      u: [-0.08, 0.08],
      v: side > 0 ? [0.27, outer + 0.1] : [outer - 0.1, -0.27],
      z: [1.08 + lift, 1.28 + lift],
      layer: 2,
      color: palette.shirt,
      decals: [{ face: 'front', span: side > 0 ? [outer - 0.04, outer + 0.1] : [outer - 0.1, outer + 0.04], z: [1.08 + lift, 1.28 + lift], color: palette.skin }],
    };
  };
  return { ...base, blocks: [base.blocks[0], base.blocks[1], arm(1), arm(-1), ...base.blocks.slice(4)] };
}

export function drawDancerModel(context: CanvasRenderingContext2D, pose: Pose, phase: number, palette: PersonPalette) {
  drawModel(context, dancerModel(palette, phase), pose, { shadow: palette.shadow });
}

// --- Sprites de peatones -------------------------------------------------------

export const PERSON_SPRITE_DIRECTIONS = 16;
export const PERSON_SPRITE_PHASES = 8;
/**
 * Píxeles de dispositivo que pueden ocupar las páginas del atlas de peatones (~32 MB) antes de reciclar la
 * paleta menos usada. En la vista inicial todas las paletas caben con holgura; el límite solo actúa con mucho zoom.
 */
export const PERSON_SHEET_PIXEL_BUDGET = 8_000_000;

const PERSON_DIRECTION_STEP = Math.PI * 2 / PERSON_SPRITE_DIRECTIONS;
const PERSON_PHASE_STEP = Math.PI * 2 / PERSON_SPRITE_PHASES;

// Caja local conservadora en metros que contiene al peatón y su sombra en cualquier giro.
const PERSON_SPRITE_LEFT = -0.9;
const PERSON_SPRITE_RIGHT = 0.9;
const PERSON_SPRITE_TOP = -2.25;
const PERSON_SPRITE_BOTTOM = 0.45;

function personPhaseIndex(phase: number): number {
  return ((Math.round(phase / PERSON_PHASE_STEP) % PERSON_SPRITE_PHASES) + PERSON_SPRITE_PHASES) % PERSON_SPRITE_PHASES;
}

function personDirectionSector(tangent: Point): number {
  const angle = Math.atan2(tangent[1], tangent[0]);
  return ((Math.round(angle / PERSON_DIRECTION_STEP) % PERSON_SPRITE_DIRECTIONS) + PERSON_SPRITE_DIRECTIONS) % PERSON_SPRITE_DIRECTIONS;
}

/** Fase de caminata cuantizada a ocho posturas por ciclo. */
export function quantizePersonPhase(phase: number): number {
  return personPhaseIndex(phase) * PERSON_PHASE_STEP;
}

/** Rumbo cuantizado a dieciséis sectores, siempre unitario. */
export function quantizePersonTangent(tangent: Point): Point {
  const angle = personDirectionSector(tangent) * PERSON_DIRECTION_STEP;
  return [Math.cos(angle), Math.sin(angle)];
}

function normalizePersonTurn(turn: number): number {
  return ((Math.round(turn) % 8) + 8) % 8;
}

function quantizePersonScale(scale: number): number {
  return Math.max(1, Math.round(scale * 100)) / 100;
}

function paletteSignature(palette: PersonPalette): string {
  return [
    palette.theme, palette.hair, palette.skin, palette.shirt, palette.shirtDark,
    palette.pants, palette.shoe, palette.shadow,
  ].join('|');
}

/** Clave completa de un sprite de peatón: colores reales, pose cuantizada, escala y dpr. */
export function personSpriteKey(pose: Pose, phase: number, palette: PersonPalette, dpr = 1): string {
  return [
    paletteSignature(palette),
    normalizePersonTurn(pose.turn),
    personDirectionSector(pose.tangent),
    personPhaseIndex(phase),
    Math.max(1, Math.round(pose.scale * 100)),
    Math.max(1, Math.round(dpr * 1000)),
  ].join('|');
}

/**
 * Las hojas de todas las paletas comparten páginas de un atlas: estampar a cien personas desde una sola
 * textura cuesta mucho menos a la GPU que hacerlo desde cien lienzos distintos.
 */
const ATLAS_PAGE_SIZE = 2048;
const ATLAS_SHEETS_PER_PAGE = 256;

type AtlasPage = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  /** Huecos libres de la página, como índices de su grilla de hojas. */
  free: number[];
};

/**
 * Hoja de sprites de una paleta dentro del atlas: 16 filas de rumbo por 8 columnas de postura. Cada celda
 * se rasteriza la primera vez que se usa, así el coste se reparte entre cuadros.
 */
type PersonSheet = {
  page: AtlasPage;
  slot: number;
  x: number;
  y: number;
  /** Bits de las posturas ya rasterizadas, una entrada por rumbo. */
  ready: Uint8Array;
  /** Bits de las posturas pendientes para el próximo cuadro. */
  queued: Uint8Array;
};

type PendingCell = { sheet: PersonSheet; row: number; column: number; palette: PersonPalette };

type PersonSheetLayout = {
  signature: string;
  turn: number;
  scale: number;
  dpr: number;
  cellWidth: number;
  cellHeight: number;
  originX: number;
  originY: number;
  sheetWidth: number;
  sheetHeight: number;
  columns: number;
  rows: number;
};

const personSheets = new Map<string, PersonSheet>();
const paletteSignatures = new WeakMap<PersonPalette, string>();
let personPages: AtlasPage[] = [];
let personSheetLayout: PersonSheetLayout | undefined;
let pendingCells: PendingCell[] = [];

export function clearSpriteCaches() {
  personSheets.clear();
  personPages = [];
  pendingCells = [];
  personSheetLayout = undefined;
  modelSheets.clear();
  modelSheetSignature = '';
}

/** Paletas, páginas y píxeles retenidos por la caché de sprites; sirve para medir y probar el límite. */
export function personSpriteCacheStats() {
  const pixels = personPages.reduce((sum, { canvas }) => sum + canvas.width * canvas.height, 0);
  return { sheets: personSheets.size, pages: personPages.length, pixels };
}

function cachedPaletteSignature(palette: PersonPalette): string {
  let signature = paletteSignatures.get(palette);
  if (signature === undefined) {
    signature = paletteSignature(palette);
    paletteSignatures.set(palette, signature);
  }
  return signature;
}

function sheetLayout(theme: string, turn: number, scale: number, dpr: number): PersonSheetLayout {
  const signature = `${theme}|${turn}|${Math.round(scale * 100)}|${Math.round(dpr * 1000)}`;
  if (personSheetLayout?.signature === signature) return personSheetLayout;
  // Otra escala, giro, tema o dpr invalida todas las hojas.
  personSheets.clear();
  personPages = [];
  pendingCells = [];
  const spriteScale = scale * dpr;
  const cellWidth = Math.max(1, Math.ceil((PERSON_SPRITE_RIGHT - PERSON_SPRITE_LEFT) * spriteScale) + 2);
  const cellHeight = Math.max(1, Math.ceil((PERSON_SPRITE_BOTTOM - PERSON_SPRITE_TOP) * spriteScale) + 2);
  const sheetWidth = cellWidth * PERSON_SPRITE_PHASES;
  const sheetHeight = cellHeight * PERSON_SPRITE_DIRECTIONS;
  const columns = Math.max(1, Math.floor(ATLAS_PAGE_SIZE / sheetWidth));
  const rows = Math.max(1, Math.min(Math.floor(ATLAS_PAGE_SIZE / sheetHeight), Math.ceil(ATLAS_SHEETS_PER_PAGE / columns)));
  personSheetLayout = {
    signature, turn, scale, dpr, cellWidth, cellHeight, sheetWidth, sheetHeight, columns, rows,
    originX: Math.ceil(-PERSON_SPRITE_LEFT * spriteScale) + 1,
    originY: Math.ceil(-PERSON_SPRITE_TOP * spriteScale) + 1,
  };
  return personSheetLayout;
}

function atlasSlot(layout: PersonSheetLayout): { page: AtlasPage; slot: number } | undefined {
  const page = personPages.find(({ free }) => free.length);
  if (page) return { page, slot: page.free.pop()! };
  const pagePixels = layout.sheetWidth * layout.columns * layout.sheetHeight * layout.rows;
  if (!personPages.length || (personPages.length + 1) * pagePixels <= PERSON_SHEET_PIXEL_BUDGET) {
    const canvas = document.createElement('canvas');
    canvas.width = layout.sheetWidth * layout.columns;
    canvas.height = layout.sheetHeight * layout.rows;
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    const slots = layout.columns * layout.rows;
    const created: AtlasPage = { canvas, context, free: Array.from({ length: slots }, (_, index) => slots - 1 - index) };
    personPages.push(created);
    return { page: created, slot: created.free.pop()! };
  }
  // Sin presupuesto para otra página: se recicla el hueco de la paleta menos usada.
  const [oldestKey, oldest] = personSheets.entries().next().value!;
  personSheets.delete(oldestKey);
  oldest.page.context.clearRect(oldest.x, oldest.y, layout.sheetWidth, layout.sheetHeight);
  return { page: oldest.page, slot: oldest.slot };
}

function personSheet(layout: PersonSheetLayout, palette: PersonPalette): PersonSheet | undefined {
  const key = cachedPaletteSignature(palette);
  let sheet = personSheets.get(key);
  if (sheet) {
    // Marcador de uso reciente: al recorrer el Map, la primera hoja es la menos usada.
    personSheets.delete(key);
    personSheets.set(key, sheet);
    return sheet;
  }
  const place = atlasSlot(layout);
  if (!place) return undefined;
  const { page, slot } = place;
  sheet = {
    page, slot,
    x: (slot % layout.columns) * layout.sheetWidth,
    y: Math.floor(slot / layout.columns) * layout.sheetHeight,
    ready: new Uint8Array(PERSON_SPRITE_DIRECTIONS),
    queued: new Uint8Array(PERSON_SPRITE_DIRECTIONS),
  };
  personSheets.set(key, sheet);
  return sheet;
}

function rasterizeCell(layout: PersonSheetLayout, { sheet, row, column, palette }: PendingCell) {
  const { cellWidth, cellHeight, originX, originY } = layout;
  const x = sheet.x + column * cellWidth;
  const y = sheet.y + row * cellHeight;
  const { context } = sheet.page;
  context.save();
  context.beginPath();
  context.rect(x, y, cellWidth, cellHeight);
  context.clip();
  const angle = row * PERSON_DIRECTION_STEP;
  drawPersonModel(context, {
    x: x + originX + 0.5,
    y: y + originY + 0.5,
    scale: layout.scale * layout.dpr,
    turn: layout.turn,
    tangent: [Math.cos(angle), Math.sin(angle)],
  }, column * PERSON_PHASE_STEP, palette);
  context.restore();
  sheet.ready[row] |= 1 << column;
}

/**
 * Rasteriza en el atlas las posturas que pidieron los cuadros anteriores. Se llama al empezar un cuadro,
 * antes de estampar: escribir en el atlas mientras se estampa desde él obligaría a la GPU a copiarlo.
 */
export function rasterizePendingSprites() {
  const layout = personSheetLayout;
  const cells = pendingCells;
  pendingCells = [];
  if (!layout) return;
  for (const cell of cells) {
    // La hoja pudo reciclarse para otra paleta desde que se pidió la postura.
    if (personSheets.get(cachedPaletteSignature(cell.palette)) === cell.sheet) rasterizeCell(layout, cell);
  }
}

function nearestReadyColumn(ready: number, column: number): number {
  for (let offset = 1; offset <= PERSON_SPRITE_PHASES / 2; offset++) {
    for (const candidate of [column + offset, column - offset]) {
      const wrapped = (candidate + PERSON_SPRITE_PHASES) % PERSON_SPRITE_PHASES;
      if (ready & (1 << wrapped)) return wrapped;
    }
  }
  return column;
}

/**
 * Dibuja un peatón desde el atlas de sprites rasterizado a resolución de dispositivo; las posturas nuevas
 * se rasterizan en `rasterizePendingSprites` al empezar el cuadro siguiente. `rasterScale`
 * permite estampar durante un gesto de zoom los sprites de la última escala estable, ampliados sin
 * suavizado, en lugar de rasterizar cada escala intermedia. Si cambia la escala de rasterizado, el giro,
 * el tema o el dpr, se vacía la caché.
 */
export function drawPersonSprite(
  context: CanvasRenderingContext2D, pose: Pose, phase: number, palette: PersonPalette, rasterScale = pose.scale,
) {
  if (typeof document === 'undefined') {
    drawPersonModel(context, pose, phase, palette);
    return;
  }
  const transform = context.getTransform();
  const dpr = Math.hypot(transform.a, transform.b) || 1;
  const turn = normalizePersonTurn(pose.turn);
  const layout = sheetLayout(palette.theme, turn, quantizePersonScale(rasterScale), dpr);
  const sheet = personSheet(layout, palette);
  if (!sheet) {
    drawPersonModel(context, pose, phase, palette);
    return;
  }
  const row = personDirectionSector(pose.tangent);
  let column = personPhaseIndex(phase);
  if (!(sheet.ready[row] & (1 << column))) {
    if (!(sheet.queued[row] & (1 << column))) {
      sheet.queued[row] |= 1 << column;
      pendingCells.push({ sheet, row, column, palette });
    }
    // Hasta el próximo cuadro se usa la postura más cercana del mismo rumbo o, si no hay, el modelo.
    if (!sheet.ready[row]) {
      drawPersonModel(context, pose, phase, palette);
      return;
    }
    column = nearestReadyColumn(sheet.ready[row], column);
  }
  const { cellWidth, cellHeight, originX, originY } = layout;
  const sourceX = sheet.x + column * cellWidth;
  const sourceY = sheet.y + row * cellHeight;
  stampCell(context, transform, sheet.page.canvas, { sourceX, sourceY, cellWidth, cellHeight, originX, originY }, pose, layout.scale);
}

type SheetCell = { sourceX: number; sourceY: number; cellWidth: number; cellHeight: number; originX: number; originY: number };

/**
 * Estampa una celda de una hoja de sprites alineada a píxeles de dispositivo. Si la celda se rasterizó a
 * otra escala (durante un gesto de zoom), se amplía sin suavizado hasta que se regenere.
 */
function stampCell(
  context: CanvasRenderingContext2D, transform: DOMMatrix, sheet: HTMLCanvasElement, cell: SheetCell, pose: Pose, rasterScale: number,
) {
  const { sourceX, sourceY, cellWidth, cellHeight, originX, originY } = cell;
  const dpr = Math.hypot(transform.a, transform.b) || 1;
  const smoothing = context.imageSmoothingEnabled;
  context.imageSmoothingEnabled = false;
  context.setTransform(1, 0, 0, 1, 0, 0);
  if (quantizePersonScale(pose.scale) === rasterScale) {
    context.drawImage(
      sheet, sourceX, sourceY, cellWidth, cellHeight,
      Math.round(pose.x * dpr - originX), Math.round(pose.y * dpr - originY), cellWidth, cellHeight,
    );
  } else {
    const zoom = pose.scale / rasterScale;
    context.drawImage(
      sheet, sourceX, sourceY, cellWidth, cellHeight,
      pose.x * dpr - originX * zoom, pose.y * dpr - originY * zoom, cellWidth * zoom, cellHeight * zoom,
    );
  }
  context.setTransform(transform);
  context.imageSmoothingEnabled = smoothing;
}

// --- Sprites de vehículos --------------------------------------------------------

export const VEHICLE_SPRITE_DIRECTIONS = 64;
const VEHICLE_DIRECTION_STEP = Math.PI * 2 / VEHICLE_SPRITE_DIRECTIONS;
const VEHICLE_SHEET_COLUMNS = 8;

type ModelSheet = Omit<SheetCell, 'sourceX' | 'sourceY'> & {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  ready: Uint8Array;
};

const modelSheets = new Map<string, ModelSheet>();
let modelSheetSignature = '';

/** Rumbo cuantizado a 64 sectores (5,6°): imperceptible en un carro y permite reutilizar su volumen. */
export function quantizeVehicleTangent(tangent: Point): Point {
  const sector = Math.round(Math.atan2(tangent[1], tangent[0]) / VEHICLE_DIRECTION_STEP);
  return [Math.cos(sector * VEHICLE_DIRECTION_STEP), Math.sin(sector * VEHICLE_DIRECTION_STEP)];
}

function vehicleSector(tangent: Point): number {
  const sector = Math.round(Math.atan2(tangent[1], tangent[0]) / VEHICLE_DIRECTION_STEP);
  return ((sector % VEHICLE_SPRITE_DIRECTIONS) + VEHICLE_SPRITE_DIRECTIONS) % VEHICLE_SPRITE_DIRECTIONS;
}

function modelSheet(key: string, model: Model, spriteScale: number): ModelSheet | undefined {
  let sheet = modelSheets.get(key);
  if (sheet) return sheet;
  // Caja conservadora en metros: el giro horizontal cabe en el radio y la altura sube en pantalla.
  let reach = 0;
  let height = 0;
  for (const block of model.blocks) {
    for (const u of block.u) for (const v of block.v) reach = Math.max(reach, Math.hypot(u, v));
    height = Math.max(height, block.z[1]);
  }
  reach += 0.25;
  const cellWidth = Math.ceil(2 * reach * spriteScale) + 2;
  const cellHeight = Math.ceil((2 * reach * tilt + height) * spriteScale) + 2;
  const canvas = document.createElement('canvas');
  canvas.width = cellWidth * VEHICLE_SHEET_COLUMNS;
  canvas.height = cellHeight * Math.ceil(VEHICLE_SPRITE_DIRECTIONS / VEHICLE_SHEET_COLUMNS);
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  sheet = {
    canvas, context, ready: new Uint8Array(VEHICLE_SPRITE_DIRECTIONS), cellWidth, cellHeight,
    originX: Math.ceil(reach * spriteScale) + 1,
    originY: Math.ceil((reach * tilt + height) * spriteScale) + 1,
  };
  modelSheets.set(key, sheet);
  return sheet;
}

/**
 * Dibuja un vehículo con su sombra y faros en vector y el volumen desde una hoja de sprites
 * de 64 rumbos, rasterizada a resolución de dispositivo la primera vez que se usa cada rumbo.
 */
function drawModelSprite(
  context: CanvasRenderingContext2D, key: string, model: Model, pose: Pose, options: ModelDrawOptions, rasterScale: number,
) {
  const snapped = { ...pose, tangent: quantizeVehicleTangent(pose.tangent) };
  drawModelGround(context, model, snapped, options);
  if (typeof document === 'undefined') {
    for (const polygon of modelPolygons(model, snapped)) fillPolygon(context, polygon.points, polygon.color);
    return;
  }
  const transform = context.getTransform();
  const dpr = Math.hypot(transform.a, transform.b) || 1;
  const turn = normalizePersonTurn(pose.turn);
  const scale = quantizePersonScale(rasterScale);
  const signature = `${turn}|${Math.round(scale * 100)}|${Math.round(dpr * 1000)}`;
  if (signature !== modelSheetSignature) {
    modelSheets.clear();
    modelSheetSignature = signature;
  }
  const sheet = modelSheet(key, model, scale * dpr);
  if (!sheet) {
    for (const polygon of modelPolygons(model, snapped)) fillPolygon(context, polygon.points, polygon.color);
    return;
  }
  const sector = vehicleSector(pose.tangent);
  const sourceX = (sector % VEHICLE_SHEET_COLUMNS) * sheet.cellWidth;
  const sourceY = Math.floor(sector / VEHICLE_SHEET_COLUMNS) * sheet.cellHeight;
  if (!sheet.ready[sector]) {
    const { context: sheetContext } = sheet;
    sheetContext.save();
    sheetContext.beginPath();
    sheetContext.rect(sourceX, sourceY, sheet.cellWidth, sheet.cellHeight);
    sheetContext.clip();
    const cellPose = {
      x: sourceX + sheet.originX + 0.5, y: sourceY + sheet.originY + 0.5, scale: scale * dpr, turn, tangent: snapped.tangent,
    };
    for (const polygon of modelPolygons(model, cellPose)) fillPolygon(sheetContext, polygon.points, polygon.color);
    sheetContext.restore();
    sheet.ready[sector] = 1;
  }
  stampCell(context, transform, sheet.canvas, { ...sheet, sourceX, sourceY }, pose, scale);
}

export function drawCyclist(context: CanvasRenderingContext2D, pose: Pose, phase: number, palette: PersonPalette) {
  const [east, south] = pose.tangent;
  const point = (along: number, height: number, side = 0) => toScreen([along * east - side * south, along * south + side * east, height], pose);
  function line(points: Point[], color: string, width: number) {
    context.beginPath();
    context.moveTo(...points[0]);
    for (const position of points.slice(1)) context.lineTo(...position);
    context.lineWidth = Math.max(1, pose.scale * width);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = color;
    context.stroke();
  }

  const rear = point(-0.82, 0.36);
  const front = point(0.82, 0.36);
  const seat = point(-0.24, 1.0);
  const pedal = point(0.06, 0.48);
  const handle = point(0.68, 1.14);
  for (const axle of [-0.82, 0.82]) {
    const rim: Point[] = [];
    for (let segment = 0; segment <= 16; segment++) {
      const angle = segment / 16 * Math.PI * 2;
      rim.push(point(axle + Math.cos(angle) * 0.35, 0.36 + Math.sin(angle) * 0.35));
    }
    line(rim, palette.shoe, 0.13);
  }
  line([rear, seat, pedal, handle, front], palette.shirtDark, 0.12);
  line([handle, seat, rear, pedal], palette.shirt, 0.11);
  const shoulder = point(0.13, 1.56);
  for (const side of [-1, 1]) {
    const stride = Math.cos(phase) * side;
    line([seat, point(0.2 + stride * 0.18, 0.84, side * 0.09), point(0.06 - stride * 0.19, 0.48, side * 0.09)], palette.pants, 0.18);
  }
  line([seat, shoulder], palette.shirt, 0.32);
  line([shoulder, handle], palette.shirtDark, 0.15);
  context.beginPath();
  context.arc(...point(0.22, 1.8), 0.19 * pose.scale, 0, Math.PI * 2);
  context.fillStyle = palette.skin;
  context.fill();
  line([point(0.06, 1.9), point(0.39, 1.91)], palette.shirtDark, 0.12);
}

// --- Bus universitario -----------------------------------------------------------

export type BusTheme = 'day' | 'night';

const busPalettes: Readonly<Record<BusTheme, CarPalette>> = {
  day: {
    key: 'bus-unprg', theme: 'day', body: '#2ab0d6', bodyDark: '#1c5ea8', roof: '#d9f0f6',
    glass: '#33454f', glassSide: '#2a3a43', trim: '#e9f5f8', wheel: '#24292c', hubcap: '#a7b0b5',
    headlight: '#f4e7bd', taillight: '#c6463b', beam: '#ffe89968', beamSoft: '#f4c98330', tailGlow: '#ff483b44',
    shadow: '#5c524458',
  },
  night: {
    key: 'bus-unprg', theme: 'night', body: '#1b6d86', bodyDark: '#173e6b', roof: '#5f8794',
    glass: '#c9a86a', glassSide: '#a98c58', trim: '#8fb5c0', wheel: '#13191d', hubcap: '#606d75',
    headlight: '#fff6c8', taillight: '#ff584b', beam: '#ffe89968', beamSoft: '#f4c98330', tailGlow: '#ff483b44',
    shadow: '#0e1b208c',
  },
};

/**
 * Bus de recojo de estudiantes: carrocería celeste con franja azul abajo, una línea
 * blanca a lo largo, ventanas corridas y puertas al lado derecho (adelante y al medio).
 * Las dimensiones son arte aproximado, con la misma exageración que la combi.
 */
const busModels = new Map<BusTheme, Model>();

export function busModel(theme: BusTheme): Model {
  let model = busModels.get(theme);
  if (!model) {
    model = buildBusModel(theme);
    busModels.set(theme, model);
  }
  return model;
}

function buildBusModel(theme: BusTheme): Model {
  const p = busPalettes[theme];
  const half = 2.0;
  const length = 5.6;
  const doors: Decal[] = [
    { face: 'right', span: [4.35, 5.25], z: [0.75, 3.45], color: p.glass },
    { face: 'right', span: [-1.55, -0.6], z: [0.75, 3.45], color: p.glass },
  ];
  const pillars = (face: 'left' | 'right'): Decal[] => [-3.7, -2.0, 0.35, 2.0, 3.7].map((u) => ({ face, span: [u - 0.13, u + 0.13], z: [2.25, 3.45], color: p.body }));
  return {
    footprint: { u: [-length, length], v: [-half, half] },
    lights: { front: [-length, length], v: [-1.35, 1.35], z: 1.1 },
    blocks: [
      wheel(3.7, 1, half - 0.05, p, 0.62, 0.66), wheel(3.7, -1, half - 0.05, p, 0.62, 0.66),
      wheel(-3.4, 1, half - 0.05, p, 0.62, 0.66), wheel(-3.4, -1, half - 0.05, p, 0.62, 0.66),
      {
        u: [-length, length], v: [-half, half], z: [0.55, 2.25], inset: { front: 0.12 },
        layer: 1, color: p.body,
        decals: [
          { face: 'right', span: [-length + 0.1, length - 0.1], z: [0.55, 1.15], color: p.bodyDark },
          { face: 'left', span: [-length + 0.1, length - 0.1], z: [0.55, 1.15], color: p.bodyDark },
          { face: 'right', span: [-length + 0.4, length - 0.4], z: [1.6, 1.78], color: p.trim },
          { face: 'left', span: [-length + 0.4, length - 0.4], z: [1.6, 1.78], color: p.trim },
          ...doors,
          { face: 'front', span: [0.85, 1.6], z: [1.0, 1.3], color: p.headlight },
          { face: 'front', span: [-1.6, -0.85], z: [1.0, 1.3], color: p.headlight },
          { face: 'front', span: [-0.7, 0.7], z: [0.7, 1.05], color: p.bodyDark },
          { face: 'back', span: [1.1, 1.65], z: [1.1, 1.6], color: p.taillight },
          { face: 'back', span: [-1.65, -1.1], z: [1.1, 1.6], color: p.taillight },
        ],
      },
      {
        u: [-length, length - 0.12], v: [-half, half], z: [2.25, 3.45], inset: { front: 0.35 },
        layer: 2, color: p.glass, faces: { left: p.glassSide, right: p.glassSide, back: p.body },
        decals: [
          ...pillars('right'), ...pillars('left'),
          { face: 'right', span: [4.35, 5.25], z: [2.25, 3.45], color: p.glass },
          { face: 'right', span: [-1.55, -0.6], z: [2.25, 3.45], color: p.glass },
          { face: 'back', span: [-1.4, 1.4], z: [2.45, 3.3], color: p.glassSide },
        ],
      },
      {
        u: [-length, length - 0.47], v: [-half, half], z: [3.45, 3.85], inset: { front: 0.25, back: 0.1, left: 0.12, right: 0.12 },
        layer: 3, color: p.body,
      },
      { u: [-1.4, 0.6], v: [-0.9, 0.9], z: [3.85, 4.15], layer: 4, color: p.roof },
    ],
  };
}

function busOptions(theme: BusTheme): ModelDrawOptions {
  const palette = busPalettes[theme];
  return { shadow: palette.shadow, night: theme === 'night', beam: palette.beam, beamSoft: palette.beamSoft };
}

export function drawBusModel(context: CanvasRenderingContext2D, pose: Pose, theme: BusTheme) {
  drawModel(context, busModel(theme), pose, busOptions(theme));
}

/** Como `drawBusModel`, pero estampa el volumen desde la caché de sprites de vehículos. */
export function drawBusSprite(context: CanvasRenderingContext2D, pose: Pose, theme: BusTheme, rasterScale = pose.scale) {
  drawModelSprite(context, `bus:${theme}`, busModel(theme), pose, busOptions(theme), rasterScale);
}
