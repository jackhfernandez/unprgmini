import type { Point } from '../domain/campus.ts';
import { pointInRing } from './projection.ts';

function interpolate(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function courtPlay(ring: readonly Point[]) {
  if (ring.length !== 4) return undefined;
  const [a, b, c, d] = ring;
  const ends = Math.hypot(b[0] - a[0], b[1] - a[1]) < Math.hypot(c[0] - b[0], c[1] - b[1])
    ? [interpolate(a, b, 0.5), interpolate(c, d, 0.5)]
    : [interpolate(b, c, 0.5), interpolate(d, a, 0.5)];
  const [first, last] = ends;
  const positions = [0.24, 0.4, 0.6, 0.76].map((fraction) => interpolate(first, last, fraction));
  if (!positions.every((point) => pointInRing(point, ring))) return undefined;
  const [left, leftCenter, rightCenter, right] = positions;
  return { players: [[left, leftCenter], [right, rightCenter]], ball: [leftCenter, rightCenter] };
}

export function courtBall(path: readonly Point[], time: number) {
  const phase = time / 1800;
  const progress = (1 - Math.cos(phase * Math.PI)) / 2;
  return { position: interpolate(path[0], path[1], progress), height: 0.3 + 0.95 * Math.abs(Math.sin(phase * Math.PI)) };
}
