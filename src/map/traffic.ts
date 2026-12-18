import type { Point } from '../domain/campus.ts';
import { busStop } from '../data/landmarks.ts';
import { toWorld } from './projection.ts';
import type { Scene } from './scene.ts';
import { distanceAlong, routeLength, type CarVariant, type ShuttlePlan } from './sprites.ts';

// Marcha compartida por los peatones, el explorador y los equipos camino al paradero.
export const walkingSpeed = 1.65; // metros por segundo
export const walkingStepMs = 190;

export function walkingDuration(length: number) {
  return length / walkingSpeed * 1000;
}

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

function joinRoutes(...segments: (readonly Point[] | undefined)[]): Point[] | undefined {
  const merged: Point[] = [];
  for (const segment of segments) {
    if (!segment || segment.length < 2) return undefined;
    const end = merged.at(-1);
    if (end && Math.hypot(end[0] - segment[0][0], end[1] - segment[0][1]) > 0.01) return undefined;
    merged.push(...(end ? segment.slice(1) : segment));
  }
  return merged;
}

export function campusTraffic(scene: Scene) {
  const way = (id: string) => scene.streets.find((street) => street.id === `osm-way-${id}`)?.points;
  const huamachuco = way('91235612');
  const juan = way('89025813');
  const julioSouth = way('642337441')?.slice().reverse();
  const julioNorth = way('1181199109')?.slice(0, 4);
  const mayo = way('91116267');
  const emiliano = way('91235667');
  const oval = scene.plaza?.path;

  const corridor = joinRoutes(huamachuco, juan, julioSouth, julioNorth);
  const mayoToJuan = joinRoutes(mayo, juan?.slice(5), julioSouth, julioNorth);
  const plazaApproach = joinRoutes(
    way('1209870953'),
    oval && [...oval.slice(14), ...oval.slice(1, 5)],
    way('1209870951'),
  );

  const vehicles: VehicleSpec[] = [
    { id: 'vehiculo-juan-1', route: corridor, duration: 44000, offset: 22000, laneOffset: 2.2, variant: 'sedan' },
    { id: 'vehiculo-juan-2', route: corridor, duration: 48000, offset: 17500, laneOffset: 2.2, variant: 'combi' },
    { id: 'vehiculo-juan-3', route: corridor, duration: 46000, offset: 18000, reverse: true, laneOffset: 2.2, variant: 'mototaxi' },
    { id: 'vehiculo-juan-4', route: corridor, duration: 42000, offset: 31000, reverse: true, laneOffset: 2.2, variant: 'sedan' },
    { id: 'vehiculo-mayo-1', route: mayoToJuan, duration: 38000, offset: 12000, laneOffset: 2.2, variant: 'mototaxi' },
    { id: 'vehiculo-emiliano-1', route: emiliano, duration: 36000, offset: 6000, roundTrip: true, laneOffset: 2.0 },
  ];
  const pedestrians = [
    { id: 'peaton-ovalo-1', route: oval, offset: 0 },
    { id: 'peaton-ovalo-2', route: oval, offset: 15000 },
    { id: 'peaton-ovalo-3', route: oval, offset: 28000, reverse: true },
    { id: 'peaton-pabellon-1', route: way('1209870948')?.slice(4), offset: 12000, roundTrip: true },
    { id: 'peaton-pabellon-2', route: way('1209870948')?.slice(3), offset: 48000, roundTrip: true },
    { id: 'peaton-parque-1', route: way('1209870939'), offset: 16000, roundTrip: true },
    { id: 'peaton-plaza-1', route: plazaApproach, offset: 8000, roundTrip: true },
    { id: 'peaton-virgencita-1', route: way('1582400544'), offset: 19000, roundTrip: true },
    { id: 'peaton-oeste-1', route: way('1209870877'), offset: 22000, roundTrip: true },
  ].map((person) => ({
    ...person, duration: walkingDuration(routeLength(person.route) * (person.roundTrip ? 2 : 1)),
  }));

  // Recojo existente: entra por Huamachuco, rodea las losas y para junto al almacén.
  const reversed = (points: readonly Point[] | undefined) => points?.slice().reverse();
  const huamachucoSouth = way('642336421');
  const gateSpur = way('1188723895');
  const busService = way('877805989');
  const busLink = way('1192777256');
  const eastService = way('369938623');
  const southService = way('1384061310');
  const northService = way('551192021');
  const inbound = joinRoutes(reversed(huamachucoSouth), huamachuco?.slice(0, 4), reversed(gateSpur), reversed(busService)?.slice(0, 7), busLink);
  const loop = joinRoutes(
    eastService?.slice(9, 12), way('1384061309'), reversed(southService?.slice(6, 9)),
    way('1582400542'), way('1209870964'), reversed(way('1209870973')), northService?.slice(2), eastService?.slice(6, 10),
  );
  const outbound = joinRoutes(reversed(busLink), busService?.slice(2), gateSpur, reversed(huamachuco?.slice(0, 4)), huamachucoSouth);
  const busRoute = joinRoutes(inbound, loop, outbound);
  const bus: ShuttlePlan = {
    route: busRoute,
    stopAt: distanceAlong(busRoute, toWorld(busStop)),
    speed: 7.5,
    brake: 16,
    dwell: 33000,
    period: 180000,
    laneOffset: 1.7,
  };
  return { vehicles, pedestrians, bus };
}
