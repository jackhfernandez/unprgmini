import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CampusFeature, Place, Point } from '../src/domain/campus.ts';
import {
  buildingPassages, closedKiosk, coliseumCourtId, drinkingFountain, entrance, landmarkTrees, parkPaths, pickupWalk,
  removedBuildings, splitBuildings, sportsWalks, virginShrine, walkwayKiosk, walkwayPlants,
} from '../src/data/landmarks.ts';
import { closestPointOnSegment, pointInRing, project, toWorld } from '../src/map/projection.ts';
import { campusRoute, explorationNetwork, explorationRoute } from '../src/map/route.ts';
import { createScene, isDrawn, projectTrees, propSlots } from '../src/map/scene.ts';
import { basketRimHeight, courtBall, courtPlay, courtPlayersAt } from '../src/map/sports.ts';
import { prepareSportsPickup, sportsFrame } from '../src/map/sportsPickup.ts';
import { routeLength, samplePath, shuttleSample } from '../src/map/sprites.ts';
import { campusTraffic, walkingDuration } from '../src/map/traffic.ts';

const { features }: { features: CampusFeature[] } = JSON.parse(
  readFileSync(new URL('../src/data/campus.geojson', import.meta.url), 'utf8'),
);
const places: Place[] = JSON.parse(readFileSync(new URL('../src/data/places.json', import.meta.url), 'utf8'));
const campus = features.find((feature) => feature.properties.kind === 'campus');
if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
const scene = createScene(features, campus.geometry.coordinates[0]);

test('la Plaza del Saber tiene un solo anillo dibujado y conserva las conexiones del perímetro', () => {
  assert.ok(scene.plaza);
  const { path, perimeter, center } = scene.plaza;
  assert.deepEqual(path[0], path.at(-1));
  assert.ok(pointInRing(center, path));
  assert.ok(scene.mapStreets.some(({ points }) => points === path));
  assert.ok(!scene.mapStreets.some(({ points }) => points === perimeter));
  assert.ok(scene.streets.some(({ points }) => points === perimeter));
  const plazaPin = places.find(({ id }) => id === 'plaza-del-saber')?.position;
  assert.ok(plazaPin);
  assert.deepEqual(center, toWorld(plazaPin));
  assert.equal(scene.trees.filter(({ palm }) => palm).length, 6);
  assert.ok(scene.trees.filter(({ palm }) => palm).every(({ position }) => pointInRing(position, path)));
});

test('las copas conservan la posición de sus árboles y se ordenan por profundidad en los ocho giros', () => {
  for (let turn = 0; turn < 8; turn++) {
    const trees = projectTrees(scene.trees, turn);
    assert.equal(trees.length, scene.trees.length);
    trees.forEach((tree, index) => {
      assert.deepEqual([tree.x, tree.y], project(tree.position, turn));
      if (tree.palm) assert.equal(tree.canopy.length, 7);
      else assert.equal(tree.canopy[0].y, tree.y - tree.rise);
      if (index) assert.ok(tree.y >= trees[index - 1].y);
    });
  }
});

test('el recorrido conecta la entrada con la plaza y solo usa vías aptas para la modalidad elegida', () => {
  const plaza = places.find(({ id }) => id === 'plaza-del-saber');
  assert.ok(plaza?.position);
  const origin = toWorld(entrance);
  const destination = toWorld(plaza.position);
  const walking = campusRoute(scene, origin, destination, 'walking');
  assert.ok(walking && walking.length > 0);
  assert.ok(Math.hypot(walking.points[0][0] - origin[0], walking.points[0][1] - origin[1]) < 1);
  assert.equal(campusRoute(scene, origin, destination, 'cycling'), undefined);

  const cycleway = {
    id: 'ciclovia-verificada', kind: 'path' as const, highway: 'cycleway',
    points: [origin, destination], bicycle: true,
  };
  const verifiedScene = { ...scene, streets: [cycleway] };
  assert.deepEqual(campusRoute(verifiedScene, origin, destination, 'cycling')?.points, [origin, destination]);
  const oneWay = { ...cycleway, oneWayForBicycles: true };
  assert.equal(campusRoute({ ...scene, streets: [oneWay] }, origin, destination, 'cycling'), undefined);
});

