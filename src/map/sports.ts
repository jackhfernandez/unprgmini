import type { Point } from '../domain/campus.ts';
import { pointInRing } from './projection.ts';

export type CourtSport = 'fulbito' | 'basquet' | 'voley';

export type TeamColors = {
  day: readonly [shirt: string, shirtDark: string];
  night: readonly [shirt: string, shirtDark: string];
};

export type CourtPlayerSpec = {
  team: 0 | 1;
  index: number;
  anchor: Point;
  route: readonly [Point, Point];
  facing: Point;
  period: number;
  phase: number;
};

export type CourtPlay = {
  sport: CourtSport;
  center: Point;
  along: Point;
  across: Point;
  teams: readonly [TeamColors, TeamColors];
  roster: readonly CourtPlayerSpec[];
  /** Rutas de los jugadores dentro de la losa. */
  players: readonly (readonly [Point, Point])[];
  /** Secuencia cerrada de pases de la pelota entre jugadores de ambos equipos. */
  ball: readonly Point[];
};

export type CourtPlayerPose = {
  team: 0 | 1;
  index: number;
  position: Point;
  tangent: Point;
};

type SlotDef = {
  /** Posición a lo largo de la cancha en la mitad negativa (-0.5 a 0). */
  u: number;
  /** Posición a lo ancho de la cancha (-0.5 a 0.5). */
  v: number;
  /** Desplazamiento de movimiento a lo largo y ancho, en fracción de la cancha. */
  du: number;
  dv: number;
  period: number;
  phase: number;
};

const TEAM_PAIRS: readonly (readonly [TeamColors, TeamColors])[] = [
  [
    { day: ['#ff5a47', '#c23424'], night: ['#d64c3d', '#962e23'] },
    { day: ['#ffd44d', '#c79622'], night: ['#d9b341', '#9e7d24'] },
  ],
  [
    { day: ['#ff9438', '#c4601a'], night: ['#d97b2e', '#994f19'] },
    { day: ['#faf4e6', '#c4bcb0'], night: ['#d6d4cb', '#9b9a92'] },
  ],
  [
    { day: ['#ff6b8b', '#bd3c59'], night: ['#d45773', '#943147'] },
    { day: ['#66dcff', '#2c93b8'], night: ['#52b5d4', '#267591'] },
  ],
];

const FORMATIONS: Readonly<Record<CourtSport, readonly SlotDef[]>> = {
  fulbito: [
    { u: -0.4, v: 0, du: 0.015, dv: 0.08, period: 3400, phase: 0.2 },
    { u: -0.27, v: -0.24, du: 0.035, dv: 0.05, period: 3900, phase: 1.1 },
    { u: -0.27, v: 0.24, du: 0.035, dv: -0.05, period: 4100, phase: 2.3 },
    { u: -0.12, v: -0.18, du: 0.04, dv: 0.06, period: 3200, phase: 3.4 },
    { u: -0.12, v: 0.18, du: 0.04, dv: -0.06, period: 3600, phase: 4.7 },
  ],
  basquet: [
    { u: -0.34, v: 0, du: 0.03, dv: 0.07, period: 3200, phase: 0.4 },
    { u: -0.25, v: -0.26, du: 0.035, dv: 0.05, period: 3700, phase: 1.5 },
    { u: -0.25, v: 0.26, du: 0.035, dv: -0.05, period: 3500, phase: 2.7 },
    { u: -0.12, v: -0.17, du: 0.035, dv: 0.06, period: 3000, phase: 3.8 },
    { u: -0.11, v: 0.17, du: 0.035, dv: -0.06, period: 3300, phase: 5.1 },
  ],
  voley: [
    { u: -0.34, v: -0.24, du: 0.025, dv: 0.04, period: 3500, phase: 0.3 },
    { u: -0.34, v: 0, du: 0.025, dv: 0.05, period: 3800, phase: 1.2 },
    { u: -0.34, v: 0.24, du: 0.025, dv: -0.04, period: 3600, phase: 2.1 },
    { u: -0.14, v: -0.24, du: 0.025, dv: 0.04, period: 3100, phase: 3.0 },
    { u: -0.14, v: 0, du: 0.025, dv: 0.05, period: 3300, phase: 4.2 },
    { u: -0.14, v: 0.24, du: 0.025, dv: -0.04, period: 3400, phase: 5.3 },
  ],
};

