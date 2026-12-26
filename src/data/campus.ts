import rawGeometry from './campus.geojson?raw';
import rawDirectory from './places.json?raw';
import rawUrbanGeometry from './lambayeque.geojson?raw';
import type { CampusFeature, LonLat, Place } from '../domain/campus.ts';
import { extendDirectory } from './huellas-identificadas.ts';
import { fieldUrban } from './levantamiento.ts';

export const campus = (JSON.parse(rawGeometry) as {
  type: 'FeatureCollection';
  features: CampusFeature[];
}).features;

export const directory = extendDirectory(JSON.parse(rawDirectory) as Place[], campus);
export const urbanFeatures = [...(JSON.parse(rawUrbanGeometry) as { features: CampusFeature[] }).features, ...fieldUrban];

const perimeter = campus.find((feature) => feature.properties.kind === 'campus');

// La cobertura es una decisión editorial, no un límite oficial del campus. Hoy se dibuja todo el
// perímetro OSM; un recorte menor vuelve a mostrar con trama lo que queda fuera.
export const coverage: readonly LonLat[] = perimeter?.geometry.type === 'Polygon' ? perimeter.geometry.coordinates[0] : [];
