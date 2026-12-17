import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CampusFeature, Point } from '../src/domain/campus.ts';
import { buildingSilhouettes, createScene, isOccludedByBuildings } from '../src/map/scene.ts';
import {
  carPalette, createSeed, offsetPolyline, personPalette, pickCarStyle, pickPersonStyle, sampleRoute,
} from '../src/map/sprites.ts';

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

test('el bus entra, frena hasta el paradero, espera y sale antes de la siguiente vuelta', async () => {
  const { distanceAlong, routeLength, shuttleDistance } = await import('../src/map/sprites.ts');
  const route: Point[] = [[0, 0], [100, 0], [100, 100]];
  assert.equal(routeLength(route), 200);
  assert.equal(distanceAlong(route, [100, 40]), 140);
  assert.equal(distanceAlong(route, [50, 3]), 50);
  const plan = { route, stopAt: 140, speed: 10, brake: 20, dwell: 5000, period: 60000 };
  assert.equal(shuttleDistance(plan, 0), 0);
  assert.equal(shuttleDistance(plan, 6000), 60);
  // Frena 20 m en 4 s y queda detenido durante la espera.
  assert.ok(Math.abs((shuttleDistance(plan, 16000) ?? 0) - 140) < 1e-9);
  assert.equal(shuttleDistance(plan, 18000), 140);
  assert.equal(shuttleDistance(plan, 20900), 140);
  const leaving = shuttleDistance(plan, 23000) ?? 0;
  assert.ok(leaving > 140 && leaving < 160);
  // Tras salir de la ruta no se dibuja hasta la siguiente vuelta.
  assert.equal(shuttleDistance(plan, 40000), null);
  assert.equal(shuttleDistance(plan, 60000), 0);
});

test('la cola del paradero espera en la vereda, sube una a una por la puerta derecha y se vuelve a formar', async () => {
  const { shuttleQueue, shuttleSample, shuttleTiming } = await import('../src/map/sprites.ts');
  // Ruta hacia el sur (x = 100); el lado derecho del bus es x < 100 (vereda al oeste).
  const route: Point[] = [[100, 0], [100, 200]];
  const plan = { route, stopAt: 100, speed: 10, brake: 20, dwell: 14000, period: 180000, offset: 25000, laneOffset: 1.7 };
  const stop: Point = [89, 100]; // 11 m al oeste del eje de la pista
  const timing = shuttleTiming(plan);
  assert.ok(timing);
  const arriveClock = timing.arriveMs - (plan.offset ?? 0);
  const departClock = timing.departMs - (plan.offset ?? 0);

  // Antes de la llegada del bus, la fila completa espera en la vereda mirando hacia la vía (+x).
  const before = shuttleQueue(plan, stop, arriveClock - 2000, 6);
  assert.equal(before.length, 6);
  for (const person of before) {
    assert.equal(person.state, 'waiting');
    assert.equal(person.moving, false);
    // Vereda al oeste de la pista (x < 95, nunca sobre el eje x = 100).
    assert.ok(person.position[0] < 95, `x=${person.position[0]}`);
    assert.ok(person.tangent[0] > 0.9, `debe mirar hacia la vía (+x): ${person.tangent}`);
  }

  // Mientras el bus está detenido, suben uno a uno hacia la puerta delantera derecha y van desapareciendo.
  const busStopped = shuttleSample(plan, arriveClock + 1000);
  assert.ok(busStopped);
  const midBoard = shuttleQueue(plan, stop, arriveClock + 6500, 6);
  assert.ok(midBoard.length > 0 && midBoard.length < 6, `midBoard.length=${midBoard.length}`);
  const boarding = midBoard.find((person) => person.state === 'boarding');
  assert.ok(boarding && boarding.moving);
  // El que sube camina hacia el lado derecho delantero del bus (x creciente hacia la puerta).
  assert.ok(boarding.position[0] >= before[0].position[0]);
  assert.ok(boarding.position[0] <= busStopped.position[0]);

  // Al terminar la espera todos ya subieron y tras salir el bus el paradero queda vacío.
  assert.equal(shuttleQueue(plan, stop, departClock - 100, 6).length, 0);
  assert.equal(shuttleQueue(plan, stop, departClock + 1000, 6).length, 0);

  // Luego la fila se vuelve a formar gradualmente antes del siguiente paso del bus.
  const partial = shuttleQueue(plan, stop, departClock + 35000, 6);
  assert.ok(partial.length >= 1 && partial.length < 6, `partial.length=${partial.length}`);
  const reformed = shuttleQueue(plan, stop, departClock + 110000, 6);
  assert.equal(reformed.length, 6);
  assert.ok(reformed.every((person) => person.state === 'waiting'));

  // Determinista y periódica con plan.period.
  assert.deepEqual(shuttleQueue(plan, stop, arriveClock + 4000, 6), shuttleQueue(plan, stop, arriveClock + 4000 + plan.period, 6));
});
