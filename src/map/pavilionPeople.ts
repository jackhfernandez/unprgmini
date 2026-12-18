import type { Point } from '../domain/campus.ts';
import { buildingArt, entrance } from '../data/landmarks.ts';
import {
  pavilionBays,
  pavilionGallerySpec,
  pavilionLayout,
  stairPointAt,
  stairSize,
  toLocal,
  toPlan,
  type PavilionBay,
  type PavilionGallerySpec,
  type PavilionLayout,
  type PavilionWing,
  type Stair,
} from './pavilion.ts';
import { walkPhase } from './models.ts';
import { toWorld } from './projection.ts';
import { campusRoute } from './route.ts';
import { isDrawn, type Scene } from './scene.ts';
import { createSeed, routeLength, samplePath } from './sprites.ts';
import { walkingSpeed, walkingStepMs } from './traffic.ts';

export type PavilionActorStage = 'route' | 'patio' | 'stair' | 'corridor' | 'door' | 'class' | 'gone';

export type PavilionPersonPose = {
  id: string;
  pavilionId: string;
  wing: PavilionWing;
  floor: 0 | 1;
  bayId: string;
  /** Coordenadas del mundo [este, sur]. */
  point: Point;
  /** Altura sobre el suelo en metros (0 en ruta/patio/piso 1, 0..floorZ en escalera, floorZ en piso 2). */
  z: number;
  /** Vector unitario de dirección en coordenadas del mundo. */
  tangent: Point;
  /** Fase de caminata para `drawPersonModel`. */
  phase: number;
  stage: PavilionActorStage;
  /** True en escalera, corredor o puerta (requiere primer plano del pabellón y oclusión por otros edificios). */
  inPavilion: boolean;
  leaving: boolean;
};

export type PavilionEntry = {
  id: string;
  ring: readonly Point[];
  layout: PavilionLayout;
  height: number;
  spec: PavilionGallerySpec;
  bays: readonly PavilionBay[];
};

type SegmentSpan = {
  stage: Exclude<PavilionActorStage, 'class' | 'gone'>;
  inPavilion: boolean;
  leaving: boolean;
  startMs: number;
  endMs: number;
  durationMs: number;
  z: number;
  path?: readonly Point[];
  pathLength?: number;
  stair?: { layout: PavilionLayout; stair: Stair; height: number; reverse: boolean };
  phaseSpeedMs: number;
};

export type PavilionActorPlan = {
  id: string;
  pavilionId: string;
  wing: PavilionWing;
  floor: 0 | 1;
  bayId: string;
  kind: 'arrival' | 'local';
  /** Ruta OSM desde la entrada principal hasta el patio del pabellón. */
  route: readonly Point[];
  dayOffsetMs: number;
  dayCycleMs: number;
  daySegments: readonly SegmentSpan[];
  nightStartMs: number;
  nightDoorClearMs: number;
  nightEndMs: number;
  nightSegments: readonly SegmentSpan[];
};

export type PavilionPeoplePlan = {
  pavilions: readonly PavilionEntry[];
  actors: readonly PavilionActorPlan[];
  /** Milisegundos desde el inicio de la noche hasta vaciar aulas, pasillos, escaleras y rutas de salida. */
  nightExitMs: number;
};

export type PavilionFrame = {
  people: PavilionPersonPose[];
  /** `pavilionId -> Set<bayId>` de aulas que siguen ocupadas o abriendo su puerta durante la salida nocturna. */
  litNightBays: Map<string, Set<string>>;
};

const dayOutSpeed = 1.85; // m/s (<= 0.925 m por paso de 500 ms)
const dayStairSpeed = 1.2; // m/s en proyección horizontal de escalera
const nightExitSpeed = 1.9; // m/s (<= 0.95 m por paso de 500 ms)
const nightStairSpeed = 1.35; // m/s en proyección horizontal de escalera
const stairPathMeters = stairSize.run + stairSize.landing / 2 + (stairSize.gap + stairSize.flight) + stairSize.landing / 2 + stairSize.run;
const dayArrivalClassMs = 5000;
const dayLocalClassMs = 6500;
const nightStaggerMaxMs = 7500;
const minSegmentDurationMs = 1;

