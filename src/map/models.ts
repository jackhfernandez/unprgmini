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

const shadeCache = new Map<string, string>();

function parseColor(color: string): [number, number, number, number] {
  const hex = color.replace('#', '');
  const value = (index: number) => Number.parseInt(hex.slice(index, index + 2), 16);
  return [value(0), value(2), value(4), hex.length >= 8 ? value(6) / 255 : 1];
}

export function shade(color: string, factor: number): string {
  const key = `${color}:${factor.toFixed(3)}`;
  const cached = shadeCache.get(key);
  if (cached) return cached;
  const [r, g, b, a] = parseColor(color);
  const channel = (value: number) => Math.max(0, Math.min(255, Math.round(value * factor)));
  const result = `rgba(${channel(r)},${channel(g)},${channel(b)},${a})`;
  shadeCache.set(key, result);
  return result;
}

// --- Geometría -----------------------------------------------------------------

function viewAngle(turn: number) {
  return (turn + 1) * Math.PI / 4;
}

/** Profundidad hacia el espectador: crece hacia la parte baja de la pantalla. */
export function viewDepth([east, south]: Point, turn: number): number {
  const angle = viewAngle(turn);
  return east * Math.sin(angle) + south * Math.cos(angle);
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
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

export function visibleFaces(block: Block, tangent: Point, turn: number): Face[] {
  const corners = blockCorners(block, tangent);
  const viewer = towardViewer(turn);
  return (Object.keys(FACE_INDICES) as Face[]).filter((face) => {
    const normal = faceNormal(corners, face);
    return dot(normal, viewer) > 1e-6;
  });
}

function faceNormal(corners: readonly Vec3[], face: Face): Vec3 {
  const points = FACE_INDICES[face].map((index) => corners[index]);
  const [a, b, c, d] = points;
  // Diagonales del cuadrilátero: funciona también con caras inclinadas o degeneradas en una arista.
  let normal = cross(subtract(c, a), subtract(d, b));
  const faceCenter = average(points);
  const blockCenter = average(corners);
  if (dot(normal, subtract(faceCenter, blockCenter)) < 0) normal = [-normal[0], -normal[1], -normal[2]];
  return normalize(normal);
}

function average(points: readonly Vec3[]): Vec3 {
  const sum = points.reduce<[number, number, number]>((total, [x, y, z]) => [total[0] + x, total[1] + y, total[2] + z], [0, 0, 0]);
  return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length];
}

function towardViewer(turn: number): Vec3 {
  const angle = viewAngle(turn);
  return [Math.sin(angle), Math.cos(angle), tilt];
}

