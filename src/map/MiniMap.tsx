import { useMemo } from 'react';
import type { Point } from '../domain/campus.ts';
import { worldPoint } from './projection.ts';
import type { Camera, Viewport } from './projection.ts';
import type { Scene } from './scene.ts';

const mapBox = { left: -455, top: -470, width: 935, height: 755 };
const pointList = (points: readonly Point[]) => points.map((point) => point.join(',')).join(' ');

export function MiniMap({ scene, camera, view, focus, route }: {
  scene: Scene;
  camera: Camera;
  view: Viewport;
  focus: (point: Point) => void;
  route?: readonly Point[];
}) {
  const viewport = ([[0, 0], [view.width, 0], [view.width, view.height], [0, view.height]] as Point[])
    .map((point) => view.width && view.height ? worldPoint(point, camera, view) : camera.center);
  const paths = useMemo(() => scene.mapStreets.map(({ id, kind, points }) => (
    <polyline key={id} className={kind === 'road' ? 'mini-road' : 'mini-path'} points={pointList(points)} />
  )), [scene.mapStreets]);

  return (
    <section className="minimap" aria-label="Minimapa">
      <div className="minimap-title"><span>Vista general</span><span aria-hidden="true">↑ N</span></div>
      <button
        aria-label="Mover el mapa desde la vista general"
        onClick={(event) => {
          if (event.detail === 0) {
            focus([0, 0]);
            return;
          }
          const rect = event.currentTarget.getBoundingClientRect();
          focus([
            mapBox.left + (event.clientX - rect.left) * mapBox.width / rect.width,
            mapBox.top + (event.clientY - rect.top) * mapBox.height / rect.height,
          ]);
        }}
      >
        <svg aria-hidden="true" viewBox={`${mapBox.left} ${mapBox.top} ${mapBox.width} ${mapBox.height}`} preserveAspectRatio="none">
          <polygon className="mini-boundary" points={pointList(scene.campus.ring)} />
          <defs>
            <clipPath id="mini-campus"><polygon points={pointList(scene.campus.ring)} /></clipPath>
          </defs>
          <polygon className="mini-coverage" clipPath="url(#mini-campus)" points={pointList(scene.coverage)} />
          {scene.urbanParks.map(({ id, ring }) => <polygon key={id} className="mini-coverage" points={pointList(ring)} />)}
          {paths}
          {route && <polyline className="mini-route" points={pointList(route)} />}
          <polygon className="mini-viewport" points={pointList(viewport)} />
          <circle className="mini-center" cx={camera.center[0]} cy={camera.center[1]} r="9" />
        </svg>
      </button>
    </section>
  );
}
