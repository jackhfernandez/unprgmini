import type { LonLat, Point } from '../domain/campus.ts';

export const origin: LonLat = [-79.90665, -6.70725];
const metersPerDegree = 111_320;
const longitudeScale = metersPerDegree * Math.cos(origin[1] * Math.PI / 180);
export const tilt = 0.55;
export const orientationCount = 8;

export type Camera = { center: Point; zoom: number; turn: number };
export type Viewport = { width: number; height: number };
export const homeCamera: Camera = { center: toWorld([-79.90656, -6.70683]), zoom: 1.48, turn: 0 };
export const campusCamera: Camera = { center: [0, -18], zoom: 0.86, turn: 0 };

export function rasterDensity(screenScale: number, deviceScale: number): number {
  const density = screenScale * deviceScale;
  return density <= 1.5 ? 1.5 : density <= 2.4 ? 2.4 : 3.5;
}

export function toWorld([lon, lat]: LonLat): Point {
  return [(lon - origin[0]) * longitudeScale, (origin[1] - lat) * metersPerDegree];
}

export function toLonLat([east, south]: Point): LonLat {
  return [origin[0] + east / longitudeScale, origin[1] - south / metersPerDegree];
}

const turnTrig = Array.from({ length: orientationCount }, (_, turn) => {
  const angle = (turn + 1) * Math.PI / 4;
  return { cos: Math.cos(angle), sin: Math.sin(angle) };
});

export function project([east, south]: Point, turn: number, height = 0): Point {
  const { cos, sin } = turnTrig[turn];
  return [
    east * cos - south * sin,
    (east * sin + south * cos) * tilt - height,
  ];
}

export function unproject([x, y]: Point, turn: number): Point {
  const { cos, sin } = turnTrig[turn];
  return [
    x * cos + y / tilt * sin,
    -x * sin + y / tilt * cos,
  ];
}

// En vertical se favorece el acceso y se puede arrastrar para ver los extremos.
export function baseScale({ width, height }: Viewport): number {
  return Math.min(width / (width < 620 ? 555 : 875), height / 525);
}

export function screenPoint(position: Point, camera: Camera, view: Viewport): Point {
  const scale = baseScale(view) * camera.zoom;
  const [x, y] = project([position[0] - camera.center[0], position[1] - camera.center[1]], camera.turn);
  return [view.width / 2 + x * scale, view.height / 2 + y * scale];
}

export function worldPoint(point: Point, camera: Camera, view: Viewport): Point {
  const [x, y] = screenPoint(camera.center, camera, view);
  const scale = baseScale(view) * camera.zoom;
  const [east, south] = unproject([(point[0] - x) / scale, (point[1] - y) / scale], camera.turn);
  return [camera.center[0] + east, camera.center[1] + south];
}

/** Encuadra varios puntos en la franja de la vista que dejan libre los controles y la ficha (`from` y `to`, fracciones de su alto). */
export function fitCamera(camera: Camera, points: readonly Point[], view: Viewport, from = 0, to = 1): Camera {
  if (!points.length || !view.width || !view.height) return camera;
  const flat = points.map((point) => project(point, camera.turn));
  const [xs, ys] = [flat.map(([x]) => x), flat.map(([, y]) => y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Los puntos marcan el centro de cada edificio: el margen deja sitio para su volumen y los controles.
  const margin = 90;
  const fit = Math.min(view.width / (right - left + margin), view.height * (to - from) / (bottom - top + margin));
  const zoom = Math.max(0.7, Math.min(1.9, fit / baseScale(view)));
  const lift = view.height * (1 - from - to) / 2 / (baseScale(view) * zoom);
  return { ...camera, zoom, center: clampCenter(unproject([(left + right) / 2, (top + bottom) / 2 + lift], camera.turn)) };
}

/** Separa los puntos que quedan a menos de `size` en ambos ejes, para que sus marcas no se tapen. */
export function spreadPoints(points: readonly Point[], [width, height]: Point): Point[] {
  const spread = points.map(([x, y]): [number, number] => [x, y]);
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let a = 0; a < spread.length; a++) {
      for (let b = a + 1; b < spread.length; b++) {
        const dx = spread[b][0] - spread[a][0];
        const dy = spread[b][1] - spread[a][1];
        const overlapX = width - Math.abs(dx);
        const overlapY = height - Math.abs(dy);
        if (overlapX <= 0.01 || overlapY <= 0.01) continue;
        // Se corrige el eje que pide el movimiento más corto, mitad para cada uno.
        const axis = overlapX < overlapY ? 0 : 1;
        const shift = (axis ? overlapY : overlapX) / 2 * ((axis ? dy : dx) < 0 ? -1 : 1);
        spread[a][axis] -= shift;
        spread[b][axis] += shift;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return spread;
}

function clampCenter([x, y]: Point): Point {
  return [Math.max(-490, Math.min(515, x)), Math.max(-450, Math.min(345, y))];
}

/** Indica si un punto cae en la zona a la que puede llegar el centro de la cámara. */
export function insideMap(point: Point): boolean {
  const [x, y] = clampCenter(point);
  return x === point[0] && y === point[1];
}

export function panCamera(camera: Camera, [dx, dy]: Point, view: Viewport): Camera {
  const scale = baseScale(view) * camera.zoom;
  const [east, south] = unproject([dx / scale, dy / scale], camera.turn);
  return { ...camera, center: clampCenter([camera.center[0] - east, camera.center[1] - south]) };
}

export function zoomAt(camera: Camera, factor: number, anchor: Point, view: Viewport): Camera {
  const zoom = Math.max(0.7, Math.min(5, camera.zoom * factor));
  const before = worldPoint(anchor, camera, view);
  const after = worldPoint(anchor, { ...camera, zoom }, view);
  return {
    ...camera,
    zoom,
    center: clampCenter([camera.center[0] + before[0] - after[0], camera.center[1] + before[1] - after[1]]),
  };
}

export function rotateCamera(camera: Camera, steps: number): Camera {
  return { ...camera, turn: (camera.turn + steps + orientationCount) % orientationCount };
}

export function pointInRing([x, y]: Point, ring: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}

export function closestPointOnSegment(point: Point, a: Point, b: Point): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return a;
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSquared));
  if (t === 0) return a;
  if (t === 1) return b;
  return [a[0] + dx * t, a[1] + dy * t];
}
