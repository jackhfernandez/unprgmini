export type Point = readonly [x: number, y: number];
export type LonLat = readonly [longitude: number, latitude: number];
export type AreaKind = 'campus' | 'building' | 'green' | 'court';
export type LineKind = 'road' | 'path';

export type CampusFeature =
  | {
      type: 'Feature';
      id: string;
      properties: { kind: AreaKind; height?: number; levels?: number };
      geometry: { type: 'Polygon'; coordinates: [LonLat[]] };
    }
  | {
      type: 'Feature';
      id: string;
      properties: { kind: LineKind; name?: string; highway: string; bicycle?: boolean; oneWayForBicycles?: boolean };
      geometry: { type: 'LineString'; coordinates: LonLat[] };
    }
  | {
      type: 'Feature';
      id: string;
      properties: { kind: 'gate' };
      geometry: { type: 'Point'; coordinates: LonLat };
    };

export type Place = {
  id: string;
  name: string;
  category: 'Entrada' | 'Facultad' | 'Académico' | 'Administración' | 'Servicio' | 'Espacio común';
  aliases: string[];
  position?: LonLat;
  featureId?: string;
  outsideCampus?: true;
  description: string;
  accessibility?: string;
  source: { label: string; url?: string };
};

export function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

export function searchPlaces(places: readonly Place[], query: string): Place[] {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const matches = places.filter((place) => {
    const keywords = normalizeSearch([place.name, place.category, ...place.aliases].join(' '));
    return terms.every((term) => /^\d+$/.test(term)
      ? new RegExp(`\\b${term}\\b`).test(keywords)
      : keywords.includes(term));
  });
  if (/^h\d{3}[ab]?$/i.test(query.trim())) {
    const code = normalizeSearch(query.trim());
    return matches.sort((a, b) =>
      Number(b.aliases.some((alias) => normalizeSearch(alias) === code))
      - Number(a.aliases.some((alias) => normalizeSearch(alias) === code)));
  }
  return matches;
}

export function placeUrl(href: string, placeId?: string): URL {
  const url = new URL(href);
  if (placeId) url.searchParams.set('lugar', placeId);
  else url.searchParams.delete('lugar');
  return url;
}
