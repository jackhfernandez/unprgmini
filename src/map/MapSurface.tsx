import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { MapPin } from 'lucide-react';
import type { Place, Point } from '../domain/campus.ts';
import { baseScale, closestPointOnSegment, panCamera, pointInRing, project, rasterDensity, screenPoint, toWorld, worldPoint, zoomAt } from './projection.ts';
import type { Camera, Viewport } from './projection.ts';
import { buildingSilhouettes, isDrawn, isOccludedByBuildings, projectTrees, renderBase } from './scene.ts';
import type { MapMode, Scene, Theme } from './scene.ts';
import { busStop, volleyballCourtId } from '../data/landmarks.ts';
import { drawBusModel, drawCarModel, drawCyclist, drawPersonModel, walkPhase } from './models.ts';
import { carPalette, distanceAlong, personPalette, pickCarStyle, sampleRoute, shuttleQueue, shuttleSample } from './sprites.ts';
import type { ShuttlePlan } from './sprites.ts';
import type { CarVariant } from './sprites.ts';
import { courtBall, courtPlay, courtPlayersAt } from './sports.ts';
import type { TravelMode } from './route.ts';

type VehicleSpec = {
  id: string;
  route: readonly Point[] | undefined;
  duration: number;
  offset: number;
  reverse?: boolean;
  roundTrip?: boolean;
  laneOffset: number;
  variant?: CarVariant;
};

type PedestrianSpec = {
  id: string;
  route: readonly Point[] | undefined;
  duration: number;
  offset: number;
  reverse?: boolean;
  roundTrip?: boolean;
  laneOffset: number;
  stepMs: number;
};

function joinRoutes(...segments: (readonly Point[] | undefined)[]): Point[] | undefined {
  const merged: Point[] = [];
  for (const segment of segments) {
    if (!segment || segment.length < 2) return undefined;
    const end = merged.at(-1);
    if (end && distance(end, segment[0]) > 0.01) return undefined;
    merged.push(...(end ? segment.slice(1) : segment));
  }
  return merged;
}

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

type Trip = { from: Point; to: Point; start: number; duration: number };

function tripPosition(trip: Trip, time: number): Point {
  const fraction = trip.duration ? Math.min(1, Math.max(0, (time - trip.start) / trip.duration)) : 1;
  return [
    trip.from[0] + (trip.to[0] - trip.from[0]) * fraction,
    trip.from[1] + (trip.to[1] - trip.from[1]) * fraction,
  ];
}

function groundPosition(point: Point, buildings: readonly (readonly Point[])[]): Point {
  const footprint = buildings.find((ring) => pointInRing(point, ring));
  if (!footprint) return point;
  let best = point;
  let gap = Infinity;
  for (const [index, a] of footprint.entries()) {
    const edge = closestPointOnSegment(point, a, footprint[(index + 1) % footprint.length]);
    const length = distance(point, edge);
    if (length >= gap || !length) continue;
    const candidate: Point = [edge[0] + (edge[0] - point[0]) / length * 2, edge[1] + (edge[1] - point[1]) / length * 2];
    if (buildings.some((ring) => pointInRing(candidate, ring))) continue;
    best = candidate;
    gap = length;
  }
  return best;
}

