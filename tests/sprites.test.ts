import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CampusFeature, Point } from '../src/domain/campus.ts';
import { buildingSilhouettes, createScene, isOccludedByBuildings } from '../src/map/scene.ts';
import {
  carPalette, carSpriteGrid, createSeed, drawCar, drawPerson, headingFromDelta,
  offsetPolyline, personPalette, personSpriteGrid, pickCarStyle, pickPersonStyle,
  sampleRoute, walkFrame, worldHeading,
} from '../src/map/sprites.ts';
import type { CarVariant, Heading, WalkFrame } from '../src/map/sprites.ts';

test('calcula los ocho rumbos isométricos y cardinales según el vector y el giro', () => {
  assert.equal(headingFromDelta(1, 0), 'e');
  assert.equal(headingFromDelta(1, 0.55), 'se');
  assert.equal(headingFromDelta(0, 1), 's');
  assert.equal(headingFromDelta(-1, 0.55), 'sw');
  assert.equal(headingFromDelta(-1, 0), 'w');
  assert.equal(headingFromDelta(-1, -0.55), 'nw');
  assert.equal(headingFromDelta(0, -1), 'n');
  assert.equal(headingFromDelta(1, -0.55), 'ne');
  assert.equal(headingFromDelta(0, 0), 'se');

  const expectedEast: Heading[] = ['se', 's', 'sw', 'w', 'nw', 'n', 'ne', 'e'];
  for (let turn = 0; turn < 8; turn++) {
    assert.equal(worldHeading([1, 0], turn), expectedEast[turn], `turn=${turn}`);
  }
});

test('muestrea rutas por longitud de arco con ida y vuelta y carril derecho', () => {
  const polyline: Point[] = [[0, 0], [10, 0], [100, 0]];
  const mid = sampleRoute(polyline, 5000, 10000);
  assert.ok(mid);
  assert.ok(Math.abs(mid.position[0] - 50) < 1e-6);
  assert.deepEqual(mid.tangent, [1, 0]);

  const forward = sampleRoute([[0, 0], [100, 0]], 2500, 10000, { laneOffset: 2.2 });
  const backward = sampleRoute([[0, 0], [100, 0]], 2500, 10000, { reverse: true, laneOffset: 2.2 });
  assert.ok(forward && backward);
  assert.ok(forward.position[1] > 2);
  assert.ok(backward.position[1] < -2);
  assert.deepEqual(backward.tangent, [-1, 0]);

  const out = sampleRoute([[0, 0], [0, 40]], 2500, 10000, { roundTrip: true });
  const back = sampleRoute([[0, 0], [0, 40]], 7500, 10000, { roundTrip: true });
  assert.ok(out && back);
  assert.deepEqual(out.tangent, [0, 1]);
  assert.deepEqual(back.tangent, [0, -1]);
  assert.ok(Math.abs(out.position[1] - 20) < 1e-6);
  assert.ok(Math.abs(back.position[1] - 20) < 1e-6);

  const corner = offsetPolyline([[0, 0], [10, 0], [10, 10]], 2);
  assert.equal(corner.length, 3);
  assert.deepEqual(corner[0], [0, 2]);
  assert.deepEqual(corner[2], [8, 10]);

  assert.equal(sampleRoute(undefined, 0, 1000), null);
  assert.equal(sampleRoute([[0, 0]], 0, 1000), null);
});

test('selecciona variantes, colores y paletas de día y noche de forma determinista', () => {
  const r1 = createSeed('vehiculo-juan-1');
  const r2 = createSeed('vehiculo-juan-1');
  assert.deepEqual([r1(), r1(), r1()], [r2(), r2(), r2()]);

  const styleA = pickCarStyle('vehiculo-juan-1');
  const styleB = pickCarStyle('vehiculo-juan-1');
  assert.deepEqual(styleA, styleB);
  assert.equal(pickCarStyle('vehiculo-juan-1', 'combi').variant, 'combi');

  const variants = new Set(
    Array.from({ length: 24 }, (_, i) => pickCarStyle(`vehiculo-test-${i}`).variant),
  );
  assert.equal(variants.size, 3);

  const daySedan = carPalette('day', 0, 'sedan');
  const nightSedan = carPalette('night', 0, 'sedan');
  assert.notEqual(daySedan.body, nightSedan.body);
  assert.notEqual(daySedan.headlight, nightSedan.headlight);
  assert.equal(carPalette('day', 0, 'combi').roof, '#eee5cf');

  const pDay = personPalette('day', 'peaton-ovalo-1');
  const pNight = personPalette('night', 'peaton-ovalo-1');
  assert.equal(pDay.key, pNight.key);
  assert.deepEqual(pickPersonStyle('peaton-ovalo-1'), pickPersonStyle('peaton-ovalo-1'));
});

