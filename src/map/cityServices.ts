import type { Point } from '../domain/campus.ts';
import { chiclayoStop, hospitalBelen, mercadoModelo, metroStore } from '../data/landmarks.ts';
import type { Block, Decal, Model } from './models.ts';
import { project, toWorld } from './projection.ts';
import type { Palette } from './scene.ts';
import { framePoint, line, paintBlocks, paintRail, polygon } from './urbanLandmarks.ts';
import type { Frame } from './urbanLandmarks.ts';

// Servicios útiles para estudiantes fuera del campus: hospital, mercado, supermercado y paradero.
// Son volúmenes orientativos en metros locales: u hacia el este y v hacia el sur de cada origen.

type Range = readonly [number, number];
type Side = Decal['face'];

export const hospitalFrame: Frame = { origin: toWorld(hospitalBelen.origin), tangent: [...hospitalBelen.tangent] };
export const marketFrame: Frame = { origin: toWorld(mercadoModelo.origin), tangent: [...mercadoModelo.tangent] };
const storeFrame: Frame = { origin: toWorld(metroStore.origin), tangent: [...metroStore.tangent] };

const sides = ['front', 'back', 'left', 'right'] as const;
const extentOf = (block: Pick<Block, 'u' | 'v'>, side: Side) => side === 'front' || side === 'back' ? block.v : block.u;

/** Vanos iguales a lo largo de cada cara indicada. */
function openings(block: Pick<Block, 'u' | 'v'>, faces: readonly Side[], z: Range, bay: number, fraction: number, color: string | readonly string[]): Decal[] {
  return faces.flatMap((face) => {
    const [a, b] = extentOf(block, face);
    const count = Math.max(1, Math.round((b - a) / bay));
    const step = (b - a) / count;
    return Array.from({ length: count }, (_, index): Decal => {
      const start = a + step * (index + (1 - fraction) / 2);
      return { face, span: [start, start + step * fraction], z, color: typeof color === 'string' ? color : color[index % color.length] };
    });
  });
}

const band = (block: Pick<Block, 'u' | 'v'>, faces: readonly Side[], z: Range, color: string): Decal[] =>
  faces.map((face) => ({ face, span: extentOf(block, face), z, color }));

/** Letra H sobre un paño blanco, centrada en `at`. */
function letterH(face: Side, at: number, low: number, size: number, ground: string, ink: string): Decal[] {
  const half = size / 2;
  return [
    { face, span: [at - half * 1.25, at + half * 1.25], z: [low - size * 0.16, low + size * 1.16], color: ground },
    { face, span: [at - half * 0.75, at - half * 0.35], z: [low, low + size], color: ink },
    { face, span: [at + half * 0.35, at + half * 0.75], z: [low, low + size], color: ink },
    { face, span: [at - half * 0.4, at + half * 0.4], z: [low + size * 0.4, low + size * 0.62], color: ink },
  ];
}

export function paintHospital(context: CanvasRenderingContext2D, part: number, turn: number, palette: Palette, detailed: boolean) {
  const { u, v, height } = hospitalBelen.blocks[part];
  const box = { u, v };
  const paint = (blocks: readonly Block[]) => paintBlocks(context, hospitalFrame, turn, blocks);
  const blue = palette.coliseum;
  if (part === 5) {
    // Techo rojo del ingreso de ambulancias, sobre columnas.
    const posts = [u[0] + 0.4, u[1] - 0.8].flatMap((du) => [v[0] + 0.4, v[1] - 0.8].map((dv): Block => (
      { u: [du, du + 0.4], v: [dv, dv + 0.4], z: [0, height - 0.6], layer: 0, color: palette.white })));
    return paint([...posts, { u, v, z: [height - 0.6, height], layer: 1, color: palette.redLight, faces: { top: palette.terracotta } }]);
  }
  const floors = Math.round(height / 3.65);
  const low = part === 3 || part === 4;
  const decals = Array.from({ length: floors }, (_, floor) => {
    const base = floor * height / floors;
    return openings(box, sides, [base + 1.2, base + 2.6], detailed ? 4 : 5.5, 0.55, palette.window);
  }).flat();
  const body: Block = {
    u, v, z: [0, height], layer: 0, color: palette.white, faces: { top: low ? palette.plaster : palette.stone },
    decals: [...band(box, sides, [0, 0.8], blue), ...decals, ...band(box, sides, [height - 0.55, height], blue)],
  };
  const roof = (ru: Range, rv: Range, rise: number, color: string): Block =>
    ({ u: ru, v: rv, z: [height, height + rise], layer: 1, color, faces: { top: palette.plaster } });
  if (part === 0) {
    // Ingreso a la Panamericana con marquesina y un letrero en el techo que se lee desde los dos lados.
    const door: Decal[] = [
      { face: 'back', span: [-11, -1], z: [0, 3.2], color: palette.galleryDark },
      { face: 'back', span: [-12, 0], z: [3.2, 3.9], color: blue },
    ];
    return paint([
      { ...body, decals: [...body.decals ?? [], ...door] },
      roof([-42, -33], [14, 30], 1, palette.whiteShade),
      { u: [-38.2, -37], v: [-11, -1], z: [height, height + 7.4], layer: 2, color: palette.white, decals: [
        ...letterH('back', -6, height + 1.4, 5, palette.white, blue), ...letterH('front', -6, height + 1.4, 5, palette.white, blue),
      ] },
    ]);
  }
  if (part === 1) {
    // Dos lucernarios oscuros sobre el techo claro del bloque central.
    return paint([
      { ...body, decals: [...body.decals ?? [], ...letterH('right', 34, 4.4, 4.4, palette.white, blue), ...letterH('left', 34, 4.4, 4.4, palette.white, blue)] },
      roof([5, 14], [-21, -7], 1.1, palette.slate), roof([21, 30], [-21, -7], 1.1, palette.slate),
    ].map((block, index) => index ? { ...block, faces: { top: palette.window } } : block));
  }
  return paint([body]);
}

