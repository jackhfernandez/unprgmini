import { readFile, writeFile } from 'node:fs/promises';

const bbox = '-79.90765,-6.70632,-79.9036,-6.70328';
const endpoint = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`;
const response = await fetch(endpoint, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`OpenStreetMap: HTTP ${response.status}`);

const { elements } = await response.json();
const nodes = new Map(elements.filter(({ type }) => type === 'node').map(({ id, lon, lat }) => [id, [lon, lat]]));
const ways = new Map(elements.filter(({ type }) => type === 'way').map((way) => [way.id, way]));
const { features: campus } = JSON.parse(await readFile(new URL('../src/data/campus.geojson', import.meta.url), 'utf8'));
const campusIds = new Set(campus.map(({ id }) => id));
const features = [];

function add(element, kind, type, ids, extra = {}) {
  const coordinates = ids.map((id) => {
    const point = nodes.get(id);
    if (!point) throw new Error(`Falta el nodo ${id} de OSM.`);
    return point;
  });
  features.push({
    type: 'Feature', id: `osm-${element.type}-${element.id}`, properties: { kind, ...extra },
    geometry: { type, coordinates: type === 'Polygon' ? [coordinates] : coordinates },
  });
}

for (const id of [1337429, 1338542]) {
  const relation = elements.find((element) => element.type === 'relation' && element.id === id);
  if (!relation || relation.members.some(({ type, role, ref }) => type !== 'way' || role !== 'outer' || !ways.has(ref))) {
    throw new Error(`La relación ${id} no contiene un contorno exterior simple.`);
  }
  const parts = relation.members.map(({ ref }) => [...ways.get(ref).nodes]);
  const ring = parts.shift();
  while (parts.length) {
    const tail = ring.at(-1);
    const index = parts.findIndex((part) => part[0] === tail || part.at(-1) === tail);
    if (index < 0) throw new Error(`No se pudo cerrar la relación ${id}.`);
    const [next] = parts.splice(index, 1);
    if (next[0] !== tail) next.reverse();
    ring.push(...next.slice(1));
  }
  if (ring[0] !== ring.at(-1)) throw new Error(`Contorno abierto: ${id}.`);
  add(relation, 'green', 'Polygon', ring);
}

const church = ways.get(91235681);
if (!church || church.nodes[0] !== church.nodes.at(-1)) throw new Error('Falta el contorno de la iglesia San Pedro.');
add(church, 'building', 'Polygon', church.nodes);

for (const way of [...ways.values()].sort((a, b) => a.id - b.id)) {
  if (campusIds.has(`osm-way-${way.id}`)) continue;
  const { highway, name, area } = way.tags ?? {};
  if (!highway || area === 'yes' || ['construction', 'proposed'].includes(highway)) continue;
  const [west, south, east, north] = bbox.split(',').map(Number);
  if (!way.nodes.some((id) => {
    const [lon, lat] = nodes.get(id);
    return lon >= west && lon <= east && lat >= south && lat <= north;
  })) continue;
  const kind = ['footway', 'path', 'pedestrian', 'steps', 'cycleway'].includes(highway) ? 'path' : 'road';
  add(way, kind, 'LineString', way.nodes, { highway, ...(name ? { name } : {}) });
}

await writeFile(new URL('../src/data/lambayeque.geojson', import.meta.url), `{
  "type": "FeatureCollection",
  "features": [
${features.map((feature) => `    ${JSON.stringify(feature)}`).join(',\n')}
  ]
}
`);
console.log(`${features.length} elementos del entorno de Lambayeque.`);
