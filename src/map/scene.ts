import type { AreaKind, CampusFeature, LineKind, LonLat, Point } from '../domain/campus.ts';
import { pointInRing, project, toWorld } from './projection.ts';

type Area = { id: string; kind: AreaKind; ring: Point[]; height: number };
type Street = { id: string; kind: LineKind; points: Point[]; name?: string; highway: string };
const streetLabels: Readonly<Record<string, LonLat>> = {
  'Juan XXIII': [-79.90543, -6.70626],
  '2 de Mayo': [-79.90665, -6.70548],
};

export function createScene(features: readonly CampusFeature[], drawnArea: readonly LonLat[]) {
  const areas: Area[] = [];
  const streets: Street[] = [];
  for (const feature of features) {
    const { geometry, properties, id } = feature;
    if (geometry.type === 'Polygon' && !('highway' in properties) && properties.kind !== 'gate') {
      const { kind, height, levels } = properties;
      areas.push({
        id,
        kind,
        ring: geometry.coordinates[0].slice(0, -1).map(toWorld),
        height: height ?? (levels ? levels * 3.6 : 8 + Number(id.at(-1)) % 4 * 2.4),
      });
    }
    if (geometry.type === 'LineString' && 'highway' in properties) {
      const { kind, name, highway } = properties;
      streets.push({ id, kind, name, highway, points: geometry.coordinates.map(toWorld) });
    }
  }
  const campus = areas.find((area) => area.kind === 'campus');
  if (!campus) throw new Error('Falta el perímetro del campus en los datos.');
  const labels = Object.entries(streetLabels).map(([name, position]) => ({ name, position: toWorld(position) }));
  return { campus, areas: areas.filter((area) => area !== campus), streets, coverage: drawnArea.map(toWorld), labels };
}

export type Scene = ReturnType<typeof createScene>;
export type Theme = 'day' | 'night';

// Un edificio se dibuja si su centro cae en la cobertura: algunas huellas cruzan levemente el cerco OSM.
export function isDrawn(area: Area, scene: Scene): boolean {
  return pointInRing(center(area.ring), scene.coverage);
}

const colors = {
  day: {
    campus: '#c0ae87', sand: '#dfc89e', shade: '#65584b', border: '#7b6954',
    hatch: '#9c8b6e', green: '#839460', court: '#b49270', road: '#5e6564', minorRoad: '#929085',
    path: '#f2ddaf', curb: '#a39377', stripe: '#c6b785', shadow: '#7b68554f',
    roof: ['#c17d61', '#e0b98b', '#b0adb0', '#b96c50', '#e1cead'],
    wall: ['#a66a51', '#bf9b75', '#8e9190', '#a96750', '#b9aa89'],
    darkWall: ['#814f3b', '#a28369', '#676f72', '#794737', '#94846d'],
    window: '#4e5150', glint: '#f4dfb8', foliage: '#58724b', foliageLight: '#869c61',
  },
  night: {
    campus: '#324750', sand: '#5b6055', shade: '#1d2a32', border: '#263941',
    hatch: '#495d64', green: '#425e52', court: '#676251', road: '#394c57', minorRoad: '#465760',
    path: '#89806a', curb: '#5e5e53', stripe: '#938269', shadow: '#14262c75',
    roof: ['#745c5b', '#817465', '#677582', '#725656', '#867d6b'],
    wall: ['#594d51', '#6a5e57', '#4e616f', '#624c4d', '#716a59'],
    darkWall: ['#494047', '#544e4b', '#3c4c59', '#4a3c46', '#57544f'],
    window: '#dfaa69', glint: '#afa080', foliage: '#3a5d55', foliageLight: '#597a66',
  },
};

type Palette = typeof colors.day;
const resolution = 0.9;

function trace(context: CanvasRenderingContext2D, points: readonly Point[], close = true) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  if (close) context.closePath();
}

