import assert from 'node:assert/strict';
import { test } from 'node:test';
import { project, type Camera, type Viewport } from '../src/map/projection.ts';
import {
  BASE_WIND_DIRECTION,
  SWAY_LEVELS,
  TIME_OF_DAY_OPTIONS,
  WEATHER_OPTIONS,
  atmosphereVeils,
  campusPeopleVisibleInWeather,
  groundDarkenVeil,
  shadowAlphaScale,
  swayVariantIndex,
  themeForTimeOfDay,
  toggleTimeOfDay,
  treeSwayShift,
  weatherSpeedScale,
  windAt,
  windTravel,
  type TimeOfDay,
  type Weather,
} from '../src/map/weather.ts';
import { paintWeatherEffects } from '../src/map/weatherEffects.ts';

type RecordedCall = readonly [op: string, ...args: number[]];

function createMockContext() {
  const calls: RecordedCall[] = [];
  let strokes = 0;
  let fills = 0;
  let beginPaths = 0;

  const ctx = {
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() {
      calls.push(['save']);
    },
    restore() {
      calls.push(['restore']);
    },
    beginPath() {
      beginPaths++;
      calls.push(['beginPath']);
    },
    rect(x: number, y: number, w: number, h: number) {
      calls.push(['rect', Math.round(x * 100), Math.round(y * 100), Math.round(w * 100), Math.round(h * 100)]);
    },
    clip() {
      calls.push(['clip']);
    },
    moveTo(x: number, y: number) {
      calls.push(['moveTo', Math.round(x * 100), Math.round(y * 100)]);
    },
    lineTo(x: number, y: number) {
      calls.push(['lineTo', Math.round(x * 100), Math.round(y * 100)]);
    },
    ellipse(x: number, y: number, rx: number, ry: number, rot: number, start: number, end: number) {
      calls.push([
        'ellipse',
        Math.round(x * 100),
        Math.round(y * 100),
        Math.round(rx * 100),
        Math.round(ry * 100),
        Math.round(rot * 100),
        Math.round(start * 100),
        Math.round(end * 100),
      ]);
    },
    stroke() {
      strokes++;
      calls.push(['stroke']);
    },
    fill() {
      fills++;
      calls.push(['fill']);
    },
  };

  return {
    context: ctx as unknown as CanvasRenderingContext2D,
    calls,
    get strokes() {
      return strokes;
    },
    get fills() {
      return fills;
    },
    get drawCalls() {
      return strokes + fills;
    },
    get beginPaths() {
      return beginPaths;
    },
  };
}

// Punto de partida de cada gota, mota o ráfaga, agrupado por lote (`beginPath` … `stroke`/`fill`).
// Se omiten el recorte del viewport y las salpicaduras, que no se desplazan.
function particleBatches(calls: readonly RecordedCall[]): Array<Array<readonly [number, number]>> {
  const batches: Array<Array<readonly [number, number]>> = [];
  let points: Array<readonly [number, number]> = [];
  let splash = false;
  for (const call of calls) {
    if (call[0] === 'beginPath') {
      points = [];
      splash = false;
    } else if (call[0] === 'moveTo' || call[0] === 'rect') {
      points.push([call[1] / 100, call[2] / 100]);
    } else if (call[0] === 'ellipse') {
      splash = true;
    } else if ((call[0] === 'stroke' || call[0] === 'fill') && !splash) {
      batches.push(points);
    }
  }
  return batches;
}

// Paso más corto entre dos posiciones que el efecto envuelve dentro de `span`.
function wrappedStep(from: number, to: number, span: number): number {
  const d = (to - from) % span;
  return d >= span / 2 ? d - span : d < -span / 2 ? d + span : d;
}

test('opciones, derivación de tema y alternancia día/noche', () => {
  assert.deepEqual(TIME_OF_DAY_OPTIONS, ['amanecer', 'dia', 'anochecer', 'noche']);
  assert.deepEqual(WEATHER_OPTIONS, ['despejado', 'nublado', 'garua', 'lluvia', 'ventarron']);

  assert.equal(themeForTimeOfDay('amanecer'), 'day');
  assert.equal(themeForTimeOfDay('dia'), 'day');
  assert.equal(themeForTimeOfDay('anochecer'), 'night');
  assert.equal(themeForTimeOfDay('noche'), 'night');

  assert.equal(toggleTimeOfDay('amanecer'), 'noche');
  assert.equal(toggleTimeOfDay('dia'), 'noche');
  assert.equal(toggleTimeOfDay('anochecer'), 'dia');
  assert.equal(toggleTimeOfDay('noche'), 'dia');
});

