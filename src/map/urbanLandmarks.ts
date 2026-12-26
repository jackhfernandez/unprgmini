import type { Point } from '../domain/campus.ts';
import { bruningMuseum, sanPedroTemple } from '../data/landmarks.ts';
import { modelPolygons, shade, viewDepth } from './models.ts';
import type { Block, Decal, Model } from './models.ts';
import { project, toWorld } from './projection.ts';
import type { Palette } from './scene.ts';

// Volúmenes orientativos de dos lugares del entorno de Lambayeque: la iglesia San Pedro y el
// Museo Brüning. Se trabaja en metros locales: u hacia el este y v hacia el sur de cada origen.

type Range = readonly [number, number];
export type Frame = { origin: Point; tangent: Point };

const temple: Frame = { origin: toWorld(sanPedroTemple.origin), tangent: [1, 0] };
export const museumFrame: Frame = { origin: toWorld(bruningMuseum.origin), tangent: [...bruningMuseum.tangent] };

export function framePoint({ origin, tangent: [tx, ty] }: Frame, u: number, v: number): Point {
  return [origin[0] + u * tx - v * ty, origin[1] + u * ty + v * tx];
}

export function polygon(context: CanvasRenderingContext2D, points: readonly Point[], color: string) {
  context.beginPath();
  points.forEach((point, index) => context[index ? 'lineTo' : 'moveTo'](...point));
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

export function line(context: CanvasRenderingContext2D, points: readonly Point[], color: string, width: number) {
  context.beginPath();
  points.forEach((point, index) => context[index ? 'lineTo' : 'moveTo'](...point));
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}

export function paintBlocks(context: CanvasRenderingContext2D, frame: Frame, turn: number, blocks: readonly Block[]) {
  const [x, y] = project(frame.origin, turn);
  const model: Model = { footprint: { u: [0, 0], v: [0, 0] }, blocks };
  for (const { points, color } of modelPolygons(model, { x, y, turn, scale: 1, tangent: frame.tangent })) {
    polygon(context, points, color);
  }
}

/** Ordena piezas separadas de atrás hacia adelante según su centro en planta. */
function backToFront<T extends { u: number; v: number }>(frame: Frame, turn: number, pieces: readonly T[]): T[] {
  return [...pieces].sort((a, b) => viewDepth(framePoint(frame, a.u, a.v), turn) - viewDepth(framePoint(frame, b.u, b.v), turn));
}

type Drum = {
  u: number; v: number; radius: number; z: Range; color: string;
  /** Vano por cara, como fracción del ancho y tramo de altura. */
  opening?: { half: number; z: Range; color: string };
  /** Color de las aristas, para las pilastras de las torres. */
  edge?: string;
};

/** Prisma octogonal: cuerpos de torre, cornisas y tambores. */
function paintDrum(context: CanvasRenderingContext2D, frame: Frame, turn: number, { u, v, radius, z: [z0, z1], color, opening, edge }: Drum) {
  const middle = framePoint(frame, u, v);
  const corner = (index: number): Point => {
    const angle = (index + 0.5) / 8 * Math.PI * 2;
    return [middle[0] + Math.cos(angle) * radius, middle[1] + Math.sin(angle) * radius];
  };
  for (let index = 0; index < 8; index++) {
    const [a, b] = [corner(index), corner(index + 1)];
    const outward: Point = [(a[0] + b[0]) / 2 - middle[0], (a[1] + b[1]) / 2 - middle[1]];
    if (viewDepth(outward, turn) <= 1e-6) continue;
    // Misma luz que las fachadas: la cara que mira a la izquierda de la pantalla es la clara.
    const side = project(outward, turn)[0] / radius;
    const tone = 0.86 - 0.2 * side;
    const at = (t: number, height: number) => project([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], turn, height);
    const strip = (t0: number, t1: number, low: number, high: number, fill: string) =>
      polygon(context, [at(t0, low), at(t1, low), at(t1, high), at(t0, high)], shade(fill, tone));
    strip(0, 1, z0, z1, color);
    if (edge) for (const [t0, t1] of [[0, 0.13], [0.87, 1]]) strip(t0, t1, z0, z1, edge);
    if (opening) strip(0.5 - opening.half, 0.5 + opening.half, opening.z[0], opening.z[1], opening.color);
  }
  polygon(context, Array.from({ length: 8 }, (_, index) => project(corner(index), turn, z1)), color);
}

/** Cúpula: anillos cada vez más altos y pequeños, con el lado de la luz más claro. */
function paintDome(
  context: CanvasRenderingContext2D, frame: Frame, turn: number, u: number, v: number, radius: number, base: number, rise: number, color: string,
) {
  const [x, y] = project(framePoint(frame, u, v), turn);
  const steps = 7;
  for (let step = 0; step <= steps; step++) {
    const angle = step / steps * Math.PI / 2;
    const reach = radius * Math.cos(angle);
    context.beginPath();
    context.ellipse(x - radius * 0.1 * Math.sin(angle), y - base - rise * Math.sin(angle), Math.max(0.2, reach), Math.max(0.12, reach * 0.55), 0, 0, Math.PI * 2);
    context.fillStyle = shade(color, 0.84 + 0.2 * step / steps);
    context.fill();
  }
}

/** Dos torres octogonales, tres naves abovedadas y la cúpula del crucero. */
export function paintTemple(context: CanvasRenderingContext2D, turn: number, palette: Palette, detailed: boolean) {
  const { towers, nave, aisle, dome, vaults } = sanPedroTemple;
  const wall = palette.wallBeige;
  const trim = palette.white;
  const [west, east] = nave.u;

  const paintTower = (v: number) => {
    const at = { u: towers.u, v };
    const opening = (half: number, z: Range) => ({ half, z, color: palette.galleryDark });
    const tiers: Drum[] = [
      { ...at, radius: 4.3, z: [0, 11.4], color: wall, edge: trim, opening: opening(0.16, [6.2, 8.8]) },
      { ...at, radius: 4.75, z: [11.4, 12], color: trim },
      { ...at, radius: 3.8, z: [12, 17.4], color: wall, edge: trim, opening: opening(0.22, [12.9, 16.4]) },
      { ...at, radius: 4.2, z: [17.4, 17.9], color: trim },
      { ...at, radius: 3, z: [17.9, 21.8], color: wall, edge: trim, opening: opening(0.24, [18.4, 21]) },
      { ...at, radius: 3.4, z: [21.8, 22.2], color: trim },
    ];
    for (const tier of tiers) paintDrum(context, temple, turn, tier);
    paintDome(context, temple, turn, towers.u, v, 2.8, 22.2, 2.6, trim);
    paintBlocks(context, temple, turn, [
      { u: [towers.u - 0.35, towers.u + 0.35], v: [v - 0.35, v + 0.35], z: [24.6, 26.2], layer: 0, color: trim },
    ]);
  };

  const paintPortal = () => {
    const face = (span: Range, z: Range, color: string): Decal => ({ face: 'back', span, z, color });
    paintBlocks(context, temple, turn, [
      { u: [towers.u + 1.2, west], v: [-3.9, 3.9], z: [0, 13.4], layer: 0, color: wall, decals: [
        face([-2.3, 2.3], [0, 5.9], trim), face([-1.45, 1.45], [0, 4.9], palette.door),
        face([-3.7, 3.7], [6.3, 6.8], trim), face([-1.5, 1.5], [7.4, 10.8], trim), face([-0.95, 0.95], [7.9, 10.3], palette.window),
        face([-3.3, -2.5], [7.4, 10.4], trim), face([2.5, 3.3], [7.4, 10.4], trim), face([-3.7, 3.7], [11.6, 12.1], trim),
      ] },
      { u: [towers.u + 1.2, west], v: [-2.4, 2.4], z: [13.4, 15.6], layer: 1, color: wall, faces: { top: trim },
        inset: { left: 1.2, right: 1.2 }, decals: [face([-0.7, 0.7], [13.7, 14.9], palette.galleryDark)] },
    ]);
  };

  const paintNave = () => {
    const windows = vaults.nave.flatMap((u) => (['left', 'right'] as const).map((face): Decal =>
      ({ face, span: [u - 0.9, u + 0.9], z: [9.6, 11.2], color: palette.window })));
    paintBlocks(context, temple, turn, [
      { u: nave.u, v: nave.v, z: [0, nave.height], layer: 0, color: wall, faces: { top: palette.plaster }, decals: windows },
      { u: [east, sanPedroTemple.apse], v: nave.v, z: [0, 8.6], layer: 0, color: wall, faces: { top: palette.plaster } },
    ]);
    for (const u of vaults.nave) paintDome(context, temple, turn, u, 0, 2.7, nave.height, 1.1, palette.plaster);
    paintDome(context, temple, turn, vaults.choir, 0, 3.8, nave.height, 1.2, palette.plaster);
    paintDrum(context, temple, turn, {
      u: dome.u, v: dome.v, radius: 5, z: [nave.height, nave.height + 2], color: wall, edge: trim,
      opening: { half: 0.18, z: [nave.height + 0.5, nave.height + 1.6], color: palette.window },
    });
    paintDome(context, temple, turn, dome.u, dome.v, 4.7, nave.height + 2, 4.3, trim);
    paintBlocks(context, temple, turn, [
      { u: [dome.u - 0.7, dome.u + 0.7], v: [dome.v - 0.7, dome.v + 0.7], z: [nave.height + 6, nave.height + 7.8], layer: 0, color: trim },
    ]);
  };

  const paintAisle = (side: 1 | -1) => {
    const span = (inner: number, outer: number): Range => side > 0 ? [inner, outer] : [-outer, -inner];
    const face = side > 0 ? 'right' : 'left';
    const bays = Array.from({ length: 8 }, (_, index) => west + 2.6 + index * (east - west - 4) / 7.4);
    const decals: Decal[] = bays.flatMap((u): Decal[] => [
      { face, span: [u - 0.35, u + 0.35], z: [0, aisle.height - 0.7], color: trim },
      { face, span: [u + 2.6, u + 4.2], z: [4.6, 6.8], color: palette.window },
    ]).concat([{ face, span: [west + 0.3, east - 0.3], z: [aisle.height - 0.7, aisle.height - 0.2], color: trim }]);
    // Puerta lateral, la que mira a la Plaza de Armas en el lado sur.
    if (side > 0) decals.push(
      { face, span: [aisle.door - 2.2, aisle.door + 2.2], z: [0, 5.6], color: trim },
      { face, span: [aisle.door - 1.3, aisle.door + 1.3], z: [0, 4.4], color: palette.door },
    );
    paintBlocks(context, temple, turn, [
      { u: nave.u, v: span(nave.v[1], aisle.outer), z: [0, aisle.height], layer: 0, color: wall, faces: { top: palette.plaster }, decals },
      { u: [dome.u - 5.5, dome.u + 5.5], v: span(nave.v[1], aisle.outer), z: [aisle.height, aisle.height + 1.8], layer: 1, color: wall, faces: { top: palette.plaster } },
    ]);
    const middle = side * (nave.v[1] + aisle.outer) / 2;
    if (detailed) for (const u of vaults.nave) paintDome(context, temple, turn, u, middle, 2, aisle.height, 0.8, palette.plaster);
    paintDome(context, temple, turn, dome.u, middle, 2.7, aisle.height + 1.8, 1.3, palette.plaster);
  };

  const front = () => {
    for (const { paint } of backToFront(temple, turn, [
      { u: towers.u, v: -towers.v, paint: () => paintTower(-towers.v) },
      { u: towers.u, v: 0, paint: paintPortal },
      { u: towers.u, v: towers.v, paint: () => paintTower(towers.v) },
    ])) paint();
  };
  const body = () => {
    for (const { paint } of backToFront(temple, turn, [
      { u: 0, v: -aisle.outer, paint: () => paintAisle(-1) },
      { u: 0, v: 0, paint: paintNave },
      { u: 0, v: aisle.outer, paint: () => paintAisle(1) },
    ])) paint();
  };
  // Las torres están al oeste: se pintan al final solo si ese frente queda del lado de la cámara.
  const pieces = [{ u: -1, v: 0, paint: front }, { u: 1, v: 0, paint: body }];
  for (const { paint } of backToFront(temple, turn, pieces)) paint();
}

/** Atrio de ladrillo con balaustrada blanca. */
export function paintTempleYard(context: CanvasRenderingContext2D, ring: readonly Point[], turn: number, palette: Palette, flat: boolean) {
  const ground = ring.map((point) => project(point, turn));
  polygon(context, ground, palette.terracotta);
  line(context, [...ground, ground[0]], palette.stone, 0.9);
  if (!flat) paintRail(context, ring, turn, 1.1, palette.white, 2.4);
}

export function paintRail(context: CanvasRenderingContext2D, ring: readonly Point[], turn: number, height: number, color: string, gap: number, open = false) {
  ring.forEach((a, index) => {
    if (open && index === ring.length - 1) return;
    const b = ring[(index + 1) % ring.length];
    const posts = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap));
    for (let step = 0; step < posts; step++) {
      const point: Point = [a[0] + (b[0] - a[0]) * step / posts, a[1] + (b[1] - a[1]) * step / posts];
      line(context, [project(point, turn), project(point, turn, height)], color, 0.45);
    }
    line(context, [project(a, turn, height), project(b, turn, height)], color, 0.4);
  });
}