function fill(context: CanvasRenderingContext2D, points: readonly Point[], color: string) {
  trace(context, points);
  context.fillStyle = color;
  context.fill();
}

function segment(context: CanvasRenderingContext2D, points: readonly Point[], color: string, width: number) {
  trace(context, points, false);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}

function center(points: readonly Point[]): Point {
  const result = points.reduce(([x, y], point) => [x + point[0], y + point[1]], [0, 0]);
  return [result[0] / points.length, result[1] / points.length];
}

function seed(id: string) {
  let value = Number(id.split('-').at(-1)) | 0;
  return () => {
    value = Math.imul(value, 1664525) + 1013904223 | 0;
    return (value >>> 0) / 4294967296;
  };
}

function paintBuilding(context: CanvasRenderingContext2D, area: Area, turn: number, palette: Palette) {
  const style = Number(area.id.at(-1)) % palette.roof.length;
  const base = area.ring.map((point) => project(point, turn));
  const top = area.ring.map((point) => project(point, turn, area.height));
  const signedArea = base.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = base[(index + 1) % base.length];
    return sum + x * nextY - y * nextX;
  }, 0);

  for (let index = 0; index < base.length; index++) {
    const next = (index + 1) % base.length;
    const [x, y] = base[index];
    const dx = base[next][0] - x;
    const dy = base[next][1] - y;
    if (dx * signedArea >= 0) continue;
    fill(context, [base[index], base[next], top[next], top[index]], dy > 0 ? palette.wall[style] : palette.darkWall[style]);
    const columns = Math.floor(Math.hypot(dx, dy) / 5);
    context.fillStyle = palette.window;
    for (let column = 1; column < columns; column++) {
      const fraction = column / columns;
      for (let level = 4; level < area.height - 1; level += 5) {
        context.fillRect(Math.round(x + dx * fraction), Math.round(y + dy * fraction - level), 2, 2);
      }
    }
  }

  fill(context, top, palette.roof[style]);
  segment(context, [...top, top[0]], palette.darkWall[style], 0.9);
  const [roofX, roofY] = center(top);
  if (pointInRing([roofX, roofY], top)) {
    context.fillStyle = palette.glint;
    context.fillRect(Math.round(roofX), Math.round(roofY), 2, 2);
  }
}

function paintStreet(context: CanvasRenderingContext2D, street: Street, turn: number, palette: Palette) {
  const points = street.points.map((point) => project(point, turn));
  const primary = ['primary', 'secondary', 'trunk', 'tertiary'].includes(street.highway);
  const path = street.kind === 'path';
  const width = path ? 2.5 : primary ? 11 : 5.5;
  segment(context, points, palette.curb, width + (path ? 0.6 : 2.2));
  segment(context, points, path ? palette.path : primary ? palette.road : palette.minorRoad, width);
  if (primary) {
    context.setLineDash([4, 7]);
    segment(context, points, palette.stripe, 0.7);
    context.setLineDash([]);
  }
}

function paintGreenery(context: CanvasRenderingContext2D, area: Area, turn: number, palette: Palette) {
  const xs = area.ring.map(([x]) => x);
  const ys = area.ring.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const random = seed(area.id);
  const trees: Point[] = [];
  const count = Math.min(120, Math.floor(width * height / 155));
  for (let index = 0; index < count; index++) {
    const point: Point = [left + random() * width, top + random() * height];
    if (pointInRing(point, area.ring)) trees.push(project(point, turn));
  }
  trees.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of trees) {
    context.fillStyle = palette.shadow;
    context.fillRect(x, y - 1, 7, 3);
    context.fillStyle = palette.border;
    context.fillRect(x, y - 5, 2, 5);
    context.fillStyle = palette.foliage;
    context.fillRect(x - 3, y - 10, 8, 6);
    context.fillStyle = palette.foliageLight;
    context.fillRect(x - 2, y - 12, 5, 5);
  }
}