test('windAt es determinista, unitario, en [0.25, 1.0] y varía entre t y t + 500', () => {
  const baseLen = Math.hypot(BASE_WIND_DIRECTION[0], BASE_WIND_DIRECTION[1]);
  assert.ok(Math.abs(baseLen - 1) < 1e-12);

  let significantDiffs = 0;
  const samples = 40;
  for (let i = 0; i < samples; i++) {
    const t = i * 500;
    const a = windAt(t);
    const b = windAt(t);
    assert.deepEqual(a, b, 'windAt debe ser determinista');

    const len = Math.hypot(a.direction[0], a.direction[1]);
    assert.ok(Math.abs(len - 1) < 1e-9, `dirección no unitaria: ${len}`);
    assert.ok(a.strength >= 0.25 && a.strength <= 1.0, `strength fuera de rango: ${a.strength}`);

    // Desviación angular respecto a BASE_WIND_DIRECTION ≤ 5° (más margen numérico mínimo).
    const dot = Math.max(-1, Math.min(1, a.direction[0] * BASE_WIND_DIRECTION[0] + a.direction[1] * BASE_WIND_DIRECTION[1]));
    const deg = (Math.acos(dot) * 180) / Math.PI;
    assert.ok(deg <= 5.001, `desviación angular > 5°: ${deg}`);

    const next = windAt(t + 500);
    if (Math.abs(next.strength - a.strength) > 0.03) significantDiffs++;
  }
  assert.ok(significantDiffs >= samples * 0.8, `demasiados pares sin variación: ${significantDiffs}/${samples}`);
});

test('windTravel es la integral exacta de la intensidad de windAt y siempre crece', () => {
  assert.equal(windTravel(0), 0);
  let previous = 0;
  for (let i = 1; i <= 400; i++) {
    const ms = i * 9_137; // ~1 h, en pasos que no coinciden con las ondas del viento
    const travel = windTravel(ms);
    assert.ok(travel > previous, `windTravel no crece en ${ms} ms`);
    const rate = (windTravel(ms + 1) - windTravel(ms - 1)) / 0.002;
    const { strength } = windAt(ms);
    assert.ok(Math.abs(rate - strength) < 1e-5, `derivada ${rate} ≠ intensidad ${strength} en ${ms} ms`);
    previous = travel;
  }
});

test('swayVariantIndex cubre 0..3 y treeSwayShift escala palmera > árbol > arbusto en los 8 giros', () => {
  assert.deepEqual(SWAY_LEVELS, [0.2, 0.52, 0.84, 1.16]);

  const seen = new Set<number>();
  let variantChanges = 0;
  let prev = swayVariantIndex(0);
  for (let i = 0; i < 120; i++) {
    const idx = swayVariantIndex(i * 500);
    assert.ok(Number.isInteger(idx) && idx >= 0 && idx <= 3, `índice inválido: ${idx}`);
    assert.equal(idx, swayVariantIndex(i * 500));
    seen.add(idx);
    if (i > 0 && idx !== prev) variantChanges++;
    prev = idx;
  }
  assert.equal(seen.size, 4, `no se cubrieron los 4 índices: ${[...seen]}`);
  assert.ok(variantChanges >= 40, `pocos cambios de índice cada 500 ms: ${variantChanges}`);

  const palm = { rise: 9, radius: 2.2, palm: true };
  const tree = { rise: 4, radius: 2.8 };
  const shrub = { rise: 1.5, radius: 1.2, shrub: true };

  assert.deepEqual(treeSwayShift(palm, { direction: BASE_WIND_DIRECTION, strength: 0 }, 0), [0, 0]);
  assert.deepEqual(treeSwayShift(tree, { direction: BASE_WIND_DIRECTION, strength: 0 }, 3), [0, 0]);
  assert.deepEqual(treeSwayShift(shrub, { direction: BASE_WIND_DIRECTION, strength: 0 }, 7), [0, 0]);

  for (let turn = 0; turn < 8; turn++) {
    const sway = { direction: BASE_WIND_DIRECTION, strength: 1 };
    const sp = treeSwayShift(palm, sway, turn);
    const st = treeSwayShift(tree, sway, turn);
    const ss = treeSwayShift(shrub, sway, turn);

    const lp = Math.hypot(sp[0], sp[1]);
    const lt = Math.hypot(st[0], st[1]);
    const ls = Math.hypot(ss[0], ss[1]);
    assert.ok(lp > lt && lt > ls && ls > 0, `orden incorrecto en giro ${turn}: ${lp}, ${lt}, ${ls}`);

    const expected = project(BASE_WIND_DIRECTION, turn);
    const elen = Math.hypot(expected[0], expected[1]);
    const dot = (sp[0] * expected[0] + sp[1] * expected[1]) / (lp * elen);
    assert.ok(dot > 0.999999, `dirección incoherente en giro ${turn}: dot=${dot}`);
  }
});

