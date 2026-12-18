import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, MapPin } from 'lucide-react';
import type { Place, Point } from '../domain/campus.ts';
import { baseScale, panCamera, pointInRing, project, rasterDensity, screenPoint, toWorld, unproject, worldPoint, zoomAt } from './projection.ts';
import type { Camera, Viewport } from './projection.ts';
import { buildingSilhouettes, isDrawn, isOccludedByBuildings, projectTrees, renderBase } from './scene.ts';
import type { MapMode, Scene, Theme } from './scene.ts';
import { drawBusModel, drawCarModel, drawCyclist, drawPersonModel, walkPhase } from './models.ts';
import { carPalette, personPalette, pickCarStyle, sampleRoute, shuttleSample, type RouteSample } from './sprites.ts';
import { courtBall, courtPlayersAt, type CourtPlayerPose } from './sports.ts';
import type { TravelMode } from './route.ts';
import { campusTraffic, walkingStepMs } from './traffic.ts';
import { prepareSportsPickup, sportsFrame } from './sportsPickup.ts';
import { followExplorer, stepExplorer } from './explorer.ts';

type Props = {
  camera: Camera;
  onCamera: (update: (camera: Camera) => Camera) => void;
  onResize: (size: Viewport) => void;
  view: Viewport;
  scene: Scene;
  theme: Theme;
  mode: MapMode;
  labels: boolean;
  animation: boolean;
  route?: readonly Point[];
  explorerMode?: TravelMode;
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

const exploreKeys = [
  { key: 'ArrowUp', label: 'Mover arriba', direction: [0, -1], icon: ArrowUp },
  { key: 'ArrowLeft', label: 'Mover a la izquierda', direction: [-1, 0], icon: ArrowLeft },
  { key: 'ArrowDown', label: 'Mover abajo', direction: [0, 1], icon: ArrowDown },
  { key: 'ArrowRight', label: 'Mover a la derecha', direction: [1, 0], icon: ArrowRight },
] as const;

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

export function MapSurface({
  camera, onCamera, onResize, view, scene, theme, mode, labels, animation, route, explorerMode, places, selected, onSelect,
}: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const traffic = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const press = useRef<{ point: Point; moved: boolean } | null>(null);
  const labelLayer = useRef<HTMLDivElement>(null);
  const ambientElapsed = useRef(0);
  const explorerRef = useRef<RouteSample>(undefined);
  const [explorer, setExplorer] = useState<RouteSample>();
  const heldDirections = useRef(new Map<string, Point>());
  const [steering, setSteering] = useState<Point>();
  const scale = baseScale(view) * camera.zoom;
  const [centerX, centerY] = project(camera.center, camera.turn);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const density = rasterDensity(scale, dpr);
  const trees = useMemo(() => projectTrees(scene.trees, camera.turn), [scene.trees, camera.turn]);
  const walkway = useMemo(() => projectTrees(scene.walkway, camera.turn), [scene.walkway, camera.turn]);
  const base = useMemo(() => renderBase(scene, camera.turn, theme, density, mode, trees, route),
    [scene, camera.turn, theme, density, mode, trees, route]);
  const silhouettes = useMemo(() => buildingSilhouettes(scene, camera.turn), [scene, camera.turn]);
  const obstacles = useMemo(() => scene.areas.filter((area) => (area.kind === 'building' || area.kind === 'court') && isDrawn(area, scene))
    .map(({ ring }) => ring), [scene]);
  const trafficActors = useMemo(() => campusTraffic(scene), [scene]);
  const pickup = useMemo(() => prepareSportsPickup(scene, trafficActors.bus), [scene, trafficActors.bus]);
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
    const controls = layer.closest('.viewer')?.querySelectorAll('.identity, .tools, .map-modes, .explore-tools, .explore-hint, .explore-pad, .map-controls, .minimap, .place-panel, .search-panel:not([hidden])');
    for (const control of controls ?? []) taken.push(control.getBoundingClientRect());
    const ordered = pins.filter((pin) => pin.getAttribute('aria-pressed') === 'true')
      .concat(pins.filter((pin) => pin.getAttribute('aria-pressed') !== 'true'));
    for (const pin of ordered) {
      const label = pin.querySelector('span');
      if (!label) continue;
      pin.removeAttribute('data-label-left');
      let box = label.getBoundingClientRect();
      if (box.right > bounds.right || taken.some((other) => overlaps(box, other))) {
        pin.setAttribute('data-label-left', '');
        const alternate = label.getBoundingClientRect();
        if (alternate.left >= bounds.left && !taken.some((other) => overlaps(alternate, other))) box = alternate;
        else pin.removeAttribute('data-label-left');
      }
      const blocked = box.left < bounds.left || box.right > bounds.right || taken.some((other) => overlaps(box, other));
      pin.toggleAttribute('data-label-hidden', blocked);
      if (!blocked) taken.push(box);
    }
  });

  useLayoutEffect(() => {
    const trafficContext = traffic.current?.getContext('2d');
    if (!trafficContext || !scale) return;
    const context = trafficContext;
    const ambient = animation && mode !== 'layers';
    let frame = 0;
    let last = -Infinity;
    const margin = Math.max(48, 15 * scale);
    const preparedVehicles = trafficActors.vehicles.map((vehicle) => {
      const style = pickCarStyle(vehicle.id, vehicle.variant);
      return { ...vehicle, variant: style.variant, palette: carPalette(theme, style.colorIndex, style.variant) };
    });
    const preparedPedestrians = trafficActors.pedestrians.map((person) => ({
      ...person,
      palette: personPalette(theme, person.id),
    }));
    const sportsPalettes = new Map(pickup?.courts.map(({ id, game }) => [
      id,
      game.roster.map((player) => {
        const base = personPalette(theme, `${id}-equipo-${player.team}-jugador-${player.index}`);
        const [shirt, shirtDark] = game.teams[player.team][theme];
        return { ...base, shirt, shirtDark };
      }),
    ]));
    const explorerPalette = { ...personPalette(theme, 'explorador'), shirt: '#ffcf77', shirtDark: '#a85c2b' };
    const offsetX = view.width / 2 - centerX * scale;
    const offsetY = view.height / 2 - centerY * scale;
    const treeForeground = [...trees, ...walkway].map((tree) => {
      const x = offsetX + tree.x * scale;
      const y = offsetY + tree.y * scale;
      return {
        x, y, rise: tree.rise * scale, radius: tree.radius * scale, shrub: tree.shrub,
        canopy: tree.canopy.map(({ x, y, rx, ry, rotation }) => ({
          x: offsetX + x * scale, y: offsetY + y * scale, rx: rx * scale, ry: ry * scale, rotation,
        })),
      };
    });

    function behindTrees(context: CanvasRenderingContext2D, x: number, y: number, render: () => void) {
      context.save();
      function excludeShape(shape: () => void) {
        context.beginPath();
        context.rect(0, 0, view.width, view.height);
        shape();
        context.clip('evenodd');
      }
      for (const tree of treeForeground) {
        if (tree.y <= y || tree.y - tree.rise - tree.radius > y || Math.abs(x - tree.x) > tree.radius + Math.max(12, 8 * scale)) continue;
        if (!tree.shrub) excludeShape(() => context.rect(tree.x - 0.42 * scale, tree.y - tree.rise, 0.84 * scale, tree.rise));
        for (const { x, y, rx, ry, rotation } of tree.canopy) {
          excludeShape(() => {
            context.moveTo(x + rx * Math.cos(rotation), y + rx * Math.sin(rotation));
            context.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
          });
        }
      }
      render();
      context.restore();
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.imageSmoothingEnabled = false;
    const started = performance.now();
    function draw(time: number) {
      const elapsed = ambientElapsed.current + (ambient ? Math.max(0, time - started) : 0);
      if (ambient) frame = requestAnimationFrame(draw);
      if (ambient && time - last < 42) return;
      last = time;
      context.clearRect(0, 0, view.width, view.height);

      const queue: { y: number; render: () => void }[] = [];
      function addActor(position: Point, render: (x: number, y: number) => void) {
        const [x, y] = screenPoint(position, camera, view);
        if (x < -margin || x > view.width + margin || y < -margin || y > view.height + margin) return;
        if (isOccludedByBuildings(position, camera.turn, silhouettes)) return;
        queue.push({ y, render: () => behindTrees(context, x, y, () => render(x, y)) });
      }
      function addPlayer(id: string, player: CourtPlayerPose, index: number, phase: number) {
        const palette = sportsPalettes.get(id)?.[index];
        if (!palette) return;
        addActor(player.position, (x, y) => {
          drawPersonModel(context, { x, y, scale, turn: camera.turn, tangent: player.tangent }, phase, palette);
        });
      }
      for (const vehicle of ambient ? preparedVehicles : []) {
        const sample = sampleRoute(vehicle.route, elapsed + vehicle.offset, vehicle.duration, {
          reverse: vehicle.reverse,
          roundTrip: vehicle.roundTrip,
          laneOffset: vehicle.laneOffset,
        });
        if (!sample) continue;
        addActor(sample.position, (x, y) => {
          const pose = { x, y, scale, turn: camera.turn, tangent: sample.tangent };
          drawCarModel(context, pose, vehicle.variant, vehicle.palette);
        });
      }
      for (const person of ambient ? preparedPedestrians : []) {
        const sample = sampleRoute(person.route, elapsed + person.offset, person.duration, {
          reverse: person.reverse,
          roundTrip: person.roundTrip,
        });
        if (!sample) continue;
        addActor(sample.position, (x, y) => {
          const pose = { x, y, scale, turn: camera.turn, tangent: sample.tangent };
          drawPersonModel(context, pose, walkPhase(elapsed + person.offset, walkingStepMs), person.palette);
        });
      }
      const busSample = mode !== 'layers' && pickup && (ambient || elapsed > 0)
        ? shuttleSample(trafficActors.bus, pickup.busClockStart + elapsed) : null;
      if (busSample) {
        addActor(busSample.position, (x, y) => {
          const pose = { x, y, scale, turn: camera.turn, tangent: busSample.tangent };
          drawBusModel(context, pose, theme);
        });
      }
      if (pickup && mode !== 'layers') {
        const sports = sportsFrame(pickup, elapsed);
        for (const { court: { id, game } } of sports.activeGames) {
          const ball = courtBall(game.ball, sports.time, game.sport);
          const poses = courtPlayersAt(game, sports.time, ball.position);
          poses.forEach((player, index) => {
            addPlayer(id, player, index, ambient ? walkPhase(sports.time + index * 110, 165) : 0);
          });
          addActor(ball.position, (x, y) => {
            context.beginPath();
            context.ellipse(x, y, 0.34 * scale, 0.18 * scale, 0, 0, Math.PI * 2);
            context.fillStyle = '#2c352b55';
            context.fill();
            context.beginPath();
            context.arc(x, y - ball.height * scale, Math.max(1.2, 0.28 * scale), 0, Math.PI * 2);
            context.fillStyle = game.sport === 'basquet' ? '#ed874c' : theme === 'night' ? '#ffd9a0' : '#fff4d3';
            context.fill();
          });
        }
        for (const player of sports.walkers) {
          addPlayer(player.courtId, player.pose, player.index, ambient && player.moving ? walkPhase(elapsed, walkingStepMs) : 0);
        }
      }
      queue.sort((a, b) => a.y - b.y);
      for (const item of queue) item.render();
      // El personaje controlado sigue visible incluso al colocarlo sobre una fachada o bajo una copa.
      if (explorerMode && explorer) {
        const [x, y] = screenPoint(explorer.position, camera, view);
        const pose = { x, y, scale, turn: camera.turn, tangent: explorer.tangent };
        const phase = animation && steering ? walkPhase(time, explorerMode === 'cycling' ? 115 : walkingStepMs) : 0;
        if (explorerMode === 'walking') drawPersonModel(context, pose, phase, explorerPalette);
        else drawCyclist(context, pose, phase, explorerPalette);
      }
    }
    draw(started);
    return () => {
      if (ambient) ambientElapsed.current += performance.now() - started;
      cancelAnimationFrame(frame);
      context.clearRect(0, 0, view.width, view.height);
    };
  }, [animation, camera, centerX, centerY, dpr, explorer, explorerMode, mode, pickup, scale, silhouettes, steering, theme, trafficActors, trees, view, walkway]);

  useEffect(() => {
    if (explorerMode) surface.current?.focus({ preventScroll: true });
    else {
      explorerRef.current = undefined;
      setExplorer(undefined);
    }
    heldDirections.current.clear();
    setSteering(undefined);
  }, [explorerMode]);

  const moveExplorer = useCallback((direction: Point, seconds: number) => {
    const current = explorerRef.current;
    if (!current || !explorerMode) return;
    const next = stepExplorer(current.position, direction, seconds, camera.turn, explorerMode, obstacles);
    if (next.position !== current.position) {
      onCamera((mapCamera) => followExplorer(mapCamera, current.position, next.position, view));
    } else if (next.tangent[0] === current.tangent[0] && next.tangent[1] === current.tangent[1]) return;
    explorerRef.current = next;
    setExplorer(next);
  }, [camera.turn, explorerMode, obstacles, onCamera, view]);

  useEffect(() => {
    if (!steering) return;
    const direction = steering;
    let last = performance.now();
    let frame: number;
    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      if (now - last < 30) return;
      moveExplorer(direction, Math.min(now - last, 60) / 1000);
      last = now;
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [moveExplorer, steering]);

  function positionExplorer(position: Point) {
    stopExploringInput();
    const pose: RouteSample = { position, tangent: unproject([1, 0], camera.turn) };
    explorerRef.current = pose;
    setExplorer(pose);
    surface.current?.focus({ preventScroll: true });
  }

  function stopExploringInput() {
    heldDirections.current.clear();
    setSteering(undefined);
  }

  useEffect(() => {
    window.addEventListener('blur', stopExploringInput);
    return () => window.removeEventListener('blur', stopExploringInput);
  }, []);

  const holdDirection = useCallback((source: string, direction?: Point) => {
    const inputs = heldDirections.current;
    if (direction) {
      if (!explorerRef.current || inputs.has(source)) return;
      inputs.set(source, direction);
    } else if (!inputs.delete(source)) return;
    const [x, y] = [...inputs.values()].reduce<Point>(([x, y], [dx, dy]) => [x + dx, y + dy], [0, 0]);
    const next: Point | undefined = x || y ? [Math.sign(x), Math.sign(y)] : undefined;
    if (direction && next) moveExplorer(next, 0.15);
    setSteering(next);
  }, [moveExplorer]);

  useEffect(() => {
    if (!explorerMode) return;
    function keyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const direction = exploreKeys.find(({ key }) => key === event.key)?.direction;
      if (!direction || (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable], dialog'))) return;
      event.preventDefault();
      holdDirection(event.key, direction);
    }
    const keyUp = (event: KeyboardEvent) => holdDirection(event.key);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
    };
  }, [explorerMode, holdDirection]);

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
      if (explorerMode) {
        positionExplorer(worldPoint(point, camera, view));
        press.current = null;
        return;
      }
      // Una huella partida en el dibujo tiene varias áreas con el mismo ID; cualquiera selecciona la ficha.
      const hit = places.find((place) => scene.areas.some((area) => {
        if (area.id !== place.featureId || !isDrawn(area, scene)) return false;
        const height = area.kind === 'building' && mode !== 'layers' ? area.height : 0;
        const shape = area.ring.map((position): Point => {
          const [x, y] = screenPoint(position, camera, view);
          return [x, y - height * scale];
        });
        return pointInRing(point, shape);
      }));
      if (hit) onSelect(hit);
    }
    press.current = null;
  }

  const streetLabels = labels ? scene.labels : [];
  const active = places.find(({ id }) => id === selected);
  const highlightRings = scene.areas.filter(({ id }) => active?.featureId && id === active.featureId).map((area) => {
    const height = area.kind === 'building' && mode !== 'layers' ? area.height * scale : 0;
    return area.ring.map((point) => {
      const [x, y] = screenPoint(point, camera, view);
      return `${x},${y - height}`;
    }).join(' ');
  });
  const highlightPoint = active?.position ? screenPoint(toWorld(active.position), camera, view) : undefined;
  return (
    <div
      ref={surface}
      className="map-surface"
      role="region"
      aria-label="Maqueta interactiva"
      aria-describedby={explorerMode ? 'explore-hint' : undefined}
      data-exploring={explorerMode}
      tabIndex={explorerMode ? 0 : undefined}
      onKeyDown={(event) => {
        if (explorerMode && event.key === 'Enter' && event.target === event.currentTarget && !explorerRef.current) {
          event.preventDefault();
          positionExplorer(camera.center);
        }
      }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) stopExploringInput(); }}
      onPointerDown={startPointer}
      onPointerMove={movePointer}
      onPointerUp={finishPointer}
      onPointerCancel={(event) => finishPointer(event, true)}
      onLostPointerCapture={(event) => finishPointer(event, true)}
    >
      <canvas aria-hidden="true" ref={canvas} width={pixelWidth} height={pixelHeight} data-density={base ? (1 / base.unitsPerPixel).toFixed(2) : undefined} />
      {(mode !== 'layers' || explorerMode) && <canvas aria-hidden="true" ref={traffic} width={pixelWidth} height={pixelHeight} data-ambient={animation && mode !== 'layers' ? 'moving' : 'still'} />}
      {(highlightRings.length > 0 || highlightPoint) && (
        <svg className="map-highlight" aria-hidden="true">
          {highlightRings.length > 0
            ? highlightRings.map((points, index) => <polygon key={index} points={points} />)
            : <circle cx={highlightPoint![0]} cy={highlightPoint![1]} r="9" />}
        </svg>
      )}
      <div className="map-labels" ref={labelLayer}>
        {streetLabels.map(({ name, position }) => {
          const [left, top] = screenPoint(position, camera, view);
          return <span key={name} className="street-label" style={{ left, top }}>{name}</span>;
        })}
        {places.map((place) => {
          // Sin etiquetas solo permanece el pin del lugar seleccionado.
          if (!place.position || (!labels && selected !== place.id)) return null;
          const position = toWorld(place.position);
          const [left, top] = screenPoint(position, camera, view);
          const visible = left > 18 && left < view.width - 18 && top > 20 && top < view.height - 10;
          return (
            <button
              aria-label={`Ver ${place.name.toLowerCase()}`}
              aria-pressed={selected === place.id}
              className="map-pin"
              key={place.id}
              style={{ left, top }}
              hidden={!visible}
              onClick={(event) => {
                if (!explorerMode) onSelect(place);
                else if (event.detail && surface.current) positionExplorer(worldPoint(relativePoint(event, surface.current), camera, view));
                else positionExplorer(position);
              }}
            >
              <MapPin size={18} aria-hidden="true" />
              <span>{place.name}</span>
            </button>
          );
        })}
      </div>
      {explorerMode && explorer && (
        <div className="explore-pad" role="group" aria-label="Mover personaje">
          {exploreKeys.map(({ key, label, direction, icon: Arrow }) => (
            <button
              key={key}
              type="button"
              aria-label={label}
              className="icon-button"
              data-held={(direction[0] ? steering?.[0] === direction[0] : steering?.[1] === direction[1]) || undefined}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                holdDirection(`${key}:${event.pointerId}`, direction);
              }}
              onPointerUp={(event) => holdDirection(`${key}:${event.pointerId}`)}
              onLostPointerCapture={(event) => holdDirection(`${key}:${event.pointerId}`)}
              onClick={(event) => { if (event.detail === 0) moveExplorer(direction, 0.15); }}
            >
              <Arrow size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