/** Suelo del hospital: patio de concreto, jardín interior, vía de ambulancias y reja. */
export function paintHospitalYard(context: CanvasRenderingContext2D, ring: readonly Point[], turn: number, palette: Palette, flat: boolean) {
  const local = (shape: readonly (readonly [number, number])[]) => shape.map(([u, v]) => project(framePoint(hospitalFrame, u, v), turn));
  const ground = ring.map((point) => project(point, turn));
  polygon(context, ground, palette.concrete);
  polygon(context, local([[-27, -56], [-8, -56], [-8, 13], [-27, 13]]), palette.green);
  polygon(context, local([[-21, -56], [-19, -56], [-11, 13], [-13, 13]]), palette.path);
  polygon(context, local(hospitalBelen.drive), palette.minorRoad);
  line(context, [...ground, ground[0]], palette.border, 0.9);
  if (!flat) paintRail(context, ring, turn, 1.6, palette.slateShade, 4);
}

/** Ambulancia o combi detenida, según los colores. */
function vanModel(body: string, stripe: string, palette: Palette, beacon?: string): Model {
  return {
    footprint: { u: [-2.9, 2.9], v: [-1.1, 1.1] },
    blocks: [
      { u: [-2.9, 2.9], v: [-1.1, 1.1], z: [0, 0.6], layer: 0, color: palette.galleryDark },
      { u: [-2.9, 2.9], v: [-1.1, 1.1], z: [0.6, 1.5], layer: 1, color: body, decals: (['left', 'right'] as const).map((face) => (
        { face, span: [-2.9, 2.9], z: [0.95, 1.25], color: stripe })) },
      { u: [-2.9, 2.6], v: [-1.1, 1.1], z: [1.5, 2.6], inset: { front: 0.7 }, layer: 2, color: body, decals: [
        { face: 'front', span: [-0.9, 0.9], z: [1.6, 2.4], color: palette.window },
        ...(['left', 'right'] as const).flatMap((face): Decal[] => beacon
          ? [{ face, span: [1, 1.8], z: [1.6, 2.3], color: palette.window }]
          : [-2.5, -1.1, 0.3].map((start) => ({ face, span: [start, start + 1.1], z: [1.6, 2.3], color: palette.window }))),
      ] },
      ...(beacon ? [{ u: [0.6, 1.1], v: [-0.7, 0.7], z: [2.6, 2.95], layer: 3, color: beacon } satisfies Block] : []),
    ],
  };
}

export const ambulanceModel = (palette: Palette) => vanModel(palette.white, palette.redLight, palette, palette.redLight);
export const microModel = (palette: Palette) => vanModel(palette.white, palette.coliseum, palette);

/** Naves del mercado con techos a dos aguas y toldos de colores hacia los pasillos y las calles. */
export function paintMarket(context: CanvasRenderingContext2D, part: number, turn: number, palette: Palette, detailed: boolean) {
  const { u, v, height } = mercadoModelo.blocks[part];
  const box = { u, v };
  const awnings = [palette.redLight, palette.yellow, palette.mint, palette.coliseum];
  const alongU = part === 2 || part === 3;
  const [from, to] = alongU ? v : u;
  const count = Math.max(1, Math.round((to - from) / 12));
  const width = (to - from) / count;
  const metal = part === 0;
  const gables = Array.from({ length: count }, (_, index): Block => {
    const span: Range = [from + width * index, from + width * (index + 1)];
    const fold = width / 2 - 0.4;
    return {
      ...(alongU ? { u, v: span, inset: { left: fold, right: fold } } : { u: span, v, inset: { front: fold, back: fold } }),
      z: [height, height + 2.1], layer: 1, color: metal ? palette.slate : palette.plaster, faces: { top: palette.white },
    };
  });
  paintBlocks(context, marketFrame, turn, [
    { u, v, z: [0, height], layer: 0, color: metal ? palette.concrete : palette.wallBeige, decals: [
      ...openings(box, sides, [0, 2.7], detailed ? 4 : 6, 0.8, palette.galleryDark),
      ...openings(box, sides, [2.5, 3.3], detailed ? 4 : 6, 0.92, awnings),
      ...band(box, sides, [height - 0.5, height], palette.terracotta),
    ] },
    ...gables,
  ]);
}