test('los jugadores y la pelota permanecen dentro de las cinco canchas', () => {
  const courts = places.filter(({ id }) => id.startsWith('losa-') || id === 'coliseo-deportivo');
  assert.equal(courts.length, 5);
  for (const [courtIndex, place] of courts.entries()) {
    const court = scene.areas.find(({ id }) => id === place.featureId);
    assert.ok(court);
    const volleyball = place.id === 'losa-voley';
    const teamSize = volleyball ? 6 : 5;
    const basketball = court.id === coliseumCourtId;
    const play = courtPlay(court.ring, basketball ? 'basquet' : volleyball ? 'voley' : 'fulbito', courtIndex);
    assert.ok(play);
    assert.equal(play.roster.length, 2 * teamSize);
    assert.equal(play.roster.filter(({ team }) => team === 0).length, teamSize);
    assert.equal(play.roster.filter(({ team }) => team === 1).length, teamSize);
    assert.notEqual(play.teams[0].day[0], play.teams[1].day[0]);
    assert.notEqual(play.teams[0].night[0], play.teams[1].night[0]);
    assert.ok(play.players.flat().every((point) => pointInRing(point, court.ring)));
    for (let time = 0; time <= 3600; time += 225) {
      const ball = courtBall(play.ball, time, play.sport);
      assert.ok(pointInRing(ball.position, court.ring));
      assert.ok(ball.height >= (volleyball ? 1.85 : basketball ? 0.28 : 0.3));
      const poses = courtPlayersAt(play, time, ball.position);
      assert.equal(poses.length, 2 * teamSize);
      for (const pose of poses) {
        assert.ok(pointInRing(pose.position, court.ring));
        const alongCoord = (pose.position[0] - play.center[0]) * play.along[0]
          + (pose.position[1] - play.center[1]) * play.along[1];
        const facingDot = pose.tangent[0] * play.along[0] + pose.tangent[1] * play.along[1];
        if (pose.team === 0) {
          assert.ok(alongCoord < 0, `equipo 0 fuera de su mitad: ${alongCoord}`);
          assert.ok(facingDot > 0.5, `equipo 0 debe mirar al rival: ${facingDot}`);
        } else {
          assert.ok(alongCoord > 0, `equipo 1 fuera de su mitad: ${alongCoord}`);
          assert.ok(facingDot < -0.5, `equipo 1 debe mirar al rival: ${facingDot}`);
        }
      }
    }
    const period = basketball ? 7200 : 3600;
    assert.deepEqual(courtBall(play.ball, 0, play.sport), courtBall(play.ball, period, play.sport));
    assert.deepEqual(courtPlayersAt(play, 1200), courtPlayersAt(play, 1200));
    if (basketball) {
      for (const [time, rim] of [[2300, play.ball[2]], [5900, play.ball[5]]] as const) {
        assert.deepEqual(courtBall(play.ball, time, 'basquet'), { position: rim, height: basketRimHeight });
      }
    }
  }
});

test('el recorrido deportivo evita las huellas y conecta la explanada de llegada con el recojo', () => {
  const obstacleRings = scene.areas.filter(({ kind }) => kind === 'building' || kind === 'court').map(({ ring }) => ring);
  for (const line of sportsWalks) {
    const path = line.map(toWorld);
    for (let distance = 0; distance < routeLength(path); distance += 0.5) {
      const position = samplePath(path, distance)!.position;
      assert.ok(!obstacleRings.some((ring) => pointInRing(position, ring)), `${position}`);
    }
  }
  const area = scene.arrivalArea;
  const destination = area.reduce<Point>(([x, y], point) => [x + point[0] / 4, y + point[1] / 4], [0, 0]);
  const other: Point = [(destination[0] + area[0][0]) / 2, (destination[1] + area[0][1]) / 2];
  const network = explorationNetwork(scene);
  const path = explorationRoute(network, toWorld(pickupWalk.at(-1)!), destination, area);
  assert.ok(path && path.length > 2);
  assert.deepEqual(path.at(-1), destination);
  assert.deepEqual(explorationRoute(network, destination, other, area), [destination, other]);
  assert.ok(explorationRoute(network, other, toWorld(pickupWalk.at(-1)!), area));
});