export function renderBase(scene: Scene, turn: number, theme: Theme) {
  const palette = colors[theme];
  const allPoints = scene.campus.ring.map((point) => project(point, turn));
  const xs = allPoints.map(([x]) => x);
  const ys = allPoints.map(([, y]) => y);
  const left = Math.floor(Math.min(...xs) - 125);
  const top = Math.floor(Math.min(...ys) - 100);
  const width = Math.ceil(Math.max(...xs) - left + 125);
  const height = Math.ceil(Math.max(...ys) - top + 100);

  const bitmap = document.createElement('canvas');
  bitmap.width = Math.ceil(width * resolution);
  bitmap.height = Math.ceil(height * resolution);
  const context = bitmap.getContext('2d');
  if (!context) return null;
  context.setTransform(resolution, 0, 0, resolution, -left * resolution, -top * resolution);
  context.lineJoin = 'round';
  context.lineCap = 'round';

  fill(context, allPoints.map(([x, y]) => [x + 9, y + 16]), palette.shadow);
  fill(context, allPoints.map(([x, y]) => [x, y + 9]), palette.shade);
  for (let index = 0; index < allPoints.length; index++) {
    const a = allPoints[index];
    const b = allPoints[(index + 1) % allPoints.length];
    fill(context, [a, b, [b[0], b[1] + 9], [a[0], a[1] + 9]], palette.shade);
  }
  fill(context, allPoints, palette.campus);

  context.save();
  trace(context, allPoints);
  context.clip();
  for (let x = left - height; x < left + width; x += 9) {
    segment(context, [[x, top], [x + height, top + height]], palette.hatch, 0.55);
  }

  const coverage = scene.coverage.map((point) => project(point, turn));
  fill(context, coverage, palette.sand);
  context.save();
  trace(context, coverage);
  context.clip();

  const random = seed('ground-103');
  context.fillStyle = palette.shadow;
  for (let index = 0; index < width * height / 65; index++) {
    context.fillRect(left + Math.floor(random() * width), top + Math.floor(random() * height), 1, 1);
  }
  const greenery = scene.areas.filter((area) => area.kind === 'green' || area.kind === 'court');
  for (const area of greenery) {
    const points = area.ring.map((point) => project(point, turn));
    fill(context, points, area.kind === 'green' ? palette.green : palette.court);
    segment(context, [...points, points[0]], palette.curb, 0.7);
  }
  for (const street of scene.streets) paintStreet(context, street, turn, palette);
  for (const area of greenery.filter((area) => area.kind === 'green')) paintGreenery(context, area, turn, palette);
  context.restore();
  context.restore();

  const buildings = scene.areas.filter((area) => area.kind === 'building' && isDrawn(area, scene))
    .sort((a, b) => project(center(a.ring), turn)[1] - project(center(b.ring), turn)[1]);
  for (const area of buildings) {
    fill(context, area.ring.map((point) => {
      const [x, y] = project(point, turn);
      return [x + area.height * 0.55, y + area.height * 0.3];
    }), palette.shadow);
  }
  for (const area of buildings) paintBuilding(context, area, turn, palette);

  // La avenida y el tramo de 2 de Mayo dan contexto a la entrada sin inventar manzanas.
  for (const street of scene.streets.filter((street) => street.id === 'osm-way-89025813' || street.id === 'osm-way-91116267' || street.id === 'osm-way-1188723896')) {
    paintStreet(context, street, turn, palette);
  }
  return { bitmap, left, top, unitsPerPixel: 1 / resolution };
}

export function animatedPosition(scene: Scene, time: number): Point | null {
  const street = scene.streets.find((item) => item.id === 'osm-way-89025813');
  if (!street) return null;
  const progress = (time / 12000 % 1) * (street.points.length - 1);
  const index = Math.floor(progress);
  const fraction = progress - index;
  const [x, y] = street.points[index];
  const [nextX, nextY] = street.points[index + 1];
  return [x + (nextX - x) * fraction, y + (nextY - y) * fraction];
}