test('genera cuadros de caminata y grillas válidas en las ocho orientaciones', () => {
  assert.deepEqual([0, 190, 380, 570, 760].map((t) => walkFrame(t, 190)), [0, 1, 2, 3, 0]);
  assert.equal(walkFrame(-190, 190), 3);

  const carTokens = new Set('.RBbGgWdWhLTs');
  const headings: Heading[] = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
  const variants: CarVariant[] = ['sedan', 'mototaxi', 'combi'];
  for (const variant of variants) {
    for (const heading of headings) {
      const grid = carSpriteGrid(variant, heading);
      assert.ok(grid.width > 0 && grid.height > 0);
      const tokens = new Set<string>();
      for (const row of grid.rows) {
        assert.equal(row.length, grid.width, `${variant} ${heading}`);
        for (const ch of row) {
          assert.ok(carTokens.has(ch), `token inválido ${ch} en ${variant} ${heading}`);
          tokens.add(ch);
        }
      }
      assert.ok(tokens.has('R') && tokens.has('W') && tokens.has('s'), `${variant} ${heading}`);
    }
    assert.deepEqual(carSpriteGrid(variant, 'w').rows, carSpriteGrid(variant, 'e').rows.map((r) => [...r].reverse().join('')));
  }

  const personTokens = new Set('.HFTtPSs');
  for (const heading of headings) {
    const frames = ([0, 1, 2, 3] as WalkFrame[]).map((f) => personSpriteGrid(heading, f));
    for (const grid of frames) {
      for (const row of grid.rows) {
        assert.equal(row.length, grid.width);
        for (const ch of row) assert.ok(personTokens.has(ch));
      }
    }
    assert.notDeepEqual(frames[0].rows, frames[1].rows);
    assert.notDeepEqual(frames[0].rows, frames[2].rows);
  }
});

test('dibuja vehículos y personas con imageSmoothingEnabled=false y escala proporcional', () => {
  function makeMockContext() {
    const rects: [number, number, number, number][] = [];
    const ctx = {
      imageSmoothingEnabled: true,
      fillStyle: '',
      fillRect(x: number, y: number, w: number, h: number) {
        rects.push([x, y, w, h]);
      },
    };
    return { ctx: ctx as unknown as CanvasRenderingContext2D, rects };
  }

  const small = makeMockContext();
  const large = makeMockContext();
  const palette = carPalette('night', 2, 'sedan');
  drawCar(small.ctx, 100, 100, 1.5, 'se', 'sedan', palette);
  drawCar(large.ctx, 100, 100, 4.0, 'se', 'sedan', palette);
  assert.equal(small.ctx.imageSmoothingEnabled, false);
  assert.ok(small.rects.length > 20);
  const span = (rects: [number, number, number, number][]) =>
    Math.max(...rects.map((r) => r[0] + r[2])) - Math.min(...rects.map((r) => r[0]));
  assert.ok(span(large.rects) > span(small.rects) * 2);

  const personMock = makeMockContext();
  drawPerson(personMock.ctx, 50, 80, 2, 'sw', 2, personPalette('day', 'peaton-1'));
  assert.equal(personMock.ctx.imageSmoothingEnabled, false);
  assert.ok(personMock.rects.length > 10);
});

test('detecta oclusión detrás de las siluetas proyectadas de los edificios', () => {
  const { features }: { features: CampusFeature[] } = JSON.parse(
    readFileSync(new URL('../src/data/campus.geojson', import.meta.url), 'utf8'),
  );
  const boundary = features.find((feature) => feature.properties.kind === 'campus');
  if (boundary?.geometry.type !== 'Polygon') assert.fail('Falta el perímetro');
  const scene = createScene(features, boundary.geometry.coordinates[0]);
  const silhouettes = buildingSilhouettes(scene, 0);
  assert.ok(silhouettes.length > 10);

  // Esquina de Juan XXIII oculta por el edificio 1209870915 vs centro abierto de la Plaza del Saber.
  assert.equal(isOccludedByBuildings([-66, -120.3], 0, silhouettes), true);
  assert.equal(isOccludedByBuildings([-4, -40], 0, silhouettes), false);
});
