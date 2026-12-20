import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { CampusFeature, Point } from '../src/domain/campus.ts';
import {
  busStop, closedKiosk, comedorGate, courtyardShrine, drinkingFountain, virginShrine, walkwayKiosk,
} from '../src/data/landmarks.ts';
import { fieldBuildings, fieldGroves } from '../src/data/levantamiento.ts';
import {
  campusPeopleFrame, campusPersonIds, lunchRoundAt, prepareCampusPeople, studyBuildingIds, type CampusPersonPose,
} from '../src/map/campusPeople.ts';
import { preparePavilionPeople } from '../src/map/pavilionPeople.ts';
import { closestPointOnSegment, pointInRing, toWorld } from '../src/map/projection.ts';
import { createScene, isDrawn } from '../src/map/scene.ts';
import { prepareSportsPickup, sportsFrame } from '../src/map/sportsPickup.ts';
import { campusTraffic, walkingSpeed } from '../src/map/traffic.ts';
import { campusPeopleVisibleInWeather } from '../src/map/weather.ts';

const load = (name: string): CampusFeature[] =>
  JSON.parse(readFileSync(new URL(`../src/data/${name}.geojson`, import.meta.url), 'utf8')).features;
const features = load('campus');
const campus = features.find((feature) => feature.properties.kind === 'campus');
if (campus?.geometry.type !== 'Polygon') throw new Error('Falta el perímetro');
// Misma escena que la app: huellas y arboledas del levantamiento y entorno de Lambayeque.
const scene = createScene([...features, ...fieldBuildings, ...fieldGroves], campus.geometry.coordinates[0], load('lambayeque'));
const pavilions = preparePavilionPeople(scene);
const plan = prepareCampusPeople(scene, pavilions);

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function toPolyline(point: Point, line: readonly Point[]) {
  let best = Infinity;
  for (let index = 1; index < line.length; index++) {
    best = Math.min(best, distance(point, closestPointOnSegment(point, line[index - 1], line[index])));
  }
  return best;
}
function crosses(p: Point, q: Point, a: Point, b: Point) {
  const d = (q[0] - p[0]) * (b[1] - a[1]) - (q[1] - p[1]) * (b[0] - a[0]);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / d;
  const u = ((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

// Sólidos que se comprueban por separado de los que usa la simulación, con radios algo menores.
const boxes = scene.areas.filter((area) => (area.kind === 'building' || area.kind === 'court') && isDrawn(area, scene))
  .map(({ id, ring }) => ({
    id, ring,
    minX: Math.min(...ring.map(([x]) => x)), maxX: Math.max(...ring.map(([x]) => x)),
    minY: Math.min(...ring.map(([, y]) => y)), maxY: Math.max(...ring.map(([, y]) => y)),
  }));
const solids: [Point, number, string][] = [
  ...[...scene.trees, ...scene.walkway].map(({ position, radius, shrub }): [Point, number, string] =>
    [position, shrub ? radius * 0.8 : 0.6, shrub ? 'arbusto' : 'tronco']),
  [toWorld(closedKiosk.position), 1.5, 'quiosco'], [toWorld(walkwayKiosk.position), 1.3, 'quiosco del paseo'],
  [toWorld(virginShrine.position), 1, 'altar'], [toWorld(courtyardShrine), 0.7, 'altar del patio'],
  [toWorld(drinkingFountain.position), 0.6, 'bebedero'], [toWorld(busStop), 2.4, 'paradero'],
  ...(scene.courtyard?.benches.map(({ position }): [Point, number, string] => [position, 0.7, 'banca']) ?? []),
  ...(scene.medicine ? [[scene.medicine.kiosk, 1.2, 'fotocopiadora'], [scene.medicine.bust, 0.8, 'busto']] as [Point, number, string][] : []),
  ...(scene.plaza ? [[scene.plaza.center, 3, 'monumento']] as [Point, number, string][] : []),
];
const cell = (x: number, y: number) => `${Math.floor(x / 4)},${Math.floor(y / 4)}`;
const solidGrid = new Map<string, number[]>();
solids.forEach(([[x, y], radius], index) => {
  for (let gx = Math.floor((x - radius) / 4); gx <= Math.floor((x + radius) / 4); gx++) {
    for (let gy = Math.floor((y - radius) / 4); gy <= Math.floor((y + radius) / 4); gy++) {
      const key = `${gx},${gy}`;
      solidGrid.set(key, [...(solidGrid.get(key) ?? []), index]);
    }
  }
});
function blockedBy(point: Point): string | undefined {
  const [x, y] = point;
  for (const box of boxes) {
    if (x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY && pointInRing(point, box.ring)) return box.id;
  }
  for (const index of solidGrid.get(cell(x, y)) ?? []) {
    const [at, radius, name] = solids[index];
    if (distance(point, at) < radius) return name;
  }
  return undefined;
}

const exits = plan.stops.filter(({ kind }) => kind === 'exit');
const campusRing = [...scene.campus.ring, scene.campus.ring[0]];

/** Recorre la animación y falla si alguien pisa un sólido, cruza el muro, sale a la calle o salta. */
function walkThrough(frames: Iterable<{ label: string; people: CampusPersonPose[] }>) {
  let previous = new Map<string, Point>();
  let checked = 0;
  for (const { label, people } of frames) {
    const current = new Map<string, Point>();
    for (const { id, point, tangent } of people) {
      assert.ok(!current.has(id), `${id} repetido (${label})`);
      current.set(id, point);
      assert.ok(Number.isFinite(point[0]) && Number.isFinite(point[1]), `${id} fuera de rango (${label})`);
      assert.ok(Math.abs(Math.hypot(tangent[0], tangent[1]) - 1) < 1e-6, `${id} sin rumbo (${label})`);
      const solid = blockedBy(point);
      assert.equal(solid, undefined, `${id} pisa ${solid} en ${point.map((value) => value.toFixed(1))} (${label})`);
      // El umbral de la portada y los portones queda sobre la línea del cerco OSM.
      const outside = !pointInRing(point, scene.campus.ring) && toPolyline(point, campusRing) > 1
        && toPolyline(point, scene.comedor?.sidewalk ?? []) > 3 && !exits.some(({ door }) => distance(door, point) < 6);
      assert.ok(!outside, `${id} camina fuera del campus en ${point.map((value) => value.toFixed(1))} (${label})`);
      const before = previous.get(id);
      if (!before) continue;
      assert.ok(distance(before, point) <= 1, `${id} salta ${distance(before, point).toFixed(2)} m (${label})`);
      for (const piece of scene.perimeterWall) {
        assert.ok(!crosses(before, point, piece.a, piece.b), `${id} cruza el muro (${label})`);
      }
      checked++;
    }
    previous = current;
  }
  return checked;
}

test('los estudiantes entran y salen de todas las facultades y unidades académicas, con más gente en los pabellones', () => {
  const targets = studyBuildingIds();
  const drawn = scene.areas.filter((area) => area.kind === 'building' && targets.has(area.id) && isDrawn(area, scene));
  assert.ok(drawn.length >= 50, `solo ${drawn.length} huellas de estudio`);
  for (const id of ['osm-way-1209870979', 'osm-way-1209870972', 'campo-arquitectura']) assert.ok(targets.has(id), id);
  const study = plan.stops.filter(({ kind }) => kind === 'study');
  for (const area of drawn) assert.ok(study.some(({ buildingId }) => buildingId === area.id), `${area.id} sin puerta`);
  for (const stop of study) {
    assert.equal(blockedBy(stop.door), undefined, `${stop.id}: la puerta queda sobre un sólido`);
    const gap = Math.min(...scene.areas.filter(({ id }) => id === stop.buildingId)
      .map(({ ring }) => toPolyline(stop.door, [...ring, ring[0]])));
    assert.ok(gap > 0.4 && gap < 0.7, `${stop.id}: puerta a ${gap.toFixed(2)} m de la fachada`);
  }
  const pavilionStops = plan.stops.filter(({ kind }) => kind === 'pavilion');
  assert.equal(new Set(pavilionStops.map(({ buildingId }) => buildingId)).size, pavilions.pavilions.length);

  const commuters = plan.actors.filter(({ kind }) => kind === 'commuter');
  assert.ok(commuters.length >= drawn.length * 0.85, `${commuters.length} estudiantes para ${drawn.length} huellas`);
  const ends = commuters.map(({ walks }) => walks[0].path.at(-1)!);
  const reaches = (kind: string) => ends.filter((end) => plan.stops.some((stop) => stop.kind === kind && distance(stop.door, end) < 0.05)).length;
  assert.ok(reaches('pavilion') >= 5, 'algunos van a los pabellones');
  assert.ok(reaches('exit') >= 5, 'algunos salen por un acceso');
  assert.ok(reaches('study') >= commuters.length / 3, 'la mayoría va a otra facultad');
  const groups = plan.actors.filter(({ kind }) => kind === 'group');
  assert.ok(groups.length >= 8 && groups.length <= 20, `${groups.length} personas en grupos`);
  // Más gente en los pabellones que en el resto del campus, incluso contando la vuelta del almuerzo.
  assert.ok(pavilions.actors.length > plan.actors.length + (plan.lunch?.rounds[0].length ?? 0));
  const ids = campusPersonIds(plan);
  assert.equal(new Set(ids).size, ids.length);
});

test('de día nadie camina sobre edificios, canchas, árboles ni objetos, ni cruza el muro', () => {
  const span = plan.lunch ? plan.lunch.periodMs * plan.lunch.rounds.length : 600_000;
  let busiest = 0;
  const checked = walkThrough((function* () {
    for (let time = 0; time < span; time += 500) {
      const people = campusPeopleFrame(plan, time, 'day', 0);
      busiest = Math.max(busiest, people.length);
      yield { label: `día ${time} ms`, people };
    }
  })());
  assert.ok(checked > 50_000, `pocas posiciones comprobadas: ${checked}`);
  // Población moderada: menos que los alumnos de los pabellones y suficiente para verse en todo el campus.
  assert.ok(busiest >= 40 && busiest < pavilions.actors.length, `${busiest} personas a la vez`);
});

test('de noche todos salen por un acceso sin atravesar sólidos', () => {
  for (const actor of plan.actors) {
    const end = actor.night.path.at(-1)!;
    assert.ok(exits.some(({ door }) => distance(door, end) < 0.05), `${actor.id} no termina en un acceso`);
  }
  assert.deepEqual(exits.map(({ id }) => id).sort(), ['acceso-principal', 'porton-comedor', 'puerta-posgrado']);
  walkThrough((function* () {
    for (let time = 0; time <= plan.nightExitMs + 500; time += 500) {
      yield { label: `noche ${time} ms`, people: campusPeopleFrame(plan, 0, 'night', time) };
    }
  })());
  assert.ok(campusPeopleFrame(plan, 0, 'night', 10_000).length > plan.actors.length * 0.8);
  assert.equal(campusPeopleFrame(plan, 0, 'night', plan.nightExitMs + 1).length, 0);
  for (let time = 0; time < 300_000; time += 5000) {
    assert.ok(!campusPeopleFrame(plan, 0, 'night', time).some(({ id }) => id.startsWith('comedor-')), 'de noche no hay almuerzo');
  }
});

test('a la hora del almuerzo doce estudiantes salen por el portón del Comedor y hacen fila en la vereda', () => {
  const { lunch, comedor } = { lunch: plan.lunch, comedor: scene.comedor };
  assert.ok(lunch && comedor);
  assert.equal(lunch.rounds.length, 3);
  for (const round of lunch.rounds) {
    assert.equal(round.length, 12);
    round.forEach((goer, slot) => {
      assert.ok(toPolyline(comedor.gate, goer.route) < 0.6, 'llega por el portón');
      assert.ok(toPolyline(comedor.gate, goer.exit) < 0.6, 'vuelve por el portón');
      assert.ok(goer.departMs >= -lunch.periodMs, 'sale dentro de la vuelta anterior');
      assert.ok(goer.exitMs + goer.exitLength / walkingSpeed * 1000 <= lunch.periodMs * 2, 'vuelve antes de la siguiente');
      if (slot) assert.ok(goer.serveMs - round[slot - 1].serveMs >= lunch.serveMs - 1, 'el Comedor recibe de uno en uno');
    });
  }
  // De día, fuera del almuerzo, nadie usa ese portón.
  const gate = exits.find(({ id }) => id === 'porton-comedor');
  assert.ok(gate);
  for (const actor of plan.actors) {
    for (const { path } of actor.walks) assert.ok(toPolyline(comedor.gate, path) > 1, `${actor.id} usa el portón del Comedor`);
  }

  const offset = (point: Point) => (point[0] - comedor.east[0]) * comedor.normal[0] + (point[1] - comedor.east[1]) * comedor.normal[1];
  const along = (point: Point) => (point[0] - comedor.east[0]) * comedor.along[0] + (point[1] - comedor.east[1]) * comedor.along[1];
  let longest = 0;
  for (let time = 0; time < lunch.periodMs * lunch.rounds.length; time += 250) {
    const queue = campusPeopleFrame(plan, time, 'day', 0).filter(({ activity }) => activity === 'queue');
    longest = Math.max(longest, queue.length);
    for (const { id, point, tangent } of queue) {
      assert.ok(offset(point) > 0.6 && offset(point) < 1.4, `${id} fuera de la vereda (${time} ms)`);
      assert.ok(along(point) > comedor.doorFromEast - 0.2 && along(point) < comedor.gateFromEast, `${id} fuera de la fila (${time} ms)`);
      // Mira hacia el ingreso.
      assert.ok(tangent[0] * -comedor.along[0] + tangent[1] * -comedor.along[1] > 0.9, `${id} no mira al ingreso`);
    }
    for (let a = 0; a < queue.length; a++) {
      for (let b = a + 1; b < queue.length; b++) {
        assert.ok(distance(queue[a].point, queue[b].point) >= lunch.spacing - 0.05, `fila apretada (${time} ms)`);
      }
    }
    if (lunchRoundAt(lunch, time).time > 200_000) assert.equal(queue.length, 0, `fila fuera de hora (${time} ms)`);
  }
  assert.ok(longest >= 5 && longest <= 12, `la fila llega a ${longest} personas`);
});

test('el Comedor da a Emiliano Niño con una vereda desde el portón y sin muro delante de la fachada', () => {
  const comedor = scene.comedor;
  assert.ok(comedor);
  assert.ok(distance(comedor.gate, toWorld(comedorGate)) < 0.01);
  const sidewalk = scene.sidewalks.find(({ id }) => id === 'vereda-comedor');
  assert.ok(sidewalk);
  const area = scene.areas.find(({ id }) => id === comedor.id);
  assert.ok(area);
  for (let index = 1; index < sidewalk.points.length; index++) {
    for (let step = 0; step <= 20; step++) {
      const [a, b] = [sidewalk.points[index - 1], sidewalk.points[index]];
      const point: Point = [a[0] + (b[0] - a[0]) * step / 20, a[1] + (b[1] - a[1]) * step / 20];
      assert.ok(!pointInRing(point, area.ring), 'la vereda no entra al Comedor');
    }
  }
  assert.ok(comedor.doorFromEast > comedor.length * 0.4 && comedor.doorFromEast < comedor.length * 0.65, 'el ingreso queda al centro');
  for (const { a, b } of scene.perimeterWall) {
    for (const t of [0, 0.5, 1]) {
      const point: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      assert.ok(toPolyline(point, sidewalk.points) > 2, 'el muro no tapa la vereda del Comedor');
    }
  }
  assert.ok(scene.perimeterWall.some(({ a, b }) => distance([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], comedor.gate) < 8),
    'el cerco sigue al oeste del portón');
});

test('la animación del campus es determinista', () => {
  const again = prepareCampusPeople(scene, pavilions);
  for (const time of [0, 47_000, 123_456, 600_000]) {
    assert.deepEqual(campusPeopleFrame(again, time, 'day', 0), campusPeopleFrame(plan, time, 'day', 0));
  }
  assert.deepEqual(campusPeopleFrame(again, 0, 'night', 31_000), campusPeopleFrame(plan, 0, 'night', 31_000));
});

test('en lluvia se suspenden los deportes, no salen grupos y solo circula cerca de la mitad sin afectar el almuerzo', () => {
  const { bus } = campusTraffic(scene);
  const pickup = prepareSportsPickup(scene, bus);
  assert.ok(pickup);
  for (const elapsed of [0, 10_000, 45_000, 55_000, pickup.arriveAt - 1, pickup.boardAt + 500, bus.period + 12_000]) {
    const rainFrame = sportsFrame(pickup, elapsed, 'lluvia');
    assert.equal(rainFrame.activeGames.length, 0, `partidos activos en lluvia (${elapsed} ms)`);
    assert.equal(rainFrame.walkers.length, 0, `jugadores caminando en lluvia (${elapsed} ms)`);
    assert.equal(rainFrame.time, elapsed % pickup.period);
  }

  const groupIds = new Set(plan.actors.filter((actor) => actor.group).map(({ id }) => id));
  const commuterIds = new Set(plan.actors.filter((actor) => !actor.group).map(({ id }) => id));
  assert.ok(groupIds.size > 0);
  assert.ok(commuterIds.size > 0);

  const visibleCommuters = [...commuterIds].filter((id) => campusPeopleVisibleInWeather(id, 'lluvia'));
  const ratio = visibleCommuters.length / commuterIds.size;
  assert.ok(ratio >= 0.35 && ratio <= 0.65, `proporción de estudiantes visibles en lluvia fuera de rango: ${ratio.toFixed(2)}`);

  const lunch = plan.lunch;
  assert.ok(lunch);
  let longestQueue = 0;
  let seenRegularInRain = 0;
  let seenRegularInClear = 0;
  for (let time = 0; time < 300_000; time += 500) {
    const rainPeople = campusPeopleFrame(plan, time, 'day', 0, 'lluvia');
    const clearPeople = campusPeopleFrame(plan, time, 'day', 0, 'despejado');
    for (const person of rainPeople) {
      assert.ok(!groupIds.has(person.id), `grupo ${person.id} presente bajo la lluvia (${time} ms)`);
      if (commuterIds.has(person.id)) {
        assert.ok(campusPeopleVisibleInWeather(person.id, 'lluvia'), `${person.id} no debería salir en lluvia`);
        seenRegularInRain++;
      }
    }
    seenRegularInClear += clearPeople.filter((person) => commuterIds.has(person.id)).length;
    const queue = rainPeople.filter(({ activity }) => activity === 'queue');
    longestQueue = Math.max(longestQueue, queue.length);
    for (let a = 0; a < queue.length; a++) {
      for (let b = a + 1; b < queue.length; b++) {
        assert.ok(distance(queue[a].point, queue[b].point) >= lunch.spacing - 0.05, `fila apretada en lluvia (${time} ms)`);
      }
    }
  }
  const activeRatio = seenRegularInRain / seenRegularInClear;
  assert.ok(activeRatio >= 0.35 && activeRatio <= 0.65, `actividad regular en lluvia fuera de rango: ${activeRatio.toFixed(2)}`);
  assert.ok(longestQueue >= 5 && longestQueue <= 12, `la fila del almuerzo en lluvia llega a ${longestQueue}`);
  // De noche bajo la lluvia la evacuación continúa sin almuerzo.
  assert.ok(campusPeopleFrame(plan, 0, 'night', 10_000, 'lluvia').length > plan.actors.length * 0.8);
  assert.ok(!campusPeopleFrame(plan, 0, 'night', 10_000, 'lluvia').some(({ id }) => id.startsWith('comedor-')));
});

test('en ventarrón las personas y los deportes avanzan un 15 % más lento sin saltos', () => {
  const { bus } = campusTraffic(scene);
  const pickup = prepareSportsPickup(scene, bus);
  assert.ok(pickup);
  assert.deepEqual(sportsFrame(pickup, 50_000, 'ventarron'), sportsFrame(pickup, 50_000 * 0.85, 'despejado'));

  const t0 = 100_000;
  const dt = 1000;
  const clear0 = new Map(campusPeopleFrame(plan, t0, 'day', 0, 'despejado').map((p) => [p.id, p]));
  const clear1 = new Map(campusPeopleFrame(plan, t0 + dt, 'day', 0, 'despejado').map((p) => [p.id, p]));
  const wind0 = new Map(campusPeopleFrame(plan, t0, 'day', 0, 'ventarron').map((p) => [p.id, p]));
  const wind1 = new Map(campusPeopleFrame(plan, t0 + dt, 'day', 0, 'ventarron').map((p) => [p.id, p]));
  assert.deepEqual(
    campusPeopleFrame(plan, t0, 'day', 0, 'ventarron'),
    campusPeopleFrame(plan, t0 * 0.85, 'day', 0, 'despejado'),
  );

  // Suma de distancias recorridas por los mismos caminantes en el mismo intervalo [t0, t0 + dt].
  const tWindStart = t0 / 0.85;
  const windAtSameStart0 = new Map(campusPeopleFrame(plan, tWindStart, 'day', 0, 'ventarron').map((p) => [p.id, p]));
  const windAtSameStart1 = new Map(campusPeopleFrame(plan, tWindStart + dt, 'day', 0, 'ventarron').map((p) => [p.id, p]));
  let clearTotal = 0;
  let windTotal = 0;
  let compared = 0;
  for (const [id, p0] of clear0) {
    const p1 = clear1.get(id);
    const w0 = windAtSameStart0.get(id);
    const w1 = windAtSameStart1.get(id);
    if (!p1 || !w0 || !w1 || p0.activity !== 'walking' || p1.activity !== 'walking') continue;
    clearTotal += distance(p0.point, p1.point);
    windTotal += distance(w0.point, w1.point);
    compared++;
  }
  assert.ok(compared >= 10, `pocos caminantes comparados: ${compared}`);
  const speedRatio = windTotal / clearTotal;
  assert.ok(speedRatio >= 0.8 && speedRatio <= 0.9, `relación de velocidad en ventarrón inesperada: ${speedRatio.toFixed(3)}`);
  // Comprueba también sin saltos entre wind0 y wind1 (solo para usar las variables y validar continuidad).
  for (const [id, w0] of wind0) {
    const w1 = wind1.get(id);
    if (w1) assert.ok(distance(w0.point, w1.point) <= 2, `${id} salta en ventarrón`);
  }
});

test('en lluvia y ventarrón nadie pisa edificios, canchas, árboles ni objetos ni cruza el muro', () => {
  const fifteenMin = 15 * 60_000;
  for (const weather of ['lluvia', 'ventarron'] as const) {
    const dayChecked = walkThrough((function* () {
      for (let time = 0; time < fifteenMin; time += 500) {
        yield { label: `${weather} día ${time} ms`, people: campusPeopleFrame(plan, time, 'day', 0, weather) };
      }
    })());
    assert.ok(dayChecked > 10_000, `pocas posiciones comprobadas en ${weather} día: ${dayChecked}`);

    const nightLimit = weather === 'ventarron' ? Math.ceil(plan.nightExitMs / 0.85) + 500 : plan.nightExitMs + 500;
    const nightChecked = walkThrough((function* () {
      for (let time = 0; time <= nightLimit; time += 500) {
        yield { label: `${weather} noche ${time} ms`, people: campusPeopleFrame(plan, 0, 'night', time, weather) };
      }
    })());
    assert.ok(nightChecked > 1000, `pocas posiciones comprobadas en ${weather} noche: ${nightChecked}`);
  }
});
