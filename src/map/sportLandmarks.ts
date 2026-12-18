import type { Point } from '../domain/campus.ts';
import type { Block, Decal, Model } from './models.ts';
import { basketRimHeight, basketRimPlacement, courtPoint, type CourtLayout } from './sports.ts';

// Volúmenes orientativos del levantamiento; no son medidas del recinto.
export const coliseumWallHeight = 3.5;
export const practiceWallHeight = 3.7;
export const volleyballNetHeight = 2.4;
export const volleyballWidth = 0.62;

export function southward(along: Point): Point {
  return along[1] < 0 ? [-along[0], -along[1]] : along;
}

const gateInset = 2.45;

export function coliseumExit(court: CourtLayout) {
  const along = southward(court.along);
  const oriented: CourtLayout = { ...court, along, across: [-along[1], along[0]] };
  const u = -court.length / 2 + gateInset;
  return [courtPoint(oriented, u, court.width * 0.28), courtPoint(oriented, u, court.width / 2 + 0.65)] as const;
}

export function coliseumModel({ length, width }: CourtLayout, night: boolean): Model {
  const halfLength = length / 2;
  const halfWidth = width / 2;
  const wall = night ? '#88683e' : '#c29349';
  const seat = night ? '#927447' : '#dba759';
  const trim = night ? '#434e57' : '#54616b';
  const gateStart = -halfLength + gateInset - 1.9;
  const gateEnd = gateStart + 3.8;
  const west: Block['v'] = [halfWidth - 0.48, halfWidth];
  const wallBox = (u: Block['u'], v: Block['v']): Block =>
    ({ u, v, z: [0, coliseumWallHeight], layer: 0, color: wall });
  const blocks: Block[] = [
    wallBox([-halfLength, -halfLength + 0.5], [-halfWidth, halfWidth - 0.48]),
    wallBox([halfLength - 0.5, halfLength], [-halfWidth, halfWidth - 0.48]),
    wallBox([-halfLength + 0.5, halfLength - 0.5], [-halfWidth, -halfWidth + 0.48]),
    wallBox([gateEnd, halfLength], west),
    wallBox([-halfLength, gateStart], west),
    { u: [-halfLength, gateEnd + 0.55], v: [halfWidth - 0.65, halfWidth + 0.12], z: [2.85, coliseumWallHeight + 0.25], layer: 0, color: trim },
  ];
  for (let index = 1; index <= 9; index++) {
    if (index > 2 && index < 8) continue;
    const u = gateStart + (gateEnd - gateStart) * index / 10;
    blocks.push({ u: [u - 0.043, u + 0.043], v: [halfWidth - 0.28, halfWidth - 0.16], z: [0.12, 2.8], layer: 0, color: '#252e34' });
  }
  const rowU: Block['u'] = [gateEnd + 0.8, halfLength - 3.75];
  for (let row = 0; row < 4; row++) {
    const inner = halfWidth - 3.35 + row * 0.72;
    const outer = inner + 0.72;
    const z: Block['z'] = [0, 0.37 * (row + 1)];
    blocks.push(
      { u: rowU, v: [inner, outer], z, layer: 0, color: seat },
      { u: rowU, v: [-outer, -inner], z, layer: 0, color: seat },
      { u: [halfLength - 3.35 + row * 0.72, halfLength - 2.63 + row * 0.72], v: [-halfWidth + 0.65, halfWidth - 0.65], z, layer: 0, color: seat },
    );
  }
  for (const side of [-1, 1]) {
    const rim = length * basketRimPlacement * side;
    const board = rim + 0.52 * side;
    const post = rim + 1.35 * side;
    const u = (a: number, b: number): Block['u'] => [Math.min(a, b), Math.max(a, b)];
    const top = night ? '#c0c6ba' : '#f5edda';
    const orange = night ? '#af6844' : '#e87639';
    blocks.push(
      { u: u(post - 0.11, post + 0.11), v: [-0.11, 0.11], z: [0, 3.5], layer: 0, color: trim },
      { u: u(board, post), v: [-0.09, 0.09], z: [3.44, 3.59], layer: 0, color: trim },
      { u: u(board - 0.06, board + 0.06), v: [-0.9, 0.9], z: [2.98, 4.02], layer: 0, color: top },
      { u: u(rim, board), v: [-0.08, 0.08], z: [basketRimHeight - 0.04, basketRimHeight + 0.04], layer: 0, color: orange },
    );
    const r = 0.26;
    for (const cross of [-r, r]) {
      blocks.push(
        { u: [rim - r, rim + r], v: [cross - 0.03, cross + 0.03], z: [basketRimHeight, basketRimHeight + 0.06], layer: 0, color: orange },
        { u: [rim + cross - 0.03, rim + cross + 0.03], v: [-r, r], z: [basketRimHeight, basketRimHeight + 0.06], layer: 0, color: orange },
      );
    }
  }
  return { footprint: { u: [-halfLength, halfLength], v: [-halfWidth, halfWidth] }, blocks };
}

export function practiceWallModel({ length, width }: CourtLayout, night: boolean): Model {
  // Frente al grupo de losas: se aproxima su posición junto al extremo sur de la losa de vóley.
  const u = length / 2 + 0.85;
  const halfWidth = width * 0.46;
  const decals: Decal[] = [];
  for (const [left, right] of [[-halfWidth + 0.65, -0.65], [0.65, halfWidth - 0.65]]) {
    const height = practiceWallHeight;
    const color = night ? '#91aaa5' : '#d2e4da';
    decals.push(
      { face: 'back', span: [left, right], z: [0.23, 0.34], color },
      { face: 'back', span: [left, right], z: [height - 0.4, height - 0.29], color },
      { face: 'back', span: [left, left + 0.1], z: [0.23, height - 0.29], color },
      { face: 'back', span: [right - 0.1, right], z: [0.23, height - 0.29], color },
    );
  }
  const footprint = { u: [u, u + 0.5] as const, v: [-halfWidth, halfWidth] as const };
  return {
    footprint,
    blocks: [{ ...footprint, z: [0, practiceWallHeight], layer: 0, color: night ? '#28545c' : '#247780', decals }],
  };
}
