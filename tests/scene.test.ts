import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CampusFeature, Place, Point } from '../src/domain/campus.ts';
import {
  armsPlaza, bruningMuseum, buildingArt, buildingPassages, busGate, childrenPark, closedKiosk, coliseumCourtId, drinkingFountain, entrance, landmarkTrees, parkPaths,
  hospitalBelen, posgradoGate, removedBuildings, sanPedroTemple, splitBuildings, sportsWalks, virginShrine, walkwayKiosk, walkwayPlants,
} from '../src/data/landmarks.ts';
import { extendDirectory } from '../src/data/huellas-identificadas.ts';
import { fieldBuildings, fieldGroves, fieldUrban } from '../src/data/levantamiento.ts';
import { hospitalFrame } from '../src/map/cityServices.ts';
import { modelPolygons } from '../src/map/models.ts';
import {
  isStairExposed, pavilionBays, pavilionExposedWing, pavilionGallerySpec, stairFootprint, stairPointAt, toLocal, toPlan,
} from '../src/map/pavilion.ts';
import { createNeighborhood, facadeColors, houseHull, ringsOverlap } from '../src/map/neighborhood.ts';
import { closestPointOnSegment, pointInRing, project, toWorld } from '../src/map/projection.ts';
import { preparePavilionPeople } from '../src/map/pavilionPeople.ts';
import { campusRoute, notableGap } from '../src/map/route.ts';
import {
  bitmapFrame, buildingSilhouettes, busGateModel, createScene, isDrawn, isOccludedByOtherBuildings, orderWallFaces,
  paintPavilionBayOverlay, paintPavilionForeground, pavilionAreas, pavilionForegroundBounds, pavilionOwnOccluders, posgradoGateModel,
  armsPlazaWalks, coversKeyPlace, projectTrees, propSlots, sceneDrawOrder, veilAlpha, wallFacing,
} from '../src/map/scene.ts';
import { basketRimHeight, courtBall, courtPlay, courtPlayersAt } from '../src/map/sports.ts';
import { prepareSportsPickup, sportsFrame } from '../src/map/sportsPickup.ts';
import { routeLength, samplePath, shuttleSample } from '../src/map/sprites.ts';
import { campusTraffic, walkingDuration } from '../src/map/traffic.ts';
import { framePoint, museumFrame } from '../src/map/urbanLandmarks.ts';
import { BASE_WIND_DIRECTION } from '../src/map/weather.ts';

const { features }: { features: CampusFeature[] } = JSON.parse(
  readFileSync(new URL('../src/data/campus.geojson', import.meta.url), 'utf8'),
);
const places: Place[] = JSON.parse(readFileSync(new URL('../src/data/places.json', import.meta.url), 'utf8'));
const campus = features.find((feature) => feature.properties.kind === 'campus');
if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
const scene = createScene(features, campus.geometry.coordinates[0]);

test('la Plaza del Saber separa el anillo peatonal y la calzada perimetral', () => {
  assert.ok(scene.plaza);
  const { path, perimeter, center } = scene.plaza;
  assert.deepEqual(path[0], path.at(-1));
  assert.ok(pointInRing(center, path));
  assert.ok(scene.mapStreets.some(({ points }) => points === path));
  assert.ok(scene.mapStreets.some(({ points, kind }) => points === perimeter && kind === 'road'));
  assert.ok(scene.streets.some(({ points }) => points === perimeter));
  const plazaPin = places.find(({ id }) => id === 'plaza-del-saber')?.position;
  assert.ok(plazaPin);
  assert.deepEqual(center, toWorld(plazaPin));
  assert.equal(scene.trees.filter(({ palm, position }) => palm && pointInRing(position, path)).length, 6);
});

test('el jardín de Veterinaria deja libres la vereda y el ingreso bajo el panel ocre', () => {
  const garden = scene.areas.find(({ id }) => id === 'jardin-veterinaria')!;
  const plants = scene.trees.filter(({ position }) => pointInRing(position, garden.ring));
  assert.equal(plants.length, 10);
  assert.equal(plants.filter(({ palm }) => palm).length, 1);
  assert.equal(plants.filter(({ red }) => red).length, 4);
  for (const { position } of plants) {
    assert.ok(pointInRing(position, scene.coverage));
    assert.ok(!scene.areas.some(({ kind, ring }) => kind === 'building' && pointInRing(position, ring)));
    for (const path of scene.passages.filter(({ id }) => id.endsWith('-veterinaria'))) {
      assert.ok(distance(position, path.points) > 1.5);
    }
  }
});

const distance = (point: Point, points: readonly Point[]) => Math.min(...points.slice(1).map((end, index) => {
  const near = closestPointOnSegment(point, points[index], end);
  return Math.hypot(point[0] - near[0], point[1] - near[1]);
}));

test('el jardín de Medicina separa el busto, el quiosco y los árboles de las vías', () => {
  assert.ok(scene.medicine);
  const garden = scene.areas.find(({ id }) => id === 'jardin-medicina');
  assert.ok(garden);
  const plants = scene.trees.filter(({ position }) => pointInRing(position, garden.ring));
  assert.equal(plants.length, 12);
  assert.equal(plants.filter(({ palm }) => palm).length, 4);
  const { kiosk, bust } = scene.medicine;
  assert.ok(pointInRing(kiosk, garden.ring) && pointInRing(bust, garden.ring));
  for (const point of [kiosk, bust, ...plants.map(({ position }) => position)]) {
    assert.ok(!scene.areas.some(({ kind, ring }) => kind === 'building' && pointInRing(point, ring)));
    for (const street of [...scene.mapStreets, ...scene.passages]) {
      const margin = point === bust ? 4.6 : point === kiosk ? 3.9 : 2;
      assert.ok(distance(point, street.points) > margin, street.id);
    }
  }
  assert.equal(places.find(({ id }) => id === 'decanato-medicina-humana')?.featureId, 'osm-way-1209870909');
});

test('el patio entre los pabellones 1 y 2 mantiene libres las escaleras y los senderos', () => {
  const { courtyard } = scene;
  assert.ok(courtyard);
  assert.equal(courtyard.benches.length, 6);
  assert.equal(courtyard.trees.length, 3);
  const obstacles = scene.areas.filter(({ kind }) => kind === 'building').map(({ ring }) => ring);
  for (const { layout } of pavilionAreas(scene)) {
    for (const stair of layout.stairs) obstacles.push(stairFootprint(layout, stair));
  }
  for (const { position } of courtyard.trees) assert.ok(pointInRing(position, courtyard.bed));
  const furniture = [...courtyard.benches.map(({ position }) => position), courtyard.lamp];
  for (const point of furniture) assert.ok(!pointInRing(point, courtyard.bed));
  for (const point of [...furniture, ...courtyard.trees.map(({ position }) => position)]) {
    assert.ok(pointInRing(point, courtyard.paving));
    assert.ok(!obstacles.some((ring) => pointInRing(point, ring)));
    assert.ok(scene.streets.every(({ points }) => distance(point, points) > 1.55));
  }
});

test('los paseos ambientales se mantienen fuera de la calzada, incluso en los extremos', () => {
  const roads = scene.mapStreets.filter(({ kind }) => kind === 'road');
  const { pedestrians } = campusTraffic(scene);
  assert.equal(pedestrians.length, 9);
  for (const { id, route } of pedestrians) {
    assert.ok(route && routeLength(route) > 20, id);
    const length = routeLength(route);
    for (let step = 0; step <= Math.ceil(length); step++) {
      const point = samplePath(route, Math.min(step, length))!.position;
      for (const road of roads) {
        const margin = ['primary', 'secondary', 'trunk', 'tertiary'].includes(road.highway) ? 7 : 4.5;
        assert.ok(distance(point, road.points) > margin, `${id} sobre ${road.id} a ${step} m`);
      }
    }
  }
});

