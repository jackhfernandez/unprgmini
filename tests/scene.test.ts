import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CampusFeature, Place } from '../src/domain/campus.ts';
import { entrance } from '../src/data/landmarks.ts';
import { pointInRing, project, toWorld } from '../src/map/projection.ts';
import { campusRoute } from '../src/map/route.ts';
import { createScene, projectTrees } from '../src/map/scene.ts';
import { courtBall, courtPlay } from '../src/map/sports.ts';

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

test('los jugadores y la pelota permanecen dentro de las tres losas del directorio', () => {
  const courts = places.filter(({ id }) => id.startsWith('losa-'));
  assert.equal(courts.length, 3);
  for (const place of courts) {
    const court = scene.areas.find(({ id }) => id === place.featureId);
    assert.ok(court);
    const play = courtPlay(court.ring);
    assert.ok(play);
    assert.ok(play.players.flat().every((point) => pointInRing(point, court.ring)));
    for (let time = 0; time <= 3600; time += 225) {
      const ball = courtBall(play.ball, time);
      assert.ok(pointInRing(ball.position, court.ring));
      assert.ok(ball.height >= 0.3);
    }
    assert.deepEqual(courtBall(play.ball, 0).position, courtBall(play.ball, 3600).position);
  }
});
