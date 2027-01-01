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
  /** Código permanente de la huella en el plano, para distinguir edificios que comparten nombre. */
  code?: string;
  /** Referencia conocida más cercana al pin, en línea recta. */
  near?: { name: string; meters: number };
  /** IDs de los edificios que reúne la ficha de una facultad u oficina. */
  members?: readonly string[];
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

/** Reemplaza los edificios que comparten nombre por la ficha que los reúne, si está en la misma lista. */
export function collapseGroups(matches: readonly Place[]): Place[] {
  const groups = matches.filter(({ members }) => members);
  const groupOf = (place: Place) => groups.find((group) => (
    group.members!.includes(place.id) && (group.name.startsWith(place.name) || place.name.startsWith(group.name))
  ));
  return [...new Set(matches.map((place) => groupOf(place) ?? place))];
}

// Distancia de edición que cuenta como un solo error dos letras vecinas cambiadas de orden.
function editDistance(a: string, b: string): number {
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row++) {
    const current = [row];
    for (let column = 1; column <= b.length; column++) {
      const same = a[row - 1] === b[column - 1];
      current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + (same ? 0 : 1));
      if (row > 1 && column > 1 && a[row - 1] === b[column - 2] && a[row - 2] === b[column - 1]) {
        current[column] = Math.min(current[column], beforePrevious[column - 2] + 1);
      }
    }
    beforePrevious = previous;
    previous = current;
  }
  return previous[b.length];
}

// Errores que se perdonan según el largo. Con menos de seis letras se confundirían palabras distintas, como «banco» y «baños»; los números y códigos H deben coincidir.
function allowedTypos(term: string): number {
  if (term.length < 6 || /\d/.test(term)) return 0;
  return term.length < 8 ? 1 : 2;
}

/** Lugares con un nombre parecido, para sugerir cuando `searchPlaces` no encuentra nada. */
export function similarPlaces(places: readonly Place[], query: string): Place[] {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return places.flatMap((place) => {
    const words = normalizeSearch([place.name, place.category, ...place.aliases].join(' ')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    let typos = 0;
    for (const term of terms) {
      const allowed = allowedTypos(term);
      const closest = Math.min(...words.map((word) => (
        word === term || (term.length >= 4 && word.startsWith(term)) ? 0
          : Math.abs(word.length - term.length) > allowed ? Infinity : editDistance(term, word)
      )));
      if (closest > allowed) return [];
      typos += closest;
    }
    return [{ place, typos }];
  }).sort((a, b) => a.typos - b.typos).map(({ place }) => place);
}

export function placeUrl(href: string, placeId?: string): URL {
  const url = new URL(href);
  if (placeId) url.searchParams.set('lugar', placeId);
  else url.searchParams.delete('lugar');
  return url;
}
