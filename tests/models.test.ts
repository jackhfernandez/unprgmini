import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../src/domain/campus.ts';
import { carModel, clearPersonSpriteCache, drawCarModel, drawPersonModel, drawPersonSprite, modelPolygons, orderModelBlocks, personModel, personSpriteCacheStats, personSpriteKey, quantizePersonPhase, quantizePersonTangent, visibleFaces, walkPhase } from '../src/map/models.ts';
import type { Block } from '../src/map/models.ts';
import { project } from '../src/map/projection.ts';
import { coliseumModel, southward } from '../src/map/sportLandmarks.ts';
import { carPalette, personPalette } from '../src/map/sprites.ts';
import type { CarVariant } from '../src/map/sprites.ts';

const box: Block = { u: [-2, 2], v: [-1, 1], z: [0, 1], layer: 0, color: '#808080' };

test('muestra el techo y las caras que miran a la cámara según el rumbo y el giro', () => {
  // Con giro 0 la cámara mira desde el sureste: se ven el frente al este y el lado derecho al sur.
  assert.deepEqual(visibleFaces(box, [1, 0], 0).sort(), ['front', 'right', 'top']);
  assert.deepEqual(visibleFaces(box, [-1, 0], 0).sort(), ['back', 'left', 'top']);
  for (let turn = 0; turn < 8; turn++) {
    const faces = visibleFaces(box, [0, 1], turn);
    assert.ok(faces.includes('top'));
    assert.ok(faces.length <= 3, `turn=${turn}`);
  }
});

test('conserva la perspectiva: girar la cámara equivale a girar el vehículo', () => {
  const rotate = ([x, y]: Point, angle: number): Point => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];
  const model = carModel('sedan', carPalette('day', 1, 'sedan'));
  const tangent: Point = [Math.cos(0.4), Math.sin(0.4)];
  const before = modelPolygons(model, { x: 0, y: 0, scale: 3, turn: 0, tangent });
  const after = modelPolygons(model, { x: 0, y: 0, scale: 3, turn: 1, tangent: rotate(tangent, -Math.PI / 4) });
  assert.equal(before.length, after.length);
  before.forEach((polygon, index) => {
    polygon.points.forEach(([x, y], corner) => {
      assert.ok(Math.abs(x - after[index].points[corner][0]) < 1e-6);
      assert.ok(Math.abs(y - after[index].points[corner][1]) < 1e-6);
    });
  });
});

test('las piernas avanzan y retroceden en el sentido de la marcha sin abrirse', () => {
  const palette = personPalette('day', 'peaton-1');
  const legs = (phase: number) => personModel(palette, phase).blocks.slice(0, 2);
  const stand = legs(0);
  const stride = legs(Math.PI / 2);
  stride.forEach((leg, index) => assert.deepEqual(leg.v, stand[index].v));
  const footCenter = (leg: Block) => (leg.u[0] + leg.u[1]) / 2;
  assert.ok(Math.abs(footCenter(stand[0])) < 1e-9);
  assert.ok(footCenter(stride[0]) > 0.15 && footCenter(stride[1]) < -0.15);
  // La cadera queda sobre el centro: la cara superior de la pierna vuelve a u = 0.
  for (const leg of stride) {
    const center = footCenter(leg);
    assert.ok(Math.abs(center - (leg.inset?.front ?? 0)) < 1e-9);
  }
  assert.ok(Math.abs(walkPhase(380, 190) - Math.PI * 2) < 1e-9);
});

test('las personas miden ~1,7 m: claramente menos que un piso y algo más que un sedán', () => {
  const maxHeight = (blocks: readonly Block[]) => Math.max(...blocks.map((block) => block.z[1]));
  const personHeight = maxHeight(personModel(personPalette('day', 'peaton-altura'), 0).blocks);
  const sedanHeight = maxHeight(carModel('sedan', carPalette('day', 0, 'sedan')).blocks);
  assert.ok(personHeight >= 1.6 && personHeight <= 1.85, `personHeight=${personHeight}`);
  assert.ok(personHeight < 3.6 * 0.6, `personHeight=${personHeight} frente a un piso de 3.6 m`);
  assert.ok(personHeight > sedanHeight, `personHeight=${personHeight} frente a sedanHeight=${sedanHeight}`);
});