const box = ([u0, u1]: Range, [v0, v1]: Range): Point[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

/** Jardín, paseo de piedra, espejo de agua y patio del Museo Brüning. */
export function paintMuseumYard(context: CanvasRenderingContext2D, ring: readonly Point[], turn: number, palette: Palette, flat: boolean) {
  const local = (shape: readonly (readonly [number, number])[], z = 0) => shape.map(([u, v]) => project(framePoint(museumFrame, u, v), turn, z));
  const { path, terrace, patio, pool } = bruningMuseum;
  const ground = ring.map((point) => project(point, turn));
  polygon(context, ground, palette.green);
  polygon(context, local(patio), palette.stone);
  polygon(context, local(path), palette.path);
  line(context, local([path[0], path[1]]), palette.curb, 0.5);
  line(context, local([path[2], path[3]]), palette.curb, 0.5);
  polygon(context, local(box(terrace.u, terrace.v)), palette.concrete);
  polygon(context, local(box([pool.u[0] - 0.5, pool.u[1]], [pool.v[0], pool.v[1] + 0.4])), palette.plaster);
  polygon(context, local(box(pool.u, pool.v)), palette.coliseum);
  line(context, [...ground, ground[0]], palette.border, 0.8);
  // Reja hacia Huamachuco; se interrumpe en el ingreso.
  if (!flat) {
    const [gateNorth, gateSouth] = [framePoint(museumFrame, ...path[0]), framePoint(museumFrame, ...path[3])];
    paintRail(context, [ring[0], gateNorth], turn, 1.3, palette.slateShade, 3, true);
    paintRail(context, [gateSouth, ring[3]], turn, 1.3, palette.slateShade, 3, true);
  }
}

const allFaces = ['front', 'back', 'left', 'right'] as const;

/** Cubo del museo: dos cuerpos crema casi ciegos separados por un retiro rojo oscuro. */
export function paintMuseumTower(context: CanvasRenderingContext2D, turn: number, palette: Palette, detailed: boolean) {
  const { u, v } = bruningMuseum.tower;
  const shrink = ([a, b]: Range, by: number): Range => [a + by, b - by];
  const recess = (z: Range, layer: number, by: number): Block => ({
    u: shrink(u, by), v: shrink(v, by), z, layer, color: palette.redLeaf,
    decals: detailed ? allFaces.flatMap((face) => {
      const [a, b] = shrink(face === 'front' || face === 'back' ? v : u, by);
      const count = Math.round((b - a) / 4);
      return Array.from({ length: count }, (_, index): Decal => {
        const start = a + (b - a) * (index + 0.25) / count;
        return { face, span: [start, start + (b - a) * 0.5 / count], z: [z[0] + 0.5, z[1] - 0.3], color: palette.galleryDark };
      });
    }) : undefined,
  });
  paintBlocks(context, museumFrame, turn, [
    recess([0, 1.6], 0, 0.8),
    { u, v, z: [1.6, 5], layer: 1, color: palette.plaster },
    recess([5, 6.5], 2, 0.8),
    { u, v, z: [6.5, 10.4], layer: 3, color: palette.plaster },
    // Techo rojizo con la farola central; al este, la cubierta clara de la zona de servicio.
    { u: [u[0] + 0.5, 4.9], v: shrink(v, 0.5), z: [10.4, 10.45], layer: 4, color: palette.terracotta },
    { u: [-5, 0], v: [-2.6, 2.6], z: [10.45, 11.3], layer: 5, color: palette.white, faces: { top: palette.window } },
  ]);
}

/** Pabellón bajo del ingreso: porche de columnas rojas, letrero y mural de la llegada de Naylamp. */
export function paintMuseumEntrance(context: CanvasRenderingContext2D, turn: number, palette: Palette, detailed: boolean) {
  const { porch, hall, link } = bruningMuseum.entrance;
  const [low, high] = [2.95, 3.8];
  const facade = (span: Range, z: Range, color: string): Decal => ({ face: 'back', span, z, color });
  const [m0, m1] = [hall.v[0] + 0.5, hall.v[1] - 0.5];
  const width = m1 - m0;
  const tile = (from: number, to: number, z0: number, z1: number, color: string) =>
    facade([m0 + width * from, m0 + width * to], [z0, z1], color);
  // Composición propia y simplificada: mar, balsa, ave, sol y el personaje con tocado de media luna.
  const mural: Decal[] = [
    tile(-0.03, 1.03, 0.25, 2.8, palette.white),
    tile(0, 1, 0.35, 2.7, palette.ochreShade),
    tile(0, 0.3, 1, 2.7, palette.mintShade), tile(0.62, 1, 1.1, 2.7, palette.slate),
    tile(0, 1, 0.35, 0.8, palette.coliseum), tile(0.06, 0.2, 0.62, 0.95, palette.coliseum), tile(0.72, 0.9, 0.62, 0.95, palette.coliseum),
    tile(0.12, 0.2, 1.7, 2.15, palette.yellow),
    tile(0.3, 0.48, 2.25, 2.55, palette.yellow), tile(0.34, 0.44, 1.1, 2.25, palette.plaster), tile(0.31, 0.47, 1.4, 1.65, palette.redLight),
    tile(0.5, 0.64, 1.05, 1.25, palette.redLeaf), tile(0.55, 0.61, 1.9, 2.2, palette.white),
    tile(0.72, 0.8, 1, 2.1, palette.redLight), tile(0.7, 0.82, 2.1, 2.3, palette.yellow), tile(0.88, 0.94, 1, 2.2, palette.plaster),
  ];
  const letters = detailed ? Array.from({ length: 12 }, (_, index) => {
    const start = porch.v[0] + 0.5 + index * 0.62;
    return facade([start, start + 0.42], [low + 0.28, high - 0.25], palette.facadeOchre);
  }) : [facade([porch.v[0] + 0.5, porch.v[0] + 7.8], [low + 0.32, high - 0.3], palette.facadeOchre)];
  const roofU: Range = [porch.u[0], hall.u[1]];
  paintBlocks(context, museumFrame, turn, [
    // Relieve gris al fondo del espejo de agua y vestíbulo que une el cubo con el pabellón.
    { u: link.u, v: link.v, z: [0, 3.7], layer: 0, color: palette.plasterShade, faces: { top: palette.concrete } },
    { u: [porch.u[0] + 5.2, porch.u[1]], v: porch.v, z: [0, low], layer: 0, color: palette.passage },
    ...[0.6, 2.8].flatMap((du) => [0.5, porch.v[1] - porch.v[0] - 0.5].map((dv): Block => ({
      u: [porch.u[0] + du - 0.2, porch.u[0] + du + 0.2], v: [porch.v[0] + dv - 0.2, porch.v[0] + dv + 0.2], z: [0, low], layer: 0, color: palette.redLeaf,
    }))),
    { u: hall.u, v: hall.v, z: [0, low], layer: 0, color: palette.white, decals: mural },
    { u: porch.u, v: porch.v, z: [low, high], layer: 1, color: palette.white, faces: { top: palette.plaster }, decals: letters },
    { u: [roofU[0], hall.u[1]], v: hall.v, z: [low, high], layer: 1, color: palette.white, faces: { top: palette.plaster },
      decals: letters.filter(({ span }) => span[1] > hall.v[0]).map((letter) => ({ ...letter, span: [Math.max(letter.span[0], hall.v[0]), letter.span[1]] as Range })) },
  ]);
}

/** Escultura verde con tocado de media luna, junto al espejo de agua del museo. */
export function museumStatueModel(palette: Palette): Model {
  const green = palette.foliage;
  return {
    footprint: { u: [-0.7, 0.7], v: [-0.7, 0.7] },
    blocks: [
      { u: [-1, 1], v: [-1, 1], z: [0, 0.35], layer: 0, color: palette.plaster },
      { u: [-0.4, 0.4], v: [-0.6, 0.6], z: [0.35, 1.5], layer: 1, color: green },
      { u: [-0.35, 0.35], v: [-0.8, 0.8], z: [1.5, 1.9], layer: 2, color: green },
      { u: [-0.3, 0.3], v: [-0.4, 0.4], z: [1.9, 2.4], layer: 3, color: palette.mintShade },
      { u: [-0.2, 0.2], v: [-0.85, 0.85], z: [2.4, 2.85], layer: 4, color: green },
      { u: [-0.2, 0.2], v: [-0.55, 0.55], z: [2.85, 3.15], layer: 5, color: palette.mintShade },
    ],
  };
}
