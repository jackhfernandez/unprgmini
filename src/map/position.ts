import type { Point } from '../domain/campus.ts';
import { closestPointOnSegment, insideMap, pointInRing, toWorld } from './projection.ts';

export type UserPosition = { point: Point; accuracy: number };

type Reading = { coords: { longitude: number; latitude: number; accuracy: number } };

/** Desde este margen, en metros, el punto dice poco y el aviso habla del círculo. */
const looseAccuracy = 60;
/** Con más margen que este el círculo cubriría medio campus: no se dibuja nada. */
const uselessAccuracy = 250;

/** Redondea; desde 100 m, hacia arriba, para no quitarle margen a una lectura mala. */
function metres(distance: number): string {
  const rounded = distance < 100 ? Math.round(distance / 5) * 5 : Math.ceil(distance / 50) * 50;
  return rounded < 1000 ? `${rounded} m` : `${String(Math.round(rounded / 100) / 10).replace('.', ',')} km`;
}

function distanceToRing(point: Point, ring: readonly Point[]): number {
  return Math.min(...ring.map((corner, index) => {
    const [x, y] = closestPointOnSegment(point, corner, ring[(index + 1) % ring.length]);
    return Math.hypot(x - point[0], y - point[1]);
  }));
}

/**
 * Convierte una lectura del dispositivo en un punto del mapa y su mensaje. No hay punto si cae fuera de la zona
 * dibujada o si el margen es tan grande que no orienta. `campus` es el perímetro en metros.
 */
export function readPosition({ coords }: Reading, campus: readonly Point[]): { position?: UserPosition; message: string } {
  const point = toWorld([coords.longitude, coords.latitude]);
  const accuracy = Math.max(5, coords.accuracy);
  if (accuracy > uselessAccuracy) {
    return { message: `Tu dispositivo solo da una ubicación muy aproximada: puede fallar por unos ${metres(accuracy)}. No la marco en el mapa. Prueba al aire libre y desde un celular.` };
  }
  if (!insideMap(point)) return { message: 'Estás fuera de la zona que cubre el mapa.' };
  // Cerca del muro el margen no alcanza para saber de qué lado está: solo se avisa cuando no hay duda.
  const outside = campus.length > 2 && !pointInRing(point, campus) && distanceToRing(point, campus) > accuracy;
  const place = outside ? 'Estás fuera del campus. ' : '';
  const detail = accuracy > looseAccuracy
    ? `La lectura es poco precisa: puedes estar en cualquier parte del círculo, a unos ${metres(accuracy)} del punto azul. Al aire libre suele mejorar.`
    : `Estás cerca del punto azul: la lectura puede fallar por unos ${metres(accuracy)}.`;
  return { position: { point, accuracy }, message: `${place}${detail} El punto no te sigue; toca «Actualizar» si te moviste.` };
}

/** Mensaje para cada código de `GeolocationPositionError`. */
export function positionError(code: number): string {
  if (code === 1) return 'No diste permiso para usar tu ubicación. Si cambias de idea, actívala para esta página en los ajustes del navegador.';
  if (code === 3) return 'Tu ubicación está tardando demasiado. Prueba otra vez al aire libre.';
  return 'No se pudo obtener tu ubicación. Revisa que esté activada en tu dispositivo.';
}

/** Puntos del círculo de precisión sobre el suelo, para proyectarlo como elipse. */
export function accuracyRing({ point: [x, y], accuracy }: UserPosition): Point[] {
  return Array.from({ length: 36 }, (_, index) => {
    const angle = index * Math.PI / 18;
    return [x + Math.cos(angle) * accuracy, y + Math.sin(angle) * accuracy];
  });
}