test('las cinco canchas rotan y los mismos equipos terminan de subir durante la parada', () => {
  const { bus } = campusTraffic(scene);
  const pickup = prepareSportsPickup(scene, bus);
  assert.ok(pickup);
  const used = new Set<string>();
  const counts = new Set<number>();
  const passengerId = ({ courtId, index }: { courtId: string; index: number }) => `${courtId}-${index}`;
  for (const [index, { passengers }] of pickup.rounds.entries()) {
    const round = index * bus.period;
    const start = sportsFrame(pickup, round);
    counts.add(start.activeGames.length);
    start.activeGames.forEach(({ court }) => used.add(court.id));
    assert.ok(sportsFrame(pickup, round + 55000).walkers.some(({ state }) => state === 'walking'));
    const waiting = sportsFrame(pickup, round + pickup.arriveAt - 1);
    assert.equal(waiting.activeGames.length, 0);
    assert.equal(waiting.walkers.length, passengers.length);
    assert.ok(waiting.walkers.every(({ state }) => state === 'waiting'));
    assert.deepEqual(waiting.walkers.map(passengerId), passengers.map(({ court, index }) => passengerId({ courtId: court.id, index })));
    const firstBoardsAt = pickup.boardAt + walkingDuration(pickup.boardingLength - passengers[0].slot);
    const boarding = sportsFrame(pickup, round + firstBoardsAt + 1);
    assert.deepEqual(boarding.walkers.map(passengerId), waiting.walkers.slice(1).map(passengerId));
    assert.ok(boarding.walkers.every(({ state }) => state === 'boarding'));
    assert.equal(sportsFrame(pickup, round + bus.period - 1).walkers.length, 0);
    const stopped = shuttleSample(bus, pickup.busClockStart + round + pickup.arriveAt + 1);
    const stillStopped = shuttleSample(bus, pickup.busClockStart + round + bus.period - 1);
    assert.deepEqual(stopped, stillStopped);
    assert.ok(stopped);
    const door = pickup.boardingPath.at(-1)!;
    const [tx, ty] = stopped.tangent;
    const dx = door[0] - stopped.position[0];
    const dy = door[1] - stopped.position[1];
    assert.ok(dx * tx + dy * ty > 0 && dy * tx - dx * ty > 0, 'la fila termina en la puerta delantera derecha');
  }
  assert.deepEqual(counts, new Set([2, 3]));
  assert.equal(used.size, 5);
});

test('los árboles aproximados y el quiosco cerrado quedan libres de vías, edificios y canchas', () => {
  const obstacles = scene.areas.filter(({ kind }) => kind === 'building' || kind === 'court');
  const minStreetDistance = (position: Point) => Math.min(
    ...scene.streets.flatMap((street) =>
      street.points.slice(1).map((end, index) => {
        const near = closestPointOnSegment(position, street.points[index], end);
        return Math.hypot(position[0] - near[0], position[1] - near[1]);
      }),
    ),
  );
  for (const tree of landmarkTrees) {
    const position = toWorld(tree.position);
    assert.ok(scene.trees.some((item) => Math.hypot(item.position[0] - position[0], item.position[1] - position[1]) < 1e-6));
    assert.ok(!obstacles.some(({ ring }) => pointInRing(position, ring)));
    assert.ok(minStreetDistance(position) > 4.5);
  }
  const kiosk = toWorld(closedKiosk.position);
  assert.ok(pointInRing(kiosk, scene.coverage));
  assert.ok(!obstacles.some(({ ring }) => pointInRing(kiosk, ring)));
  assert.ok(minStreetDistance(kiosk) > 5);
  assert.ok(!places.some(({ id, name }) => /quiosco|kiosco/i.test(`${id} ${name}`)));
});

