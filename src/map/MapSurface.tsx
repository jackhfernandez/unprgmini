import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, MapPin } from 'lucide-react';
import type { Place, Point } from '../domain/campus.ts';
import { baseScale, panCamera, pointInRing, project, rasterDensity, screenPoint, toWorld, unproject, worldPoint, zoomAt } from './projection.ts';
import type { Camera, Viewport } from './projection.ts';
import { buildingSilhouettes, isDrawn, isOccludedByBuildings, isOccludedByOtherBuildings, paintPavilionBayOverlay, paintPavilionForeground, pavilionAreas, pavilionForegroundBounds, pavilionOwnOccluders, projectTrees, renderBase } from './scene.ts';
import type { MapMode, PavilionEntry, Scene, Theme } from './scene.ts';
import { pavilionExposedWing, stairSize, toPlan, type PavilionLayout } from './pavilion.ts';
import { pavilionPeopleFrame, preparePavilionPeople } from './pavilionPeople.ts';
type CampusPeopleModule = typeof import('./campusPeople.ts');
import { drawBusSprite, drawCarSprite, drawCyclist, drawPersonModel, drawPersonSprite, rasterizePendingSprites, walkPhase, type Pose } from './models.ts';
import { carPalette, personPalette, pickCarStyle, sampleRoute, shuttleSample, type PersonPalette, type RouteSample } from './sprites.ts';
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