/** Piso de concreto con sardinel: pasillos del mercado, vereda de la tienda y andén del paradero. */
export function paintPavedLot(context: CanvasRenderingContext2D, ring: readonly Point[], turn: number, palette: Palette) {
  const ground = ring.map((point) => project(point, turn));
  polygon(context, ground, palette.concrete);
  line(context, [...ground, ground[0]], palette.curb, 1);
}

/** Supermercado: caja clara con franja amarilla, vitrinas y equipos en el techo. No lleva marca. */
export function paintStore(context: CanvasRenderingContext2D, part: number, turn: number, palette: Palette, detailed: boolean) {
  const { u, v, height } = metroStore.blocks[part];
  const box = { u, v };
  const windows: readonly Side[] = part ? ['right'] : ['front', 'right'];
  const unit = (at: number): Block =>
    ({ u: [at, at + 3.4], v: [-9, -6.6], z: [height, height + 1.5], layer: 1, color: palette.slate, faces: { top: palette.stone } });
  paintBlocks(context, storeFrame, turn, [
    { u, v, z: [0, height], layer: 0, color: palette.white, faces: { top: palette.white }, decals: [
      ...openings(box, windows, [0.4, 3.1], detailed ? 3.4 : 5, 0.86, palette.window),
      ...band(box, sides, [3.5, 4.1], palette.redLight), ...band(box, sides, [4.1, height - 0.3], palette.yellow),
    ] },
    ...(part ? [] : [unit(-9), unit(-2), unit(5)]),
  ]);
}

const stopTangent: Point = [...chiclayoStop.tangent];
const stopNode = toWorld(chiclayoStop.position);
/** Punto a `ahead` metros hacia Chiclayo y `aside` metros hacia la vereda desde el nodo del paradero. */
const besideStop = (ahead: number, aside: number): Point => [
  stopNode[0] + stopTangent[0] * ahead - stopTangent[1] * aside,
  stopNode[1] + stopTangent[1] * ahead + stopTangent[0] * aside,
];
export const chiclayoShelter = {
  tangent: stopTangent,
  shelter: besideStop(0, chiclayoStop.setback),
  sign: besideStop(6.4, chiclayoStop.setback),
  micro: besideStop(1, -2.6),
};

export function shelterModel(palette: Palette): Model {
  return {
    footprint: { u: [-3.2, 3.2], v: [-1, 1] },
    blocks: [
      ...[-3, 2.8].flatMap((u) => [-0.8, 0.6].map((v): Block => ({ u: [u, u + 0.2], v: [v, v + 0.2], z: [0, 2.9], layer: 0, color: palette.slateShade }))),
      { u: [-2.2, 2.2], v: [0.1, 0.6], z: [0.45, 0.7], layer: 0, color: palette.ochre },
      { u: [-3.4, 3.4], v: [-1.2, 1.1], z: [2.9, 3.25], layer: 1, color: palette.coliseum, faces: { top: palette.slate } },
    ],
  };
}

/** Señal de paradero: poste con un panel azul y la silueta de un bus. */
export function stopSignModel(palette: Palette): Model {
  const bus = (['left', 'right'] as const).flatMap((face): Decal[] => [
    { face, span: [-0.7, 0.7], z: [3.35, 4.35], color: palette.white },
    { face, span: [-0.55, 0.55], z: [3.8, 4.15], color: palette.coliseum },
    { face, span: [-0.5, -0.2], z: [3.2, 3.4], color: palette.white }, { face, span: [0.2, 0.5], z: [3.2, 3.4], color: palette.white },
  ]);
  return {
    footprint: { u: [-0.2, 0.2], v: [-0.2, 0.2] },
    blocks: [
      { u: [-0.12, 0.12], v: [-0.12, 0.12], z: [0, 2.9], layer: 0, color: palette.slateShade },
      { u: [-1, 1], v: [-0.15, 0.15], z: [2.9, 4.7], layer: 1, color: palette.coliseum, decals: bus },
    ],
  };
}