function compactPath(points: readonly Point[]): Point[] {
  const result: Point[] = [];
  for (const point of points) {
    const prev = result.at(-1);
    if (!prev || Math.hypot(point[0] - prev[0], point[1] - prev[1]) > 1e-4) result.push(point);
  }
  return result;
}

function durationFor(distance: number, speed: number): number {
  return Math.max(minSegmentDurationMs, (distance / speed) * 1000);
}

function pushPolyline(
  target: SegmentSpan[],
  cursor: number,
  stage: Exclude<PavilionActorStage, 'class' | 'gone' | 'stair'>,
  points: readonly Point[],
  speed: number,
  z: number,
  inPavilion: boolean,
  leaving: boolean,
): number {
  const path = compactPath(points);
  if (path.length < 2) return cursor;
  const pathLength = routeLength(path);
  if (pathLength <= 1e-4) return cursor;
  const durationMs = durationFor(pathLength, speed);
  target.push({
    stage,
    inPavilion,
    leaving,
    startMs: cursor,
    endMs: cursor + durationMs,
    durationMs,
    z,
    path,
    pathLength,
    phaseSpeedMs: walkingStepMs,
  });
  return cursor + durationMs;
}

function pushStair(
  target: SegmentSpan[],
  cursor: number,
  layout: PavilionLayout,
  stair: Stair,
  height: number,
  speed: number,
  reverse: boolean,
): number {
  const durationMs = durationFor(stairPathMeters, speed);
  target.push({
    stage: 'stair',
    inPavilion: true,
    leaving: reverse,
    startMs: cursor,
    endMs: cursor + durationMs,
    durationMs,
    z: reverse ? height / 2 : 0,
    stair: { layout, stair, height, reverse },
    phaseSpeedMs: walkingStepMs,
  });
  return cursor + durationMs;
}

type WingGeometry = {
  wing: PavilionWing;
  stair: Stair;
  span: readonly [number, number];
  facadeV: number;
  outward: 1 | -1;
  patioV: number;
  entryU: number;
  stairBaseU: number;
  stairTopU: number;
  walkV: number;
  doorV: number;
  route: readonly Point[];
  patioFromRoute: readonly Point[];
  localPatioStart: Point;
  floor0PatioFromLocal: readonly Point[];
  floor1PatioFromLocal: readonly Point[];
  floor0PatioFromRoute: readonly Point[];
  floor1PatioFromRoute: readonly Point[];
};

