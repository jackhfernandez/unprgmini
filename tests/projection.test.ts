import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../src/domain/campus.ts';
import { followExplorer, stepExplorer } from '../src/map/explorer.ts';
import { accuracyRing, positionError, readPosition } from '../src/map/position.ts';
import { fitCamera, homeCamera, panCamera, project, rotateCamera, screenPoint, spreadPoints, unproject, worldPoint, zoomAt } from '../src/map/projection.ts';

const view = { width: 1200, height: 700 };

function assertNear(a: Point, b: Point) {
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-8, `${a} ≠ ${b}`);
}

test('la proyección se puede invertir en las ocho orientaciones', () => {
  const position: Point = [33, -114];
  for (let turn = 0; turn < 8; turn++) {
    assertNear(unproject(project(position, turn), turn), position);
    const camera = { ...homeCamera, turn, zoom: 1.7 };
    assertNear(worldPoint(screenPoint(position, camera, view), camera, view), position);
  }
  assert.equal(rotateCamera(homeCamera, -1).turn, 7);
  assert.equal(rotateCamera({ ...homeCamera, turn: 7 }, 1).turn, 0);
});

test('el zoom conserva la posición bajo el puntero y limita la escala', () => {
  const anchor: Point = [648, 354];
  const camera = zoomAt(homeCamera, 2, anchor, view);
  assertNear(worldPoint(anchor, camera, view), worldPoint(anchor, homeCamera, view));
  assert.equal(zoomAt(camera, 10, anchor, view).zoom, 5);
  assert.equal(zoomAt(camera, 0.01, anchor, view).zoom, 0.7);
});

test('arrastrar desplaza el mapa en la misma dirección que el puntero', () => {
  const marker: Point = [20, -28];
  const [startX, startY] = screenPoint(marker, homeCamera, view);
  const camera = panCamera(homeCamera, [25, -40], view);
  assertNear(screenPoint(marker, camera, view), [startX + 25, startY - 40]);
});

test('las flechas siguen la pantalla en todos los giros y la cámara acompaña al personaje', () => {
  const start: Point = [33, -114];
  for (let turn = 0; turn < 8; turn++) {
    const camera = { ...homeCamera, turn };
    const [x, y] = screenPoint(start, camera, view);
    const onFoot = stepExplorer(start, [1, 0], 0.1, turn, 'walking', []);
    const bike = stepExplorer(start, [1, 0], 0.1, turn, 'cycling', []);
    const [walkingX, walkingY] = screenPoint(onFoot.position, camera, view);
    const [cyclingX] = screenPoint(bike.position, camera, view);
    assert.ok(cyclingX > walkingX && walkingX > x);
    assert.ok(Math.abs(y - walkingY) < 1e-8);
    const following = followExplorer(camera, start, bike.position, view);
    assert.equal(following.turn, turn);
    assertNear(screenPoint(bike.position, following, view), [x, y]);
  }
});

test('el personaje puede salir del lugar donde apareció y no vuelve a atravesar la huella', () => {
  const wall: Point[] = [[0, -1], [2, -1], [2, 1], [0, 1]];
  const outside: Point = [-0.2, 0];
  const inside: Point = [0.2, 0];
  assert.equal(stepExplorer(outside, [1, 0], 0.1, 7, 'cycling', [wall]).position, outside);
  assert.ok(stepExplorer(inside, [-1, 0], 0.1, 7, 'cycling', [wall]).position[0] < 0);
});

test('el encuadre de una facultad deja todos sus edificios en la franja libre', () => {
  const points: Point[] = [[-210, -40], [-60, 30], [-150, 95]];
  for (const view of [{ width: 412, height: 839 }, { width: 1280, height: 720 }]) {
    for (let turn = 0; turn < 8; turn++) {
      const [from, to] = view.width <= 760 ? [0.18, 0.5] : [0, 1];
      const camera = fitCamera({ ...homeCamera, turn }, points, view, from, to);
      for (const point of points) {
        const [x, y] = screenPoint(point, camera, view);
        assert.ok(x > 0 && x < view.width, `x ${x}`);
        assert.ok(y > view.height * from && y < view.height * to, `y ${y}`);
      }
    }
  }
  assert.equal(fitCamera(homeCamera, [], { width: 412, height: 839 }), homeCamera);
});

test('los números de edificios vecinos se separan sin alejarse de su lugar', () => {
  const points: Point[] = [[100, 100], [106, 104], [98, 110], [300, 200]];
  const spread = spreadPoints(points, [28, 28]);
  spread.forEach(([x, y], index) => {
    for (const [otherX, otherY] of spread.slice(index + 1)) {
      assert.ok(Math.abs(otherX - x) > 27.9 || Math.abs(otherY - y) > 27.9, `${index} se tapa`);
    }
    assert.ok(Math.hypot(x - points[index][0], y - points[index][1]) < 45);
  });
  assert.deepEqual(spread[3], points[3]);
});

test('una lectura de ubicación se muestra solo si cae en el mapa y dice cuánto puede fallar', () => {
  const campus: Point[] = [[-200, -200], [200, -200], [200, 200], [-200, 200]];
  const read = (longitude: number, latitude: number, accuracy: number) => readPosition({ coords: { longitude, latitude, accuracy } }, campus);
  const inside = read(-79.90656, -6.70683, 18);
  assert.deepEqual(inside.position?.point, homeCamera.center);
  assert.match(inside.message, /^Estás cerca del punto azul.*unos 20 m/);
  const ring = accuracyRing(inside.position!);
  for (const [x, y] of ring) {
    assert.ok(Math.abs(Math.hypot(x - homeCamera.center[0], y - homeCamera.center[1]) - 18) < 1e-6);
  }
  const chiclayo = read(-79.8391, -6.7714, 10);
  assert.equal(chiclayo.position, undefined);
  assert.match(chiclayo.message, /fuera de la zona/);
  // A unos 110 m al oeste del borde: con 20 m de margen es fuera del campus; con 150 m no se puede afirmar.
  const outside = read(-79.90946, -6.70725, 20);
  assert.ok(outside.position);
  assert.match(outside.message, /^Estás fuera del campus\./);
  const unsure = read(-79.90946, -6.70725, 150);
  assert.ok(unsure.position);
  assert.match(unsure.message, /^La lectura es poco precisa.*unos 150 m/);
  const useless = read(-79.90656, -6.70683, 1840);
  assert.equal(useless.position, undefined);
  assert.match(useless.message, /muy aproximada.*unos 1,9 km/);
  assert.equal(new Set([1, 2, 3].map(positionError)).size, 3);
});
