import type { CampusFeature, LonLat } from '../domain/campus.ts';

// Contorno de maqueta: punto de la hoja del 16/12 y fotos 110521–110731 del 19/12.
// Entre el Pabellón 1 y el paso que se ve junto a la torre gris. No es un levantamiento topográfico.
export const fieldBuildings: readonly CampusFeature[] = [{
  type: 'Feature',
  id: 'campo-arquitectura',
  properties: { kind: 'building' },
  geometry: {
    type: 'Polygon',
    coordinates: [[
      [-79.906690, -6.707738], [-79.906315, -6.707756], [-79.906319, -6.707872],
      [-79.906688, -6.707853], [-79.906696, -6.707873], [-79.906713, -6.707872],
      [-79.906708, -6.707832], [-79.906694, -6.707833], [-79.906690, -6.707738],
    ]],
  },
}];

export type FieldSurface = 'concreto';

// Superficie observada en tramos reconocibles; se aplica solo al dibujo.
export const fieldSurfaces: Readonly<Record<string, FieldSurface | undefined>> = {
  'osm-way-1582400544': 'concreto',
  'osm-way-1209870949': 'concreto',
  'osm-way-1209870973': 'concreto', // Vía al oeste del Coliseo, frente a la explanada.
};

export const fieldWalkways: readonly (readonly LonLat[])[] = [
  // Sigue el paso visto desde la fachada de Arquitectura, hasta la vía al este.
  [[-79.906298, -6.707721], [-79.906304, -6.707879], [-79.906266, -6.707881]],
  // Sendero paralelo a la fachada sur que aparece en la toma hacia la plaza de mástiles.
  [[-79.906047, -6.707192], [-79.905877, -6.707203], [-79.905540, -6.707221]],
];

export const fieldAccesses: readonly { position: LonLat; kind: 'rampa' | 'rebaje' }[] = [
  // Posiciones aproximadas del elemento, ubicadas por fachada/cruce, no por el GPS de la cámara.
  { position: [-79.905818, -6.707197], kind: 'rampa' }, // Rectorado, 110833
  { position: [-79.906304, -6.707839], kind: 'rampa' }, // Arquitectura, 110649
  { position: [-79.905457, -6.707335], kind: 'rebaje' }, // Esquina del portón del Coliseo, 111231
  { position: [-79.904607, -6.706351], kind: 'rampa' }, // Bienestar, 114302
];