function buildWingGeometry(
  pavilion: PavilionEntry,
  wing: PavilionWing,
  scene: Scene,
  entranceWorld: Point,
): WingGeometry {
  const { layout, height, spec } = pavilion;
  const stair = wing === 'north' ? layout.stairs[0] : layout.stairs[1];
  const span = wing === 'north' ? spec.northSpan : spec.southSpan;
  const facadeV = wing === 'north' ? layout.neck.north : layout.neck.south;
  const outward: 1 | -1 = wing === 'north' ? 1 : -1;
  const walkV = facadeV - outward * spec.corridorInset;
  const doorV = facadeV - outward * 0.90;
  // Despejado respecto del descanso de la escalera (5.8 m) y de la barra opuesta (>= 9.05 m).
  const patioV = facadeV + outward * (stairSize.run + stairSize.landing + 1.4);
  const entryU = stair.center - stair.side * 2.55;
  const stairBase = stairPointAt(layout, stair, height, 0);
  const stairTop = stairPointAt(layout, stair, height, 1);
  const stairBaseU = toLocal(layout, stairBase.point)[0];
  const stairTopU = toLocal(layout, stairTop.point)[0];

  const routeTarget = wing === 'north'
    ? toPlan(layout, stair.center, facadeV + outward * 8.0)
    : toPlan(layout, span[1] - 2.0, facadeV + outward * 8.0);
  const osmRoute = campusRoute(scene, entranceWorld, routeTarget, 'walking')?.points;
  const route = compactPath(osmRoute && osmRoute.length >= 2 ? osmRoute : [entranceWorld, routeTarget]);

  const routeEnd = route.at(-1)!;
  const routeEndLocal = toLocal(layout, routeEnd);
  const mouthU = wing === 'north'
    ? Math.max(span[0] - 0.5, Math.min(routeEndLocal[0], entryU))
    : Math.min(span[1] + 0.5, Math.max(routeEndLocal[0], entryU));
  const patioFromRoute = compactPath([
    routeEnd,
    toPlan(layout, mouthU, patioV),
    toPlan(layout, entryU, patioV),
  ]);

  const localStartU = wing === 'north'
    ? Math.max(span[0] + 0.8, entryU - 6.5)
    : Math.min(span[1] - 0.8, entryU + 6.5);
  const localPatioStart = toPlan(layout, localStartU, patioV);

  const floor0Approach = compactPath([
    toPlan(layout, entryU, patioV),
    toPlan(layout, entryU, facadeV),
  ]);
  const floor1Approach = compactPath([
    toPlan(layout, entryU, patioV),
    toPlan(layout, entryU, facadeV + outward * 0.55),
    toPlan(layout, stairBaseU, facadeV + outward * 0.15),
    stairBase.point,
  ]);

  return {
    wing,
    stair,
    span,
    facadeV,
    outward,
    patioV,
    entryU,
    stairBaseU,
    stairTopU,
    walkV,
    doorV,
    route,
    patioFromRoute,
    localPatioStart,
    floor0PatioFromLocal: compactPath([localPatioStart, ...floor0Approach]),
    floor1PatioFromLocal: compactPath([localPatioStart, ...floor1Approach]),
    floor0PatioFromRoute: compactPath([...patioFromRoute, ...floor0Approach]),
    floor1PatioFromRoute: compactPath([...patioFromRoute, ...floor1Approach]),
  };
}

