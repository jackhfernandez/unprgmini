import type { LonLat } from '../domain/campus.ts';

type Facade = 'gallery' | 'bands' | 'fins' | 'portico' | 'warehouse';
// `plan: 'z'` agrega el pasillo de planta baja en el cuello y las dos escaleras de los patios (ver map/pavilion.ts).
type BuildingArt = { facade: Facade; height: number; plan?: 'z' };

// Alturas de dibujo orientativas. No representan mediciones ni se muestran en las fichas.
export const buildingArt: Readonly<Record<string, BuildingArt | undefined>> = {
  'osm-way-708346927': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346929': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346928': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346932': { facade: 'gallery', height: 7.2, plan: 'z' },
  'osm-way-708346947': { facade: 'bands', height: 15 },
  'osm-way-1209870972': { facade: 'fins', height: 14 },
  'osm-way-1209870942': { facade: 'portico', height: 5 },
  'osm-way-1209870979': { facade: 'portico', height: 5.5 },
  'osm-way-1209870978': { facade: 'warehouse', height: 5 },
};

export const entrance: LonLat = [-79.9066383, -6.706302];
// Centro de la rotonda de la Plaza del Saber: el sendero circular de OSM (way 1209870952) tiene unos 18 m de diámetro.
export const plazaDelSaber: LonLat = [-79.9066839, -6.7068911];