const exploreKeys: Readonly<Record<string, Point>> = {
  ArrowUp: [0, -27], ArrowDown: [0, 27], ArrowLeft: [-27, 0], ArrowRight: [27, 0],
};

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
  const [trip, setTrip] = useState<Trip>();
  const scale = baseScale(view) * camera.zoom;
  const [centerX, centerY] = project(camera.center, camera.turn);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const density = rasterDensity(scale, dpr);
  const trees = useMemo(() => projectTrees(scene.trees, camera.turn), [scene.trees, camera.turn]);
  const walkway = useMemo(() => projectTrees(scene.walkway, camera.turn), [scene.walkway, camera.turn]);
  const base = useMemo(() => renderBase(scene, camera.turn, theme, density, mode, trees, route),
    [scene, camera.turn, theme, density, mode, trees, route]);
  const silhouettes = useMemo(() => buildingSilhouettes(scene, camera.turn), [scene, camera.turn]);
  const footprints = useMemo(() => scene.areas.filter((area) => area.kind === 'building' && isDrawn(area, scene))
    .map(({ ring }) => ring), [scene]);
  const trafficActors = useMemo(() => {
    const way = (id: string) => scene.streets.find((street) => street.id === id)?.points;
    const huamachuco = way('osm-way-91235612');
    const juan = way('osm-way-89025813');
    const julioSouth = way('osm-way-642337441')?.slice().reverse();
    const julioNorth = way('osm-way-1181199109')?.slice(0, 4);
    const mayo = way('osm-way-91116267');
    const emiliano = way('osm-way-91235667');
    const oval = scene.plaza?.path;

    const corridor = joinRoutes(huamachuco, juan, julioSouth, julioNorth);
    const mayoToJuan = joinRoutes(mayo, juan?.slice(5), julioSouth, julioNorth);
    const plazaApproach = joinRoutes(
      way('osm-way-1209870953'),
      oval && [...oval.slice(14), ...oval.slice(1, 5)],
      way('osm-way-1209870951'),
    );

    const vehicles: VehicleSpec[] = [
      { id: 'vehiculo-juan-1', route: corridor, duration: 44000, offset: 22000, laneOffset: 2.2, variant: 'sedan' },
      { id: 'vehiculo-juan-2', route: corridor, duration: 48000, offset: 17500, laneOffset: 2.2, variant: 'combi' },
      { id: 'vehiculo-juan-3', route: corridor, duration: 46000, offset: 18000, reverse: true, laneOffset: 2.2, variant: 'mototaxi' },
      { id: 'vehiculo-juan-4', route: corridor, duration: 42000, offset: 31000, reverse: true, laneOffset: 2.2, variant: 'sedan' },
      { id: 'vehiculo-mayo-1', route: mayoToJuan, duration: 38000, offset: 12000, laneOffset: 2.2, variant: 'mototaxi' },
      { id: 'vehiculo-emiliano-1', route: emiliano, duration: 36000, offset: 6000, roundTrip: true, laneOffset: 2.0 },
    ];
    const pedestrians: PedestrianSpec[] = [
      { id: 'peaton-ovalo-1', route: oval, duration: 42000, offset: 0, laneOffset: 0.45, stepMs: 185 },
      { id: 'peaton-ovalo-2', route: oval, duration: 45000, offset: 15000, laneOffset: 0.45, stepMs: 195 },
      { id: 'peaton-ovalo-3', route: oval, duration: 47000, offset: 28000, reverse: true, laneOffset: 0.45, stepMs: 205 },
      { id: 'peaton-pabellon-1', route: way('osm-way-1209870948')?.slice(4), duration: 64000, offset: 12000, roundTrip: true, laneOffset: 0.45, stepMs: 180 },
      { id: 'peaton-pabellon-2', route: way('osm-way-1209870948')?.slice(3), duration: 84000, offset: 48000, roundTrip: true, laneOffset: 0.45, stepMs: 200 },
      { id: 'peaton-parque-1', route: way('osm-way-1209870939'), duration: 72000, offset: 16000, roundTrip: true, laneOffset: 0.4, stepMs: 190 },
      { id: 'peaton-plaza-1', route: plazaApproach, duration: 44000, offset: 8000, roundTrip: true, laneOffset: 0.4, stepMs: 185 },
      { id: 'peaton-virgencita-1', route: way('osm-way-1582400544'), duration: 42000, offset: 19000, roundTrip: true, laneOffset: 0.4, stepMs: 195 },
      { id: 'peaton-oeste-1', route: way('osm-way-1209870877'), duration: 96000, offset: 22000, roundTrip: true, laneOffset: 0.45, stepMs: 195 },
    ];
    // Bus universitario: entra por Av. Huamachuco, rodea las losas, para en el paradero y sale por donde entró.
    const reversed = (points: readonly Point[] | undefined) => points?.slice().reverse();
    const huamachucoSouth = way('osm-way-642336421');
    const gateSpur = way('osm-way-1188723895');
    const busService = way('osm-way-877805989');
    const busLink = way('osm-way-1192777256');
    const eastService = way('osm-way-369938623');
    const southService = way('osm-way-1384061310');
    const northService = way('osm-way-551192021');
    const inbound = joinRoutes(reversed(huamachucoSouth), huamachuco?.slice(0, 4), reversed(gateSpur), reversed(busService)?.slice(0, 7), busLink);
    const loop = joinRoutes(
      eastService?.slice(9, 12),
      way('osm-way-1384061309'),
      reversed(southService?.slice(6, 9)),
      way('osm-way-1582400542'),
      way('osm-way-1209870964'),
      reversed(way('osm-way-1209870973')),
      northService?.slice(2),
      eastService?.slice(6, 10),
    );
    const outbound = joinRoutes(reversed(busLink), busService?.slice(2), gateSpur, reversed(huamachuco?.slice(0, 4)), huamachucoSouth);
    const busRoute = joinRoutes(inbound, loop, outbound);
    const bus: ShuttlePlan = {
      route: busRoute,
      stopAt: distanceAlong(busRoute, toWorld(busStop)),
      speed: 7.5,
      brake: 16,
      dwell: 14000,
      // Ilustrativo: un bus cada tres minutos. No representa un horario real.
      period: 180000,
      offset: 25000,
      laneOffset: 1.7,
    };
    return { vehicles, pedestrians, bus };
  }, [scene.plaza, scene.streets]);
  const games = useMemo(() => places
    .filter((place) => place.id.startsWith('losa-'))
    .flatMap((place, index) => {
      const court = scene.areas.find(({ id, kind }) => id === place.featureId && kind === 'court');
      if (!court || !isDrawn(court, scene)) return [];
      const play = courtPlay(court.ring, court.id === volleyballCourtId ? 'voley' : 'fulbito', index);
      return play ? [{ ...play, id: court.id }] : [];
    }), [places, scene]);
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
    const controls = layer.closest('.viewer')?.querySelectorAll('.identity, .tools, .map-modes, .explore-tools, .explore-hint, .map-controls, .minimap, .place-panel, .search-panel:not([hidden])');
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
    const busStopWorld = toWorld(busStop);
    const queuePalettes = new Map<string, ReturnType<typeof personPalette>>();
    const queuePalette = (id: string) => {
      let palette = queuePalettes.get(id);
      if (!palette) {
        palette = personPalette(theme, id);
        queuePalettes.set(id, palette);
      }
      return palette;
    };
    const preparedGames = games.map((game) => ({
      game,
      palettes: game.roster.map((player) => {
        const base = personPalette(theme, `${game.id}-equipo-${player.team}-jugador-${player.index}`);
        const [shirt, shirtDark] = game.teams[player.team][theme];
        return { ...base, shirt, shirtDark };
      }),
    }));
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
    function draw(time: number) {
      const moving = Boolean(explorerMode && trip && animation && time < trip.start + trip.duration);
      if (ambient || moving) frame = requestAnimationFrame(draw);
      if ((ambient || moving) && time - last < 42) return;
      last = time;
      context.clearRect(0, 0, view.width, view.height);

      const queue: { y: number; render: () => void }[] = [];
      function addActor(position: Point, render: (x: number, y: number) => void) {
        const [x, y] = screenPoint(position, camera, view);
        if (x < -margin || x > view.width + margin || y < -margin || y > view.height + margin) return;
        if (isOccludedByBuildings(position, camera.turn, silhouettes)) return;
        queue.push({ y, render: () => behindTrees(context, x, y, () => render(x, y)) });
      }
      for (const vehicle of ambient ? preparedVehicles : []) {
        const sample = sampleRoute(vehicle.route, time + vehicle.offset, vehicle.duration, {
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
        const sample = sampleRoute(person.route, time + person.offset, person.duration, {
          reverse: person.reverse,
          roundTrip: person.roundTrip,
          laneOffset: person.laneOffset,
        });
        if (!sample) continue;
        addActor(sample.position, (x, y) => {
          const pose = { x, y, scale, turn: camera.turn, tangent: sample.tangent };
          drawPersonModel(context, pose, walkPhase(time + person.offset, person.stepMs), person.palette);
        });
      }
      const busSample = ambient ? shuttleSample(trafficActors.bus, time) : null;
      if (busSample) {
        addActor(busSample.position, (x, y) => {
          const pose = { x, y, scale, turn: camera.turn, tangent: busSample.tangent };
          drawBusModel(context, pose, theme);
        });
      }
      const queuePeople = mode === 'layers' ? [] : shuttleQueue(trafficActors.bus, busStopWorld, ambient ? time : 0);
      for (const person of queuePeople) {
        addActor(person.position, (x, y) => {
          const pose = { x, y, scale, turn: camera.turn, tangent: person.tangent };
          const phase = ambient && person.moving ? walkPhase(person.walkTime, 185) : 0;
          drawPersonModel(context, pose, phase, queuePalette(person.id));
        });
      }
      const playTime = ambient ? time : 900;
      (mode === 'layers' ? [] : preparedGames).forEach(({ game, palettes }, index) => {
        const gameTime = playTime + index * 600;
        const ball = courtBall(game.ball, gameTime, game.sport);
        const poses = courtPlayersAt(game, gameTime, ball.position);
        poses.forEach((player, playerIndex) => {
          addActor(player.position, (x, y) => {
            const pose = { x, y, scale, turn: camera.turn, tangent: player.tangent };
            const phase = ambient ? walkPhase(gameTime + playerIndex * 110, 165) : 0;
            drawPersonModel(context, pose, phase, palettes[playerIndex]);
          });
        });
        addActor(ball.position, (x, y) => {
          context.beginPath();
          context.ellipse(x, y, 0.34 * scale, 0.18 * scale, 0, 0, Math.PI * 2);
          context.fillStyle = '#2c352b55';
          context.fill();
          context.beginPath();
          context.arc(x, y - ball.height * scale, Math.max(1.2, 0.28 * scale), 0, Math.PI * 2);
          context.fillStyle = theme === 'night' ? '#ffd9a0' : '#fff4d3';
          context.fill();
        });
      });
      if (explorerMode) {
        const position = trip ? tripPosition(trip, animation ? time : Infinity) : groundPosition(camera.center, footprints);
        const length = trip ? distance(trip.from, trip.to) : 0;
        const tangent: Point = trip && length ? [(trip.to[0] - trip.from[0]) / length, (trip.to[1] - trip.from[1]) / length] : [1, 0];
        addActor(position, (x, y) => {
          const pose = { x, y, scale, turn: camera.turn, tangent };
          const phase = moving ? walkPhase(time, explorerMode === 'cycling' ? 115 : 160) : 0;
          if (explorerMode === 'walking') drawPersonModel(context, pose, phase, explorerPalette);
          else drawCyclist(context, pose, phase, explorerPalette);
        });
      }
      queue.sort((a, b) => a.y - b.y);
      for (const item of queue) item.render();
    }
    draw(performance.now());
    return () => {
      cancelAnimationFrame(frame);
      context.clearRect(0, 0, view.width, view.height);
    };
  }, [animation, camera, centerX, centerY, dpr, explorerMode, footprints, games, mode, scale, silhouettes, theme, trafficActors, trees, trip, view, walkway]);

  useEffect(() => {
    if (explorerMode) surface.current?.focus({ preventScroll: true });
  }, [explorerMode]);

  function exploreTo(target: Point) {
    if (!explorerMode) return;
    const start = performance.now();
    const from = trip ? tripPosition(trip, animation ? start : Infinity) : groundPosition(camera.center, footprints);
    const to = groundPosition(target, footprints);
    const speed = explorerMode === 'cycling' ? 87 : 42;
    const duration = animation ? Math.min(2100, distance(from, to) / speed * 1000) : 0;
    setTrip({ from, to, start, duration });
  }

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
        exploreTo(worldPoint(point, camera, view));
        event.currentTarget.focus({ preventScroll: true });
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
        if (!explorerMode || event.target !== event.currentTarget) return;
        const delta = exploreKeys[event.key];
        if (!delta) return;
        event.preventDefault();
        const current = trip?.to ?? groundPosition(camera.center, footprints);
        const [x, y] = screenPoint(current, camera, view);
        exploreTo(worldPoint([x + delta[0], y + delta[1]], camera, view));
      }}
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
              onClick={() => explorerMode ? exploreTo(position) : onSelect(place)}
            >
              <MapPin size={18} aria-hidden="true" />
              <span>{place.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
