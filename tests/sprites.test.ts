import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { busGate, busStop, posgradoGate } from '../src/data/landmarks.ts';
import type { CampusFeature, Point } from '../src/domain/campus.ts';
import { pointInRing, toWorld } from '../src/map/projection.ts';
import { buildingSilhouettes, createScene, isOccludedByBuildings } from '../src/map/scene.ts';
import {
  carPalette, createSeed, offsetPolyline, personPalette, pickCarStyle, pickPersonStyle,
  routeLength, sampleRoute, shuttleDistance, shuttleSample, shuttleTiming,
} from '../src/map/sprites.ts';
import { campusTraffic } from '../src/map/traffic.ts';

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

test('los jugadores terminan su recorrido sin reiniciarlo', async () => {
  const { samplePath } = await import('../src/map/sprites.ts');
  const path: Point[] = [[0, 0], [10, 0], [10, 20]];
  assert.deepEqual(samplePath(path, -10), { position: [0, 0], tangent: [1, 0] });
  assert.deepEqual(samplePath(path, 15), { position: [10, 5], tangent: [0, 1] });
  assert.deepEqual(samplePath(path, 30), { position: [10, 20], tangent: [0, 1] });
  assert.deepEqual(samplePath(path, Infinity), samplePath(path, 30));
});

test('el bus universitario entra y sale por el acceso sur en 1N sin pasar por Posgrado', () => {
  const { features }: { features: CampusFeature[] } = JSON.parse(
    readFileSync(new URL('../src/data/campus.geojson', import.meta.url), 'utf8'),
  );
  const boundary = features.find((feature) => feature.properties.kind === 'campus');
  if (boundary?.geometry.type !== 'Polygon') assert.fail('Falta el perímetro');
  const scene = createScene(features, boundary.geometry.coordinates[0]);
  const { bus } = campusTraffic(scene);
  assert.ok(bus.route && bus.route.length > 20, 'la ruta del bus debe estar conectada');
  const timing = shuttleTiming(bus);
  assert.ok(timing);

  const way = (id: string) => {
    const points = scene.streets.find((street) => street.id === `osm-way-${id}`)?.points;
    assert.ok(points, `falta osm-way-${id}`);
    return points;
  };
  const samePoint = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
  const hasVertex = (target: Point) => bus.route!.some((point) => samePoint(point, target));

  // Empieza y termina sobre Panamericana Norte (1N, way 40744236) cruzando el acceso sur (busGate).
  const panamSouth = way('40744236');
  const southGateSpur = way('1188723894');
  const eastService = way('369938623');
  const southService = way('1384061310');
  assert.ok(samePoint(bus.route[0], panamSouth[0]), 'debe iniciar en Panamericana Norte');
  assert.ok(samePoint(bus.route.at(-1)!, panamSouth[6]), 'debe salir por Panamericana Norte');
  assert.ok(hasVertex(southGateSpur[0]) && hasVertex(southGateSpur[1]), 'debe usar el ramal del acceso sur');
  const gateCrossings = bus.route.filter((point) => samePoint(point, toWorld(busGate.position)));
  assert.equal(gateCrossings.length, 2, 'debe cruzar la puerta sur al entrar y al salir');

  // Recorre el corredor verde (curva sur de 369938623 y tramo oeste 1384061310[10..6]).
  for (const point of [eastService[17], eastService[13], southService[9], southService[8], southService[6]]) {
    assert.ok(hasVertex(point), `debe pasar por el corredor sur (${point.join(',')})`);
  }

  // Nunca entra por la antigua vía de Puerta de Posgrado ni por el atajo 1384061309.
  const posgradoWorld = toWorld(posgradoGate.position);
  const forbiddenPoints = [
    ...way('1188723895'),
    ...way('877805989'),
    way('1192777256')[0],
    way('1384061309')[1],
  ];
  for (const point of bus.route) {
    assert.ok(Math.hypot(point[0] - posgradoWorld[0], point[1] - posgradoWorld[1]) > 40, 'no debe acercarse a Puerta de Posgrado');
    assert.ok(!forbiddenPoints.some((forbidden) => samePoint(point, forbidden)), 'no debe usar las vías de Posgrado ni 1384061309');
  }

  // Se detiene junto al paradero mirando al SSE y completa el recorrido antes del siguiente ciclo.
  const stopWorld = toWorld(busStop);
  const stopped = shuttleSample(bus, timing.arriveMs);
  assert.ok(stopped);
  assert.ok(Math.hypot(stopped.position[0] - stopWorld[0], stopped.position[1] - stopWorld[1]) < 10);
  assert.ok(stopped.tangent[1] > 0.9, `tangente esperada hacia el sur en el paradero: ${stopped.tangent}`);
  assert.equal(shuttleDistance(bus, bus.period - 1000), null, 'el bus debe salir antes de que acabe el periodo');

  // Trayectoria continua, sin saltos bruscos ni invasión de edificios, y dentro del vano de busGate.
  const buildings = scene.areas.filter((area) => area.kind === 'building');
  const gateWorld = toWorld(busGate.position);
  const [gx, gy] = busGate.tangent;
  const rx = -gy;
  const ry = gx;
  let prev: Point | null = null;
  let inboundCrossings = 0;
  let outboundCrossings = 0;
  for (let time = 0; time < bus.period; time += 250) {
    const sample = shuttleSample(bus, time);
    if (!sample) {
      prev = null;
      continue;
    }
    const tangentLen = Math.hypot(sample.tangent[0], sample.tangent[1]);
    assert.ok(Math.abs(tangentLen - 1) < 1e-6, `tangente no unitaria: ${tangentLen}`);
    if (prev) {
      const step = Math.hypot(sample.position[0] - prev[0], sample.position[1] - prev[1]);
      assert.ok(step <= bus.speed * 0.25 + 0.5, `salto brusco de ${step.toFixed(2)} m en t=${time}`);
    }
    assert.ok(!buildings.some((building) => pointInRing(sample.position, building.ring)), `colisión con edificio en t=${time}`);

    const dx = sample.position[0] - gateWorld[0];
    const dy = sample.position[1] - gateWorld[1];
    const u = dx * gx + dy * gy;
    const v = dx * rx + dy * ry;
    if (Math.abs(u) < 1.2) {
      assert.ok(Math.abs(v) < 3.2, `cruce fuera del vano de la puerta sur: v=${v.toFixed(2)}`);
      const heading = sample.tangent[0] * gx + sample.tangent[1] * gy;
      if (heading < -0.5) inboundCrossings++;
      if (heading > 0.5) outboundCrossings++;
    }
    prev = sample.position;
  }
  assert.ok(inboundCrossings > 0, 'debe cruzar la puerta sur entrando');
  assert.ok(outboundCrossings > 0, 'debe cruzar la puerta sur saliendo');
  assert.ok(routeLength(bus.route) > 900);
});
