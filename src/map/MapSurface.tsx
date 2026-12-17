import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { MapPin } from 'lucide-react';
import type { Place, Point } from '../domain/campus.ts';
import { baseScale, panCamera, pointInRing, project, screenPoint, toWorld, zoomAt } from './projection.ts';
import type { Camera, Viewport } from './projection.ts';
import { animatedPosition, isDrawn, renderBase } from './scene.ts';
import type { Scene, Theme } from './scene.ts';

type Props = {
  camera: Camera;
  onCamera: (update: (camera: Camera) => Camera) => void;
  onResize: (size: Viewport) => void;
  view: Viewport;
  scene: Scene;
  theme: Theme;
  labels: boolean;
  animation: boolean;
  places: readonly Place[];
  selected?: string;
  onSelect: (place: Place) => void;
};

function relativePoint(event: { clientX: number; clientY: number }, element: HTMLElement): Point {
  const { left, top } = element.getBoundingClientRect();
  return [event.clientX - left, event.clientY - top];
}

function midpoint(a: Point, b: Point): Point {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

export function MapSurface({
  camera, onCamera, onResize, view, scene, theme, labels, animation, places, selected, onSelect,
}: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const traffic = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const press = useRef<{ point: Point; moved: boolean } | null>(null);
  const labelLayer = useRef<HTMLDivElement>(null);
  const base = useMemo(() => renderBase(scene, camera.turn, theme), [scene, camera.turn, theme]);
  const scale = baseScale(view) * camera.zoom;
  const [centerX, centerY] = project(camera.center, camera.turn);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.max(1, Math.round(view.width * dpr));
  const pixelHeight = Math.max(1, Math.round(view.height * dpr));

  useLayoutEffect(() => {
    const element = surface.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      onResize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [onResize]);

  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context || !base || !scale) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, view.width, view.height);
    context.imageSmoothingEnabled = false;
    const left = view.width / 2 + (base.left - centerX) * scale;
    const top = view.height / 2 + (base.top - centerY) * scale;
    context.drawImage(base.bitmap, left, top, base.bitmap.width * base.unitsPerPixel * scale, base.bitmap.height * base.unitsPerPixel * scale);
  }, [base, centerX, centerY, dpr, scale, view]);

  // La etiqueta se coloca a la izquierda del pin si el borde derecho no deja espacio.
  // Si tapa un pin u otra etiqueta, se oculta hasta pasar el cursor o enfocar.
  useLayoutEffect(() => {
    const layer = labelLayer.current;
    if (!layer) return;
    const bounds = layer.getBoundingClientRect();
    const pins = [...layer.querySelectorAll<HTMLElement>('.map-pin:not([hidden])')];
    const taken = pins.flatMap((pin) => pin.querySelector('svg')?.getBoundingClientRect() ?? []);
    const ordered = pins.filter((pin) => pin.getAttribute('aria-pressed') === 'true')
      .concat(pins.filter((pin) => pin.getAttribute('aria-pressed') !== 'true'));
    for (const pin of ordered) {
      const label = pin.querySelector('span');
      if (!label) continue;
      pin.removeAttribute('data-label-left');
      let box = label.getBoundingClientRect();
      if (box.right > bounds.right) {
        pin.setAttribute('data-label-left', '');
        box = label.getBoundingClientRect();
      }
      const blocked = box.left < bounds.left || box.right > bounds.right || taken.some((other) => overlaps(box, other));
      pin.toggleAttribute('data-label-hidden', blocked);
      if (!blocked) taken.push(box);
    }
  });

  useEffect(() => {
    const context = traffic.current?.getContext('2d');
    if (!animation || !context || !scale) return;
    let frame = 0;
    let last = -Infinity;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    function draw(time: number) {
      frame = requestAnimationFrame(draw);
      if (!context || time - last < 42) return;
      last = time;
      context.clearRect(0, 0, view.width, view.height);
      const point = animatedPosition(scene, time);
      if (!point) return;
      const [x, y] = screenPoint(point, camera, view).map(Math.round);
      context.fillStyle = theme === 'night' ? '#ffe6aa' : '#b84d38';
      context.fillRect(x - 2 * scale, y - 1.5 * scale, 5 * scale, 3 * scale);
    }
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      context.clearRect(0, 0, view.width, view.height);
    };
  }, [animation, camera, dpr, scale, scene, theme, view]);

  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      if ((event.target as HTMLElement).closest('button')) return;
      event.preventDefault();
      const anchor = relativePoint(event, element);
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.height : 1;
      onCamera((current) => zoomAt(current, Math.exp(-event.deltaY * units * 0.0015), anchor, view));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [onCamera, view]);

  function startPointer(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
    const point = relativePoint(event, event.currentTarget);
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size === 1) press.current = { point, moved: false };
    else if (press.current) press.current.moved = true;
  }

  function movePointer(event: ReactPointerEvent<HTMLDivElement>) {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const point = relativePoint(event, event.currentTarget);
    const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const start = midpoint(previous, other);
      const end = midpoint(point, other);
      const factor = Math.max(distance(point, other), 1) / Math.max(distance(previous, other), 1);
      onCamera((current) => panCamera(zoomAt(current, factor, start, view), [end[0] - start[0], end[1] - start[1]], view));
    } else if (press.current) {
      const start = press.current.moved ? previous : press.current.point;
      if (press.current.moved || distance(point, start) >= 5) {
        press.current.moved = true;
        onCamera((current) => panCamera(current, [point[0] - start[0], point[1] - start[1]], view));
      }
    }
    pointers.current.set(event.pointerId, point);
  }

  function finishPointer(event: ReactPointerEvent<HTMLDivElement>, canceled = false) {
    if (!pointers.current.delete(event.pointerId) || pointers.current.size) return;
    if (!canceled && press.current && !press.current.moved) {
      const point = relativePoint(event, event.currentTarget);
      const hit = places.find((place) => {
        const building = scene.areas.find((area) => area.kind === 'building' && area.id === place.featureId);
        if (!building || !isDrawn(building, scene)) return false;
        const roof = building.ring.map((position): Point => {
          const [x, y] = screenPoint(position, camera, view);
          return [x, y - building.height * scale];
        });
        return pointInRing(point, roof);
      });
      if (hit) onSelect(hit);
    }
    press.current = null;
  }

  const streetLabels = labels ? scene.labels : [];
  return (
    <div
      ref={surface}
      className="map-surface"
      role="region"
      aria-label="Maqueta interactiva"
      onPointerDown={startPointer}
      onPointerMove={movePointer}
      onPointerUp={finishPointer}
      onPointerCancel={(event) => finishPointer(event, true)}
      onLostPointerCapture={(event) => finishPointer(event, true)}
    >
      <canvas aria-hidden="true" ref={canvas} width={pixelWidth} height={pixelHeight} />
      {animation && <canvas aria-hidden="true" ref={traffic} width={pixelWidth} height={pixelHeight} />}
      <div className="map-labels" ref={labelLayer}>
        {streetLabels.map(({ name, position }) => {
          const [left, top] = screenPoint(position, camera, view);
          return <span key={name} className="street-label" style={{ left, top }}>{name}</span>;
        })}
        {places.map((place) => {
          const [left, top] = screenPoint(toWorld(place.position), camera, view);
          const visible = left > 18 && left < view.width - 18 && top > 20 && top < view.height - 10;
          return (
            <button
              aria-label={`Ver ${place.name.toLowerCase()}`}
              aria-pressed={selected === place.id}
              className="map-pin"
              key={place.id}
              style={{ left, top }}
              hidden={!visible}
              onClick={() => onSelect(place)}
            >
              <MapPin size={18} aria-hidden="true" />
              {(labels || selected === place.id) && <span>{place.name}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