function buildActorPlan(
  id: string,
  pavilion: PavilionEntry,
  wingGeo: WingGeometry,
  bay: PavilionBay,
  kind: 'arrival' | 'local',
  arrivalRank: number,
  arrivalTotal: number,
  localBiasIndex: number,
  rand: () => number,
): PavilionActorPlan {
  const { layout, height } = pavilion;
  const corridorEntryU = bay.floor === 1 ? wingGeo.stairTopU : wingGeo.entryU;
  const corridorInPath = compactPath([
    toPlan(layout, corridorEntryU, wingGeo.facadeV),
    toPlan(layout, corridorEntryU, wingGeo.walkV),
    toPlan(layout, bay.u, wingGeo.walkV),
  ]);
  const doorInPath = compactPath([
    toPlan(layout, bay.u, wingGeo.walkV),
    toPlan(layout, bay.u, wingGeo.doorV),
  ]);
  const doorOutPath = [...doorInPath].reverse();
  const corridorOutPath = [...corridorInPath].reverse();

  const daySegments: SegmentSpan[] = [];
  let cursor = 0;
  if (kind === 'arrival') {
    cursor = pushPolyline(daySegments, cursor, 'route', wingGeo.route, walkingSpeed, 0, false, false);
    cursor = pushPolyline(
      daySegments,
      cursor,
      'patio',
      bay.floor === 1 ? wingGeo.floor1PatioFromRoute : wingGeo.floor0PatioFromRoute,
      walkingSpeed,
      0,
      false,
      false,
    );
    if (bay.floor === 1) {
      cursor = pushStair(daySegments, cursor, layout, wingGeo.stair, height, dayStairSpeed, false);
    }
    cursor = pushPolyline(daySegments, cursor, 'corridor', corridorInPath, walkingSpeed, bay.z, true, false);
    cursor = pushPolyline(daySegments, cursor, 'door', doorInPath, walkingSpeed, bay.z, true, false);
  } else {
    cursor = pushPolyline(
      daySegments,
      cursor,
      'patio',
      bay.floor === 1 ? wingGeo.floor1PatioFromLocal : wingGeo.floor0PatioFromLocal,
      walkingSpeed,
      0,
      false,
      false,
    );
    if (bay.floor === 1) {
      cursor = pushStair(daySegments, cursor, layout, wingGeo.stair, height, dayStairSpeed, false);
    }
    cursor = pushPolyline(daySegments, cursor, 'corridor', corridorInPath, walkingSpeed, bay.z, true, false);
    cursor = pushPolyline(daySegments, cursor, 'door', doorInPath, walkingSpeed, bay.z, true, false);
  }
  const dayInEndMs = cursor;
  const classMs = kind === 'arrival' ? dayArrivalClassMs : dayLocalClassMs;
  cursor += classMs;
  if (kind === 'local') {
    cursor = pushPolyline(daySegments, cursor, 'door', doorOutPath, dayOutSpeed, bay.z, true, true);
    cursor = pushPolyline(daySegments, cursor, 'corridor', corridorOutPath, dayOutSpeed, bay.z, true, true);
    if (bay.floor === 1) {
      cursor = pushStair(daySegments, cursor, layout, wingGeo.stair, height, dayStairSpeed, true);
    }
    const patioOut = bay.floor === 1 ? [...wingGeo.floor1PatioFromLocal].reverse() : [...wingGeo.floor0PatioFromLocal].reverse();
    cursor = pushPolyline(daySegments, cursor, 'patio', patioOut, dayOutSpeed, 0, false, true);
  }
  const dayCycleMs = cursor;

  // Sesgar las fases iniciales para que en t=0 haya estudiantes en ruta, subiendo escaleras y a lo largo de todo el piso 2.
  let dayOffsetMs: number;
  if (kind === 'arrival') {
    const slot = (arrivalRank + rand() * 0.65) / Math.max(1, arrivalTotal);
    dayOffsetMs = (slot * dayInEndMs) % dayCycleMs;
  } else if (localBiasIndex % 3 === 0 && bay.floor === 1) {
    // Reparte este tercio directamente sobre la escalera ascendente o el pasillo de piso 2 en t=0.
    const stairSeg = daySegments.find((segment) => segment.stage === 'stair' && !segment.leaving);
    const corridorSeg = daySegments.find((segment) => segment.stage === 'corridor' && !segment.leaving);
    if (stairSeg && localBiasIndex % 6 === 0) {
      dayOffsetMs = stairSeg.startMs + rand() * stairSeg.durationMs;
    } else if (corridorSeg) {
      dayOffsetMs = corridorSeg.startMs + rand() * corridorSeg.durationMs;
    } else {
      dayOffsetMs = rand() * dayInEndMs;
    }
  } else if (localBiasIndex % 4 !== 3) {
    dayOffsetMs = rand() * dayInEndMs;
  } else {
    dayOffsetMs = dayInEndMs + classMs + rand() * Math.max(1, dayCycleMs - dayInEndMs - classMs);
  }

  // Salida nocturna determinista desde el aula -> pasillo -> escalera -> patio -> ruta inversa hasta la entrada.
  const nightStartMs = localBiasIndex === 0 ? 0 : Math.round(rand() * nightStaggerMaxMs);
  const nightSegments: SegmentSpan[] = [];
  let nightCursor = nightStartMs;
  nightCursor = pushPolyline(nightSegments, nightCursor, 'door', doorOutPath, nightExitSpeed, bay.z, true, true);
  const nightDoorClearMs = nightCursor;
  nightCursor = pushPolyline(nightSegments, nightCursor, 'corridor', corridorOutPath, nightExitSpeed, bay.z, true, true);
  if (bay.floor === 1) {
    nightCursor = pushStair(nightSegments, nightCursor, layout, wingGeo.stair, height, nightStairSpeed, true);
  }
  const nightPatioOut = bay.floor === 1
    ? [...wingGeo.floor1PatioFromRoute].reverse()
    : [...wingGeo.floor0PatioFromRoute].reverse();
  nightCursor = pushPolyline(nightSegments, nightCursor, 'patio', nightPatioOut, nightExitSpeed, 0, false, true);
  nightCursor = pushPolyline(nightSegments, nightCursor, 'route', [...wingGeo.route].reverse(), nightExitSpeed, 0, false, true);

  return {
    id,
    pavilionId: pavilion.id,
    wing: bay.wing,
    floor: bay.floor,
    bayId: bay.id,
    kind,
    route: wingGeo.route,
    dayOffsetMs,
    dayCycleMs,
    daySegments,
    nightStartMs,
    nightDoorClearMs,
    nightEndMs: nightCursor,
    nightSegments,
  };
}