test('weatherSpeedScale y campusPeopleVisibleInWeather', () => {
  assert.equal(weatherSpeedScale('despejado'), 1);
  assert.equal(weatherSpeedScale('nublado'), 1);
  assert.equal(weatherSpeedScale('garua'), 1);
  assert.equal(weatherSpeedScale('lluvia'), 1);
  assert.equal(weatherSpeedScale('ventarron'), 0.85);

  const ids = Array.from({ length: 200 }, (_, i) => `persona-${i}`);
  let visibleInRain = 0;
  for (const id of ids) {
    const v1 = campusPeopleVisibleInWeather(id, 'lluvia');
    const v2 = campusPeopleVisibleInWeather(id, 'lluvia');
    assert.equal(v1, v2);
    if (v1) visibleInRain++;
    for (const weather of ['despejado', 'nublado', 'garua', 'ventarron'] as Weather[]) {
      assert.equal(campusPeopleVisibleInWeather(id, weather), true);
    }
  }
  const ratio = visibleInRain / ids.length;
  assert.ok(ratio >= 0.35 && ratio <= 0.65, `proporción visible en lluvia fuera de ~50%: ${ratio}`);
});

test('shadowAlphaScale, groundDarkenVeil y atmosphereVeils', () => {
  assert.equal(shadowAlphaScale('dia', 'despejado'), 1);
  assert.equal(shadowAlphaScale('noche', 'despejado'), 1);
  assert.equal(shadowAlphaScale('amanecer', 'despejado'), 0.72);
  assert.equal(shadowAlphaScale('dia', 'nublado'), 0.58);
  assert.equal(shadowAlphaScale('amanecer', 'nublado'), 0.5);

  assert.equal(groundDarkenVeil('despejado'), null);
  assert.equal(groundDarkenVeil('nublado'), null);
  assert.equal(groundDarkenVeil('ventarron'), null);
  assert.equal(groundDarkenVeil('garua'), 'rgba(30, 44, 58, 0.08)');
  assert.equal(groundDarkenVeil('lluvia'), 'rgba(22, 34, 48, 0.24)');

  assert.deepEqual(atmosphereVeils('dia', 'despejado'), []);
  assert.deepEqual(atmosphereVeils('noche', 'despejado'), []);

  const dawn = atmosphereVeils('amanecer', 'despejado');
  assert.equal(dawn.length, 1);
  assert.equal(dawn[0].color, 'rgba(255, 192, 118, 0.16)');

  const dusk = atmosphereVeils('anochecer', 'despejado');
  assert.equal(dusk.length, 2);
  assert.equal(dusk[0].color, 'rgba(118, 86, 162, 0.22)');
  assert.equal(dusk[1].color, 'rgba(176, 128, 210, 0.10)');

  const drizzle = atmosphereVeils('dia', 'garua');
  assert.equal(drizzle.length, 1);
  assert.equal(drizzle[0].color, 'rgba(120, 138, 152, 0.05)');

  const cloudy = atmosphereVeils('dia', 'nublado');
  assert.equal(cloudy[0].color, 'rgba(154, 162, 166, 0.20)');

  const rain = atmosphereVeils('dia', 'lluvia');
  assert.equal(rain[0].color, 'rgba(32, 48, 66, 0.18)');

  const wind = atmosphereVeils('dia', 'ventarron');
  assert.equal(wind[0].color, 'rgba(196, 152, 92, 0.15)');
});