test('dibuja los tres vehículos y los peatones como polígonos proporcionales a la escala', () => {
  function mockContext() {
    const xs: number[] = [];
    let fills = 0;
    const ctx = {
      fillStyle: '',
      beginPath() {}, closePath() {},
      moveTo(x: number) { xs.push(x); },
      lineTo(x: number) { xs.push(x); },
      fill() { fills++; },
    };
    return { ctx: ctx as unknown as CanvasRenderingContext2D, xs, fills: () => fills };
  }
  const span = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
  for (const variant of ['sedan', 'mototaxi', 'combi'] as CarVariant[]) {
    const small = mockContext();
    const large = mockContext();
    const palette = carPalette('night', 2, variant);
    drawCarModel(small.ctx, { x: 100, y: 100, scale: 1.5, turn: 0, tangent: [0.6, 0.8] }, variant, palette);
    drawCarModel(large.ctx, { x: 100, y: 100, scale: 4, turn: 0, tangent: [0.6, 0.8] }, variant, palette);
    assert.ok(small.fills() > 12, variant);
    assert.ok(span(large.xs) > span(small.xs) * 2.5, variant);
  }
  const person = mockContext();
  drawPersonModel(person.ctx, { x: 50, y: 80, scale: 2, turn: 3, tangent: [0, -1] }, 1.2, personPalette('night', 'peaton-2'));
  assert.ok(person.fills() > 10);
});

test('el bus universitario tiene puertas al lado derecho y se dibuja de día y de noche', async () => {
  const { busModel } = await import('../src/map/models.ts');
  const body = busModel('day').blocks.find((block) => block.layer === 1);
  assert.ok(body);
  const doors = (body.decals ?? []).filter((decal) => decal.face === 'right' && decal.z[1] > 3);
  assert.equal(doors.length, 2);
  assert.ok(!(body.decals ?? []).some((decal) => decal.face === 'left' && decal.z[1] > 3));
  assert.notEqual(busModel('day').blocks[4].color, busModel('night').blocks[4].color);
});

test('ordena bloques por separación de ejes en los ocho giros sin invertir paredes ni graderías', () => {
  const model = coliseumModel({ center: [0, 0], along: [0.32, 0.95], across: [-0.95, 0.32], length: 28.6, width: 18.95 }, false);
  const tangent = southward([0.32, 0.95]);
  const [tx, ty] = tangent;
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
    const ordered = orderModelBlocks(model.blocks, { x: 0, y: 0, scale: 1, turn, tangent });
    assert.equal(ordered.length, model.blocks.length);
    const projected = ordered.map((block) => {
      const corners: Point[] = [];
      for (const u of block.u) for (const v of block.v) {
        corners.push(project([u * tx - v * ty, u * ty + v * tx], turn));
      }
      return { block, ring: [corners[0], corners[1], corners[3], corners[2]] as const };
    });
    for (let i = 0; i < projected.length; i++) {
      for (let j = i + 1; j < projected.length; j++) {
        const a = projected[i];
        const b = projected[j];
        if (a.block.z[1] <= b.block.z[0] + 0.05 || b.block.z[1] <= a.block.z[0] + 0.05) continue;
        const x0 = Math.max(Math.min(...a.ring.map(([x]) => x)), Math.min(...b.ring.map(([x]) => x)));
        const x1 = Math.min(Math.max(...a.ring.map(([x]) => x)), Math.max(...b.ring.map(([x]) => x)));
        if (x1 <= x0 + 0.1) continue;
        const mid = (x0 + x1) / 2;
        const ysA = yAtX(a.ring, mid);
        const ysB = yAtX(b.ring, mid);
        if (ysA.length && ysB.length) {
          assert.ok(Math.min(...ysA) <= Math.max(...ysB) + 0.15, `bloque invertido en giro ${turn}: ${i} antes de ${j}`);
        }
      }
    }
  }
});