function lightDirection(turn: number): Vec3 {
  // Luz desde arriba a la izquierda de la pantalla, igual que las fachadas claras de los edificios.
  const angle = viewAngle(turn);
  const screenRight: Vec3 = [Math.cos(angle), -Math.sin(angle), 0];
  const towardScreenBottom: Vec3 = [Math.sin(angle), Math.cos(angle), 0];
  return normalize([
    -0.55 * screenRight[0] + 0.45 * towardScreenBottom[0],
    -0.55 * screenRight[1] + 0.45 * towardScreenBottom[1],
    0.85,
  ]);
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

/** Convierte el modelo en polígonos de pantalla ya ordenados para pintar. */
export function modelPolygons(model: Model, pose: Pose): Polygon[] {
  const light = lightDirection(pose.turn);
  const viewer = towardViewer(pose.turn);
  const ordered = model.blocks
    .map((block) => {
      const centerU = (block.u[0] + block.u[1]) / 2;
      const centerV = (block.v[0] + block.v[1]) / 2;
      const [tx, ty] = pose.tangent;
      const world: Point = [centerU * tx - centerV * ty, centerU * ty + centerV * tx];
      return { block, depth: viewDepth(world, pose.turn) };
    })
    .sort((a, b) => a.block.layer - b.block.layer || a.depth - b.depth);

  const polygons: Polygon[] = [];
  for (const { block } of ordered) {
    const corners = blockCorners(block, pose.tangent);
    for (const face of Object.keys(FACE_INDICES) as Face[]) {
      const normal = faceNormal(corners, face);
      if (dot(normal, viewer) <= 1e-6) continue;
      const factor = brightness(normal, light);
      const base = block.faces?.[face] ?? block.color;
      polygons.push({ points: FACE_INDICES[face].map((index) => toScreen(corners[index], pose)), color: shade(base, factor) });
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

export function drawModel(
  context: CanvasRenderingContext2D,
  model: Model,
  pose: Pose,
  options: { shadow: string; night?: boolean; beam?: string; beamSoft?: string },
) {
  // Sombra suave en el suelo, desplazada hacia la parte baja derecha como la de los árboles.
  const angle = viewAngle(pose.turn);
  const shift: Point = [0.45 * Math.cos(angle) + 0.35 * Math.sin(angle), -0.45 * Math.sin(angle) + 0.35 * Math.cos(angle)];
  fillPolygon(context, groundQuad(pose, [model.footprint.u[0] - 0.2, model.footprint.u[1] + 0.2], [model.footprint.v[0] - 0.15, model.footprint.v[1] + 0.15], shift), options.shadow);

  if (options.night && model.lights && options.beam && options.beamSoft) {
    // Haz de luz en el suelo: un trapecio que se abre hacia adelante, más intenso cerca del carro.
    const [, front] = model.lights.front;
    const near = Math.max(0.5, Math.abs(model.lights.v[0] ?? 0) + 0.4);
    fillPolygon(context, groundPolygon(pose, [[front, near], [front + 7.5, near + 2.2], [front + 7.5, -near - 2.2], [front, -near]]), options.beamSoft);
    fillPolygon(context, groundPolygon(pose, [[front, near], [front + 3.8, near + 1], [front + 3.8, -near - 1], [front, -near]]), options.beam);
  }

  for (const polygon of modelPolygons(model, pose)) fillPolygon(context, polygon.points, polygon.color);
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
  const half = 1.8;
  return {
    footprint: { u: [-4.2, 4.2], v: [-half, half] },
    lights: { front: [-4.2, 4.2], v: [-1.2, 1.2], z: 1.1 },
    blocks: [
      wheel(2.55, 1, half - 0.05, palette), wheel(2.55, -1, half - 0.05, palette),
      wheel(-2.55, 1, half - 0.05, palette), wheel(-2.55, -1, half - 0.05, palette),
      {
        u: [-4.2, 4.2], v: [-half, half], z: [0.5, 1.65], inset: { front: 0.35, back: 0.2, left: 0.08, right: 0.08 },
        layer: 1, color: palette.body,
        decals: [
          { face: 'front', span: [0.75, 1.5], z: [1.0, 1.3], color: palette.headlight },
          { face: 'front', span: [-1.5, -0.75], z: [1.0, 1.3], color: palette.headlight },
          { face: 'front', span: [-0.6, 0.6], z: [0.75, 1.15], color: palette.trim },
          { face: 'back', span: [0.85, 1.55], z: [1.05, 1.35], color: palette.taillight },
          { face: 'back', span: [-1.55, -0.85], z: [1.05, 1.35], color: palette.taillight },
          { face: 'right', span: [-4.1, 4.1], z: [0.5, 0.72], color: palette.trim },
          { face: 'left', span: [-4.1, 4.1], z: [0.5, 0.72], color: palette.trim },
        ],
      },
      {
        u: [-2.7, 1.3], v: [-1.62, 1.62], z: [1.65, 2.6], inset: { front: 0.95, back: 0.65, left: 0.22, right: 0.22 },
        layer: 2, color: palette.glass, faces: { left: palette.glassSide, right: palette.glassSide },
        decals: [
          { face: 'right', span: [-0.55, -0.35], z: [1.65, 2.6], color: palette.body },
          { face: 'left', span: [-0.55, -0.35], z: [1.65, 2.6], color: palette.body },
        ],
      },
      { u: [-2.05, 0.35], v: [-1.4, 1.4], z: [2.6, 2.78], layer: 3, color: palette.roof },
    ],
  };
}

function combi(palette: CarPalette): Model {
  const half = 1.9;
  return {
    footprint: { u: [-4.7, 4.7], v: [-half, half] },
    lights: { front: [-4.7, 4.7], v: [-1.3, 1.3], z: 1.0 },
    blocks: [
      wheel(3.1, 1, half - 0.05, palette), wheel(3.1, -1, half - 0.05, palette),
      wheel(-3.0, 1, half - 0.05, palette), wheel(-3.0, -1, half - 0.05, palette),
      {
        u: [-4.7, 4.7], v: [-half, half], z: [0.5, 2.05], inset: { front: 0.15 },
        layer: 1, color: palette.body,
        decals: [
          { face: 'front', span: [0.8, 1.55], z: [0.95, 1.25], color: palette.headlight },
          { face: 'front', span: [-1.55, -0.8], z: [0.95, 1.25], color: palette.headlight },
          { face: 'front', span: [-0.6, 0.6], z: [0.7, 1.1], color: palette.trim },
          { face: 'back', span: [1.0, 1.6], z: [1.1, 1.5], color: palette.taillight },
          { face: 'back', span: [-1.6, -1.0], z: [1.1, 1.5], color: palette.taillight },
          { face: 'right', span: [-4.6, 4.6], z: [1.55, 1.75], color: palette.roof },
          { face: 'left', span: [-4.6, 4.6], z: [1.55, 1.75], color: palette.roof },
        ],
      },
      {
        u: [-4.7, 4.55], v: [-1.86, 1.86], z: [2.05, 3.05], inset: { front: 0.55, left: 0.05, right: 0.05 },
        layer: 2, color: palette.glass, faces: { left: palette.glassSide, right: palette.glassSide },
        decals: [-2.6, -0.4, 1.8].flatMap((u): Decal[] => [
          { face: 'right', span: [u - 0.12, u + 0.12], z: [2.05, 3.05], color: palette.roof },
          { face: 'left', span: [u - 0.12, u + 0.12], z: [2.05, 3.05], color: palette.roof },
        ]),
      },
      { u: [-4.7, 4.0], v: [-1.81, 1.81], z: [3.05, 3.4], inset: { front: 0.15, back: 0.05, left: 0.05, right: 0.05 }, layer: 3, color: palette.roof },
    ],
  };
}

function mototaxi(palette: CarPalette): Model {
  const half = 1.5;
  const post = (u: number, v: number): Block => ({ u: [u - 0.1, u + 0.1], v: [v - 0.1, v + 0.1], z: [1.45, 3.05], layer: 2, color: palette.trim });
  return {
    footprint: { u: [-2.8, 3.2], v: [-half, half] },
    lights: { front: [-2.8, 3.2], v: [0], z: 1.4 },
    blocks: [
      { u: [2.45, 3.25], v: [-0.22, 0.22], z: [0, 1.0], inset: { front: 0.2, back: 0.2 }, layer: 0, color: palette.wheel },
      wheel(-1.55, 1, half, palette, 0.5, 0.5), wheel(-1.55, -1, half, palette, 0.5, 0.5),
      {
        u: [0.9, 3.0], v: [-0.42, 0.42], z: [0.75, 1.55], inset: { front: 0.5 },
        layer: 1, color: palette.body,
        decals: [{ face: 'front', span: [-0.2, 0.2], z: [1.2, 1.45], color: palette.headlight }],
      },
      {
        u: [-2.8, 1.0], v: [-half + 0.05, half - 0.05], z: [0.55, 1.45], inset: { back: 0.1 },
        layer: 1, color: palette.body,
        decals: [
          { face: 'back', span: [0.9, 1.25], z: [0.9, 1.15], color: palette.taillight },
          { face: 'back', span: [-1.25, -0.9], z: [0.9, 1.15], color: palette.taillight },
        ],
      },
      post(0.95, 1.35), post(0.95, -1.35), post(-2.65, 1.35), post(-2.65, -1.35),
      { u: [-0.8, 0.55], v: [-1.1, 1.1], z: [1.45, 2.2], layer: 2, color: palette.trim },
      { u: [0.95, 1.55], v: [-0.36, 0.36], z: [1.55, 2.55], layer: 2, color: palette.bodyDark },
      { u: [1.0, 1.5], v: [-0.27, 0.27], z: [2.55, 3.0], layer: 3, color: '#c99b7c' },
      { u: [-2.9, 1.25], v: [-1.6, 1.6], z: [3.05, 3.3], inset: { front: -0.15 }, layer: 4, color: palette.roof },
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
  const stride = 0.42 * swing;
  const bob = 0.08 * Math.abs(Math.cos(phase));
  const hip = 1.75 + bob;
  const leg = (side: 1 | -1, foot: number): Block => ({
    // El pie se desplaza en u y la cadera queda fija: el bloque se inclina como una pierna.
    u: [foot - 0.24, foot + 0.24],
    v: side > 0 ? [0.04, 0.46] : [-0.46, -0.04],
    z: [0, hip],
    inset: { front: foot, back: -foot },
    layer: 0,
    color: palette.pants,
    decals: [
      { face: 'front', span: side > 0 ? [0.04, 0.46] : [-0.46, -0.04], z: [0, 0.3], color: palette.shoe },
      { face: side > 0 ? 'right' : 'left', span: [foot - 0.24, foot + 0.24], z: [0, 0.3], color: palette.shoe },
      { face: side > 0 ? 'left' : 'right', span: [foot - 0.24, foot + 0.24], z: [0, 0.3], color: palette.shoe },
      { face: 'back', span: side > 0 ? [0.04, 0.46] : [-0.46, -0.04], z: [0, 0.3], color: palette.shoe },
    ],
  });
  const arm = (side: 1 | -1, hand: number): Block => ({
    // La mano oscila y el hombro queda fijo.
    u: [hand - 0.18, hand + 0.18],
    v: side > 0 ? [0.56, 0.86] : [-0.86, -0.56],
    z: [hip + 0.25, hip + 1.5],
    inset: { front: hand, back: -hand },
    layer: 1,
    color: palette.shirt,
    decals: [
      { face: side > 0 ? 'right' : 'left', span: [hand - 0.18, hand + 0.18], z: [hip + 0.25, hip + 0.5], color: palette.skin },
      { face: 'front', span: side > 0 ? [0.56, 0.86] : [-0.86, -0.56], z: [hip + 0.25, hip + 0.5], color: palette.skin },
      { face: 'back', span: side > 0 ? [0.56, 0.86] : [-0.86, -0.56], z: [hip + 0.25, hip + 0.5], color: palette.skin },
    ],
  });
  const head = hip + 1.62;
  return {
    footprint: { u: [-0.4, 0.4], v: [-0.6, 0.6] },
    blocks: [
      leg(1, stride), leg(-1, -stride),
      arm(1, -stride * 0.8), arm(-1, stride * 0.8),
      { u: [-0.32, 0.32], v: [-0.56, 0.56], z: [hip - 0.1, hip + 1.55], inset: { left: 0.04, right: 0.04 }, layer: 1, color: palette.shirt, faces: { back: palette.shirtDark } },
      {
        u: [-0.34, 0.34], v: [-0.34, 0.34], z: [head, head + 0.72], layer: 2, color: palette.skin,
        faces: { back: palette.hair },
        decals: [
          { face: 'left', span: [-0.34, -0.05], z: [head + 0.2, head + 0.72], color: palette.hair },
          { face: 'right', span: [-0.34, -0.05], z: [head + 0.2, head + 0.72], color: palette.hair },
          { face: 'front', span: [-0.34, 0.34], z: [head + 0.55, head + 0.72], color: palette.hair },
        ],
      },
      { u: [-0.37, 0.3], v: [-0.37, 0.37], z: [head + 0.72, head + 0.9], inset: { front: 0.06, back: 0.06, left: 0.06, right: 0.06 }, layer: 3, color: palette.hair },
    ],
  };
}

export function drawPersonModel(context: CanvasRenderingContext2D, pose: Pose, phase: number, palette: PersonPalette) {
  drawModel(context, personModel(palette, phase), pose, { shadow: palette.shadow });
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

  const rear = point(-1.9, 0.84);
  const front = point(1.9, 0.84);
  const seat = point(-0.55, 2.35);
  const pedal = point(0.15, 1.10);
  const handle = point(1.55, 2.65);
  for (const axle of [-1.9, 1.9]) {
    const rim: Point[] = [];
    for (let segment = 0; segment <= 16; segment++) {
      const angle = segment / 16 * Math.PI * 2;
      rim.push(point(axle + Math.cos(angle) * 0.8, 0.84 + Math.sin(angle) * 0.8));
    }
    line(rim, palette.shoe, 0.3);
  }
  line([rear, seat, pedal, handle, front], palette.shirtDark, 0.27);
  line([handle, seat, rear, pedal], palette.shirt, 0.24);
  const shoulder = point(0.30, 3.65);
  for (const side of [-1, 1]) {
    const stride = Math.cos(phase) * side;
    line([seat, point(0.45 + stride * 0.42, 1.95, side * 0.21), point(0.15 - stride * 0.44, 1.10, side * 0.21)], palette.pants, 0.42);
  }
  line([seat, shoulder], palette.shirt, 0.75);
  line([shoulder, handle], palette.shirtDark, 0.34);
  context.beginPath();
  context.arc(...point(0.52, 4.18), 0.44 * pose.scale, 0, Math.PI * 2);
  context.fillStyle = palette.skin;
  context.fill();
  line([point(0.14, 4.42), point(0.91, 4.44)], palette.shirtDark, 0.28);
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
export function busModel(theme: BusTheme): Model {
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

export function drawBusModel(context: CanvasRenderingContext2D, pose: Pose, theme: BusTheme) {
  const palette = busPalettes[theme];
  drawModel(context, busModel(theme), pose, {
    shadow: palette.shadow,
    night: theme === 'night',
    beam: palette.beam,
    beamSoft: palette.beamSoft,
  });
}
