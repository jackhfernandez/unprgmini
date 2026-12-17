import { writeFile } from 'node:fs/promises';

const bbox = '-79.91075,-6.70995,-79.90255,-6.70492';
const campusId = 1022180911;
const gateId = 9427467861;
const endpoint = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`;
const response = await fetch(endpoint, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`OpenStreetMap: HTTP ${response.status}`);

const { elements } = await response.json();
const nodes = new Map(elements.filter((item) => item.type === 'node').map((node) => [node.id, node]));
const ways = elements.filter((item) => item.type === 'way').sort((a, b) => a.id - b.id);
const campus = ways.find((way) => way.id === campusId);
const gate = nodes.get(gateId);
if (!campus || !gate) throw new Error('La respuesta no incluyó el campus y la puerta de referencia.');

const position = ({ lon, lat }) => [lon, lat];
const lineFor = (way) => way.nodes.map((id) => {
  const node = nodes.get(id);
  if (!node) throw new Error(`Falta el nodo ${id} de la vía ${way.id}.`);
  return position(node);
});
const outline = lineFor(campus);

function insideCampus([x, y]) {
  let inside = false;
  for (let i = 1; i < outline.length; i++) {
    const [ax, ay] = outline[i - 1];
    const [bx, by] = outline[i];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}

function feature(element, kind, type, coordinates, extras = {}) {
  return {
    type: 'Feature',
    id: `osm-${element.type}-${element.id}`,
    properties: { kind, ...extras },
    geometry: { type, coordinates },
  };
}

const features = [
  feature(campus, 'campus', 'Polygon', [outline]),
  feature(gate, 'gate', 'Point', position(gate)),
];
for (const way of ways) {
  if (way.id === campusId) continue;
  const tags = way.tags ?? {};
  const closed = way.nodes[0] === way.nodes.at(-1) && way.nodes.length >= 4;
  const line = lineFor(way);
  const interior = line.some(insideCampus);
  if (closed && interior && tags.building && tags.building !== 'no') {
    const height = Number(tags.height?.replace(/ m$/, ''));
    const levels = Number(tags['building:levels']);
    features.push(feature(way, 'building', 'Polygon', [line], {
      ...(height > 0 ? { height } : {}),
      ...(levels > 0 ? { levels } : {}),
    }));
  } else if (closed && interior && ['park', 'garden', 'pitch'].includes(tags.leisure)) {
    features.push(feature(way, tags.leisure === 'pitch' ? 'court' : 'green', 'Polygon', [line]));
  } else if (tags.highway && !['proposed', 'construction'].includes(tags.highway) && tags.area !== 'yes') {
    // El recorte de visualización es local; no se publican vías lejanas solo porque cruzaron el bbox.
    const [west, south, east, north] = bbox.split(',').map(Number);
    if (!line.some(([x, y]) => x >= west && x <= east && y >= south && y <= north)) continue;
    const path = ['footway', 'path', 'pedestrian', 'steps', 'cycleway'].includes(tags.highway);
    const bicycle = ['yes', 'designated', 'permissive'].includes(tags.bicycle)
      || (tags.highway === 'cycleway' && !tags.bicycle && [undefined, 'yes', 'permissive'].includes(tags.access));
    const oneWay = tags['oneway:bicycle'] ?? tags.oneway ?? (tags.junction === 'roundabout' ? 'yes' : undefined);
    features.push(feature(way, path ? 'path' : 'road', 'LineString', line, {
      ...(tags.name ? { name: tags.name } : {}),
      highway: tags.highway,
      ...(bicycle ? { bicycle: true } : {}),
      ...(bicycle && oneWay && !['no', 'false', '0'].includes(oneWay) ? { oneWayForBicycles: true } : {}),
    }));
  }
}

const snapshot = { type: 'FeatureCollection', features };
const target = new URL('../src/data/campus.geojson', import.meta.url);
await writeFile(target, `{\n  "type": "FeatureCollection",\n  "features": [\n${features.map((item) => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]\n}\n`);
console.log(`${snapshot.features.length} elementos de OpenStreetMap → ${target.pathname}`);