test('cuantiza la fase del peatón en 8 posturas y el rumbo en 16 sectores', () => {
  const phaseStep = Math.PI * 2 / 8;
  const directionStep = Math.PI * 2 / 16;
  // Dos fases dentro del mismo octavo producen la misma postura.
  assert.equal(quantizePersonPhase(0), quantizePersonPhase(phaseStep * 0.4));
  assert.equal(quantizePersonPhase(phaseStep * 3.1), quantizePersonPhase(phaseStep * 3.45));
  assert.notEqual(quantizePersonPhase(0), quantizePersonPhase(phaseStep));
  // Dos rumbos dentro del mismo sector de 22,5° comparten tangente unitaria.
  const tangentAt = (angle: number): Point => [Math.cos(angle), Math.sin(angle)];
  const a = quantizePersonTangent(tangentAt(directionStep * 2.1));
  const b = quantizePersonTangent(tangentAt(directionStep * 2.42));
  assert.ok(Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9);
  assert.ok(Math.abs(Math.hypot(a[0], a[1]) - 1) < 1e-9);
  const sectors = new Set(Array.from({ length: 16 }, (_, sector) => {
    const tangent = quantizePersonTangent(tangentAt(sector * directionStep));
    return `${tangent[0].toFixed(5)},${tangent[1].toFixed(5)}`;
  }));
  assert.equal(sectors.size, 16);
});

test('la clave del sprite coincide en el mismo sector y fase y cambia con la camiseta', () => {
  const palette = personPalette('day', 'peaton-clave');
  const pose = { x: 10, y: 20, scale: 2.034, turn: 3, tangent: [1, 0] as Point };
  const directionStep = Math.PI * 2 / 16;
  const phaseStep = Math.PI * 2 / 8;
  const same = personSpriteKey(
    { ...pose, tangent: [Math.cos(directionStep * 4.1), Math.sin(directionStep * 4.1)] },
    phaseStep * 5.2,
    palette,
  );
  const alike = personSpriteKey(
    { ...pose, tangent: [Math.cos(directionStep * 4.38), Math.sin(directionStep * 4.38)] },
    phaseStep * 5.45,
    { ...palette, key: 'otra-clave-con-los-mismos-colores' },
  );
  assert.equal(same, alike);
  assert.notEqual(same, personSpriteKey(pose, phaseStep * 5.2, { ...palette, shirt: '#123456' }));
  assert.notEqual(same, personSpriteKey(pose, phaseStep * 5.2, { ...palette, shirtDark: '#654321' }));
  assert.notEqual(same, personSpriteKey({ ...pose, tangent: [Math.cos(directionStep * 6), Math.sin(directionStep * 6)] }, phaseStep * 5.2, palette));
  assert.notEqual(same, personSpriteKey(pose, phaseStep * 6.2, palette));
});

test('la caché de sprites guarda una tira por paleta y rumbo y la reutiliza al estirarse durante el zoom', () => {
  const created: { width: number; height: number }[] = [];
  const stamps: number[][] = [];
  const noop = () => undefined;
  const fakeContext = (onDraw?: (args: number[]) => void) => new Proxy({}, {
    get: (_target, prop) => prop === 'getTransform' ? () => ({ a: 2, b: 0 })
      : prop === 'drawImage' ? (...args: unknown[]) => onDraw?.(args.slice(1) as number[])
      : noop,
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  const globals = globalThis as { document?: unknown };
  const previous = globals.document;
  globals.document = {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: () => fakeContext() };
      created.push(canvas);
      return canvas;
    },
  };
  try {
    clearPersonSpriteCache();
    const screen = fakeContext((args) => stamps.push(args));
    const palette = personPalette('day', 'peaton-tira');
    const pose = { x: 40, y: 60, scale: 2, turn: 1, tangent: [1, 0] as Point };
    const phaseStep = Math.PI * 2 / 8;
    for (let phase = 0; phase < 16; phase++) drawPersonSprite(screen, pose, phase * phaseStep, palette);
    assert.equal(created.length, 1, 'las ocho posturas comparten una tira');
    assert.equal(personSpriteCacheStats().strips, 1);
    const [cellLeft, , cellWidth, cellHeight, , , width, height] = stamps.at(-1)!;
    assert.equal(cellLeft, 7 * cellWidth);
    assert.equal(width, cellWidth);

    // Con otra escala de pantalla pero la misma escala de caché, se estira la tira existente.
    drawPersonSprite(screen, { ...pose, scale: 3 }, 0, palette, 2);
    assert.equal(created.length, 1);
    const stretched = stamps.at(-1)!;
    assert.ok(Math.abs(stretched[6] - stretched[2] * 1.5) < 1e-9);
    assert.ok(Math.abs(stretched[7] - cellHeight * 1.5) < 1e-9);
    assert.equal(height, cellHeight);

    drawPersonSprite(screen, { ...pose, tangent: [0, 1] }, 0, palette);
    assert.equal(created.length, 2, 'otro rumbo abre otra tira');
  } finally {
    clearPersonSpriteCache();
    globals.document = previous;
  }
});
