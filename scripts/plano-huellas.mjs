import { readFile, writeFile } from 'node:fs/promises';
import { removedBuildings, splitBuildings } from '../src/data/landmarks.ts';
import { fieldBuildings, fieldGroves } from '../src/data/levantamiento.ts';
import { pointInRing, toWorld } from '../src/map/projection.ts';
import { extendDirectory } from '../src/data/huellas-identificadas.ts';

const repo = (path) => new URL(`../${path}`, import.meta.url);
const { features } = JSON.parse(await readFile(repo('src/data/campus.geojson'), 'utf8'));
const places = extendDirectory(JSON.parse(await readFile(repo('src/data/places.json'), 'utf8')), features);
const output = 'docs/levantamientos/';
const registry = repo(`${output}numeracion-huellas.csv`);
const prior = await readFile(registry, 'utf8').catch((error) => {
  if (error.code === 'ENOENT') return '';
  throw error;
});
const numbers = new Map(prior.trim().split('\n').slice(1).map((row) => {
  const [number, id] = row.split(',');
  return [id, number];
}));
let next = Math.max(0, ...[...numbers.values()].map((number) => Number(number.slice(1)))) + 1;
const boundary = features.find(({ properties }) => properties.kind === 'campus').geometry.coordinates[0].map(toWorld);
const average = (points) => points.reduce(([x, y], point) => [x + point[0] / points.length, y + point[1] / points.length], [0, 0]);
const footprints = [...features, ...fieldBuildings].filter(({ properties }) => properties.kind === 'building')
  .map(({ id, geometry }) => {
    const ring = geometry.coordinates[0].slice(0, -1).map(toWorld);
    return { id, ring, anchor: average(ring), parts: splitBuildings[id]?.map((part) => part.map(toWorld)) ?? [ring] };
  }).filter(({ anchor }) => pointInRing(anchor, boundary));

function csv(value) {
  return `"${value.replaceAll('"', '""')}"`;
}

for (const { id } of footprints) {
  if (!numbers.has(id)) numbers.set(id, `H${String(next++).padStart(3, '0')}`);
}
const rows = [...numbers].map(([id, number]) => {
  const footprint = footprints.find((item) => item.id === id);
  const names = places.filter(({ featureId }) => featureId === id)
    .map(({ id: placeId, name, code }) => /^edificio-h\d/.test(placeId) ? `${name} · ${code}` : name).join(' / ');
  const state = !footprint || removedBuildings[id] ? 'retirada'
    : id.startsWith('campo-') ? 'contorno aproximado' : names ? 'identificada' : 'pendiente de nombre';
  const parts = footprint?.parts.length ?? 0;
  return `${number},${id},${csv(state)},${csv(names)},${parts}`;
});
await writeFile(registry, `numero,huella_id,estado,nombre,partes\n${rows.join('\n')}\n`);

const xs = boundary.map(([x]) => x);
const ys = boundary.map(([, y]) => y);
const scale = 2.75;
const margin = 52;
const width = Math.ceil((Math.max(...xs) - Math.min(...xs)) * scale + 2 * margin);
const height = Math.ceil((Math.max(...ys) - Math.min(...ys)) * scale + 2 * margin + 82);
const screen = ([x, y]) => [margin + (x - Math.min(...xs)) * scale, margin + 55 + (y - Math.min(...ys)) * scale];
const path = (points) => points.map((point) => screen(point).map((value) => value.toFixed(1)).join(',')).join(' ');
const pieces = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Plano numerado de huellas de la Ciudad Universitaria UNPRG">`,
  `<rect width="${width}" height="${height}" fill="#f8f5eb"/>`,
  `<polygon points="${path(boundary)}" fill="#ede6d6" stroke="#777064" stroke-width="2"/>`,
];

for (const feature of [...features, ...fieldGroves]) {
  const { kind } = feature.properties;
  if (feature.geometry.type === 'LineString') {
    pieces.push(`<polyline points="${path(feature.geometry.coordinates.map(toWorld))}" fill="none" stroke="${kind === 'road' ? '#b2b9b6' : '#c9b99e'}" stroke-width="${kind === 'road' ? 3 : 1.3}"/>`);
  }
  if (feature.geometry.type === 'Polygon' && ['court', 'green'].includes(kind)) {
    pieces.push(`<polygon points="${path(feature.geometry.coordinates[0].map(toWorld))}" fill="${kind === 'court' ? '#b3d4d7' : '#cfdab2'}"/>`);
  }
}

const labels = [];
for (const { id, parts } of footprints) {
  const label = numbers.get(id);
  const color = id.startsWith('campo-') ? '#e1bc79' : places.some(({ featureId }) => featureId === id) ? '#91b8a6' : '#d4bca9';
  const retired = removedBuildings[id];
  parts.forEach((part, index) => {
    const dash = retired || id.startsWith('campo-') ? ' stroke-dasharray="3 2"' : '';
    pieces.push(`<polygon points="${path(part)}" fill="${retired ? '#e6e4db' : color}" stroke="#756456" stroke-width="1.1"${dash}/>`);
    labels.push({ anchor: screen(average(part)), label: parts.length > 1 ? label + 'AB'[index] : label });
  });
}

const used = [];
const captions = [];
for (const { anchor: [ax, ay], label } of labels.sort((a, b) => a.anchor[1] - b.anchor[1])) {
  const offsets = [[0, 0]];
  for (const step of [18, 32, 48, 65, 82]) {
    offsets.push([0, -step], [step, 0], [-step, 0], [0, step], [step, -step], [-step, -step], [step, step], [-step, step]);
  }
  const [dx, dy] = offsets.find(([dx, dy]) => !used.some(([x, y]) =>
    Math.abs(x - ax - dx) < 43 && Math.abs(y - ay - dy) < 18)) ?? [0, 0];
  const [x, y] = [ax + dx, ay + dy];
  used.push([x, y]);
  if (dx || dy) pieces.push(`<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#655b51" stroke-width="1"/>`);
  const size = label.length === 5 ? 41 : 34;
  captions.push(`<rect x="${(x - size / 2).toFixed(1)}" y="${(y - 8).toFixed(1)}" width="${size}" height="16" rx="3" fill="#fff9ee"/>`);
  captions.push(`<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${label}</text>`);
}
pieces.push('<g font-family="system-ui,sans-serif" font-size="12" font-weight="700" text-anchor="middle" fill="#273b42">', ...captions, '</g>');
pieces.push(
  `<rect width="${width}" height="89" fill="#f8f5eb"/>`,
  `<rect y="${height - 44}" width="${width}" height="44" fill="#f8f5eb"/>`,
  `<g font-family="system-ui,sans-serif" fill="#273b42"><text x="${margin}" y="44" font-size="31" font-weight="700">UNPRG · Huellas numeradas</text>`,
  `<text x="${margin}" y="73" font-size="17">Levantamiento del 19/12/2026 · Responde con el código H y el nombre del edificio.</text>`,
  `<text x="${width - margin - 60}" y="64" font-size="27" font-weight="700">↑ N</text></g>`,
);
pieces.push(`<text x="${margin}" y="${height - 24}" font-family="system-ui,sans-serif" font-size="15" fill="#273b42">Verde: identificado · Marrón: consulta pendiente · Dorado: contorno aproximado · Gris: retirado · © colaboradores de OpenStreetMap (ODbL)</text>`, '</svg>');
await writeFile(repo(`${output}plano-huellas-numeradas.svg`), pieces.join('\n') + '\n');
console.log(`${footprints.length} huellas numeradas.`);
