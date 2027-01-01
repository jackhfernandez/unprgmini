import type { Point } from '../domain/campus.ts';
import { closestPointOnSegment, pointInRing } from './projection.ts';
import type { Scene } from './scene.ts';

export type TravelMode = 'walking' | 'cycling';

type Segment = { a: Point; b: Point };
type Edge = { point: Point; length: number };

const key = (point: Point) => point.map((coordinate) => Math.round(coordinate * 100000)).join(',');
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function nearestSegment(point: Point, segments: readonly Segment[], limit: number) {
  let nearest: { segment: Segment; point: Point } | undefined;
  for (const segment of segments) {
    const candidate = closestPointOnSegment(point, segment.a, segment.b);
    const gap = distance(point, candidate);
    if (gap >= limit) continue;
    nearest = { segment, point: candidate };
    limit = gap;
  }
  return nearest;
}

/** Distancia desde la que se avisa que falta un camino dibujado hasta el lugar. */
export const notableGap = 32;
// A pie se acepta un final más lejano, siempre que la ficha diga cuánto falta. No se inventa ese tramo.
const destinationLimits: Record<TravelMode, number> = { walking: 75, cycling: notableGap };

export function campusRoute(scene: Scene, origin: Point, destination: Point, mode: TravelMode) {
  const segments: Segment[] = [];
  for (const street of scene.streets) {
    if (mode === 'cycling' && (!street.bicycle || street.oneWayForBicycles || street.highway === 'steps')) continue;
    if (mode === 'walking' && !['footway', 'path', 'pedestrian', 'steps', 'residential', 'service'].includes(street.highway)) continue;
    for (let index = 1; index < street.points.length; index++) {
      const a = street.points[index - 1];
      const b = street.points[index];
      const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (distance(a, b) && pointInRing(middle, scene.campus.ring)) segments.push({ a, b });
    }
  }

  const route = routeOnSegments(segments, origin, destination, 5, destinationLimits[mode]);
  // `gap` es la distancia en línea recta entre el final del camino y el pin.
  return route && { ...route, gap: distance(route.points[route.points.length - 1], destination) };
}

function routeOnSegments(segments: readonly Segment[], origin: Point, destination: Point, originLimit = Infinity, destinationLimit = Infinity) {
  const start = nearestSegment(origin, segments, originLimit);
  if (!start) return undefined;

  const graph = new Map<string, Edge[]>();
  function connect(a: Point, b: Point) {
    if (key(a) === key(b)) return;
    const length = distance(a, b);
    for (const [from, to] of [[a, b], [b, a]]) {
      const edges = graph.get(key(from)) ?? [];
      edges.push({ point: to, length });
      graph.set(key(from), edges);
    }
  }
  for (const { a, b } of segments) connect(a, b);
  connect(start.point, start.segment.a);
  connect(start.point, start.segment.b);

  const pending = new Map([[key(start.point), { point: start.point, length: 0 }]]);
  const lengths = new Map([[key(start.point), 0]]);
  const previous = new Map<string, Point>();
  while (pending.size) {
    let closest: Edge | undefined;
    for (const candidate of pending.values()) {
      if (!closest || candidate.length < closest.length) closest = candidate;
    }
    if (!closest) break;
    const { point, length } = closest;
    const current = key(point);
    pending.delete(current);
    for (const edge of graph.get(current) ?? []) {
      const next = key(edge.point);
      const candidate = length + edge.length;
      if (candidate >= (lengths.get(next) ?? Infinity)) continue;
      lengths.set(next, candidate);
      pending.set(next, { point: edge.point, length: candidate });
      previous.set(next, point);
    }
  }
  const reachable = segments.filter(({ a }) => lengths.has(key(a)));
  const end = nearestSegment(destination, reachable, destinationLimit);
  if (!end) return undefined;
  if (start.segment === end.segment) return { points: [start.point, end.point], length: distance(start.point, end.point) };

  const { a, b } = end.segment;
  const viaA = (lengths.get(key(a)) ?? Infinity) + distance(a, end.point);
  const viaB = (lengths.get(key(b)) ?? Infinity) + distance(b, end.point);
  const endpoint = viaA <= viaB ? a : b;
  const points: Point[] = [end.point];
  if (key(endpoint) !== key(end.point)) points.push(endpoint);
  let parent = previous.get(key(endpoint));
  while (parent) {
    points.push(parent);
    parent = previous.get(key(parent));
  }
  return { points: points.reverse(), length: Math.min(viaA, viaB) };
}

function lineSegments(points: readonly Point[]): Segment[] {
  return points.slice(1).flatMap((b, index) => {
    const a = points[index];
    return distance(a, b) > 1e-5 ? [{ a, b }] : [];
  });
}

export function trailRoute(lines: readonly (readonly Point[])[], origin: Point, destination: Point) {
  return routeOnSegments(lines.flatMap(lineSegments), origin, destination);
}
