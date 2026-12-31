import type { Point } from '../domain/campus.ts';
import { coliseumCourtId, pickupWalk, sportsCourtEntrances, sportsJunction, sportsWalks, volleyballCourtId } from '../data/landmarks.ts';
import { toWorld } from './projection.ts';
import { trailRoute } from './route.ts';
import { isDrawn, type Scene } from './scene.ts';
import { coliseumExit, volleyballWidth } from './sportLandmarks.ts';
import { courtLayout, courtPlay, courtPlayersAt, courtPoint, type CourtPlayerPose } from './sports.ts';
import { routeLength, samplePath, shuttleSample, shuttleTiming, type ShuttlePlan } from './sprites.ts';
import { walkingDuration, walkingSpeed } from './traffic.ts';
import { weatherSpeedScale, type Theme, type Weather } from './weather.ts';

const queueSpacing = 0.9;
const boardDelay = 800;

export function prepareSportsPickup(scene: Scene, bus: ShuttlePlan) {
  const timing = shuttleTiming(bus);
  if (!timing) return undefined;
  const stoppedBus = shuttleSample(bus, timing.arriveMs - (bus.offset ?? 0));
  if (!stoppedBus) return undefined;

  const [tx, ty] = stoppedBus.tangent;
  const [x, y] = stoppedBus.position;
  // Coordenadas de la puerta delantera derecha del modelo del bus.
  const door: Point = [x + 4.8 * tx - 2.1 * ty, y + 4.8 * ty + 2.1 * tx];
  const waitingPath = pickupWalk.map(toWorld);
  const waitingLength = routeLength(waitingPath);
  const boardingPath = [...waitingPath, door];
  const boardingLength = routeLength(boardingPath);
  const routeLines = sportsWalks.map((line) => line.map(toWorld));
  const junction = toWorld(sportsJunction);
  const courtIds = [coliseumCourtId, ...Object.keys(sportsCourtEntrances).filter((id) => id !== coliseumCourtId)];
  const courts = courtIds.flatMap((id, index) => {
    const area = scene.areas.find((area) => area.id === id && area.kind === 'court' && isDrawn(area, scene));
    if (!area) return [];
    const sport = id === coliseumCourtId ? 'basquet' : id === volleyballCourtId ? 'voley' : 'fulbito';
    const game = courtPlay(area.ring, sport, index);
    const layout = courtLayout(area.ring);
    const entrance = toWorld(sportsCourtEntrances[id]);
    const approach = trailRoute(routeLines, entrance, junction);
    return game && layout && approach ? [{ id, game, layout, approach: approach.points }] : [];
  });
  if (!courts.length) return undefined;

  const arriveAt = bus.period - bus.dwell;
  const boardAt = arriveAt + boardDelay;
  const rounds = courts.map((_, round) => {
    const gameCount = Math.min(courts.length, round % 2 === 0 ? 2 : 3);
    const games = Array.from({ length: gameCount }, (_, index) => {
      const court = courts[(round * 2 + index) % courts.length];
      const end = 41500 + index * 5500;
      return { court, end };
    });
    const leaving = games.flatMap(({ court, end }) => {
      const { layout, game, approach } = court;
      const [entrance] = approach;
      return courtPlayersAt(game, end).map((pose, index) => {
        const route = [pose.position];
        if (game.sport === 'basquet') {
          route.push(...coliseumExit(layout));
        } else if (game.sport === 'voley') {
          // Rodea el poste por el lado de la salida antes de cruzar la línea de la red.
          const u = (pose.position[0] - layout.center[0]) * layout.along[0] + (pose.position[1] - layout.center[1]) * layout.along[1];
          const side = (entrance[0] - layout.center[0]) * layout.across[0] + (entrance[1] - layout.center[1]) * layout.across[1];
          const edge = Math.sign(side) * (layout.width * volleyballWidth / 2 + 0.75);
          route.push(courtPoint(layout, u, edge), courtPoint(layout, 0, edge));
        }
        route.push(...approach);
        const walkMs = walkingDuration(routeLength(route));
        return { court, pose, index, route, walkMs, earliest: end + index * 550 + walkMs };
      });
    }).sort((a, b) => a.earliest - b.earliest);

    let nextEntry = 0;
    const passengers = leaving.map((person, index) => {
      const enterAt = Math.max(nextEntry, person.earliest);
      nextEntry = enterAt + walkingDuration(queueSpacing + 0.12);
      return { ...person, enterAt, slot: waitingLength - index * queueSpacing };
    });
    return { games, passengers };
  });

  return {
    courts, rounds, waitingPath, boardingPath, boardingLength, arriveAt, boardAt,
    period: bus.period, busClockStart: timing.departMs - (bus.offset ?? 0),
  };
}

type Pickup = NonNullable<ReturnType<typeof prepareSportsPickup>>;
type Passenger = Pickup['rounds'][number]['passengers'][number];

export type SportsWalker = {
  courtId: string;
  index: number;
  pose: CourtPlayerPose;
  moving: boolean;
  state: 'court' | 'walking' | 'waiting' | 'boarding';
};

export function sportsFrame(pickup: Pickup, elapsed: number, weather: Weather = 'despejado', theme: Theme = 'day') {
  // Con lluvia o de noche no hay partidos ni jugadores camino al bus.
  if (weather === 'lluvia' || theme === 'night') {
    return { time: elapsed % pickup.period, activeGames: [], walkers: [] };
  }
  const effectiveElapsed = elapsed * weatherSpeedScale(weather);
  const roundIndex = Math.floor(effectiveElapsed / pickup.period) % pickup.rounds.length;
  const time = effectiveElapsed % pickup.period;
  const { games, passengers } = pickup.rounds[roundIndex];
  const activeGames = games.filter(({ end }) => time < end);
  const walkers: SportsWalker[] = [];
  for (const person of passengers) {
    if (activeGames.some(({ court }) => court.id === person.court.id)) continue;
    const walker = pickupWalker(pickup, person, time);
    if (walker) walkers.push(walker);
  }
  return { time, activeGames, walkers };
}

function pickupWalker(pickup: Pickup, person: Passenger, time: number): SportsWalker | undefined {
  const { enterAt, slot, walkMs } = person;
  const leaveAt = enterAt - walkMs;
  const fromEntry = (time - enterAt) / 1000 * walkingSpeed;
  const onBoardingPath = slot + (time - pickup.boardAt) / 1000 * walkingSpeed;
  let state: SportsWalker['state'] | undefined;
  let sample;
  if (time < leaveAt) {
    state = 'court';
    sample = person.pose;
  } else if (time < enterAt) {
    state = 'walking';
    sample = samplePath(person.route, (time - leaveAt) / 1000 * walkingSpeed);
  } else if (fromEntry < slot) {
    state = 'walking';
    sample = samplePath(pickup.waitingPath, fromEntry);
  } else if (time < pickup.boardAt) {
    state = 'waiting';
    sample = samplePath(pickup.waitingPath, slot);
  } else if (onBoardingPath < pickup.boardingLength) {
    state = 'boarding';
    sample = samplePath(pickup.boardingPath, onBoardingPath);
  }
  if (!sample || !state) return undefined;
  return {
    courtId: person.court.id, index: person.index, pose: { ...person.pose, ...sample },
    state, moving: state === 'walking' || state === 'boarding',
  };
}
