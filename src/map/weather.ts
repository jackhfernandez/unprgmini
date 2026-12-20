import type { Point } from '../domain/campus.ts';
import { project } from './projection.ts';

export type TimeOfDay = 'amanecer' | 'dia' | 'anochecer' | 'noche';
export type Weather = 'despejado' | 'nublado' | 'garua' | 'lluvia' | 'ventarron';
export type Theme = 'day' | 'night';

export const TIME_OF_DAY_OPTIONS: readonly TimeOfDay[] = ['amanecer', 'dia', 'anochecer', 'noche'];
export const WEATHER_OPTIONS: readonly Weather[] = ['despejado', 'nublado', 'garua', 'lluvia', 'ventarron'];

export function themeForTimeOfDay(timeOfDay: TimeOfDay): Theme {
  return timeOfDay === 'amanecer' || timeOfDay === 'dia' ? 'day' : 'night';
}

export function toggleTimeOfDay(timeOfDay: TimeOfDay): TimeOfDay {
  return timeOfDay === 'amanecer' || timeOfDay === 'dia' ? 'noche' : 'dia';
}

export type WindSample = { direction: Point; strength: number };

export const BASE_WIND_DIRECTION: Point = [0.8191520442889918, -0.573576436351046];

const TAU = Math.PI * 2;
const MAX_WIND_ANGLE_OFFSET = (5 * Math.PI) / 180;
const WIND_ENVELOPE_RATE = TAU / 6.4;
const WIND_GUST_RATE = TAU / 1.9;
const WIND_GUST_PHASE = 1.1;

export function windAt(timeMs: number): WindSample {
  const t = timeMs / 1000;
  // Dos ondas inconmensurables (~6.4 s y ~1.9 s) para ráfagas naturales y variación clara cada 0.5 s.
  const envelope = Math.sin(t * WIND_ENVELOPE_RATE);
  const gust = Math.sin(t * WIND_GUST_RATE + WIND_GUST_PHASE);
  const rawStrength = 0.5 + 0.28 * envelope + 0.22 * gust;
  const strength = Math.max(0.25, Math.min(1.0, 0.25 + 0.75 * rawStrength));

  // Oscilación angular suave de ±5° alrededor de BASE_WIND_DIRECTION.
  const angleOffset =
    MAX_WIND_ANGLE_OFFSET *
    (0.65 * Math.sin(t * (TAU / 5.3) + 0.4) + 0.35 * Math.sin(t * (TAU / 2.3) + 2.0));
  const cos = Math.cos(angleOffset);
  const sin = Math.sin(angleOffset);
  const rx = BASE_WIND_DIRECTION[0] * cos - BASE_WIND_DIRECTION[1] * sin;
  const ry = BASE_WIND_DIRECTION[0] * sin + BASE_WIND_DIRECTION[1] * cos;
  const len = Math.hypot(rx, ry) || 1;
  const direction: Point = [rx / len, ry / len];

  return { direction, strength };
}

/**
 * Recorrido del viento entre 0 y `timeMs`: la integral exacta de `windAt(t).strength`, en segundos a intensidad 1.
 * Siempre crece, porque la intensidad nunca baja de 0.25; lo que avanza con este recorrido nunca retrocede.
 */
export function windTravel(timeMs: number): number {
  const t = timeMs / 1000;
  // strength = 0.25 + 0.75 · (0.5 + 0.28 · envolvente + 0.22 · ráfaga) = 0.625 + 0.21 · sin(a·t) + 0.165 · sin(b·t + φ);
  // su recorte a [0.25, 1] nunca actúa.
  return 0.625 * t
    + (0.21 / WIND_ENVELOPE_RATE) * (1 - Math.cos(t * WIND_ENVELOPE_RATE))
    + (0.165 / WIND_GUST_RATE) * (Math.cos(WIND_GUST_PHASE) - Math.cos(t * WIND_GUST_RATE + WIND_GUST_PHASE));
}

export const SWAY_LEVELS = [0.2, 0.52, 0.84, 1.16] as const;

export function swayVariantIndex(timeMs: number): number {
  const s = windAt(timeMs).strength;
  if (s < 0.49) return 0;
  if (s < 0.625) return 1;
  if (s < 0.76) return 2;
  return 3;
}

export type TreeSway = { direction: Point; strength: number };

export function treeSwayShift(
  tree: { rise: number; radius: number; palm?: boolean; shrub?: boolean },
  sway: TreeSway,
  turn: number,
): Point {
  if (sway.strength === 0) return [0, 0];
  const projected = project(sway.direction, turn);
  const len = Math.hypot(projected[0], projected[1]);
  if (len === 0) return [0, 0];
  const amplitude = tree.shrub
    ? 0.12
    : tree.palm
      ? Math.min(2.6, Math.max(1.2, tree.rise * 0.25))
      : Math.min(1.9, Math.max(0.85, tree.radius * 0.5));
  const scale = amplitude * sway.strength / len;
  return [projected[0] * scale, projected[1] * scale];
}

export function weatherSpeedScale(weather: Weather): number {
  return weather === 'ventarron' ? 0.85 : 1;
}

function hashId(id: string): number {
  // FNV-1a 32-bit con mezcla final (avalancha) para repartir bien IDs secuenciales.
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function campusPeopleVisibleInWeather(id: string, weather: Weather): boolean {
  if (weather !== 'lluvia') return true;
  return (hashId(id) & 1) === 0;
}

export function shadowAlphaScale(timeOfDay: TimeOfDay, weather: Weather): number {
  const isDawn = timeOfDay === 'amanecer';
  const isCloudy = weather === 'nublado';
  if (isDawn && isCloudy) return 0.5;
  if (isDawn) return 0.72;
  if (isCloudy) return 0.58;
  return 1;
}

export type AtmosphereVeil = { color: string; composite?: GlobalCompositeOperation };

export function groundDarkenVeil(weather: Weather): string | null {
  if (weather === 'garua') return 'rgba(30, 44, 58, 0.08)';
  if (weather === 'lluvia') return 'rgba(22, 34, 48, 0.24)';
  return null;
}

export function atmosphereVeils(timeOfDay: TimeOfDay, weather: Weather): AtmosphereVeil[] {
  const veils: AtmosphereVeil[] = [];
  if (timeOfDay === 'amanecer') {
    veils.push({ color: 'rgba(255, 192, 118, 0.16)' });
  } else if (timeOfDay === 'anochecer') {
    veils.push({ color: 'rgba(118, 86, 162, 0.22)' });
    veils.push({ color: 'rgba(176, 128, 210, 0.10)' });
  }

  if (weather === 'nublado') {
    veils.push({ color: 'rgba(154, 162, 166, 0.20)' });
  } else if (weather === 'garua') {
    veils.push({ color: 'rgba(120, 138, 152, 0.05)' });
  } else if (weather === 'lluvia') {
    veils.push({ color: 'rgba(32, 48, 66, 0.18)' });
  } else if (weather === 'ventarron') {
    veils.push({ color: 'rgba(196, 152, 92, 0.15)' });
  }
  return veils;
}
