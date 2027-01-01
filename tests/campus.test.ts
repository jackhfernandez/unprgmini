import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { collapseGroups, placeUrl, searchPlaces, similarPlaces } from '../src/domain/campus.ts';
import type { CampusFeature, Place } from '../src/domain/campus.ts';
import { buildingArt, busGate, closedKiosk, posgradoGate, walkwayKiosk } from '../src/data/landmarks.ts';
import { fieldBuildings, fieldGroves, fieldUrban } from '../src/data/levantamiento.ts';
import { extendDirectory, identifiedFootprints } from '../src/data/huellas-identificadas.ts';
import { pavilionLayout, stairFootprint } from '../src/map/pavilion.ts';
import { pointInRing, toWorld } from '../src/map/projection.ts';

const places: Place[] = JSON.parse(readFileSync(new URL('../src/data/places.json', import.meta.url), 'utf8'));
const loadGeometry = (name: string): CampusFeature[] =>
  JSON.parse(readFileSync(new URL(`../src/data/${name}.geojson`, import.meta.url), 'utf8')).features;
const features = [...loadGeometry('campus'), ...fieldBuildings, ...fieldGroves, ...loadGeometry('lambayeque'), ...fieldUrban];
const directory = extendDirectory(places, features);

test('el directorio contiene referencias consistentes a la geometría', () => {
  assert.equal(new Set(features.map(({ id }) => id)).size, features.length);
  assert.equal(new Set(directory.map(({ id }) => id)).size, directory.length);
  assert.ok(directory.length > 0);
  const boundary = features.find((feature) => feature.properties.kind === 'campus');
  if (boundary?.geometry.type !== 'Polygon') assert.fail('Falta el perímetro del campus');
  const ring = boundary.geometry.coordinates[0];
  assert.deepEqual(ring[0], ring.at(-1));
  for (const place of directory) {
    assert.match(place.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(place.name && place.source.label, place.id);
    if (!place.position) {
      assert.equal(place.featureId, undefined, place.id);
      continue;
    }
    assert.equal(place.position.length, 2);
    assert.ok(place.position.every(Number.isFinite), place.id);
    if (!place.featureId) continue;
    const feature = features.find(({ id }) => id === place.featureId);
    if (!feature) assert.fail(`No existe ${place.featureId}`);
    if (feature.geometry.type === 'Point') assert.deepEqual(place.position, feature.geometry.coordinates);
    if (feature.geometry.type === 'Polygon') {
      assert.ok(pointInRing(toWorld(place.position), feature.geometry.coordinates[0].map(toWorld)), place.id);
      assert.equal(!!place.outsideCampus, !pointInRing(toWorld(place.position), ring.map(toWorld)), place.id);
    }
  }
});

test('la búsqueda permite siglas, tildes y términos en distinto orden', () => {
  assert.equal(searchPlaces(directory, ' XXIII   JUÁN ')[0]?.id, 'entrada-juan-xxiii');
  assert.equal(searchPlaces(directory, 'mayo dos')[0]?.id, 'entrada-juan-xxiii');
  assert.equal(searchPlaces(directory, 'aula ficticia').length, 0);
  assert.equal(searchPlaces(directory, 'idiomas')[0]?.id, 'centro-de-idiomas');
  assert.equal(searchPlaces(directory, 'material deportivo')[0]?.id, 'almacen-deportivo');
  assert.equal(searchPlaces(directory, 'bienestar')[0]?.id, 'bienestar-universitario');
  assert.equal(searchPlaces(directory, 'FACEAC')[0]?.id, 'faceac');
  assert.equal(searchPlaces(directory, 'FMV')[0]?.id, 'medicina-veterinaria');
  assert.equal(searchPlaces(directory, 'voleibol')[0]?.featureId, 'osm-way-1582400540');
  assert.equal(searchPlaces(directory, 'ingenieria computacion informatica')[0]?.id, 'ingenieria-computacion-informatica');
  assert.equal(searchPlaces(directory, 'parque infantil')[0]?.featureId, 'osm-relation-1338542');
  for (const query of ['Brüning', 'bruning', 'museo de lambayeque']) assert.equal(searchPlaces(directory, query)[0]?.id, 'museo-bruning');
  assert.equal(searchPlaces(directory, 'iglesia')[0]?.id, 'iglesia-san-pedro-lambayeque');
  for (const [query, id] of [
    ['hospital', 'hospital-belen'], ['emergencia', 'hospital-belen'], ['mercado modelo', 'mercado-modelo-lambayeque'],
    ['supermercado', 'metro-lambayeque'], ['chiclayo', 'paradero-micros-chiclayo'], ['paradero', 'paradero-buses'],
  ]) assert.equal(searchPlaces(directory, query)[0]?.id, id, query);
  assert.equal(searchPlaces(directory, 'útiles de escritorio')[0]?.id, 'quiosco-electronica');
  assert.deepEqual(searchPlaces(directory, 'útiles de escritorio')[0]?.position, walkwayKiosk.position);
  assert.equal(searchPlaces(directory, 'útiles de escritorio')[0]?.featureId, undefined);
  assert.equal(searchPlaces(directory, 'H038')[0]?.id, 'comedor-universitario');
  assert.equal(searchPlaces(directory, 'H012B')[0]?.featureId, 'osm-way-708346935');
});

test('la búsqueda reconoce los nombres de uso diario', () => {
  for (const query of ['baño', 'Baños', 'banos', 'SSHH', 'ss.hh', 'servicios higiénicos']) {
    assert.deepEqual(searchPlaces(directory, query).map(({ id }) => id), ['edificio-h001'], query);
  }
  assert.ok(searchPlaces(directory, 'biología').some(({ id }) => id === 'edificio-h008'));
  // La ficha manual de FACEAC no tiene pin; la búsqueda también ofrece los edificios que sí lo tienen.
  for (const query of ['economía', 'contabilidad']) assert.ok(searchPlaces(directory, query).some(({ position }) => position), query);
});

test('sugiere lugares parecidos solo cuando el error es pequeño', () => {
  for (const [query, id] of [
    ['bibloteca', 'biblioteca'], ['biblioteac', 'biblioteca'], ['comeor', 'comedor-universitario'], ['rectorao', 'rectorado'],
    ['posgardo', 'posgrado'], ['pabelon 1', 'pabellon-1'], ['plaza del sabeer', 'plaza-del-saber'],
  ]) {
    assert.equal(searchPlaces(directory, query).length, 0, query);
    assert.equal(similarPlaces(directory, query)[0]?.id, id, query);
  }
  // Los números, los códigos y las palabras cortas no se adivinan.
  for (const query of ['', '   ', 'pabellon 5', 'H099', 'banco', 'perro', 'matrícula', 'cafetería', 'aula sin datos', 'aula ficticia']) {
    assert.deepEqual(similarPlaces(directory, query), [], query);
  }
});

test('la búsqueda reúne los edificios de cada facultad en una ficha', () => {
  const find = (query: string) => collapseGroups(searchPlaces(directory, query));
  assert.deepEqual(find('fachse').map(({ id }) => id), ['fachse']);
  assert.equal(find('fachse')[0].members?.length, 9);
  assert.deepEqual(find('derecho').map(({ id }) => id), ['facultad-derecho']);
  // El Decanato de Medicina Humana tiene nombre propio y sigue como resultado aparte.
  assert.ok(find('medicina humana').some(({ id }) => id === 'decanato-medicina-humana'));
  // Un código exacto lleva a su edificio, no a la facultad.
  assert.equal(find('H036')[0]?.id, 'edificio-h036');
  const names = collapseGroups(directory).map(({ name }) => name);
  assert.equal(new Set(names).size, names.length, 'la lista completa no repite nombres');
  assert.ok(names.every((name) => !/H\d{3}/.test(name)), 'los códigos del plano no se muestran como nombre');
});

test('la escuela de Informática reúne sus dos bloques en construcción junto a los Laboratorios de Física', () => {
  const school = collapseGroups(searchPlaces(directory, 'informática'))[0];
  assert.equal(school?.id, 'ingenieria-computacion-informatica');
  assert.match(school.description, /en construcción.*Edificio de Electrónica/);
  assert.equal(school.members?.length, 2);
  for (const id of school.members!) {
    const block = directory.find((place) => place.id === id);
    assert.equal(buildingArt[block?.featureId ?? '']?.facade, 'obra', id);
    assert.match(block!.description, /aproximados/);
    assert.equal(block!.near?.name, 'Laboratorios de Física — FACFyM');
  }
});

test('cada ficha de facultad reúne edificios con pin y con una referencia cercana', () => {
  const groups = directory.filter(({ members }) => members);
  assert.equal(groups.length, 14);
  const claimed = groups.flatMap(({ members }) => members!);
  assert.equal(new Set(claimed).size, claimed.length, 'un edificio pertenece a una sola ficha');
  for (const id of claimed) {
    const place = directory.find((candidate) => candidate.id === id);
    assert.ok(place?.position && place.near, id);
    assert.ok(place.near.meters >= 10 && place.near.meters <= 150, `${id}: ${place.near.meters} m de ${place.near.name}`);
    assert.notEqual(place.near.name, place.name);
  }
});

test('la vista previa al compartir usa una imagen publicada con las medidas declaradas', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const meta = (property: string) => html.match(new RegExp(`<meta property="${property}" content="([^"]+)"`))?.[1];
  for (const property of ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt']) assert.ok(meta(property), property);
  const base = meta('og:url')!;
  assert.ok(base.startsWith('https://') && base.endsWith('/unprgmini/'));
  assert.ok(meta('og:image')!.startsWith(base));
  const image = readFileSync(new URL(`../public/${meta('og:image')!.slice(base.length)}`, import.meta.url));
  assert.equal(image.toString('latin1', 1, 4), 'PNG');
  assert.equal(image.readUInt32BE(16), Number(meta('og:image:width')));
  assert.equal(image.readUInt32BE(20), Number(meta('og:image:height')));
  assert.ok(image.length < 600_000, 'WhatsApp descarta las imágenes de 600 kB o más');
});

test('cada código aceptado del levantamiento conserva su relación con la huella del plano', () => {
  const registry = readFileSync(new URL('../docs/levantamientos/numeracion-huellas.csv', import.meta.url), 'utf8');
  const codes = new Map(registry.trim().split('\n').slice(1).map((line) => {
    const [code, featureId] = line.split(',');
    return [code, featureId];
  }));
  const supplied = readFileSync(new URL('../docs/levantamientos/Codigos_y_Nombres_Huellas_UNPRG_llenado.csv', import.meta.url), 'utf8');
  const candidates = supplied.split(/\r?\n/).flatMap((line) => {
    const code = line.match(/^(H\d{3})[AB]?,\s*\S/)?.[1];
    return code ? [code] : [];
  });
  const exceptions = ['H035', 'H075', 'H081', 'H083', 'H084'];
  assert.deepEqual(new Set(identifiedFootprints.map(([code]) => code)), new Set([...candidates.filter((code) => !exceptions.includes(code)), 'H074']));
  for (const [code, way] of identifiedFootprints) {
    assert.equal(codes.get(code), `osm-way-${way}`);
    assert.equal(searchPlaces(directory, code)[0]?.featureId, `osm-way-${way}`);
  }
});

test('los cuatro pabellones en Z tienen huellas distintas y los lugares pendientes no tienen pin', () => {
  const pabellones = ['708346927', '708346929', '708346928', '708346932'];
  pabellones.forEach((id, index) => {
    const place = searchPlaces(directory, `pabellon ${index + 1}`)[0];
    assert.equal(place?.featureId, `osm-way-${id}`);
    assert.equal(buildingArt[place.featureId]?.facade, 'gallery');
  });
  for (const id of ['ingenieria-computacion-informatica', 'losa-comedor', 'agronomia', 'faceac']) {
    const place = directory.find((item) => item.id === id);
    assert.ok(place, id);
    assert.equal(place.position, undefined, id);
  }
});

test('cada pabellón tiene el pasillo en el cuello y dos escaleras simétricas en los patios', () => {
  for (const id of ['708346927', '708346929', '708346928', '708346932']) {
    const feature = features.find((item) => item.id === `osm-way-${id}`);
    if (feature?.geometry.type !== 'Polygon') assert.fail(id);
    const ring = feature.geometry.coordinates[0].slice(0, -1).map(toWorld);
    const layout = pavilionLayout(ring);
    const { start, end, north, south } = layout.neck;
    assert.ok(end - start > 6 && end - start < 10, `cuello de ${id}`);
    assert.ok(south - north > 8 && south - north < 12, `patios de ${id}`);
    const [west, east] = layout.stairs;
    assert.deepEqual([west.side, east.side], [1, -1]);
    for (const stair of layout.stairs) {
      // El descanso queda en el patio: fuera del edificio y sin tocar la barra de enfrente.
      for (const corner of stairFootprint(layout, stair).slice(2)) assert.ok(!pointInRing(corner, ring), `escalera de ${id}`);
    }
    assert.ok(west.center < start && east.center > end, `escaleras a cada lado del cuello en ${id}`);
  }
});

test('el enlace directo preserva la ruta base y otros parámetros', () => {
  const url = placeUrl('https://example.com/unprgmini/?tema=noche#campus', 'entrada-juan-xxiii');
  assert.equal(url.pathname, '/unprgmini/');
  assert.equal(url.searchParams.get('lugar'), 'entrada-juan-xxiii');
  assert.equal(url.searchParams.get('tema'), 'noche');
  assert.equal(placeUrl(url.href).href, 'https://example.com/unprgmini/?tema=noche#campus');
});

test('las puertas de Posgrado y de buses tienen coordenadas válidas, tangentes unitarias y correspondencia con sus vías OSM', () => {
  for (const gate of [posgradoGate, busGate]) {
    assert.equal(gate.position.length, 2);
    assert.ok(gate.position.every(Number.isFinite));
    const norm = Math.hypot(gate.tangent[0], gate.tangent[1]);
    assert.ok(Math.abs(norm - 1) < 1e-3, `tangente no unitaria: ${norm}`);
  }
  const posgradoSpur = features.find(({ id }) => id === 'osm-way-1188723895');
  const busSpur = features.find(({ id }) => id === 'osm-way-1188723894');
  assert.ok(posgradoSpur?.geometry.type === 'LineString');
  assert.ok(busSpur?.geometry.type === 'LineString');
  // Puerta de Posgrado queda en el retranqueo del cerco junto al acceso 1188723895 (~3 m al NNO del eje vehicular).
  const posPos = toWorld(posgradoGate.position);
  const posSpurEnd = toWorld(posgradoSpur.geometry.coordinates[0]);
  assert.ok(Math.hypot(posPos[0] - posSpurEnd[0], posPos[1] - posSpurEnd[1]) < 4);
  // Puerta sur de buses coincide con el ingreso 1188723894 sobre la Panamericana Norte (1N).
  const busPos = toWorld(busGate.position);
  const busSpurEnd = toWorld(busSpur.geometry.coordinates[0]);
  assert.ok(Math.hypot(busPos[0] - busSpurEnd[0], busPos[1] - busSpurEnd[1]) < 0.5);
  // Están separadas (no se confunde el acceso sur de buses con Puerta de Posgrado).
  assert.ok(Math.hypot(posPos[0] - busPos[0], posPos[1] - busPos[1]) > 100);
  // El quiosco cerrado queda al norte del almacén deportivo (1209870978), despejado de su huella.
  const warehouse = features.find(({ id }) => id === 'osm-way-1209870978');
  assert.ok(warehouse?.geometry.type === 'Polygon');
  const warehouseRing = warehouse.geometry.coordinates[0].slice(0, -1).map(toWorld);
  const warehouseNorth = Math.min(...warehouseRing.map(([, y]) => y));
  const kioskPos = toWorld(closedKiosk.position);
  assert.ok(!pointInRing(kioskPos, warehouseRing));
  assert.ok(kioskPos[1] < warehouseNorth - 4, `quiosco debe quedar al norte del almacén: ${kioskPos[1]} vs ${warehouseNorth}`);
});