test('las huellas que en campo son dos edificios se dibujan por partes separadas', () => {
  const minDistance = (a: readonly Point[], b: readonly Point[]) => Math.min(...a.flatMap((point) =>
    b.map((end, index) => {
      const near = closestPointOnSegment(point, b.at(index - 1) ?? end, end);
      return Math.hypot(point[0] - near[0], point[1] - near[1]);
    })));
  for (const [id, parts] of Object.entries(splitBuildings)) {
    const drawn = scene.areas.filter((area) => area.id === id);
    assert.equal(drawn.length, parts?.length);
    assert.equal(drawn.length, 2);
    const [west, east] = drawn;
    assert.equal(west.height, east.height);
    assert.ok(west.ring.every((point) => !pointInRing(point, east.ring)));
    assert.ok(east.ring.every((point) => !pointInRing(point, west.ring)));
    // El paso entre ambos mide lo mismo que el sendero paralelo con su bordillo (~3,1 m).
    const gap = Math.min(minDistance(west.ring, east.ring), minDistance(east.ring, west.ring));
    assert.ok(gap > 2.9 && gap < 3.3, `${id}: ${gap}`);
    const source = features.find((feature) => feature.id === id);
    assert.ok(source?.geometry.type === 'Polygon');
    const xs = source.geometry.coordinates[0].map((point) => toWorld(point)[0]);
    const ys = source.geometry.coordinates[0].map((point) => toWorld(point)[1]);
    assert.ok(drawn.every(({ ring }) => ring.every(([x, y]) => x >= Math.min(...xs) - 1e-6 && x <= Math.max(...xs) + 1e-6
      && y >= Math.min(...ys) - 1e-6 && y <= Math.max(...ys) + 1e-6)));
  }
});

test('los arbustos del sendero y el quiosco pequeño no pisan edificios ni el sendero', () => {
  const buildings = scene.areas.filter(({ kind }) => kind === 'building');
  const footway = scene.streets.find(({ id }) => id === 'osm-way-1209870876');
  assert.ok(footway);
  const pathDistance = ([x, y]: Point) => Math.min(...footway.points.slice(1).map((end, index) => {
    const near = closestPointOnSegment([x, y], footway.points[index], end);
    return Math.hypot(x - near[0], y - near[1]);
  }));
  // Los pasos se pintan como senderos, separados de las vías OSM y del minimapa.
  const passages = scene.passages.filter(({ id }) => /^paso-\d+$/.test(id));
  assert.equal(passages.length, buildingPassages.length + parkPaths.length);
  assert.ok(scene.passages.every((passage) => !scene.streets.includes(passage) && !scene.mapStreets.includes(passage)));
  assert.ok(scene.passages.every(({ id }) => !scene.streets.some((street) => street.id === id)));
  const passageDistance = (point: Point) => Math.min(...passages.map(({ points: [a, b] }) => {
    const near = closestPointOnSegment(point, a, b);
    return Math.hypot(point[0] - near[0], point[1] - near[1]);
  }));
  for (const [index, plant] of scene.walkway.entries()) {
    assert.ok(plant.shrub);
    assert.ok(pointInRing(plant.position, scene.coverage));
    assert.ok(!buildings.some(({ ring }) => pointInRing(plant.position, ring)));
    assert.ok(passageDistance(plant.position) > 2);
    if (index < walkwayPlants.length) assert.ok(pathDistance(plant.position) > 2);
  }
  // Arbustos al borde del sendero norte–sur frente a 708346936, 708346935 y 708346934.
  const footwayNS = scene.streets.find(({ id }) => id === 'osm-way-1209870877');
  assert.ok(footwayNS);
  const hedges = scene.walkway.slice(walkwayPlants.length);
  assert.ok(hedges.length >= 10, `${hedges.length}`);
  const [first, , , last] = footwayNS.points;
  const northSouth = footwayNS.points.slice(0, 4);
  for (const { position } of hedges) {
    // Al borde del tramo norte–sur, a 2,2 m del eje, y sin pisar otras vías.
    const axis = Math.min(...northSouth.slice(1).map((end, index) => {
      const near = closestPointOnSegment(position, northSouth[index], end);
      return Math.hypot(position[0] - near[0], position[1] - near[1]);
    }));
    assert.ok(Math.abs(axis - 2.2) < 0.05, `${axis}`);
    assert.ok(position[1] > Math.min(first[1], last[1]) && position[1] < Math.max(first[1], last[1]));
    const others = scene.streets.filter((street) => street !== footwayNS);
    assert.ok(others.every((street) => street.points.slice(1).every((end, index) => {
      const near = closestPointOnSegment(position, street.points[index], end);
      return Math.hypot(position[0] - near[0], position[1] - near[1]) > 2.5;
    })));
  }
  for (const id of ['osm-way-708346936', 'osm-way-708346935', 'osm-way-708346934', 'osm-way-1209870935']) {
    const rings = scene.areas.filter((area) => area.id === id).map(({ ring }) => ring);
    assert.ok(hedges.some(({ position }) => rings.some((ring) => ring.some(([x, y]) => Math.hypot(x - position[0], y - position[1]) < 8))), id);
  }
  const kiosk = toWorld(walkwayKiosk.position);
  assert.ok(pointInRing(kiosk, scene.coverage));
  assert.ok(!buildings.some(({ ring }) => pointInRing(kiosk, ring)));
  const streetDistance = Math.min(...scene.streets.flatMap((street) => street.points.slice(1).map((end, index) => {
    const near = closestPointOnSegment(kiosk, street.points[index], end);
    return Math.hypot(kiosk[0] - near[0], kiosk[1] - near[1]);
  })));
  assert.ok(streetDistance > 5);
});