test('los estudiantes de los pabellones solo pisan la calzada en los dos cruces de la plaza', () => {
  const roads = scene.mapStreets.filter(({ kind }) => kind === 'road');
  const routes = new Set(preparePavilionPeople(scene).actors.map(({ route }) => route));
  assert.equal(routes.size, 8);
  for (const route of routes) {
    const crossed = new Set<number>();
    const length = routeLength(route);
    for (let step = 0; step <= length; step++) {
      const point = samplePath(route, step)!.position;
      for (const road of roads) {
        if (distance(point, road.points) >= 3.85) continue;
        assert.equal(road.id, 'osm-way-369938579');
        const crossing = scene.crossings.findIndex((line) => distance(point, line) < 1.5);
        assert.ok(crossing >= 0, `Fuera del cruce en ${point}`);
        crossed.add(crossing);
      }
    }
    assert.equal(crossed.size, 2);
  }
});

test('las copas conservan la posición de sus árboles y se ordenan por profundidad en los ocho giros', () => {
  for (let turn = 0; turn < 8; turn++) {
    const trees = projectTrees(scene.trees, turn);
    assert.equal(trees.length, scene.trees.length);
    trees.forEach((tree, index) => {
      assert.deepEqual([tree.x, tree.y], project(tree.position, turn));
      if (tree.pine) assert.equal(tree.canopy.length, 6);
      else if (tree.palm) assert.equal(tree.canopy.length, 7);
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

test('cada lugar del campus tiene un recorrido a pie desde las dos puertas y dice cuánto falta', () => {
  const directory = extendDirectory(places, features);
  const far: string[] = [];
  for (const { id, position, outsideCampus } of directory) {
    if (!position || outsideCampus || id === 'entrada-juan-xxiii') continue;
    for (const gate of [entrance, posgradoGate.position]) {
      const route = campusRoute(scene, toWorld(gate), toWorld(position), 'walking');
      assert.ok(route, id);
      const [x, y] = route.points[route.points.length - 1];
      const [px, py] = toWorld(position);
      assert.ok(Math.abs(route.gap - Math.hypot(px - x, py - y)) < 1e-6);
      if (gate === entrance && route.gap >= notableGap) far.push(id);
    }
  }
  // Los tres lugares sin un camino cercano en OSM: el visor avisa los metros que faltan.
  assert.deepEqual(far.sort(), ['bienestar-universitario', 'edificio-h036', 'losa-2']);
});

test('los jugadores y la pelota permanecen dentro de las cinco canchas', () => {
  const courts = places.filter(({ id, featureId }) => featureId && id !== 'losa-danzas-plaza-saber' && (id.startsWith('losa-') || id === 'coliseo-deportivo'));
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

test('el recorrido deportivo y la explanada de llegada dejan libres las huellas', () => {
  const obstacleRings = scene.areas.filter(({ kind }) => kind === 'building' || kind === 'court').map(({ ring }) => ring);
  for (const line of sportsWalks) {
    const path = line.map(toWorld);
    for (let distance = 0; distance < routeLength(path); distance += 0.5) {
      const position = samplePath(path, distance)!.position;
      assert.ok(!obstacleRings.some((ring) => pointInRing(position, ring)), `${position}`);
    }
  }
  const area = scene.arrivalArea;
  const center = area.reduce<Point>(([x, y], point) => [x + point[0] / 4, y + point[1] / 4], [0, 0]);
  assert.ok(pointInRing(center, scene.coverage));
  assert.ok(!obstacleRings.some((ring) => pointInRing(center, ring)));
  assert.ok(scene.passages.some(({ points }) => points.filter(([east, south]) => area.some(([x, y]) => x === east && y === south)).length >= 2));
});

test('de noche no hay partidos ni jugadores camino al bus, con cualquier clima', () => {
  const { bus } = campusTraffic(scene);
  const pickup = prepareSportsPickup(scene, bus);
  assert.ok(pickup);
  assert.ok(sportsFrame(pickup, 0, 'despejado', 'day').activeGames.length > 0);
  for (const weather of ['despejado', 'nublado', 'garua', 'lluvia', 'ventarron'] as const) {
    for (let elapsed = 0; elapsed < bus.period * pickup.rounds.length; elapsed += 5000) {
      const { activeGames, walkers } = sportsFrame(pickup, elapsed, weather, 'night');
      assert.deepEqual([activeGames.length, walkers.length], [0, 0], `${weather}, ${elapsed} ms`);
    }
  }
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
  assert.ok(!places.some(({ position }) => position && Math.hypot(
    toWorld(position)[0] - kiosk[0], toWorld(position)[1] - kiosk[1],
  ) < 1));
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

test('las portadas de Posgrado y del acceso sur de buses dejan libres sus calzadas y se proyectan en los ocho giros', () => {
  const buildings = scene.areas.filter(({ kind }) => kind === 'building');
  const drawnBuildings = buildings.filter((area) => isDrawn(area, scene));
  const posgradoDay = posgradoGateModel('day');
  const posgradoNight = posgradoGateModel('night');
  const busDay = busGateModel('day');
  const busNight = busGateModel('night');

  // Ningún bloque de las portadas invade una huella de edificio.
  for (const [gate, model] of [[posgradoGate, posgradoDay], [busGate, busDay]] as const) {
    const [gx, gy] = toWorld(gate.position);
    const [tx, ty] = gate.tangent;
    for (const block of model.blocks) {
      for (const u of block.u) {
        for (const v of block.v) {
          const corner: Point = [gx + u * tx - v * ty, gy + u * ty + v * tx];
          assert.ok(!buildings.some(({ ring }) => pointInRing(corner, ring)), `colisión en (${u}, ${v})`);
        }
      }
    }
  }

  // Puerta de Posgrado: pista vehicular libre en v ∈ [+0.25, +5.75] bajo z = 4.3, letrero frontal y remate ocre más alto.
  assert.ok(posgradoDay.blocks.every((block) => block.v[1] <= 0.25 || block.v[0] >= 5.75 || block.z[0] >= 4.3));
  assert.ok(posgradoDay.blocks.some((block) => block.layer === 2 && (block.decals?.filter(({ face }) => face === 'front').length ?? 0) >= 4));
  assert.ok(posgradoDay.blocks.some((block) => block.layer === 3 && block.z[1] > 6));
  assert.notEqual(JSON.stringify(posgradoDay), JSON.stringify(posgradoNight));

  // Acceso sur de buses: paso libre en v ∈ [-4.0, +4.0] hasta al menos z = 4.5, torreón con escudo UNPRG y caseta en -v.
  assert.ok(busDay.blocks.every((block) => block.v[1] <= -4.0 || block.v[0] >= 4.0 || block.z[0] >= 4.5));
  assert.ok(busDay.blocks.some((block) => block.z[1] >= 7 && block.v[1] <= -4 && (block.decals?.some(({ face }) => face === 'front') ?? false)));
  assert.ok(busDay.blocks.some((block) => block.v[1] <= -5.5 && block.z[1] < 3.5));
  assert.notEqual(JSON.stringify(busDay), JSON.stringify(busNight));

  // Ambos modelos proyectan polígonos válidos en día/noche y en los 8 giros de cámara.
  for (const [gate, models] of [
    [posgradoGate, [posgradoDay, posgradoNight]],
    [busGate, [busDay, busNight]],
  ] as const) {
    const world = toWorld(gate.position);
    for (const model of models) {
      for (let turn = 0; turn < 8; turn++) {
        const [x, y] = project(world, turn);
        const polygons = modelPolygons(model, { x, y, scale: 1, turn, tangent: gate.tangent });
        assert.ok(polygons.length > 20);
        assert.ok(polygons.every(({ points }) => points.every(([px, py]) => Number.isFinite(px) && Number.isFinite(py))));
      }
    }
  }

  // Orden de pintado frente a los edificios inmediatos en giros opuestos (0 y 4).
  const orderedAt = (turn: number) => drawnBuildings.slice().sort((a, b) => {
    const ca = a.ring.reduce(([sx, sy], [px, py]) => [sx + px / a.ring.length, sy + py / a.ring.length], [0, 0]);
    const cb = b.ring.reduce(([sx, sy], [px, py]) => [sx + px / b.ring.length, sy + py / b.ring.length], [0, 0]);
    return project(ca, turn)[1] - project(cb, turn)[1];
  });
  const gateSlot = (gate: typeof posgradoGate, model: typeof posgradoDay, turn: number) => {
    const ordered = orderedAt(turn);
    const world = toWorld(gate.position);
    const [x, y] = project(world, turn);
    const [tx, ty] = gate.tangent;
    const [lx] = project([world[0] - model.footprint.v[0] * ty, world[1] + model.footprint.v[0] * tx], turn);
    const [rx] = project([world[0] - model.footprint.v[1] * ty, world[1] + model.footprint.v[1] * tx], turn);
    const [slot] = propSlots(ordered.map(({ ring }) => ring.map((point) => project(point, turn))), [{ x, y, radius: Math.max(2, Math.abs(rx - lx) / 2) }]);
    return { ordered, slot };
  };
  const posgrado0 = gateSlot(posgradoGate, posgradoDay, 0);
  assert.ok(posgrado0.slot > posgrado0.ordered.findIndex(({ id }) => id === 'osm-way-708346947'));
  assert.ok(posgrado0.slot <= posgrado0.ordered.findIndex(({ id }) => id === 'osm-way-708346953'));
  const posgrado4 = gateSlot(posgradoGate, posgradoDay, 4);
  assert.ok(posgrado4.slot <= posgrado4.ordered.findIndex(({ id }) => id === 'osm-way-708346947'));
  assert.ok(posgrado4.slot > posgrado4.ordered.findIndex(({ id }) => id === 'osm-way-708346953'));
  const bus0 = gateSlot(busGate, busDay, 0);
  assert.ok(bus0.slot > bus0.ordered.findIndex(({ id }) => id === 'osm-way-708346952'));
  const bus4 = gateSlot(busGate, busDay, 4);
  assert.ok(bus4.slot <= bus4.ordered.findIndex(({ id }) => id === 'osm-way-708346952'));
});

test('el orden unificado de escena y fachadas cóncavas evita oclusiones invertidas en los ocho giros', () => {
  const drawnBuildings = scene.areas.filter((area) => area.kind === 'building' && isDrawn(area, scene));
  const yAtX = (ring: readonly Point[], x: number) => {
    const ys: number[] = [];
    for (let index = 0; index < ring.length; index++) {
      const [ax, ay] = ring[index];
      const [bx, by] = ring[(index + 1) % ring.length];
      if ((ax > x) !== (bx > x)) ys.push(ay + (by - ay) * (x - ax) / (bx - ax));
    }
    return ys;
  };

  for (let turn = 0; turn < 8; turn++) {
    // Ningún edificio cóncavo pinta una fachada trasera por encima de una delantera.
    for (const area of drawnBuildings) {
      const base = area.ring.map((point) => project(point, turn));
      const signedArea = base.reduce((sum, [x, y], index) => {
        const [nx, ny] = base[(index + 1) % base.length];
        return sum + x * ny - y * nx;
      }, 0);
      const faces = orderWallFaces(base, signedArea).map((index) => ({
        index, a: base[index], b: base[(index + 1) % base.length],
      }));
      for (let i = 0; i < faces.length; i++) {
        for (let j = i + 1; j < faces.length; j++) {
          const x0 = Math.max(Math.min(faces[i].a[0], faces[i].b[0]), Math.min(faces[j].a[0], faces[j].b[0]));
          const x1 = Math.min(Math.max(faces[i].a[0], faces[i].b[0]), Math.max(faces[j].a[0], faces[j].b[0]));
          if (x1 <= x0 + 0.1) continue;
          const mid = (x0 + x1) / 2;
          const yi = faces[i].a[1] + (faces[i].b[1] - faces[i].a[1]) * (mid - faces[i].a[0]) / (faces[i].b[0] - faces[i].a[0]);
          const yj = faces[j].a[1] + (faces[j].b[1] - faces[j].a[1]) * (mid - faces[j].a[0]) / (faces[j].b[0] - faces[j].a[0]);
          assert.ok(yi <= yj + 0.2, `fachada invertida en ${area.id} giro ${turn}: ${faces[i].index} antes de ${faces[j].index}`);
        }
      }
    }

    const trees = projectTrees(scene.trees, turn);
    const ordered = sceneDrawOrder(scene, turn, 'day', trees);
    assert.equal(ordered.filter(({ id }) => id.startsWith('patio-bench-')).length, 6);
    assert.equal(ordered.filter(({ id }) => id === 'patio-lamp').length, 1);
    assert.equal(ordered.filter(({ id }) => id === 'closed-kiosk').length, 1);
    assert.equal(ordered.filter(({ id }) => id === 'walkway-kiosk').length, 1);
    for (const id of ['medicine-bust', 'copy-kiosk', 'courtyard-shrine', 'virgin-shrine', 'bus-stop', 'coliseum', 'practice-wall', 'posgrado-gate', 'bus-gate', 'entrance']) {
      assert.equal(ordered.filter((item) => item.id === id).length, 1, `${id} giro ${turn}`);
    }

    // Ningún edificio o árbol con solapamiento en pantalla queda invertido respecto a otro.
    for (let i = 0; i < ordered.length; i++) {
      const a = ordered[i];
      for (let j = i + 1; j < ordered.length; j++) {
        const b = ordered[j];
        if (a.screenBox[1] < b.screenBox[0] || b.screenBox[1] < a.screenBox[0]
          || a.screenBox[3] < b.screenBox[2] || b.screenBox[3] < a.screenBox[2]) continue;
        if (a.base.length === 1 && b.base.length >= 3) {
          const [tx, ty] = a.base[0];
          const ys = yAtX(b.base, tx);
          if (ys.length) assert.ok(ty <= Math.max(...ys) + 0.15, `árbol ${a.id} tapado por ${b.id} en giro ${turn}`);
        } else if (b.base.length === 1 && a.base.length >= 3) {
          const [tx, ty] = b.base[0];
          const ys = yAtX(a.base, tx);
          if (ys.length) assert.ok(ty >= Math.min(...ys) - 0.15, `árbol ${b.id} sobre ${a.id} en giro ${turn}`);
        } else if (a.id.startsWith('osm-way-') && b.id.startsWith('osm-way-')) {
          const x0 = Math.max(Math.min(...a.base.map(([x]) => x)), Math.min(...b.base.map(([x]) => x)));
          const x1 = Math.min(Math.max(...a.base.map(([x]) => x)), Math.max(...b.base.map(([x]) => x)));
          if (x1 <= x0 + 0.2) continue;
          let aInFront = false;
          let bInFront = false;
          for (let step = 1; step <= 7; step++) {
            const x = x0 + (x1 - x0) * step / 8;
            const ysA = yAtX(a.base, x);
            const ysB = yAtX(b.base, x);
            if (!ysA.length || !ysB.length) continue;
            if (Math.min(...ysA) > Math.max(...ysB) + 0.15) aInFront = true;
            if (Math.min(...ysB) > Math.max(...ysA) + 0.15) bInFront = true;
          }
          assert.ok(!(aInFront && !bInFront), `edificios invertidos en giro ${turn}: ${a.id} antes de ${b.id}`);
        }
      }
    }
  }

  // Regresión explícita en el almacén deportivo (1209870978): en 45° (giro 1) los tres árboles
  // del paradero van delante de la pared y el quiosco cerrado detrás; en 225° (giro 5) se invierte.
  for (const [turn, treesInFront, kioskInFront] of [[1, true, false], [3, false, true], [5, false, true], [7, true, false]] as const) {
    const trees = projectTrees(scene.trees, turn);
    const ordered = sceneDrawOrder(scene, turn, 'day', trees);
    const warehouse = ordered.findIndex(({ id }) => id === 'osm-way-1209870978');
    const kiosk = ordered.findIndex(({ id }) => id === 'closed-kiosk');
    assert.ok(warehouse >= 0 && kiosk >= 0);
    assert.equal(kiosk > warehouse, kioskInFront, `quiosco vs almacén giro ${turn}`);
    for (const landmark of landmarkTrees.slice(0, 3)) {
      const [wx, wy] = toWorld(landmark.position);
      const treeIndex = trees.findIndex(({ position }) => Math.hypot(position[0] - wx, position[1] - wy) < 1e-4);
      assert.ok(treeIndex >= 0);
      const orderIndex = ordered.findIndex(({ id }) => id === `tree:${treeIndex}`);
      assert.equal(orderIndex > warehouse, treesInFront, `árbol ${treeIndex} vs almacén giro ${turn}`);
    }
  }
});

test('las galerías, vanos y escaleras de los cuatro pabellones en Z quedan alineados con los dos pisos reales', () => {
  const pavilions = pavilionAreas(scene);
  assert.deepEqual(
    pavilions.map(({ id }) => id).sort(),
    ['osm-way-708346927', 'osm-way-708346928', 'osm-way-708346929', 'osm-way-708346932'],
  );

  for (const { id, area, layout, height } of pavilions) {
    assert.equal(height, 7.2, id);
    const spec = pavilionGallerySpec(layout, height);
    assert.equal(spec.floorZ, 3.6);
    assert.equal(spec.slabThickness, 0.3);
    assert.equal(spec.railHeight, 0.8);
    assert.equal(spec.openingTop, 6.65);
    assert.equal(spec.floor0OpeningTop, 3.05);
    assert.equal(spec.corridorInset, 0.5);
    assert.equal(spec.pierWidth, 0.34);
    assert.equal(spec.pierSpacing, 4.4);
    assert.ok(spec.northSpan[1] <= layout.neck.start + 0.05 && spec.northSpan[1] - spec.northSpan[0] > 30, id);
    assert.ok(spec.southSpan[0] >= layout.neck.end - 0.05 && spec.southSpan[1] - spec.southSpan[0] > 29, id);

    // `toLocal` es inversa exacta de `toPlan`.
    for (const [u, v] of [[5, 4], [layout.neck.start / 2, layout.neck.north], [spec.southSpan[0] + 3, layout.neck.south + 1]] as const) {
      const world = toPlan(layout, u, v);
      const back = toLocal(layout, world);
      assert.ok(Math.abs(back[0] - u) < 1e-6 && Math.abs(back[1] - v) < 1e-6, `${id}: (${u},${v})`);
    }

    const bays = pavilionBays(layout, height);
    const ids = new Set(bays.map((bay) => bay.id));
    assert.equal(ids.size, bays.length, id);
    for (const wing of ['north', 'south'] as const) {
      const span = wing === 'north' ? spec.northSpan : spec.southSpan;
      const expectedPerFloor = Math.floor((span[1] - span[0]) / spec.pierSpacing);
      for (const floor of [0, 1] as const) {
        const group = bays.filter((bay) => bay.wing === wing && bay.floor === floor);
        assert.equal(group.length, expectedPerFloor, `${id} ${wing} piso ${floor}`);
        for (const [index, bay] of group.entries()) {
          assert.equal(bay.id, `${wing}-${floor}-${index}`);
          assert.equal(bay.outward, wing === 'north' ? 1 : -1);
          assert.equal(bay.z, floor === 0 ? 0 : 3.6);
          assert.ok(Math.abs(bay.walkV - (bay.facadeV - bay.outward * 0.5)) < 1e-9);
          assert.ok(Math.abs(bay.doorV - (bay.facadeV - bay.outward * 0.9)) < 1e-9);
          assert.ok(bay.u >= span[0] + 1 && bay.u <= span[1] - 1);
          assert.ok(pointInRing(toPlan(layout, bay.u, bay.walkV), area.ring), `${id} walkV ${bay.id}`);
          assert.ok(pointInRing(toPlan(layout, bay.u, bay.doorV), area.ring), `${id} doorV ${bay.id}`);
        }
      }
    }

    // Exposición de alas y escaleras en los 8 giros.
    const westExposed: number[] = [];
    const eastExposed: number[] = [];
    for (let turn = 0; turn < 8; turn++) {
      const wing = pavilionExposedWing(layout, turn);
      if (isStairExposed(layout, layout.stairs[0], turn)) {
        westExposed.push(turn);
        assert.equal(wing, 'north', `${id} giro ${turn}`);
      }
      if (isStairExposed(layout, layout.stairs[1], turn)) {
        eastExposed.push(turn);
        assert.equal(wing, 'south', `${id} giro ${turn}`);
      }
    }
    assert.deepEqual(westExposed, [0, 5, 6, 7], id);
    assert.deepEqual(eastExposed, [1, 2, 3, 4], id);

    // Trayectoria sobre cada escalera: continua, unitaria y contenida en su huella.
    for (const stair of layout.stairs) {
      const footprint = stairFootprint(layout, stair);
      const start = stairPointAt(layout, stair, height, 0);
      const mid = stairPointAt(layout, stair, height, 0.5);
      const end = stairPointAt(layout, stair, height, 1);
      assert.equal(start.segment, 'low');
      assert.equal(start.z, 0);
      assert.equal(mid.segment, 'rest');
      assert.ok(Math.abs(mid.z - 1.8) < 1e-6);
      assert.equal(end.segment, 'high');
      assert.ok(Math.abs(end.z - 3.6) < 1e-6);
      let prevZ = -1;
      for (let step = 0; step <= 40; step++) {
        const sample = stairPointAt(layout, stair, height, step / 40);
        assert.ok(sample.z >= prevZ - 1e-9, `${id}: z regresó en ${step}`);
        prevZ = sample.z;
        const norm = Math.hypot(sample.tangent[0], sample.tangent[1]);
        assert.ok(Math.abs(norm - 1) < 1e-6, `${id}: tangente no unitaria ${norm}`);
        const distToEdge = Math.min(...footprint.map((edgeEnd, edgeIndex) => {
          const near = closestPointOnSegment(sample.point, footprint.at(edgeIndex - 1)!, edgeEnd);
          return Math.hypot(sample.point[0] - near[0], sample.point[1] - near[1]);
        }));
        assert.ok(pointInRing(sample.point, footprint) || distToEdge < 1e-4, `${id}: punto fuera de escalera`);
      }
    }
  }
});

test('oclusión de otros edificios y capas frontales de pabellón funcionan en los ocho giros', () => {
  const pavilions = pavilionAreas(scene);
  const p1 = pavilions.find(({ id }) => id === 'osm-way-708346927')!;
  const p2 = pavilions.find(({ id }) => id === 'osm-way-708346929')!;
  const p1Bay = pavilionBays(p1.layout, p1.height).find((bay) => bay.wing === 'north' && bay.floor === 1)!;
  const p1Walk = toPlan(p1.layout, p1Bay.u, p1Bay.walkV);
  const silhouettes0 = buildingSilhouettes(scene, 0);
  // El propio pabellón nunca ocluye a una persona dentro de su galería.
  assert.equal(isOccludedByOtherBuildings(p1Walk, 0, silhouettes0, p1.id, project(p1Walk, 0)[1], p1Bay.z), false);
  // En giro 1 (cámara al este mirando al oeste), Pabellón 1 está delante de Pabellón 2.
  const silhouettes1 = buildingSilhouettes(scene, 1);
  const p2Center = p2.area.ring.reduce<Point>(([sx, sy], [px, py]) => [sx + px / p2.area.ring.length, sy + py / p2.area.ring.length], [0, 0]);
  const p1Entry = silhouettes1.find((item) => item.id === p1.id)!;
  const p2Entry = silhouettes1.find((item) => item.id === p2.id)!;
  assert.ok(p1Entry.maxBaseY > p2Entry.depth);
  // Un edificio estrictamente detrás no debe ocultar al edificio delantero aunque su techo sea más alto.
  assert.equal(isOccludedByOtherBuildings(p1Walk, 1, [p2Entry], p1.id, project(p1Walk, 1)[1], p1Bay.z), false);
  // Una persona detrás de P2 queda ocluida por P2; delante de su base más cercana, no.
  const otherP2 = { ...p2Entry, id: 'otro' };
  assert.equal(isOccludedByOtherBuildings(p2Center, 1, [otherP2], p1.id, p2Entry.depth - 50, 0), true);
  assert.equal(isOccludedByOtherBuildings(p2Center, 1, [otherP2], p1.id, p2Entry.maxBaseY + 10, 0), false);

  const mockContext = () => {
    const coords: number[] = [];
    const strokesColors: string[] = [];
    let fills = 0;
    let strokes = 0;
    const ctx = {
      fillStyle: '', strokeStyle: '', lineWidth: 0, lineCap: 'round',
      save() {}, restore() {},
      beginPath() {}, closePath() {},
      moveTo(x: number, y: number) { coords.push(x, y); },
      lineTo(x: number, y: number) { coords.push(x, y); },
      fill() { fills++; },
      stroke() { strokes++; strokesColors.push(this.strokeStyle); },
    };
    return { ctx: ctx as unknown as CanvasRenderingContext2D, coords, strokesColors, fills: () => fills, strokes: () => strokes };
  };

  // `pavilionOwnOccluders` cubre exactamente los vanos tapados por el cuello/techo del propio pabellón.
  const p1Bays = pavilionBays(p1.layout, p1.height);
  for (const [turn, wing, blocked, clear] of [
    [0, 'north', ['north-0-5', 'north-0-6', 'north-1-6'], ['north-0-0', 'north-0-4', 'north-1-0', 'north-1-5']],
    [4, 'south', ['south-0-0', 'south-0-1', 'south-1-0'], ['south-0-2', 'south-0-6', 'south-1-1', 'south-1-6']],
  ] as const) {
    const occluders = pavilionOwnOccluders(p1.area, p1.layout, wing, turn);
    assert.ok(occluders.length >= 2);
    const covered = (bayId: string) => {
      const bay = p1Bays.find((item) => item.id === bayId)!;
      const world = toPlan(p1.layout, bay.u, bay.facadeV);
      const foot = project(world, turn, bay.z);
      const head = project(world, turn, bay.z + 1.75);
      return occluders.some((polygon) => pointInRing(foot, polygon) || pointInRing(head, polygon));
    };
    for (const id of blocked) assert.equal(covered(id), true, `p1 giro ${turn} ${id} debe quedar recortado`);
    for (const id of clear) assert.equal(covered(id), false, `p1 giro ${turn} ${id} debe quedar visible`);
  }

  const p4 = pavilions.find(({ id }) => id === 'osm-way-708346932')!;
  const p4Bays = pavilionBays(p4.layout, p4.height);
  for (let turn = 0; turn < 8; turn++) {
    for (const theme of ['day', 'night'] as const) {
      const fg = mockContext();
      paintPavilionForeground(fg.ctx, p4.area, p4.layout, p4.height, turn, 2.5, theme, true);
      assert.ok(fg.fills() > 0 && fg.strokes() > 0, `foreground ${theme} giro ${turn}`);
      assert.ok(fg.coords.every(Number.isFinite));
      const gallery = mockContext();
      paintPavilionForeground(gallery.ctx, p4.area, p4.layout, p4.height, turn, 2.5, theme, true, 'gallery');
      assert.ok(gallery.fills() > 0 && gallery.strokes() > 0);
      const stairs = mockContext();
      paintPavilionForeground(stairs.ctx, p4.area, p4.layout, p4.height, turn, 2.5, theme, true, 'stairs');
      assert.ok(stairs.fills() > 0, 'antepecho de la escalera');
      assert.ok(stairs.strokes() > 0);
      // Los pasamanos de escalera no brillan en ámbar de ventana por la noche.
      if (theme === 'night') assert.ok(stairs.strokesColors.every((color) => color !== '#dfaa69'));
    }
    // La caja de `pavilionForegroundBounds` contiene todo el primer plano rasterizado en caché.
    for (const pavilion of pavilions) {
      const bounds = pavilionForegroundBounds(pavilion.area, pavilion.layout, pavilion.height, turn);
      const all = mockContext();
      paintPavilionForeground(all.ctx, pavilion.area, pavilion.layout, pavilion.height, turn, 2.5, 'day', true);
      for (let index = 0; index < all.coords.length; index += 2) {
        const [x, y] = [all.coords[index], all.coords[index + 1]];
        assert.ok(x - 1 >= bounds.left && x + 1 <= bounds.right && y - 1 >= bounds.top && y + 1 <= bounds.bottom,
          `${pavilion.id} giro ${turn}: (${x}, ${y}) fuera de la caja`);
      }
    }
    const allLit = mockContext();
    const noneLit = mockContext();
    paintPavilionBayOverlay(allLit.ctx, p4.area, p4.layout, p4.height, turn, 2.5, new Set(p4Bays.map((bay) => bay.id)));
    paintPavilionBayOverlay(noneLit.ctx, p4.area, p4.layout, p4.height, turn, 2.5, new Set());
    assert.ok(allLit.fills() > 0 && noneLit.fills() > 0);
    assert.ok(allLit.coords.every(Number.isFinite) && noneLit.coords.every(Number.isFinite));
  }
});

test('el Parque Infantil reúne galería, losa, concha y arbolado dentro de su cerco en los ocho giros', () => {
  const { features: urban }: { features: CampusFeature[] } = JSON.parse(
    readFileSync(new URL('../src/data/lambayeque.geojson', import.meta.url), 'utf8'),
  );
  if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
  const city = createScene(features, campus.geometry.coordinates[0], urban);
  const park = city.urbanParks.find(({ id }) => id === 'osm-relation-1338542');
  assert.ok(park && city.childrenParkOrigin);
  const [x, y] = city.childrenParkOrigin;
  const local = ([east, south]: readonly [number, number]): Point => [x + east, y + south];
  // El dibujo del parque se contrae como en `paintUrbanPark`, sin invadir las veredas.
  const fence = park.ring.map(([px, py]): Point => [x + (px - x) * 0.82, y + (py - y) * 0.86]);
  const { rotunda, court, hall, shell } = childrenPark;
  const [ux, uy] = court.axis;
  const courtAt = (u: number, v: number) => local([court.center[0] + u * ux + v * uy, court.center[1] + u * uy - v * ux]);
  const [halfU, halfV] = court.half;
  const courtRing = [courtAt(-halfU, -halfV), courtAt(halfU, -halfV), courtAt(halfU, halfV), courtAt(-halfU, halfV)];
  for (const corner of [...courtRing, local(hall.position), local(shell.position)]) assert.ok(pointInRing(corner, fence));
  const middle = local(rotunda.center);
  const trees = childrenPark.trees.map(({ at }) => local(at));
  for (const tree of trees) {
    assert.ok(pointInRing(tree, fence), `árbol fuera del cerco ${tree}`);
    assert.ok(Math.hypot(tree[0] - middle[0], tree[1] - middle[1]) > rotunda.outer + 1, 'árbol sobre la galería');
    assert.ok(!pointInRing(tree, courtRing), 'árbol sobre la losa');
  }
  assert.ok(trees.every((tree) => city.trees.some(({ position }) => position[0] === tree[0] && position[1] === tree[1])));
  for (let turn = 0; turn < 8; turn++) {
    const ids = sceneDrawOrder(city, turn).map(({ id }) => id);
    for (const id of ['parque-galeria', 'parque-concha', 'parque-esquina']) assert.equal(ids.filter((item) => item === id).length, 1);
  }
});

test('la Plaza de Armas deja libres sus paseos, la explanada y la fuente, y proyecta obeliscos y fuente en los ocho giros', () => {
  const { features: urban }: { features: CampusFeature[] } = JSON.parse(
    readFileSync(new URL('../src/data/lambayeque.geojson', import.meta.url), 'utf8'),
  );
  if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
  const city = createScene(features, campus.geometry.coordinates[0], urban);
  const park = city.urbanParks.find(({ id }) => id === 'osm-relation-1337429');
  assert.ok(park && city.armsPlazaOrigin);
  const [x, y] = city.armsPlazaOrigin;
  const fence = park.ring.map(([px, py]): Point => [(px - x) * 0.82, (py - y) * 0.86]);
  const beds = park.ring.map(([px, py]): Point => [(px - x) * armsPlaza.garden[0], (py - y) * armsPlaza.garden[1]]);
  const walks = armsPlazaWalks(beds);
  assert.equal(walks.length, 4);
  for (const walk of walks) for (const corner of walk) assert.ok(pointInRing(corner, fence), 'paseo fuera de la plaza');
  const [halfX, halfY] = armsPlaza.half;
  const plazaTrees = city.trees.map(({ position }) => [position[0] - x, position[1] - y] as Point)
    .filter(([east, south]) => Math.abs(east) <= halfX + 4 && Math.abs(south) <= halfY + 4);
  assert.equal(plazaTrees.length, armsPlaza.trees.length * 4);
  for (const tree of plazaTrees) {
    assert.ok(pointInRing(tree, beds), `árbol fuera de los jardines ${tree}`);
    assert.ok(Math.hypot(...tree) > armsPlaza.hub + 1, 'árbol sobre la explanada');
    assert.ok(!walks.some((walk) => pointInRing(tree, walk)), `árbol sobre un paseo ${tree}`);
  }
  for (const obelisk of armsPlaza.obelisks) {
    assert.ok(pointInRing([...obelisk] as Point, fence));
    assert.ok(!pointInRing([...obelisk] as Point, beds), 'obelisco fuera de la vereda perimetral');
  }
  for (let turn = 0; turn < 8; turn++) {
    const ids = sceneDrawOrder(city, turn).map(({ id }) => id);
    for (const id of ['plaza-obelisco-0', 'plaza-obelisco-1', 'plaza-obelisco-2', 'plaza-obelisco-3', 'plaza-fuente']) assert.equal(ids.filter((item) => item === id).length, 1);
  }
});

test('la iglesia San Pedro y el Museo Brüning quedan dentro de su lote y se dibujan una vez por volumen en los ocho giros', () => {
  const { features: urban }: { features: CampusFeature[] } = JSON.parse(
    readFileSync(new URL('../src/data/lambayeque.geojson', import.meta.url), 'utf8'),
  );
  if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
  const city = createScene(features, campus.geometry.coordinates[0], [...urban, ...fieldUrban]);
  for (const [id, volumes] of [['osm-way-91235681', 1], ['campo-museo-bruning', 2]] as const) {
    const areas = city.areas.filter((area) => area.id === id);
    const yard = areas.find(({ kind }) => kind === 'green');
    const buildings = areas.filter(({ kind }) => kind === 'building');
    assert.ok(yard && city.urbanParks.includes(yard), id);
    assert.equal(buildings.length, volumes, id);
    for (const { ring } of buildings) for (const corner of ring) assert.ok(pointInRing(corner, yard.ring), `${id} fuera de su lote`);
    // El lote no invade ninguna calzada: queda a más de medio ancho de cada eje.
    for (const corner of yard.ring) for (const { points, highway, kind } of city.mapStreets) {
      if (kind !== 'road') continue;
      const half = ['primary', 'secondary', 'tertiary'].includes(highway) ? 5.5 : 2.75;
      points.slice(1).forEach((point, index) => {
        const [x, y] = closestPointOnSegment(corner, points[index], point);
        assert.ok(Math.hypot(corner[0] - x, corner[1] - y) > half, `${id} sobre una calzada`);
      });
    }
    for (let turn = 0; turn < 8; turn++) {
      assert.equal(sceneDrawOrder(city, turn).filter((item) => item.id === id).length, volumes);
    }
  }
  const [cube, entrance] = city.areas.filter(({ id, kind }) => id === 'campo-museo-bruning' && kind === 'building');
  assert.ok(cube.height > entrance.height * 2);
  const lot = city.areas.find(({ id }) => id === 'campo-museo-bruning')!.ring;
  const trees = bruningMuseum.trees.map(({ at }) => framePoint(museumFrame, at[0], at[1]));
  for (const spot of [...trees, city.museum!.statue]) {
    assert.ok(pointInRing(spot, lot), 'elemento fuera del lote del museo');
    assert.ok(![cube, entrance].some(({ ring }) => pointInRing(spot, ring)), 'elemento sobre el museo');
  }
  for (const { position } of sanPedroTemple.trees) {
    assert.ok(city.trees.some((tree) => tree.position[0] === toWorld(position)[0] && tree.position[1] === toWorld(position)[1]));
  }
});

test('el hospital, el mercado, Metro y el paradero a Chiclayo caben en el mapa y no pisan las calzadas', () => {
  const { features: urban }: { features: CampusFeature[] } = JSON.parse(
    readFileSync(new URL('../src/data/lambayeque.geojson', import.meta.url), 'utf8'),
  );
  if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
  const city = createScene(features, campus.geometry.coordinates[0], [...urban, ...fieldUrban]);
  const [hospitalId, marketId, storeId, stopId] = ['osm-way-704106918', 'osm-way-622445680', 'osm-way-708346905', 'campo-paradero-chiclayo'];
  for (const [id, lots, volumes] of [[hospitalId, 1, 6], [marketId, 1, 5], [storeId, 1, 2], [stopId, 1, 0]] as const) {
    const areas = city.areas.filter((area) => area.id === id);
    const yards = areas.filter(({ kind }) => kind === 'green');
    const buildings = areas.filter(({ kind }) => kind === 'building');
    assert.deepEqual([yards.length, buildings.length], [lots, volumes], id);
    for (const { ring } of buildings) for (const corner of ring) assert.ok(pointInRing(corner, yards[0].ring), `${id} fuera de su lote`);
    buildings.forEach((building, index) => buildings.slice(index + 1).forEach((other) => {
      assert.ok(!building.ring.some((corner) => pointInRing(corner, other.ring)) && !other.ring.some((corner) => pointInRing(corner, building.ring)), `${id}: volúmenes encimados`);
    }));
    // La huella OSM de Metro roza la Panamericana dibujada; ahí solo se comprueban sus volúmenes.
    for (const { ring } of id === storeId ? buildings : areas) for (const corner of ring) for (const { points, highway, kind } of city.mapStreets) {
      if (kind !== 'road') continue;
      const half = ['primary', 'secondary', 'tertiary', 'trunk'].includes(highway) ? 5.5 : 2.75;
      points.slice(1).forEach((point, index) => {
        const [x, y] = closestPointOnSegment(corner, points[index], point);
        assert.ok(Math.hypot(corner[0] - x, corner[1] - y) > half, `${id} sobre una calzada`);
      });
    }
  }
  const lot = city.areas.find(({ id }) => id === hospitalId)!.ring;
  const pavilions = city.areas.filter(({ id, kind }) => id === hospitalId && kind === 'building');
  for (const spot of [...hospitalBelen.trees.map(({ at }) => framePoint(hospitalFrame, at[0], at[1])), city.hospital!.ambulance]) {
    assert.ok(pointInRing(spot, lot), 'elemento fuera del hospital');
    assert.ok(!pavilions.some(({ ring }) => pointInRing(spot, ring)), 'elemento sobre un pabellón');
  }
  for (let turn = 0; turn < 8; turn++) {
    const ids = sceneDrawOrder(city, turn).map(({ id }) => id);
    for (const id of ['hospital-ambulancia', 'paradero-chiclayo', 'paradero-chiclayo-senal', 'paradero-chiclayo-micro']) assert.equal(ids.filter((item) => item === id).length, 1);
    // Todo el entorno entra en el bitmap y el campus conserva su margen.
    const { left, top, width, height } = bitmapFrame(city, turn);
    for (const area of [city.campus, ...city.areas.filter(({ urban: isUrban }) => isUrban)]) {
      for (const [x, y] of area.ring.map((point) => project(point, turn))) {
        assert.ok(x - left >= 25 && left + width - x >= 25 && y - area.height - top >= 12 && top + height - y >= 25, `${area.id} cortado en el giro ${turn}`);
      }
    }
  }
});

test('las casas de las calles caben en el mapa y no pisan calzadas, lotes, el campus ni otras casas', () => {
  const { features: urban }: { features: CampusFeature[] } = JSON.parse(
    readFileSync(new URL('../src/data/lambayeque.geojson', import.meta.url), 'utf8'),
  );
  if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
  const city = createScene(features, campus.geometry.coordinates[0], [...urban, ...fieldUrban]);
  const { rows } = createNeighborhood(city);
  assert.equal(createNeighborhood(scene).rows.length, 0, 'sin el entorno se dibuja solo el campus');
  const houses = rows.flatMap((row) => row.houses);
  assert.ok(houses.length > 900 && houses.length < 2000, `${houses.length} casas`);
  // Fachadas de todos los colores, sin repetir vecina, y ladrillo a la vista en casi todos los costados.
  assert.equal(new Set(houses.map(({ color }) => color)).size, facadeColors.length);
  for (const row of rows) row.houses.forEach(({ color }, index) => assert.notEqual(color, row.houses[index + 1]?.color));
  assert.ok(houses.filter(({ color }) => color >= facadeColors.length - 2).length < houses.length * 0.15, 'demasiadas fachadas blancas');
  assert.ok(houses.filter(({ sides }) => sides < 5).length > houses.length * 0.75, 'poco ladrillo');
  const boxes = houses.map((house) => {
    const [xs, ys] = [house.ring.map(([x]) => x), house.ring.map(([, y]) => y)];
    // Se encoge un poco: las casas contiguas comparten medianera.
    const middle: Point = [xs.reduce((sum, x) => sum + x) / 4, ys.reduce((sum, y) => sum + y) / 4];
    const core = house.ring.map(([x, y]): Point => [middle[0] + (x - middle[0]) * 0.97, middle[1] + (y - middle[1]) * 0.97]);
    return { house, core, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  });
  const lots = [city.campus.ring, ...city.areas.filter((area) => area.urban).map((area) => area.ring)];
  const roads = city.mapStreets.filter(({ kind }) => kind === 'road').flatMap(({ points, highway }) => points.slice(1).map((b, index) => ({
    a: points[index], b, half: ['primary', 'secondary', 'tertiary', 'trunk'].includes(highway) ? 5.5 : 2.75,
  })));
  const frames = Array.from({ length: 8 }, (_, turn) => bitmapFrame(city, turn));
  boxes.forEach(({ house, core, left, right, top, bottom }, index) => {
    assert.ok(!lots.some((lot) => ringsOverlap(core, lot)), `casa ${index} sobre un lugar`);
    for (const { a, b, half } of roads) {
      if (Math.max(a[0], b[0]) < left - half || Math.min(a[0], b[0]) > right + half || Math.max(a[1], b[1]) < top - half || Math.min(a[1], b[1]) > bottom + half) continue;
      assert.ok(!ringsOverlap(core, [a, b]), `casa ${index} cruzada por una calle`);
      for (const corner of core) {
        const [x, y] = closestPointOnSegment(corner, a, b);
        assert.ok(Math.hypot(corner[0] - x, corner[1] - y) > half, `casa ${index} sobre una calzada`);
      }
    }
    for (const other of boxes.slice(index + 1)) {
      if (other.left > right || other.right < left || other.top > bottom || other.bottom < top) continue;
      assert.ok(!ringsOverlap(core, other.core), `casa ${index} encimada con otra`);
    }
    frames.forEach((frame, turn) => houseHull(house.ring, house.height, turn).forEach(([x, y]) => {
      assert.ok(x > frame.left && x < frame.left + frame.width && y > frame.top && y < frame.top + frame.height, `casa ${index} cortada en el giro ${turn}`);
    }));
  });
});

test('las casas que tapan un lugar detallado se velan solo en los giros que lo cubren', () => {
  const { features: urban }: { features: CampusFeature[] } = JSON.parse(
    readFileSync(new URL('../src/data/lambayeque.geojson', import.meta.url), 'utf8'),
  );
  if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
  const city = createScene(features, campus.geometry.coordinates[0], [...urban, ...fieldUrban]);
  const juan = city.streets.find(({ id }) => id === 'osm-way-89025813')!.points;
  const neighborhood = createNeighborhood(city);
  const veiledTurns = new Map<unknown, number>();
  for (let turn = 0; turn < 8; turn++) {
    const grounds = neighborhood.keyGrounds.map((ring) => ring.map((point) => project(point, turn)));
    const views = neighborhood.view(turn).flat();
    for (const { house, veiled, alpha } of views) {
      // Nada opaco sobresale más de 1,2 m sobre el suelo del campus ni de un lote detallado.
      const covers = grounds.some((ground) => ringsOverlap(houseHull(house.ring, house.height - 1.2, turn), ground));
      assert.equal(veiled, covers, `giro ${turn}`);
      assert.ok(alpha <= (veiled ? veilAlpha : 1));
      if (veiled) veiledTurns.set(house, (veiledTurns.get(house) ?? 0) + 1);
    }
    const veiled = views.filter((view) => view.veiled).length;
    assert.ok(veiled > 0 && veiled < views.length / 10, `giro ${turn}: ${veiled} casas veladas`);
    // Las veladas no ocultan a quien pasa detrás, y las que no tapan un recorrido ni se consultan.
    const added = neighborhood.silhouettes(turn, [juan]).length;
    assert.ok(added < views.length / 5, `giro ${turn}: ${added} siluetas`);
    const rows = sceneDrawOrder(city, turn, 'day', undefined, undefined, neighborhood).filter(({ id }) => id.startsWith('casas-'));
    assert.equal(rows.length, neighborhood.rows.length);
  }
  assert.ok([...veiledTurns.values()].every((turns) => turns < 8), 'ninguna casa queda velada en todos los giros');
});

test('el muro perimetral rodea el campus, se abre en la entrada y los portones y deja transparente el frente según el giro', () => {
  const wall = scene.perimeterWall;
  const ring = scene.campus.ring;
  assert.ok(wall.length > 300);
  const length = wall.reduce((sum, { a, b }) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
  assert.ok(length > 2000, `muro corto: ${length.toFixed(0)} m`);
  for (const { a, b, normal } of wall) {
    const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    assert.ok(!pointInRing([middle[0] + normal[0], middle[1] + normal[1]], ring), 'la normal debe apuntar afuera');
    assert.ok(pointInRing([middle[0] - normal[0], middle[1] - normal[1]], ring));
  }
  const near = (at: Point, radius: number) => wall.some(({ a, b }) => {
    const [x, y] = closestPointOnSegment(at, a, b);
    return Math.hypot(x - at[0], y - at[1]) < radius;
  });
  for (const [at, radius] of [[toWorld(entrance), 11], [toWorld(posgradoGate.position), 5.5], [toWorld(busGate.position), 4.5]] as const) {
    assert.ok(!near(at, radius), 'el muro no debe cerrar la entrada ni los portones');
  }
  for (let turn = 0; turn < 8; turn++) {
    const front = wall.filter((piece) => wallFacing(piece, turn) > 0.02).length;
    assert.ok(front > 50 && front < wall.length - 50, `giro ${turn}: ${front} tramos de frente`);
    const ids = new Set(sceneDrawOrder(scene, turn).map(({ id }) => id).filter((id) => id.startsWith('muro-')));
    assert.equal(ids.size, wall.length);
  }
});

test('los paños de color de las fachadas de referencia usan la retícula sobre huellas OSM dibujadas', () => {
  const colored = Object.entries(buildingArt).filter(([, art]) => art?.body);
  assert.ok(colored.length >= 12);
  for (const [id, art] of colored) {
    assert.equal(art?.facade, 'reticula', id);
    const area = scene.areas.find((candidate) => candidate.id === id);
    assert.ok(area && area.kind === 'building', `${id} no es una huella de edificio`);
    assert.ok(isDrawn(area, scene), `${id} no se dibuja`);
    assert.equal(area.height, art?.height);
  }
});

test('los árboles que tapan la portada principal se velan solo en los giros que la cubren', () => {
  if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
  // Misma escena que la app: incluye la arboleda del levantamiento, delante de la portada.
  const field = createScene([...features, ...fieldBuildings, ...fieldGroves], campus.geometry.coordinates[0]);
  const veiledTurns = new Set<number>();
  for (let turn = 0; turn < 8; turn += 1) {
    const order = sceneDrawOrder(field, turn);
    const portada = order.find((item) => item.id === 'entrance');
    assert.ok(portada);
    const trees = order.filter((item) => item.id.startsWith('tree:') || item.id.startsWith('walkway:'));
    for (const tree of trees) assert.equal(Boolean(tree.veiled), coversKeyPlace(tree, [portada]), `${tree.id} giro ${turn}`);
    const veiled = trees.filter((item) => item.veiled);
    for (const tree of veiled) {
      assert.ok(tree.depth > portada.depth, `${tree.id} velado detrás de la portada en el giro ${turn}`);
      assert.ok(order.indexOf(tree) > order.indexOf(portada), `${tree.id} velado antes de la portada en el giro ${turn}`);
    }
    assert.ok(veiled.length < trees.length / 10, `giro ${turn}: solo se velan los árboles que cubren la portada`);
    if (veiled.length) veiledTurns.add(turn);
  }
  // La arboleda queda al sur de la portada: la tapa al mirar hacia el norte (giro 0) y no al mirar desde la calle.
  assert.ok(veiledTurns.has(0), 'el giro 0 vela la arboleda delante de la portada');
  assert.ok(veiledTurns.size < 8, 'hay giros sin velo');
});

test('el viento desplaza las copas de árboles y palmeras sin mover la base y apenas mueve los arbustos', () => {
  const sway = { direction: BASE_WIND_DIRECTION, strength: 1 };
  for (let turn = 0; turn < 8; turn++) {
    const still = projectTrees(scene.trees, turn);
    const windy = projectTrees(scene.trees, turn, sway);
    assert.equal(windy.length, still.length);
    let maxTreeShift = 0;
    let maxPalmShift = 0;
    let maxShrubShift = 0;
    windy.forEach((tree, index) => {
      const base = still[index];
      assert.deepEqual([tree.x, tree.y], [base.x, base.y]);
      assert.deepEqual([tree.x, tree.y], project(tree.position, turn));
      const leafShift = Math.hypot(tree.canopy[0].x - base.canopy[0].x, tree.canopy[0].y - base.canopy[0].y);
      if (tree.palm) {
        maxPalmShift = Math.max(maxPalmShift, leafShift);
        for (let i = 0; i < tree.canopy.length; i++) {
          assert.ok(Math.abs((tree.canopy[i].x - base.canopy[i].x) - tree.swayX) < 1e-9);
          assert.ok(Math.abs((tree.canopy[i].y - base.canopy[i].y) - tree.swayY) < 1e-9);
        }
      } else if (tree.pine) {
        maxTreeShift = Math.max(maxTreeShift, leafShift);
        assert.ok(Math.abs((tree.canopy[0].x - base.canopy[0].x) - tree.swayX * 0.35) < 1e-9);
        assert.ok(Math.abs((tree.canopy[5].x - base.canopy[5].x) - tree.swayX) < 1e-9);
      } else if (tree.shrub) {
        maxShrubShift = Math.max(maxShrubShift, leafShift);
      } else {
        maxTreeShift = Math.max(maxTreeShift, leafShift);
        assert.ok(Math.abs((tree.canopy[1].x - base.canopy[1].x) - tree.swayX * 1.15) < 1e-9);
        assert.ok(Math.abs((tree.canopy[1].y - base.canopy[1].y) - tree.swayY * 1.15) < 1e-9);
      }
    });
    assert.ok(maxTreeShift > 0.4, `giro ${turn}: desplazamiento árbol ${maxTreeShift}`);
    assert.ok(maxPalmShift > 0.4, `giro ${turn}: desplazamiento palmera ${maxPalmShift}`);
    assert.ok(maxShrubShift < maxTreeShift * 0.25, `giro ${turn}: arbusto ${maxShrubShift} vs árbol ${maxTreeShift}`);
  }
});

test('el orden de profundidad conserva las relaciones entre edificios y árboles con viento fuerte en los ocho giros', () => {
  const sway = { direction: BASE_WIND_DIRECTION, strength: 1 };
  const yAtX = (ring: readonly Point[], x: number) => {
    const ys: number[] = [];
    for (let index = 0; index < ring.length; index++) {
      const [ax, ay] = ring[index];
      const [bx, by] = ring[(index + 1) % ring.length];
      if ((ax > x) !== (bx > x)) ys.push(ay + (by - ay) * (x - ax) / (bx - ax));
    }
    return ys;
  };
  for (let turn = 0; turn < 8; turn++) {
    const stillOrder = sceneDrawOrder(scene, turn, 'day');
    const windyOrder = sceneDrawOrder(scene, turn, 'day', undefined, sway);
    const stillById = new Map(stillOrder.map((item) => [item.id, item]));
    for (const item of windyOrder) {
      if (!item.id.startsWith('tree:') && !item.id.startsWith('walkway:')) continue;
      const original = stillById.get(item.id)!;
      assert.deepEqual(item.base, original.base);
      assert.equal(item.depth, original.depth);
    }
    for (let i = 0; i < windyOrder.length; i++) {
      const a = windyOrder[i];
      for (let j = i + 1; j < windyOrder.length; j++) {
        const b = windyOrder[j];
        if (a.screenBox[1] < b.screenBox[0] || b.screenBox[1] < a.screenBox[0]
          || a.screenBox[3] < b.screenBox[2] || b.screenBox[3] < a.screenBox[2]) continue;
        if (a.base.length === 1 && b.base.length >= 3) {
          const [tx, ty] = a.base[0];
          const ys = yAtX(b.base, tx);
          if (ys.length) assert.ok(ty <= Math.max(...ys) + 0.15, `árbol ${a.id} tapado por ${b.id} en giro ${turn}`);
        } else if (b.base.length === 1 && a.base.length >= 3) {
          const [tx, ty] = b.base[0];
          const ys = yAtX(a.base, tx);
          if (ys.length) assert.ok(ty >= Math.min(...ys) - 0.15, `árbol ${b.id} sobre ${a.id} en giro ${turn}`);
        }
      }
    }
  }
  for (const [turn, treesInFront] of [[1, true], [3, false], [5, false], [7, true]] as const) {
    const trees = projectTrees(scene.trees, turn, sway);
    const ordered = sceneDrawOrder(scene, turn, 'day', trees, sway);
    const warehouse = ordered.findIndex(({ id }) => id === 'osm-way-1209870978');
    assert.ok(warehouse >= 0);
    for (const landmark of landmarkTrees.slice(0, 3)) {
      const [wx, wy] = toWorld(landmark.position);
      const treeIndex = trees.findIndex(({ position }) => Math.hypot(position[0] - wx, position[1] - wy) < 1e-4);
      assert.ok(treeIndex >= 0);
      assert.equal(ordered.findIndex(({ id }) => id === `tree:${treeIndex}`) > warehouse, treesInFront, `árbol ${treeIndex} vs almacén giro ${turn}`);
    }
  }
});

test('el velo de la portada principal en el giro 0 se conserva con árboles desplazados', () => {
  if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
  const field = createScene([...features, ...fieldBuildings, ...fieldGroves], campus.geometry.coordinates[0]);
  const sway = { direction: BASE_WIND_DIRECTION, strength: 1 };
  const stillOrder = sceneDrawOrder(field, 0, 'day');
  const windyOrder = sceneDrawOrder(field, 0, 'day', undefined, sway);
  const portada = windyOrder.find((item) => item.id === 'entrance');
  assert.ok(portada);
  const stillVeiled = new Set(stillOrder.filter((item) => (item.id.startsWith('tree:') || item.id.startsWith('walkway:')) && item.veiled).map(({ id }) => id));
  const windyTrees = windyOrder.filter((item) => item.id.startsWith('tree:') || item.id.startsWith('walkway:'));
  const windyVeiled = new Set(windyTrees.filter((item) => item.veiled).map(({ id }) => id));
  assert.ok(stillVeiled.size > 0);
  for (const tree of windyTrees) {
    assert.equal(Boolean(tree.veiled), coversKeyPlace(tree, [portada]), tree.id);
    if (tree.veiled) {
      assert.ok(tree.depth > portada.depth);
      assert.ok(windyOrder.indexOf(tree) > windyOrder.indexOf(portada));
    }
  }
  assert.ok(windyVeiled.size > 0);
  for (const id of stillVeiled) assert.ok(windyVeiled.has(id), `${id} debería seguir velado con viento`);
});
