import type { Point } from '../domain/campus.ts';
import { baseScale, panCamera, pointInRing, project, unproject, type Camera, type Viewport } from './projection.ts';
import type { TravelMode } from './route.ts';
import type { RouteSample } from './sprites.ts';
import { walkingSpeed } from './traffic.ts';

const cyclingSpeed = 4.8;

export function stepExplorer(
  position: Point, direction: Point, seconds: number, turn: number, mode: TravelMode, obstacles: readonly (readonly Point[])[],
): RouteSample {
  const [x, y] = unproject(direction, turn);
  const length = Math.hypot(x, y) || 1;
  const tangent: Point = [x / length, y / length];
  const distance = seconds * (mode === 'cycling' ? cyclingSpeed : walkingSpeed);
  const next: Point = [position[0] + tangent[0] * distance, position[1] + tangent[1] * distance];
  // Se puede salir de una huella donde se colocó el personaje, pero no volver a entrar andando.
  const blocked = obstacles.some((ring) => pointInRing(next, ring) && !pointInRing(position, ring));
  return { position: blocked ? position : next, tangent };
}

export function followExplorer(camera: Camera, from: Point, to: Point, view: Viewport) {
  const [x, y] = project([from[0] - to[0], from[1] - to[1]], camera.turn);
  const scale = baseScale(view) * camera.zoom;
  return panCamera(camera, [x * scale, y * scale], view);
}