export function preparePavilionPeople(scene: Scene): PavilionPeoplePlan {
  const entranceWorld = toWorld(entrance);
  const pavilions: PavilionEntry[] = scene.areas
    .filter((area) => area.kind === 'building' && buildingArt[area.id]?.plan === 'z' && isDrawn(area, scene))
    .map((area) => {
      const layout = pavilionLayout(area.ring);
      const spec = pavilionGallerySpec(layout, area.height);
      const bays = pavilionBays(layout, area.height);
      return { id: area.id, ring: area.ring, layout, height: area.height, spec, bays };
    });

  const actors: PavilionActorPlan[] = [];
  let nightExitMs = 0;

  for (const pavilion of pavilions) {
    const wings: Readonly<Record<PavilionWing, WingGeometry>> = {
      north: buildWingGeometry(pavilion, 'north', scene, entranceWorld),
      south: buildWingGeometry(pavilion, 'south', scene, entranceWorld),
    };
    const rand = createSeed(`pavilion-people:${pavilion.id}`);
    let localBiasIndex = 0;

    for (const wing of ['north', 'south'] as const) {
      const wingGeo = wings[wing];
      const floor0Bays = pavilion.bays.filter((bay) => bay.wing === wing && bay.floor === 0);
      const floor1Bays = pavilion.bays.filter((bay) => bay.wing === wing && bay.floor === 1);

      // 1 actor local por cada aula de piso 1 y piso 2 (cobertura total de todas las bahías).
      floor0Bays.forEach((bay) => {
        const plan = buildActorPlan(
          `${pavilion.id}-${bay.id}-local-0`,
          pavilion,
          wingGeo,
          bay,
          'local',
          0,
          1,
          localBiasIndex++,
          rand,
        );
        actors.push(plan);
        if (plan.nightEndMs > nightExitMs) nightExitMs = plan.nightEndMs;
      });
      floor1Bays.forEach((bay, index) => {
        const plan = buildActorPlan(
          `${pavilion.id}-${bay.id}-local-0`,
          pavilion,
          wingGeo,
          bay,
          'local',
          0,
          1,
          localBiasIndex++,
          rand,
        );
        actors.push(plan);
        if (plan.nightEndMs > nightExitMs) nightExitMs = plan.nightEndMs;

        // Refuerzo de 2 actores locales en dos bahías espaciadas del segundo piso para mantener viva toda la galería.
        if (floor1Bays.length >= 4 && (index === 1 || index === floor1Bays.length - 2)) {
          const extra = buildActorPlan(
            `${pavilion.id}-${bay.id}-local-1`,
            pavilion,
            wingGeo,
            bay,
            'local',
            0,
            1,
            localBiasIndex++,
            rand,
          );
          actors.push(extra);
          if (extra.nightEndMs > nightExitMs) nightExitMs = extra.nightEndMs;
        }
      });

      // Llegadas continuas desde la entrada principal: 1 en piso 1 y 3 en piso 2 por cada ala.
      const arrivalTargets: PavilionBay[] = [];
      if (floor0Bays.length) arrivalTargets.push(floor0Bays[Math.floor(floor0Bays.length / 2)]);
      if (floor1Bays.length >= 3) {
        arrivalTargets.push(floor1Bays[0], floor1Bays[Math.floor(floor1Bays.length / 2)], floor1Bays[floor1Bays.length - 1]);
      } else {
        arrivalTargets.push(...floor1Bays);
      }
      arrivalTargets.forEach((bay, rank) => {
        const plan = buildActorPlan(
          `${pavilion.id}-${wing}-arrival-${rank}`,
          pavilion,
          wingGeo,
          bay,
          'arrival',
          rank,
          arrivalTargets.length,
          localBiasIndex++,
          rand,
        );
        actors.push(plan);
        if (plan.nightEndMs > nightExitMs) nightExitMs = plan.nightEndMs;
      });
    }
  }

  return { pavilions, actors, nightExitMs };
}

