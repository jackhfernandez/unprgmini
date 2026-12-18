import type { Point } from '../domain/campus.ts';

/**
 * Plano de un pabellón en Z: dos barras paralelas unidas por un cuello. El cuello deja en planta baja
 * un pasillo que cruza de un patio de la Z al otro. En cada patio, frente a la mitad libre de una barra,
 * hay una escalera de ida y vuelta: se sube de espaldas al pabellón hasta un descanso a media altura,
 * se gira 180° y se llega al segundo piso de frente al edificio. Las dos escaleras son simétricas.
 */
export type PavilionWing = 'north' | 'south';

export type PavilionBay = {
  /** Clave interna de animación (`${wing}-${floor}-${index}`); no representa un aula real. */
  id: string;
  wing: PavilionWing;
  floor: 0 | 1;
  u: number;
  doorV: number;
  walkV: number;
  facadeV: number;
  outward: 1 | -1;
  z: number;
};

export type PavilionGallerySpec = {
  height: number;
  floorZ: number;
  slabThickness: number;
  railHeight: number;
  openingTop: number;
  floor0OpeningTop: number;
  corridorInset: number;
  pierWidth: number;
  pierSpacing: number;
  northSpan: [number, number];
  southSpan: [number, number];
};

export type PavilionLayout = {
  origin: Point;
  /** Eje a lo largo de las barras, desde el extremo libre de la barra norte. */
  along: Point;
  /** Eje perpendicular, de la barra norte hacia la sur. */
  across: Point;
  neck: { start: number; end: number; north: number; south: number };
  stairs: Stair[];
  /** Huella original del pabellón en coordenadas del mundo. */
  ring: readonly Point[];
};

/** `side` vale 1 cuando la escalera sale hacia la barra sur y -1 cuando sale hacia la norte. */
export type Stair = { center: number; facade: number; side: 1 | -1 };

export const stairSize = { flight: 1.5, gap: 0.4, run: 4.4, landing: 1.4 };

export function toLocal(layout: Pick<PavilionLayout, 'origin' | 'along' | 'across'>, [x, y]: Point): Point {
  const dx = x - layout.origin[0];
  const dy = y - layout.origin[1];
  return [dx * layout.along[0] + dy * layout.along[1], dx * layout.across[0] + dy * layout.across[1]];
}

export function pavilionLayout(ring: readonly Point[]): PavilionLayout {
  const origin = ring[0];
  const [ex, ey] = [ring[1][0] - origin[0], ring[1][1] - origin[1]];
  const length = Math.hypot(ex, ey);
  const along: Point = [ex / length, ey / length];
  const across: Point = [-along[1], along[0]];
  const frame = { origin, along, across };
  const local = ring.map((point): Point => toLocal(frame, point));
  // ring[1] y ring[2] bordean el cuello por un lado; ring[n-2] y ring[n-1], por el otro.
  const n = local.length;
  const neck = {
    start: local[n - 2][0],
    end: local[1][0],
    north: (local[n - 2][1] + local[n - 1][1]) / 2,
    south: (local[2][1] + local[3][1]) / 2,
  };
  const southEnd = local[3][0];
  return {
    origin,
    along,
    across,
    neck,
    stairs: [
      { center: neck.start / 2, facade: neck.north, side: 1 },
      { center: (neck.end + southEnd) / 2, facade: neck.south, side: -1 },
    ],
    ring: ring.slice(),
  };
}

function wingSpan(layout: PavilionLayout, wing: PavilionWing): [number, number] {
  const targetV = wing === 'north' ? layout.neck.north : layout.neck.south;
  const local = layout.ring.map((point) => toLocal(layout, point));
  for (let index = 0; index < local.length; index++) {
    const [u0, v0] = local[index];
    const [u1, v1] = local[(index + 1) % local.length];
    if (Math.abs(v0 - targetV) >= 1 || Math.abs(v1 - targetV) >= 1 || Math.abs(u1 - u0) <= 7) continue;
    const minU = Math.min(u0, u1);
    const maxU = Math.max(u0, u1);
    if (wing === 'north' && maxU <= layout.neck.start + 1) return [minU, maxU];
    if (wing === 'south' && minU >= layout.neck.end - 1) return [minU, maxU];
  }
  return wing === 'north'
    ? [0, layout.neck.start]
    : [layout.neck.end, layout.stairs[1].center * 2 - layout.neck.end];
}

export function pavilionGallerySpec(layout: PavilionLayout, height: number): PavilionGallerySpec {
  const floorZ = height / 2;
  const slabThickness = 0.30;
  return {
    height,
    floorZ,
    slabThickness,
    railHeight: 0.80,
    openingTop: Math.min(height - 0.55, 6.65),
    floor0OpeningTop: Math.min(floorZ - slabThickness - 0.25, 3.05),
    corridorInset: 0.50,
    pierWidth: 0.34,
    pierSpacing: 4.4,
    northSpan: wingSpan(layout, 'north'),
    southSpan: wingSpan(layout, 'south'),
  };
}