test('paintWeatherEffects es determinista, por lotes (≤ 6 draw calls) y dentro del viewport', () => {
  const view: Viewport = { width: 1000, height: 600 };
  const camera: Camera = { center: [12, -24], zoom: 1.4, turn: 2 };

  for (const idleWeather of ['despejado', 'nublado'] as Weather[]) {
    const mock = createMockContext();
    paintWeatherEffects(mock.context, view, camera, 1234, idleWeather, 'dia');
    assert.equal(mock.drawCalls, 0);
  }

  const activeWeathers: Weather[] = ['garua', 'lluvia', 'ventarron'];
  const times: TimeOfDay[] = ['amanecer', 'dia', 'anochecer', 'noche'];

  for (const weather of activeWeathers) {
    for (const timeOfDay of times) {
      const m1 = createMockContext();
      const m2 = createMockContext();
      paintWeatherEffects(m1.context, view, camera, 4200, weather, timeOfDay);
      paintWeatherEffects(m2.context, view, camera, 4200, weather, timeOfDay);

      assert.ok(m1.drawCalls >= 1 && m1.drawCalls <= 6, `${weather}/${timeOfDay}: ${m1.drawCalls} draw calls`);
      assert.deepEqual(m1.calls, m2.calls, `${weather}/${timeOfDay} no es determinista`);

      for (const call of m1.calls) {
        if (call[0] === 'moveTo' || call[0] === 'lineTo') {
          const x = call[1] / 100;
          const y = call[2] / 100;
          assert.ok(x >= -1e-6 && x <= view.width + 1e-6, `${weather} x fuera de view: ${x}`);
          assert.ok(y >= -1e-6 && y <= view.height + 1e-6, `${weather} y fuera de view: ${y}`);
        }
      }
    }

    // Cambiar timeMs debe mover las partículas (no congeladas).
    const a = createMockContext();
    const b = createMockContext();
    paintWeatherEffects(a.context, view, camera, 1000, weather, 'dia');
    paintWeatherEffects(b.context, view, camera, 1500, weather, 'dia');
    assert.notDeepEqual(a.calls, b.calls, `${weather} no avanza con timeMs`);
  }
});

test('la garúa y la lluvia siempre caen y el polvo del ventarrón no retrocede, aun tras una hora de animación', () => {
  const view: Viewport = { width: 1000, height: 600 };
  const camera: Camera = { center: [12, -24], zoom: 1.48, turn: 3 };
  const frameMs = 42; // ritmo de la capa animada en MapSurface
  const frame = (weather: Weather, ms: number) => {
    const mock = createMockContext();
    paintWeatherEffects(mock.context, view, camera, ms, weather, 'dia');
    return particleBatches(mock.calls);
  };

  for (const weather of ['garua', 'lluvia', 'ventarron'] as Weather[]) {
    for (const startMs of [0, 20_000, 300_000, 3_600_000]) {
      let previous = frame(weather, startMs);
      assert.equal(previous.length, weather === 'garua' ? 1 : 2);
      const reference: Array<readonly [number, number]> = [];
      // 160 cuadros (6,7 s) cubren la envolvente de 6,4 s y varias ráfagas de 1,9 s.
      for (let i = 1; i <= 160; i++) {
        const ms = startMs + i * frameMs;
        const next = frame(weather, ms);
        next.forEach((points, b) => {
          assert.equal(points.length, previous[b].length);
          points.forEach(([x, y], j) => {
            const [px, py] = previous[b][j];
            const dx = wrappedStep(px, x, view.width);
            const dy = wrappedStep(py, y, view.height);
            const at = `${weather}, lote ${b}, partícula ${j}, ${ms / 1000} s`;
            if (weather === 'ventarron') {
              // Las motas junto al borde se sujetan al viewport; ahí su paso no es el del viento.
              if (Math.max(x, px) >= view.width - 4 || Math.max(y, py) >= view.height - 4) return;
              const ref = (reference[b] ??= [dx, dy]);
              assert.ok(dx * ref[0] + dy * ref[1] > 0, `${at}: el polvo retrocede (${dx}, ${dy})`);
              assert.ok(Math.hypot(dx, dy) < 40, `${at}: el polvo salta ${Math.hypot(dx, dy)} px`);
            } else {
              assert.ok(dy > 0 && dy < 40, `${at}: la gota se mueve ${dy} px en vertical`);
              assert.ok(Math.abs(dx) < 20, `${at}: la gota se mueve ${dx} px de lado`);
            }
          });
        });
        previous = next;
      }
    }
  }
});

test('acercar o alejar la cámara no hace saltar la lluvia, la garúa ni el polvo', () => {
  const view: Viewport = { width: 1000, height: 600 };
  const camera: Camera = { center: [12, -24], zoom: 1.48, turn: 3 };
  const zoomed: Camera = { ...camera, zoom: 1.5 };
  for (const weather of ['garua', 'lluvia', 'ventarron'] as Weather[]) {
    for (const ms of [20_000, 600_000]) {
      const a = createMockContext();
      const b = createMockContext();
      paintWeatherEffects(a.context, view, camera, ms, weather, 'dia');
      paintWeatherEffects(b.context, view, zoomed, ms, weather, 'dia');
      const before = particleBatches(a.calls);
      const after = particleBatches(b.calls);
      assert.equal(after.length, before.length);
      before.forEach((points, i) => points.forEach(([x, y], j) => {
        const [x2, y2] = after[i][j];
        const shift = Math.hypot(wrappedStep(x, x2, view.width), wrappedStep(y, y2, view.height));
        assert.ok(shift < 3, `${weather} a ${ms / 1000} s: la partícula ${j} del lote ${i} salta ${shift} px`);
      }));
    }
  }
});
