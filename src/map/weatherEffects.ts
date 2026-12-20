import { baseScale, project, type Camera, type Viewport } from './projection.ts';
import { BASE_WIND_DIRECTION, themeForTimeOfDay, windTravel, type TimeOfDay, type Weather } from './weather.ts';

function unitHash(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function wrap(value: number, span: number): number {
  const m = value % span;
  return m < 0 ? m + span : m;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function particleCount(area: number, density: number, min: number, max: number): number {
  return Math.round(clamp(area * density, min, max));
}

function rainColors(timeOfDay: TimeOfDay) {
  const night = themeForTimeOfDay(timeOfDay) === 'night';
  if (timeOfDay === 'amanecer') {
    return {
      drizzle: 'rgba(235, 226, 214, 0.34)',
      rainNear: 'rgba(232, 228, 222, 0.48)',
      rainFar: 'rgba(218, 214, 210, 0.24)',
      splash: 'rgba(240, 232, 222, 0.34)',
    };
  }
  if (timeOfDay === 'anochecer') {
    return {
      drizzle: 'rgba(208, 200, 232, 0.34)',
      rainNear: 'rgba(204, 198, 236, 0.46)',
      rainFar: 'rgba(182, 176, 216, 0.24)',
      splash: 'rgba(214, 206, 240, 0.32)',
    };
  }
  if (night) {
    return {
      drizzle: 'rgba(182, 206, 232, 0.34)',
      rainNear: 'rgba(176, 204, 236, 0.48)',
      rainFar: 'rgba(150, 180, 214, 0.24)',
      splash: 'rgba(188, 214, 242, 0.34)',
    };
  }
  return {
    drizzle: 'rgba(214, 228, 240, 0.34)',
    rainNear: 'rgba(208, 224, 240, 0.48)',
    rainFar: 'rgba(188, 208, 226, 0.26)',
    splash: 'rgba(222, 234, 246, 0.36)',
  };
}

function dustColors(timeOfDay: TimeOfDay) {
  const night = themeForTimeOfDay(timeOfDay) === 'night';
  if (night) {
    return {
      speck: 'rgba(196, 168, 126, 0.28)',
      streak: 'rgba(186, 152, 108, 0.14)',
    };
  }
  if (timeOfDay === 'amanecer') {
    return {
      speck: 'rgba(228, 178, 118, 0.36)',
      streak: 'rgba(216, 162, 98, 0.16)',
    };
  }
  return {
    speck: 'rgba(208, 168, 108, 0.34)',
    streak: 'rgba(198, 152, 92, 0.15)',
  };
}

export function paintWeatherEffects(
  context: CanvasRenderingContext2D,
  view: Viewport,
  camera: Camera,
  timeMs: number,
  weather: Weather,
  timeOfDay: TimeOfDay,
): void {
  if (weather === 'despejado' || weather === 'nublado') return;
  const { width, height } = view;
  if (width <= 0 || height <= 0) return;

  const t = timeMs / 1000;
  // Cada capa recorre la integral de su velocidad, `base × (calma + ráfaga × intensidad del viento)`.
  // Multiplicar la velocidad del instante por `t` hacía subir la lluvia cada vez que amainaba una ráfaga,
  // y más cuanto más tiempo llevaba lloviendo.
  const gustTravel = windTravel(timeMs);
  const travel = (base: number, calm: number, gust: number) => base * (calm * t + gust * gustTravel);
  // Dirección del viento base en este giro: el vaivén de ±5° de `windAt`, multiplicado por todo
  // el recorrido acumulado, también barría las partículas de lado.
  const projectedWind = project(BASE_WIND_DIRECTION, camera.turn);
  const windLen = Math.hypot(projectedWind[0], projectedWind[1]) || 1;
  const wx = projectedWind[0] / windLen;
  const wy = projectedWind[1] / windLen;

  const scale = baseScale(view) * camera.zoom;
  // El zoom alarga gotas, motas y trazos, pero no el recorrido: así acercar o alejar no los hace saltar.
  const zoomFactor = clamp(0.8 + camera.zoom * 0.18, 0.85, 1.45);
  const projectedCenter = project(camera.center, camera.turn);
  const camX = projectedCenter[0] * scale;
  const camY = projectedCenter[1] * scale;
  const area = width * height;

  context.save();
  context.beginPath();
  context.rect(0, 0, width, height);
  context.clip();

  if (weather === 'garua') {
    const colors = rainColors(timeOfDay);
    const count = particleCount(area, 0.00018, 60, 160);
    // Inclinación suave hacia abajo siguiendo levemente el viento proyectado.
    const dx = wx * 0.24;
    const dy = 1;
    const dirLen = Math.hypot(dx, dy);
    const ux = dx / dirLen;
    const uy = dy / dirLen;
    const fall = travel(145, 0.85, 0.15);

    context.beginPath();
    context.strokeStyle = colors.drizzle;
    context.lineWidth = 1;
    context.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const seed = i * 17 + 13;
      const rx = unitHash(seed);
      const ry = unitHash(seed + 1);
      const rv = unitHash(seed + 2);
      const dropLen = (3 + rv * 3) * clamp(zoomFactor, 0.9, 1.25);
      const distance = fall * (0.8 + rv * 0.4);
      const px = wrap(rx * width + ux * distance - camX * 0.65, width);
      const py = wrap(ry * height + uy * distance - camY * 0.65, height);
      const ex = clamp(px + ux * dropLen, 0, width);
      const ey = clamp(py + uy * dropLen, 0, height);
      context.moveTo(px, py);
      context.lineTo(ex, ey);
    }
    context.stroke();
  } else if (weather === 'lluvia') {
    const colors = rainColors(timeOfDay);
    const dx = wx * 0.42;
    const dy = 1;
    const dirLen = Math.hypot(dx, dy);
    const ux = dx / dirLen;
    const uy = dy / dirLen;

    // Capa trasera (más fina y lenta).
    const farCount = particleCount(area, 0.00022, 80, 210);
    const farFall = travel(360, 0.82, 0.24);
    context.beginPath();
    context.strokeStyle = colors.rainFar;
    context.lineWidth = 0.9;
    context.lineCap = 'round';
    for (let i = 0; i < farCount; i++) {
      const seed = i * 31 + 101;
      const rx = unitHash(seed);
      const ry = unitHash(seed + 1);
      const rv = unitHash(seed + 2);
      const dropLen = (11 + rv * 6) * zoomFactor;
      const distance = farFall * (0.85 + rv * 0.3);
      const px = wrap(rx * width + ux * distance - camX * 0.45, width);
      const py = wrap(ry * height + uy * distance - camY * 0.45, height);
      const ex = clamp(px + ux * dropLen, 0, width);
      const ey = clamp(py + uy * dropLen, 0, height);
      context.moveTo(px, py);
      context.lineTo(ex, ey);
    }
    context.stroke();

    // Capa principal (trazos largos y densos inclinados).
    const nearCount = particleCount(area, 0.00032, 120, 320);
    const nearFall = travel(520, 0.82, 0.26);
    context.beginPath();
    context.strokeStyle = colors.rainNear;
    context.lineWidth = 1.25;
    context.lineCap = 'round';
    for (let i = 0; i < nearCount; i++) {
      const seed = i * 43 + 7;
      const rx = unitHash(seed);
      const ry = unitHash(seed + 1);
      const rv = unitHash(seed + 2);
      const dropLen = (16 + rv * 10) * zoomFactor;
      const distance = nearFall * (0.85 + rv * 0.3);
      const px = wrap(rx * width + ux * distance - camX * 0.85, width);
      const py = wrap(ry * height + uy * distance - camY * 0.85, height);
      const ex = clamp(px + ux * dropLen, 0, width);
      const ey = clamp(py + uy * dropLen, 0, height);
      context.moveTo(px, py);
      context.lineTo(ex, ey);
    }
    context.stroke();

    // Pequeñas elipses de salpicadura deterministas en el suelo.
    const splashCount = particleCount(area, 0.00005, 16, 48);
    context.beginPath();
    context.strokeStyle = colors.splash;
    context.lineWidth = 1;
    for (let i = 0; i < splashCount; i++) {
      const seed = i * 53 + 211;
      const cycle = 0.55 + unitHash(seed + 2) * 0.35;
      const phase = wrap(t / cycle + unitHash(seed + 3), 1);
      if (phase > 0.65) continue;
      const p = phase / 0.65;
      const rx = 2 + p * 5 * zoomFactor;
      const ry = rx * 0.45;
      const sx = wrap(unitHash(seed) * width - camX, width);
      const sy = wrap(unitHash(seed + 1) * height - camY, height);
      const cx = clamp(sx, rx, Math.max(rx, width - rx));
      const cy = clamp(sy, ry, Math.max(ry, height - ry));
      context.moveTo(cx + rx, cy);
      context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    }
    context.stroke();
  } else if (weather === 'ventarron') {
    const colors = dustColors(timeOfDay);
    // Ráfagas en diagonal según la dirección del viento proyectada.
    const gustX = wx;
    const gustY = wy * 0.72 + 0.14;
    const dirLen = Math.hypot(gustX, gustY) || 1;
    const ux = gustX / dirLen;
    const uy = gustY / dirLen;

    // Motas de arena/polvo en un solo lote de fill.
    const speckCount = particleCount(area, 0.00018, 60, 170);
    const speckDrift = travel(240, 0.7, 0.65);
    context.beginPath();
    context.fillStyle = colors.speck;
    for (let i = 0; i < speckCount; i++) {
      const seed = i * 29 + 19;
      const rx = unitHash(seed);
      const ry = unitHash(seed + 1);
      const rv = unitHash(seed + 2);
      const distance = speckDrift * (0.7 + rv * 0.7);
      const size = (1 + rv * 1.4) * clamp(zoomFactor, 0.85, 1.3);
      const px = wrap(rx * width + ux * distance - camX * 0.75, width);
      const py = wrap(ry * height + uy * distance - camY * 0.75, height);
      context.rect(clamp(px, 0, Math.max(0, width - size)), clamp(py, 0, Math.max(0, height - size)), size, size * 0.75);
    }
    context.fill();

    // Leves cintas/ráfagas ocres muy sutiles que no tapan edificios ni interfaz.
    const streakCount = particleCount(area, 0.000022, 8, 22);
    const streakDrift = travel(320, 0.75, 0.6);
    context.beginPath();
    context.strokeStyle = colors.streak;
    context.lineWidth = 1.6;
    context.lineCap = 'round';
    for (let i = 0; i < streakCount; i++) {
      const seed = i * 61 + 313;
      const rx = unitHash(seed);
      const ry = unitHash(seed + 1);
      const rv = unitHash(seed + 2);
      const len = (36 + rv * 54) * zoomFactor;
      const distance = streakDrift * (0.8 + rv * 0.45);
      const px = wrap(rx * width + ux * distance - camX * 0.4, width);
      const py = wrap(ry * height + uy * distance - camY * 0.4, height);
      const ex = clamp(px + ux * len, 0, width);
      const ey = clamp(py + uy * len, 0, height);
      context.moveTo(px, py);
      context.lineTo(ex, ey);
    }
    context.stroke();
  }

  context.restore();
}
