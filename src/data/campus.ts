import rawGeometry from './campus.geojson?raw';
import rawDirectory from './places.json?raw';
import type { CampusFeature, LonLat, Place } from '../domain/campus.ts';

export const campus = (JSON.parse(rawGeometry) as {
  type: 'FeatureCollection';
  features: CampusFeature[];
}).features;

export const directory = JSON.parse(rawDirectory) as Place[];

// La cobertura es una decisión editorial, no un límite oficial del campus.
export const coverage: readonly LonLat[] = [
  [-79.90808, -6.70614],
  [-79.90435, -6.70616],
  [-79.90435, -6.70823],
  [-79.90808, -6.70823],
];
