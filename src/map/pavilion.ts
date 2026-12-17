import type { Point } from '../domain/campus.ts';

/**
 * Plano de un pabellón en Z: dos barras paralelas unidas por un cuello. El cuello deja en planta baja
 * un pasillo que cruza de un patio de la Z al otro. En cada patio, frente a la mitad libre de una barra,
 * hay una escalera de ida y vuelta: se sube de espaldas al pabellón hasta un descanso a media altura,
 * se gira 180° y se llega al segundo piso de frente al edificio. Las dos escaleras son simétricas.
 */
export type PavilionLayout = {
  origin: Point;
  /** Eje a lo largo de las barras, desde el extremo libre de la barra norte. */
  along: Point;
  /** Eje perpendicular, de la barra norte hacia la sur. */
  across: Point;
  neck: { start: number; end: number; north: number; south: number };
  stairs: Stair[];
};

/** `side` vale 1 cuando la escalera sale hacia la barra sur y -1 cuando sale hacia la norte. */
export type Stair = { center: number; facade: number; side: 1 | -1 };

export const stairSize = { flight: 1.5, gap: 0.4, run: 4.4, landing: 1.4 };

export function pavilionLayout(ring: readonly Point[]): PavilionLayout {
  const origin = ring[0];
  const [ex, ey] = [ring[1][0] - origin[0], ring[1][1] - origin[1]];
  const length = Math.hypot(ex, ey);
  const along: Point = [ex / length, ey / length];
  const across: Point = [-along[1], along[0]];
  const local = ring.map(([x, y]): Point => {
    const dx = x - origin[0];
    const dy = y - origin[1];
    return [dx * along[0] + dy * along[1], dx * across[0] + dy * across[1]];
  });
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
  };
}

export function toPlan(layout: PavilionLayout, u: number, v: number): Point {
  const { origin, along, across } = layout;
  return [origin[0] + along[0] * u + across[0] * v, origin[1] + along[1] * u + across[1] * v];
}

/** Huella de una escalera en coordenadas del mundo, útil para comprobar que cae en el patio. */
export function stairFootprint(layout: PavilionLayout, stair: Stair): Point[] {
  const half = stairSize.flight + stairSize.gap / 2;
  const out = stairSize.run + stairSize.landing;
  return [[-half, 0], [half, 0], [half, out], [-half, out]].map(([a, b]) =>
    toPlan(layout, stair.center + stair.side * a, stair.facade + stair.side * b));
}