type BaseBitmap = NonNullable<ReturnType<typeof renderBase>> & { requestedDensity: number };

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
  const nightElapsed = useRef(0);
  const previousTheme = useRef<Theme>(theme);
  const explorerRef = useRef<RouteSample>(undefined);
  const [explorer, setExplorer] = useState<RouteSample>();
  const heldDirections = useRef(new Map<string, Point>());
  const [steering, setSteering] = useState<Point>();
  const scale = baseScale(view) * camera.zoom;
  const [centerX, centerY] = project(camera.center, camera.turn);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const density = rasterDensity(scale, dpr);
  // Durante un gesto de zoom se estampan los sprites de la última escala estable, ampliados;
  // 150 ms después de estabilizarse la escala se rasterizan a la nueva resolución.
  const [spriteScale, setSpriteScale] = useState(scale);
  useEffect(() => {
    if (spriteScale === scale) return;
    const timer = window.setTimeout(() => setSpriteScale(scale), 150);
    return () => window.clearTimeout(timer);
  }, [scale, spriteScale]);
  const ready = view.width > 0 && view.height > 0;
  const trees = useMemo(() => projectTrees(scene.trees, camera.turn), [scene.trees, camera.turn]);
  const walkway = useMemo(() => projectTrees(scene.walkway, camera.turn), [scene.walkway, camera.turn]);
  const densityRef = useRef(density);
  densityRef.current = density;
  // Ante un cambio de escena, giro, tema, modo, árboles o recorrido se dibuja enseguida con la densidad actual.
  const immediateBase = useMemo<BaseBitmap | null>(() => {
    if (!ready) return null;
    const requested = densityRef.current;
    const raster = renderBase(scene, camera.turn, theme, requested, mode, trees, route);
    return raster ? { ...raster, requestedDensity: requested } : null;
  }, [ready, scene, camera.turn, theme, mode, trees, route]);
  const [delayedBase, setDelayedBase] = useState<{ immediate: BaseBitmap | null; base: BaseBitmap } | null>(null);
  const base = delayedBase && delayedBase.immediate === immediateBase ? delayedBase.base : immediateBase;
  const detailed = base ? base.requestedDensity >= 2.4 : false;
  useEffect(() => {
    if (!ready || !immediateBase || !base || base.requestedDensity === density) return;
    // Solo cambió la densidad: se mantiene el bitmap actual y se regenera tras 150 ms estable.
    const timer = window.setTimeout(() => {
      const raster = renderBase(scene, camera.turn, theme, density, mode, trees, route);
      if (raster) setDelayedBase({ immediate: immediateBase, base: { ...raster, requestedDensity: density } });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [base, camera.turn, density, immediateBase, mode, ready, route, scale, scene, theme, trees]);
  const silhouettes = useMemo(() => buildingSilhouettes(scene, camera.turn), [scene, camera.turn]);
  const obstacles = useMemo(() => scene.areas.filter((area) => (area.kind === 'building' || area.kind === 'court') && isDrawn(area, scene))
    .map(({ ring }) => ring), [scene]);
  const trafficActors = useMemo(() => campusTraffic(scene), [scene]);
  const pickup = useMemo(() => prepareSportsPickup(scene, trafficActors.bus), [scene, trafficActors.bus]);
  const pavilionEntries = useMemo(() => pavilionAreas(scene), [scene]);
  const pavilionPlan = useMemo(() => preparePavilionPeople(scene), [scene]);
  const preparedVehicles = useMemo(() => trafficActors.vehicles.map((vehicle) => {
    const style = pickCarStyle(vehicle.id, vehicle.variant);
    return { ...vehicle, variant: style.variant, palette: carPalette(theme, style.colorIndex, style.variant) };
  }), [theme, trafficActors.vehicles]);
  const preparedPedestrians = useMemo(() => trafficActors.pedestrians.map((person) => ({
    ...person,
    palette: personPalette(theme, person.id),
  })), [theme, trafficActors.pedestrians]);
  const pavilionPalettes = useMemo(() => new Map(pavilionPlan.actors.map((actor) => [actor.id, personPalette(theme, actor.id)])),
    [pavilionPlan.actors, theme]);
  // Los estudiantes del resto del campus son ambientación: su simulación llega en un módulo aparte, sin
  // retrasar el primer dibujo del mapa.
  const [campusPeople, setCampusPeople] = useState<CampusPeopleModule>();
  useEffect(() => {
    let active = true;
    void import('./campusPeople.ts').then((module) => {
      if (active) setCampusPeople(module);
    });
    return () => {
      active = false;
    };
  }, []);
  const campusPlan = useMemo(() => campusPeople?.prepareCampusPeople(scene, pavilionPlan), [campusPeople, scene, pavilionPlan]);
  const campusPalettes = useMemo(() => new Map(campusPeople && campusPlan
    ? campusPeople.campusPersonIds(campusPlan).map((id) => [id, personPalette(theme, id)]) : []), [campusPeople, campusPlan, theme]);
  const pavilionById = useMemo(() => new Map(pavilionEntries.map((entry) => [entry.id, entry])), [pavilionEntries]);
  const sportsPalettes = useMemo(() => new Map(pickup?.courts.map(({ id, game }) => [
    id,
    game.roster.map((player) => {
      const palette = personPalette(theme, `${id}-equipo-${player.team}-jugador-${player.index}`);
      const [shirt, shirtDark] = game.teams[player.team][theme];
      return { ...palette, shirt, shirtDark };
    }),
  ])), [pickup, theme]);
  const explorerPalette = useMemo(() => ({ ...personPalette(theme, 'explorador'), shirt: '#ffcf77', shirtDark: '#a85c2b' }), [theme]);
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
    const pins = [...layer.querySelectorAll<HTMLElement>('.map-pin:not([hidden])')];
    if (!pins.length) return;
    const bounds = layer.getBoundingClientRect();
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

  // La cámara, la vista y el personaje cambian en cada gesto: el bucle los lee de aquí en cada cuadro
  // en lugar de reiniciarse y redibujar toda la capa dentro del commit de React.
  const live = useRef({ camera, view, scale, centerX, centerY, explorer, steering, spriteScale });
  useLayoutEffect(() => {
    live.current = { camera, view, scale, centerX, centerY, explorer, steering, spriteScale };
  });
  const syncTraffic = useRef<() => void>(undefined);

  useLayoutEffect(() => {
    const trafficCanvas = traffic.current;
    const trafficContext = trafficCanvas?.getContext('2d');
    if (!trafficCanvas || !trafficContext || !ready) return;
    const element = trafficCanvas;
    const context = trafficContext;
    const ambient = animation && mode !== 'layers';
    if (previousTheme.current !== theme) {
      nightElapsed.current = 0;
      previousTheme.current = theme;
    }
    let frame = 0;
    let last = -Infinity;
    let pending = false;
    // Estado con el que se pintó el último cuadro; las variables de cámara se renuevan al empezar cada dibujo.
    let drawn: typeof live.current | undefined;
    let { camera, view, scale, explorer, steering, spriteScale } = live.current;
    let margin = 0;
    let offsetX = 0;
    let offsetY = 0;
    let treeForeground: ReturnType<typeof projectForeground> = [];
    const projectForeground = () => [...trees, ...walkway].map((tree) => {
      const x = offsetX + tree.x * scale;
      const y = offsetY + tree.y * scale;
      return {
        x, y, rise: tree.rise * scale, radius: tree.radius * scale, shrub: tree.shrub,
        canopy: tree.canopy.map(({ x, y, rx, ry, rotation }) => {
          const screenX = offsetX + x * scale;
          const screenY = offsetY + y * scale;
          const screenRx = rx * scale;
          const screenRy = ry * scale;
          const cos = Math.cos(rotation);
          const sin = Math.sin(rotation);
          const halfW = Math.hypot(screenRx * cos, screenRy * sin);
          const halfH = Math.hypot(screenRx * sin, screenRy * cos);
          return {
            x: screenX, y: screenY, rx: screenRx, ry: screenRy, rotation,
            left: screenX - halfW, right: screenX + halfW, top: screenY - halfH, bottom: screenY + halfH,
          };
        }),
      };
    });

    function overlapsBox(box: readonly [number, number, number, number], left: number, top: number, right: number, bottom: number) {
      return box[0] < right && box[1] > left && box[2] < bottom && box[3] > top;
    }

    function behindTrees(
      context: CanvasRenderingContext2D, x: number, y: number, render: () => void, span = 0,
      bounds?: readonly [number, number, number, number],
    ) {
      let clipped = false;
      function excludeShape(shape: () => void) {
        if (!clipped) {
          context.save();
          clipped = true;
        }
        context.beginPath();
        context.rect(0, 0, view.width, view.height);
        shape();
        context.clip('evenodd');
      }
      for (const tree of treeForeground) {
        const reach = tree.radius + Math.max(12, 8 * scale) + span;
        if (tree.y <= y || tree.y - tree.rise - tree.radius > y || Math.abs(x - tree.x) > reach) continue;
        if (!tree.shrub) {
          const left = tree.x - 0.42 * scale, top = tree.y - tree.rise;
          if (!bounds || overlapsBox(bounds, left, top, tree.x + 0.42 * scale, tree.y)) {
            excludeShape(() => context.rect(left, top, 0.84 * scale, tree.rise));
          }
        }
        for (const leaf of tree.canopy) {
          if (bounds && !overlapsBox(bounds, leaf.left, leaf.top, leaf.right, leaf.bottom)) continue;
          const { x, y, rx, ry, rotation } = leaf;
          excludeShape(() => {
            context.moveTo(x + rx * Math.cos(rotation), y + rx * Math.sin(rotation));
            context.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
          });
        }
      }
      render();
      if (clipped) context.restore();
    }

    // Barandas, pilares y pasamanos de los pabellones: no cambian con la animación, así que se rasterizan
    // una vez por giro y escala estable y se estampan sobre los estudiantes en cada cuadro.
    const foregrounds = new Map<string, { canvas: HTMLCanvasElement; left: number; top: number; scale: number }>();
    let foregroundSignature = '';
    function stampForeground(entry: PavilionEntry, layout: PavilionLayout, height: number, part: 'gallery' | 'stairs') {
      const signature = `${camera.turn}|${spriteScale}`;
      if (signature !== foregroundSignature) {
        foregrounds.clear();
        foregroundSignature = signature;
      }
      const key = `${entry.id}|${part}`;
      let layer = foregrounds.get(key);
      if (!layer) {
        const bounds = pavilionForegroundBounds(entry.area, layout, height, camera.turn);
        const pixels = spriteScale * dpr;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.ceil((bounds.right - bounds.left) * pixels));
        canvas.height = Math.max(1, Math.ceil((bounds.bottom - bounds.top) * pixels));
        const layerContext = canvas.getContext('2d');
        if (!layerContext) return;
        layerContext.setTransform(pixels, 0, 0, pixels, -bounds.left * pixels, -bounds.top * pixels);
        paintPavilionForeground(layerContext, entry.area, layout, height, camera.turn, spriteScale, theme, detailed, part);
        layer = { canvas, left: bounds.left, top: bounds.top, scale: spriteScale };
        foregrounds.set(key, layer);
      }
      const transform = context.getTransform();
      context.setTransform(1, 0, 0, 1, 0, 0);
      const x = (offsetX + layer.left * scale) * dpr;
      const y = (offsetY + layer.top * scale) * dpr;
      if (layer.scale === scale) context.drawImage(layer.canvas, Math.round(x), Math.round(y));
      else context.drawImage(layer.canvas, x, y, layer.canvas.width * scale / layer.scale, layer.canvas.height * scale / layer.scale);
      context.setTransform(transform);
    }

    const started = performance.now();
    function draw(time: number) {
      const state = live.current;
      if (!drawn || drawn.camera !== state.camera || drawn.view !== state.view) {
        ({ camera, view, scale } = state);
        margin = Math.max(48, 15 * scale);
        offsetX = view.width / 2 - state.centerX * scale;
        offsetY = view.height / 2 - state.centerY * scale;
        treeForeground = projectForeground();
      }
      ({ explorer, steering, spriteScale } = state);
      drawn = state;
      last = time;
      pending = false;
      element.style.transform = '';
      const delta = ambient ? Math.max(0, time - started) : 0;
      const elapsed = ambientElapsed.current + delta;
      const currentNightElapsed = theme === 'night' ? nightElapsed.current + delta : 0;
      rasterizePendingSprites();
      // Al cambiar el tamaño del lienzo se reinicia su estado, así que se fija en cada cuadro.
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, view.width, view.height);
      const drawPerson = (pose: Pose, phase: number, palette: PersonPalette) => {
        drawPersonSprite(context, pose, phase, palette, spriteScale);
      };

      const queue: { y: number; render: () => void }[] = [];
      function actorBounds(x: number, y: number, kind: 'person' | 'ball'): readonly [number, number, number, number] {
        const pad = 1.5 * scale + 1;
        return kind === 'person'
          ? [x - pad, x + pad, y - 3 * scale - 1, y + scale + 1]
          : [x - pad, x + pad, y - 3.5 * scale - 1, y + 0.5 * scale + 1];
      }
      function addActor(position: Point, render: (x: number, y: number) => void, kind?: 'person' | 'ball') {
        const [x, y] = screenPoint(position, camera, view);
        if (x < -margin || x > view.width + margin || y < -margin || y > view.height + margin) return;
        if (isOccludedByBuildings(position, camera.turn, silhouettes)) return;
        const bounds = kind ? actorBounds(x, y, kind) : undefined;
        queue.push({ y, render: () => behindTrees(context, x, y, () => render(x, y), 0, bounds) });
      }
      function addPlayer(id: string, player: CourtPlayerPose, index: number, phase: number) {
        const palette = sportsPalettes.get(id)?.[index];
        if (!palette) return;
        addActor(player.position, (x, y) => {
          drawPerson({ x, y, scale, turn: camera.turn, tangent: player.tangent }, phase, palette);
        }, 'person');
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
          drawCarSprite(context, pose, vehicle.variant, vehicle.palette, spriteScale);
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
          drawPerson(pose, walkPhase(elapsed + person.offset, walkingStepMs), person.palette);
        }, 'person');
      }
      const busSample = mode !== 'layers' && pickup && (ambient || elapsed > 0)
        ? shuttleSample(trafficActors.bus, pickup.busClockStart + elapsed) : null;
      if (busSample) {
        addActor(busSample.position, (x, y) => {
          const pose = { x, y, scale, turn: camera.turn, tangent: busSample.tangent };
          drawBusSprite(context, pose, theme, spriteScale);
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
          }, 'ball');
        }
        for (const player of sports.walkers) {
          addPlayer(player.courtId, player.pose, player.index, ambient && player.moving ? walkPhase(elapsed, walkingStepMs) : 0);
        }
      }
      if (mode !== 'layers') {
        const pavilionFrame = pavilionPeopleFrame(pavilionPlan, elapsed, theme, currentNightElapsed);
        const insideByPavilion = new Map<string, typeof pavilionFrame.people>();
        for (const person of pavilionFrame.people) {
          if (!person.inPavilion) {
            const palette = pavilionPalettes.get(person.id);
            if (!palette) continue;
            addActor(person.point, (x, y) => {
              drawPerson({ x, y, scale, turn: camera.turn, tangent: person.tangent }, person.phase, palette);
            }, 'person');
            continue;
          }
          let group = insideByPavilion.get(person.pavilionId);
          if (!group) {
            group = [];
            insideByPavilion.set(person.pavilionId, group);
          }
          group.push(person);
        }
        const campusFrame = campusPeople && campusPlan
          ? campusPeople.campusPeopleFrame(campusPlan, elapsed, theme, currentNightElapsed) : [];
        for (const person of campusFrame) {
          const palette = campusPalettes.get(person.id);
          if (!palette) continue;
          addActor(person.point, (x, y) => {
            drawPerson({ x, y, scale, turn: camera.turn, tangent: person.tangent }, person.phase, palette);
          }, 'person');
        }
        for (const pavilion of pavilionPlan.pavilions) {
          const entry = pavilionById.get(pavilion.id);
          if (!entry) continue;
          const ringScreen = entry.area.ring.map((point) => screenPoint(point, camera, view));
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          for (const [x, y] of ringScreen) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
          const roofPad = pavilion.height * scale;
          if (maxX < -margin || minX > view.width + margin || maxY < -margin || minY - roofPad > view.height + margin) continue;
          const exposedWing = pavilionExposedWing(pavilion.layout, camera.turn);
          if (!exposedWing) continue;
          const stair = exposedWing === 'north' ? pavilion.layout.stairs[0] : pavilion.layout.stairs[1];
          const span = exposedWing === 'north' ? pavilion.spec.northSpan : pavilion.spec.southSpan;
          const facadeV = exposedWing === 'north' ? pavilion.layout.neck.north : pavilion.layout.neck.south;
          const outV = facadeV + stair.side * (stairSize.run + stairSize.landing);
          const wingPoints = [
            toPlan(pavilion.layout, span[0], facadeV),
            toPlan(pavilion.layout, span[1], facadeV),
            toPlan(pavilion.layout, stair.center - stair.side * 1.7, outV),
            toPlan(pavilion.layout, stair.center + stair.side * 1.7, outV),
          ].map((point) => screenPoint(point, camera, view));
          const wingMinX = Math.min(...wingPoints.map(([x]) => x));
          const wingMaxX = Math.max(...wingPoints.map(([x]) => x));
          const wingCenterX = (wingMinX + wingMaxX) / 2;
          const wingSpan = (wingMaxX - wingMinX) / 2;
          const queueY = Math.max(...wingPoints.map(([, y]) => y));
          const wingBounds: readonly [number, number, number, number] = [wingMinX - 2, wingMaxX + 2, Math.min(...wingPoints.map(([, y]) => y)) - roofPad - 2, queueY + 2];
          const inside = (insideByPavilion.get(pavilion.id) ?? [])
            .filter((person) => person.wing === exposedWing)
            .map((person) => ({ person, screen: screenPoint(person.point, camera, view) }))
            .filter(({ person }) => !isOccludedByOtherBuildings(person.point, camera.turn, silhouettes, pavilion.id, undefined, person.z));
          const galleryPeople = inside.filter(({ person }) => person.stage !== 'stair').sort((a, b) => a.screen[1] - b.screen[1]);
          const stairPeople = inside.filter(({ person }) => person.stage === 'stair').sort((a, b) => a.screen[1] - b.screen[1]);
          const litBays = pavilionFrame.litNightBays.get(pavilion.id) ?? new Set<string>();
          const ownOccluders = pavilionOwnOccluders(entry.area, pavilion.layout, exposedWing, camera.turn);

          queue.push({
            y: queueY,
            render: () => behindTrees(context, wingCenterX, queueY, () => {
              context.save();
              const occluderShapes = ownOccluders.filter((polygon) => polygon.length >= 3);
              if (occluderShapes.length) {
                context.beginPath();
                context.rect(0, 0, view.width, view.height);
                for (const polygon of occluderShapes) {
                  polygon.forEach(([px, py], index) => {
                    const sx = offsetX + px * scale;
                    const sy = offsetY + py * scale;
                    if (index === 0) context.moveTo(sx, sy);
                    else context.lineTo(sx, sy);
                  });
                  context.closePath();
                }
                context.clip('evenodd');
              }
              if (theme === 'night') {
                context.save();
                context.translate(offsetX, offsetY);
                context.scale(scale, scale);
                paintPavilionBayOverlay(context, entry.area, pavilion.layout, pavilion.height, camera.turn, scale, litBays);
                context.restore();
              }
              for (const { person, screen: [x, y] } of galleryPeople) {
                const palette = pavilionPalettes.get(person.id);
                if (!palette) continue;
                drawPerson({ x, y: y - person.z * scale, scale, turn: camera.turn, tangent: person.tangent }, person.phase, palette);
              }
              stampForeground(entry, pavilion.layout, pavilion.height, 'gallery');
              context.restore();

              for (const { person, screen: [x, y] } of stairPeople) {
                const palette = pavilionPalettes.get(person.id);
                if (!palette) continue;
                drawPerson({ x, y: y - person.z * scale, scale, turn: camera.turn, tangent: person.tangent }, person.phase, palette);
              }
              stampForeground(entry, pavilion.layout, pavilion.height, 'stairs');
            }, wingSpan, wingBounds),
          });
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
    function tick(time: number) {
      frame = ambient ? requestAnimationFrame(tick) : 0;
      if (ambient && !pending && time - last < 42) return;
      draw(time);
    }
    function request() {
      pending = true;
      if (!frame) frame = requestAnimationFrame(tick);
    }
    // Ante un gesto de cámara, el último cuadro se desplaza y escala con CSS hasta el próximo dibujo,
    // que llega al ritmo de la animación. Un giro, un cambio de tamaño o el personaje controlado
    // (al que sigue la cámara) se redibujan enseguida.
    syncTraffic.current = () => {
      const state = live.current;
      if (!drawn || state.camera.turn !== drawn.camera.turn || state.view !== drawn.view
        || state.explorer !== drawn.explorer || state.steering !== drawn.steering) {
        draw(performance.now());
        return;
      }
      if (state.camera !== drawn.camera) {
        const zoom = state.scale / drawn.scale;
        const x = state.view.width / 2 * (1 - zoom) + (drawn.centerX - state.centerX) * state.scale;
        const y = state.view.height / 2 * (1 - zoom) + (drawn.centerY - state.centerY) * state.scale;
        element.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
      }
      if (!ambient || state.spriteScale !== drawn.spriteScale) request();
    };
    draw(started);
    if (ambient) frame = requestAnimationFrame(tick);
    return () => {
      syncTraffic.current = undefined;
      if (ambient) {
        const delta = performance.now() - started;
        ambientElapsed.current += delta;
        if (theme === 'night') nightElapsed.current += delta;
      }
      cancelAnimationFrame(frame);
      element.style.transform = '';
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, element.width, element.height);
    };
  }, [
    animation, campusPalettes, campusPeople, campusPlan, detailed, dpr, explorerMode, explorerPalette, mode, pavilionById, pavilionPalettes,
    pavilionPlan, pickup, preparedPedestrians, preparedVehicles, ready, silhouettes, sportsPalettes, theme, trafficActors, trees, walkway,
  ]);

  useLayoutEffect(() => syncTraffic.current?.(), [camera, view, explorer, steering, spriteScale]);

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
      if (hit) {
        const area = scene.areas.find(({ id }) => id === hit.featureId);
        const shift = area?.kind === 'building' && mode !== 'layers' ? area.height * scale : 0;
        const distanceToPin = ({ position }: Place) => {
          if (!position) return Infinity;
          const [x, y] = screenPoint(toWorld(position), camera, view);
          return distance(point, [x, y - shift]);
        };
        // Rectorado y Vicerrectorado comparten techo, pero no la misma entrada.
        const nearest = places.filter(({ featureId }) => featureId === hit.featureId).reduce((best, place) =>
          distanceToPin(place) < distanceToPin(best) ? place : best, hit);
        onSelect(nearest);
      }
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