export function pavilionBays(layout: PavilionLayout, height: number): PavilionBay[] {
  const spec = pavilionGallerySpec(layout, height);
  const bays: PavilionBay[] = [];
  for (const wing of ['north', 'south'] as const) {
    const span = wing === 'north' ? spec.northSpan : spec.southSpan;
    const spanLength = span[1] - span[0];
    const count = Math.max(1, Math.floor(spanLength / spec.pierSpacing));
    const step = spanLength / count;
    const facadeV = wing === 'north' ? layout.neck.north : layout.neck.south;
    const outward: 1 | -1 = wing === 'north' ? 1 : -1;
    const walkV = facadeV - outward * spec.corridorInset;
    const doorV = facadeV - outward * 0.90;
    const safeMin = span[0] + 1.0;
    const safeMax = span[1] - 1.0;
    for (const floor of [0, 1] as const) {
      const z = floor === 0 ? 0 : spec.floorZ;
      for (let index = 0; index < count; index++) {
        const u = Math.max(safeMin, Math.min(safeMax, span[0] + (index + 0.5) * step));
        bays.push({ id: `${wing}-${floor}-${index}`, wing, floor, u, doorV, walkV, facadeV, outward, z });
      }
    }
  }
  return bays;
}

export function isStairExposed(layout: PavilionLayout, stair: Stair, turn: number): boolean {
  const angle = (turn + 1) * Math.PI / 4;
  return stair.side * (layout.across[0] * Math.sin(angle) + layout.across[1] * Math.cos(angle)) > 0;
}

export function pavilionExposedWing(layout: PavilionLayout, turn: number): PavilionWing | null {
  const angle = (turn + 1) * Math.PI / 4;
  const dot = layout.across[0] * Math.sin(angle) + layout.across[1] * Math.cos(angle);
  if (dot > 1e-6) return 'north';
  if (dot < -1e-6) return 'south';
  return null;
}

export function toPlan(layout: PavilionLayout, u: number, v: number): Point {
  const { origin, along, across } = layout;
  return [origin[0] + along[0] * u + across[0] * v, origin[1] + along[1] * u + across[1] * v];
}

/** Posición sobre el eje de una escalera de ida y vuelta para `progress ∈ [0, 1]` (base -> descanso -> segundo piso). */
export function stairPointAt(
  layout: PavilionLayout,
  stair: Stair,
  height: number,
  progress: number,
): { point: Point; z: number; tangent: Point; segment: 'low' | 'rest' | 'high' } {
  const { flight, gap, run, landing } = stairSize;
  const laneA = gap / 2 + flight / 2;
  const restB = run + landing / 2;
  const floorZ = height / 2;
  const midZ = floorZ / 2;
  const segments: readonly { a0: number; b0: number; z0: number; a1: number; b1: number; z1: number; segment: 'low' | 'rest' | 'high' }[] = [
    { a0: -laneA, b0: 0, z0: 0, a1: -laneA, b1: run, z1: midZ, segment: 'low' },
    { a0: -laneA, b0: run, z0: midZ, a1: -laneA, b1: restB, z1: midZ, segment: 'rest' },
    { a0: -laneA, b0: restB, z0: midZ, a1: laneA, b1: restB, z1: midZ, segment: 'rest' },
    { a0: laneA, b0: restB, z0: midZ, a1: laneA, b1: run, z1: midZ, segment: 'rest' },
    { a0: laneA, b0: run, z0: midZ, a1: laneA, b1: 0, z1: floorZ, segment: 'high' },
  ];
  const lengths = segments.map(({ a0, b0, a1, b1 }) => Math.hypot(a1 - a0, b1 - b0));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const target = Math.max(0, Math.min(1, progress)) * total;
  let cursor = 0;
  for (let index = 0; index < segments.length; index++) {
    const piece = segments[index];
    const length = lengths[index];
    if (target <= cursor + length || index === segments.length - 1) {
      const t = length > 0 ? Math.max(0, Math.min(1, (target - cursor) / length)) : 0;
      const a = piece.a0 + (piece.a1 - piece.a0) * t;
      const b = piece.b0 + (piece.b1 - piece.b0) * t;
      const z = piece.z0 + (piece.z1 - piece.z0) * t;
      const da = (piece.a1 - piece.a0) * stair.side;
      const db = (piece.b1 - piece.b0) * stair.side;
      const tx = da * layout.along[0] + db * layout.across[0];
      const ty = da * layout.along[1] + db * layout.across[1];
      const norm = Math.hypot(tx, ty) || 1;
      return {
        point: toPlan(layout, stair.center + stair.side * a, stair.facade + stair.side * b),
        z,
        tangent: [tx / norm, ty / norm],
        segment: piece.segment,
      };
    }
    cursor += length;
  }
  const end = segments[segments.length - 1];
  return {
    point: toPlan(layout, stair.center + stair.side * end.a1, stair.facade + stair.side * end.b1),
    z: end.z1,
    tangent: [-stair.side * layout.across[0], -stair.side * layout.across[1]],
    segment: 'high',
  };
}

/** Huella de una escalera en coordenadas del mundo, útil para comprobar que cae en el patio. */
export function stairFootprint(layout: PavilionLayout, stair: Stair): Point[] {
  const half = stairSize.flight + stairSize.gap / 2;
  const out = stairSize.run + stairSize.landing;
  return [[-half, 0], [half, 0], [half, out], [-half, out]].map(([a, b]) =>
    toPlan(layout, stair.center + stair.side * a, stair.facade + stair.side * b));
}