function interpolate(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function courtLayout(ring: readonly Point[]) {
  if (ring.length !== 4) return undefined;
  const [a, b, c, d] = ring;
  const firstIsShort = Math.hypot(b[0] - a[0], b[1] - a[1]) < Math.hypot(c[0] - b[0], c[1] - b[1]);
  const ends = firstIsShort
    ? [interpolate(a, b, 0.5), interpolate(c, d, 0.5)]
    : [interpolate(b, c, 0.5), interpolate(d, a, 0.5)];
  const sides = firstIsShort
    ? [interpolate(b, c, 0.5), interpolate(d, a, 0.5)]
    : [interpolate(a, b, 0.5), interpolate(c, d, 0.5)];
  const [first, last] = ends;
  const center = interpolate(first, last, 0.5);
  const dx = last[0] - first[0];
  const dy = last[1] - first[1];
  const length = Math.hypot(dx, dy);
  const wx = sides[1][0] - sides[0][0];
  const wy = sides[1][1] - sides[0][1];
  const width = Math.hypot(wx, wy);
  if (length < 1 || width < 1) return undefined;
  const along: Point = [dx / length, dy / length];
  const across: Point = [-along[1], along[0]];
  return { center, along, across, length, width };
}

export type CourtLayout = NonNullable<ReturnType<typeof courtLayout>>;

export function courtPoint({ center, along, across }: CourtLayout, u: number, v: number): Point {
  return [center[0] + along[0] * u + across[0] * v, center[1] + along[1] * u + across[1] * v];
}

export const basketRimHeight = 3.05;
export const basketRimPlacement = 0.28;

export function courtPlay(
  ring: readonly Point[],
  sport: CourtSport = 'fulbito',
  pairIndex = 0,
): CourtPlay | undefined {
  const layout = courtLayout(ring);
  if (!layout) return undefined;
  const { center, along, across, length, width } = layout;
  // Los límites pintados en el Coliseo dejan un pasillo libre junto a las gradas.
  const inset = sport === 'basquet' ? 0.66 : 1;
  const localPoint = (u: number, v: number) => courtPoint(layout, u * length * inset, v * width * inset);

  const slots = FORMATIONS[sport];
  const roster: CourtPlayerSpec[] = [];
  for (const team of [0, 1] as const) {
    const sign = team === 0 ? 1 : -1;
    const facing: Point = [along[0] * sign, along[1] * sign];
    slots.forEach((slot, index) => {
      const u = slot.u * sign;
      const v = slot.v * sign;
      const anchor = localPoint(u, v);
      const start = localPoint(u - slot.du * sign, v - slot.dv * sign);
      const end = localPoint(u + slot.du * sign, v + slot.dv * sign);
      roster.push({
        team,
        index,
        anchor,
        route: [start, end],
        facing,
        period: slot.period,
        phase: slot.phase + team * 0.9,
      });
    });
  }

  const players = roster.map((player) => player.route);
  if (!roster.every((player) =>
    pointInRing(player.anchor, ring)
    && pointInRing(player.route[0], ring)
    && pointInRing(player.route[1], ring),
  )) return undefined;

  const teamSize = slots.length;
  const t0 = roster.slice(0, teamSize);
  const t1 = roster.slice(teamSize);
  const ball: Point[] = [
    t0[1].anchor,
    t0[teamSize - 1].anchor,
    t1[teamSize - 2].anchor,
    t1[0].anchor,
    t1[teamSize - 1].anchor,
    t0[teamSize - 2].anchor,
  ];
  if (sport === 'basquet') {
    ball.splice(0, ball.length,
      t0[2].anchor, t0[4].anchor, courtPoint(layout, -length * basketRimPlacement, 0),
      t1[2].anchor, t1[4].anchor, courtPoint(layout, length * basketRimPlacement, 0),
    );
  }
  const teams = TEAM_PAIRS[((pairIndex % TEAM_PAIRS.length) + TEAM_PAIRS.length) % TEAM_PAIRS.length];
  return { sport, center, along, across, teams, roster, players, ball };
}

export function courtBall(path: readonly Point[], time: number, sport: CourtSport = 'fulbito') {
  if (path.length <= 2) {
    const phase = time / 1800;
    const progress = (1 - Math.cos(phase * Math.PI)) / 2;
    return { position: interpolate(path[0], path[1] ?? path[0], progress), height: 0.3 + 0.95 * Math.abs(Math.sin(phase * Math.PI)) };
  }
  if (sport === 'basquet' && path.length === 6) {
    const cycle = ((time % 7200) + 7200) % 7200;
    const attack = Math.floor(cycle / 3600);
    const [passer, shooter, rim] = path.slice(attack * 3, attack * 3 + 3);
    const elapsed = (cycle % 3600) / 1000;
    if (elapsed < 1) {
      return { position: interpolate(passer, shooter, elapsed), height: 1.15 + 0.55 * Math.sin(elapsed * Math.PI) };
    }
    if (elapsed < 2.3) {
      const t = (elapsed - 1) / 1.3;
      return { position: interpolate(shooter, rim, t), height: 1.15 + (basketRimHeight - 1.15) * t + 2.3 * Math.sin(t * Math.PI) };
    }
    if (elapsed < 2.9) {
      const t = (elapsed - 2.3) / 0.6;
      return { position: rim, height: basketRimHeight - (basketRimHeight - 0.28) * t ** 2 };
    }
    const t = (elapsed - 2.9) / 0.7;
    return { position: interpolate(rim, path[(1 - attack) * 3], t), height: 0.28 + 0.87 * t + 0.5 * Math.sin(t * Math.PI) };
  }
  const period = 3600;
  const cycle = (((time % period) + period) % period) / period;
  const scaled = cycle * path.length;
  const index = Math.floor(scaled) % path.length;
  const local = scaled - Math.floor(scaled);
  const from = path[index];
  const to = path[(index + 1) % path.length];
  return {
    position: interpolate(from, to, local),
    height: sport === 'voley'
      ? 1.85 + 2.8 * Math.sin(local * Math.PI)
      : 0.3 + 0.95 * Math.sin(local * Math.PI),
  };
}

export function courtPlayersAt(play: CourtPlay, time: number, ballPosition?: Point): CourtPlayerPose[] {
  const target = ballPosition ?? courtBall(play.ball, time, play.sport).position;
  return play.roster.map((player) => {
    const fraction = (Math.sin((time / player.period) * Math.PI * 2 + player.phase) + 1) / 2;
    const position = interpolate(player.route[0], player.route[1], fraction);
    const dx = target[0] - position[0];
    const dy = target[1] - position[1];
    const dist = Math.hypot(dx, dy);
    let tx = player.facing[0];
    let ty = player.facing[1];
    if (dist > 0.5) {
      tx = player.facing[0] * 0.78 + (dx / dist) * 0.22;
      ty = player.facing[1] * 0.78 + (dy / dist) * 0.22;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
    }
    return { team: player.team, index: player.index, position, tangent: [tx, ty] };
  });
}