test('los arbustos junto a una fachada se pintan detrás o delante según el lado, no por el centroide', () => {
  const ordered = (turn: number) => scene.areas.filter((area) => area.kind === 'building' && isDrawn(area, scene))
    .map((area) => {
      const [x, y] = area.ring.reduce(([sx, sy], [px, py]) => [sx + px / area.ring.length, sy + py / area.ring.length], [0, 0]);
      return { area, depth: project([x, y], turn)[1] };
    })
    .sort((a, b) => a.depth - b.depth).map(({ area }) => area);
  // Arbusto a 1 m al sur de la mitad este de 708346936: delante a 0°, detrás a 180°.
  const plant = toWorld(walkwayPlants[5].position);
  const eastHalf = scene.areas.filter(({ id }) => id === 'osm-way-708346936')[1];
  for (const [turn, inFront] of [[0, true], [4, false]] as const) {
    const buildings = ordered(turn);
    const [x, y] = project(plant, turn);
    const [slot] = propSlots(buildings.map(({ ring }) => ring.map((point) => project(point, turn))), [{ x, y, radius: 1 }]);
    const index = buildings.indexOf(eastHalf);
    assert.ok(index >= 0);
    assert.equal(slot > index, inFront, `giro ${turn}`);
  }
});

test('el parque frente a la Biblioteca tiene caminos en cruz, el altar en el cruce y el bebedero sin edificio', () => {
  const park = scene.areas.find(({ id }) => id === 'osm-way-1582400545');
  assert.ok(park);
  const distance = (point: Point, points: readonly Point[]) => Math.min(...points.slice(1).map((end, index) => {
    const near = closestPointOnSegment(point, points[index], end);
    return Math.hypot(point[0] - near[0], point[1] - near[1]);
  }));
  const paths = scene.passages.filter(({ id }) => /^paso-\d+$/.test(id)).slice(buildingPassages.length);
  assert.equal(paths.length, 3);
  // Los caminos quedan dentro del parque (hasta 2 m fuera de su borde) y no entran en los recorridos.
  for (const { points } of paths) {
    assert.ok(points.every((point) => pointInRing(point, park.ring) || distance(point, [...park.ring, park.ring[0]]) < 2));
    assert.ok(!scene.streets.some((street) => street.points === points));
  }
  const shrine = toWorld(virginShrine.position);
  assert.ok(pointInRing(shrine, park.ring));
  assert.ok(paths.filter(({ points }) => distance(shrine, points) < 0.5).length >= 2);
  assert.equal(scene.patches.length, 1);
  assert.ok(pointInRing(shrine, scene.patches[0]));
  // Ningún árbol del parque queda sobre los caminos ni la explanada del altar.
  for (const tree of scene.trees.filter(({ position }) => pointInRing(position, park.ring))) {
    assert.ok(Math.hypot(tree.position[0] - shrine[0], tree.position[1] - shrine[1]) > 10);
    assert.ok(paths.every(({ points }) => distance(tree.position, points) > 3.5));
  }
  // La huella con toldo ya no se dibuja; el bebedero queda en su extremo oeste, al final del camino del borde este.
  for (const id of Object.keys(removedBuildings)) assert.ok(!scene.areas.some((area) => area.id === id));
  const source = features.find(({ id }) => id === 'osm-way-1209870977');
  assert.ok(source?.geometry.type === 'Polygon');
  const fountain = toWorld(drinkingFountain.position);
  assert.ok(pointInRing(fountain, source.geometry.coordinates[0].map((point) => toWorld(point))));
  assert.ok(distance(fountain, paths[2].points) < 5);
  assert.ok(!scene.areas.some(({ kind, ring }) => kind === 'building' && pointInRing(fountain, ring)));
});