function sampleSegment(actor: PavilionActorPlan, segment: SegmentSpan, localMs: number): PavilionPersonPose | null {
  const intoMs = Math.max(0, Math.min(segment.durationMs, localMs - segment.startMs));
  const progress = segment.durationMs > 0 ? intoMs / segment.durationMs : 0;
  let point: Point;
  let z = segment.z;
  let tangent: Point;

  if (segment.stair) {
    const stairProgress = segment.stair.reverse ? 1 - progress : progress;
    const sample = stairPointAt(segment.stair.layout, segment.stair.stair, segment.stair.height, stairProgress);
    point = sample.point;
    z = sample.z;
    tangent = segment.stair.reverse
      ? [-sample.tangent[0] || 0, -sample.tangent[1] || 0]
      : sample.tangent;
  } else if (segment.path && segment.pathLength) {
    const sample = samplePath(segment.path, progress * segment.pathLength);
    if (!sample) return null;
    point = sample.position;
    tangent = sample.tangent;
  } else {
    return null;
  }

  const norm = Math.hypot(tangent[0], tangent[1]);
  const unitTangent: Point = norm > 1e-6 ? [tangent[0] / norm, tangent[1] / norm] : [1, 0];

  return {
    id: actor.id,
    pavilionId: actor.pavilionId,
    wing: actor.wing,
    floor: actor.floor,
    bayId: actor.bayId,
    point,
    z,
    tangent: unitTangent,
    phase: walkPhase(localMs, segment.phaseSpeedMs),
    stage: segment.stage,
    inPavilion: segment.inPavilion,
    leaving: segment.leaving,
  };
}

function activeSegment(segments: readonly SegmentSpan[], timeMs: number): SegmentSpan | undefined {
  for (const segment of segments) {
    if (timeMs >= segment.startMs && timeMs < segment.endMs) return segment;
  }
  return undefined;
}

export function pavilionPeopleFrame(
  plan: PavilionPeoplePlan,
  elapsedMs: number,
  theme: 'day' | 'night',
  nightElapsedMs: number,
): PavilionFrame {
  const people: PavilionPersonPose[] = [];
  const litNightBays = new Map<string, Set<string>>();

  if (theme === 'night') {
    const nightMs = Math.max(0, nightElapsedMs);
    if (nightMs >= plan.nightExitMs) return { people, litNightBays };

    for (const actor of plan.actors) {
      if (nightMs < actor.nightDoorClearMs) {
        let bays = litNightBays.get(actor.pavilionId);
        if (!bays) {
          bays = new Set<string>();
          litNightBays.set(actor.pavilionId, bays);
        }
        bays.add(actor.bayId);
      }
      if (nightMs < actor.nightStartMs || nightMs >= actor.nightEndMs) continue;
      const segment = activeSegment(actor.nightSegments, nightMs);
      if (!segment) continue;
      const pose = sampleSegment(actor, segment, nightMs);
      if (pose) people.push(pose);
    }
    return { people, litNightBays };
  }

  for (const actor of plan.actors) {
    const localMs = (((elapsedMs + actor.dayOffsetMs) % actor.dayCycleMs) + actor.dayCycleMs) % actor.dayCycleMs;
    const segment = activeSegment(actor.daySegments, localMs);
    if (!segment) continue;
    const pose = sampleSegment(actor, segment, localMs);
    if (pose) people.push(pose);
  }
  return { people, litNightBays };
}
