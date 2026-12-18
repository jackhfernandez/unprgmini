import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import type { CampusFeature, LonLat } from '../src/domain/campus.ts';
import { buildingArt, entrance } from '../src/data/landmarks.ts';
import { stairFootprint } from '../src/map/pavilion.ts';
import { pavilionPeopleFrame, preparePavilionPeople } from '../src/map/pavilionPeople.ts';
import { pointInRing, toWorld } from '../src/map/projection.ts';
import { createScene } from '../src/map/scene.ts';

const geo = JSON.parse(fs.readFileSync(new URL('../src/data/campus.geojson', import.meta.url), 'utf8')) as {
  features: CampusFeature[];
};
const campusFeature = geo.features.find((feature): feature is Extract<CampusFeature, { geometry: { type: 'Polygon' } }> =>
  feature.geometry.type === 'Polygon' && feature.properties.kind === 'campus');
assert.ok(campusFeature);
const coverage: LonLat[] = campusFeature.geometry.coordinates[0].slice(0, -1);
const scene = createScene(geo.features, coverage);
const zIds = Object.keys(buildingArt).filter((id) => buildingArt[id]?.plan === 'z');

function hasFiniteUnitPose(point: readonly [number, number], z: number, tangent: readonly [number, number]) {
  assert.ok(Number.isFinite(point[0]) && Number.isFinite(point[1]), `point non-finite: ${point}`);
  assert.ok(Number.isFinite(z), `z non-finite: ${z}`);
  assert.ok(Number.isFinite(tangent[0]) && Number.isFinite(tangent[1]), `tangent non-finite: ${tangent}`);
  assert.ok(Math.abs(Math.hypot(tangent[0], tangent[1]) - 1) < 1e-3, `tangent not unit: ${tangent}`);
}

test('pavilionPeople covers all four Z pavilions, every bay on both wings and floors, and weights toward floor 2', () => {
  const plan = preparePavilionPeople(scene);
  const entranceWorld = toWorld(entrance);

  assert.deepEqual(plan.pavilions.map((p) => p.id).sort(), [...zIds].sort());
  for (const pavilion of plan.pavilions) {
    const actors = plan.actors.filter((actor) => actor.pavilionId === pavilion.id);
    assert.ok(actors.length >= 20, `${pavilion.id} should have enough actors`);

    const floor1Count = actors.filter((actor) => actor.floor === 1).length;
    const ratio = floor1Count / actors.length;
    assert.ok(ratio >= 0.55 && ratio <= 0.70, `${pavilion.id} floor-2 ratio out of range: ${ratio.toFixed(3)}`);

    const coveredBays = new Set(actors.map((actor) => actor.bayId));
    for (const bay of pavilion.bays) {
      assert.ok(coveredBays.has(bay.id), `${pavilion.id} missing actor for bay ${bay.id}`);
    }

    for (const actor of actors) {
      assert.ok(actor.route.length >= 2, `${actor.id} missing route`);
      const startGap = Math.hypot(actor.route[0][0] - entranceWorld[0], actor.route[0][1] - entranceWorld[1]);
      assert.ok(startGap <= 5, `${actor.id} route starts ${startGap.toFixed(2)} m from main entrance`);
    }
  }
});

test('day frame at t=0 populates routes, stairs, and the entire floor-2 corridor with valid stair heights', () => {
  const plan = preparePavilionPeople(scene);
  const frame = pavilionPeopleFrame(plan, 0, 'day', 0);

  assert.ok(frame.people.some((person) => person.stage === 'route'), 'expected actors walking from entrance on route');
  assert.ok(frame.people.some((person) => person.stage === 'stair'), 'expected actors on stairs');
  assert.ok(frame.people.some((person) => person.stage === 'corridor' && person.floor === 1), 'expected actors on floor-2 corridor');
  assert.equal(frame.litNightBays.size, 0);

  // Confirm stairs span [0, floorZ] inside their courtyard footprint across the animation cycle.
  const stairHeights: number[] = [];
  for (let ms = 0; ms <= 60_000; ms += 500) {
    const sample = pavilionPeopleFrame(plan, ms, 'day', 0);
    for (const person of sample.people) {
      hasFiniteUnitPose(person.point, person.z, person.tangent);
      if (person.stage === 'stair') {
        const pavilion = plan.pavilions.find((p) => p.id === person.pavilionId)!;
        const stair = person.wing === 'north' ? pavilion.layout.stairs[0] : pavilion.layout.stairs[1];
        const footprint = stairFootprint(pavilion.layout, stair);
        assert.ok(person.z >= -1e-6 && person.z <= pavilion.height / 2 + 1e-6, `stair z out of bounds: ${person.z}`);
        assert.ok(person.inPavilion, 'stair actor must set inPavilion=true');
        stairHeights.push(person.z);
        // Verify point lies inside the stair footprint expanded slightly for boundary precision.
        const center = footprint.reduce<[number, number]>(([sx, sy], [x, y]) => [sx + x / 4, sy + y / 4], [0, 0]);
        const expanded = footprint.map(([x, y]): [number, number] => [
          center[0] + (x - center[0]) * 1.05,
          center[1] + (y - center[1]) * 1.05,
        ]);
        assert.ok(pointInRing(person.point, expanded), `${person.id} stair point escaped footprint`);
      } else if (person.stage === 'corridor' || person.stage === 'door') {
        assert.ok(person.inPavilion, `${person.stage} actor must set inPavilion=true`);
      } else {
        assert.equal(person.inPavilion, false, `${person.stage} actor must set inPavilion=false`);
        assert.equal(person.z, 0, `${person.stage} actor must be on ground z=0`);
      }
    }
  }
  assert.ok(Math.min(...stairHeights) < 0.35, `expected low stair z, got min ${Math.min(...stairHeights)}`);
  assert.ok(Math.max(...stairHeights) > 3.25, `expected high stair z, got max ${Math.max(...stairHeights)}`);
});

test('night evacuation empties classrooms, stairs, and campus with lights turning off', () => {
  const plan = preparePavilionPeople(scene);
  assert.ok(plan.nightExitMs > 60_000 && plan.nightExitMs < 300_000, `unexpected nightExitMs: ${plan.nightExitMs}`);

  const at0 = pavilionPeopleFrame(plan, 0, 'night', 0);
  const totalBays = plan.pavilions.reduce((sum, pavilion) => sum + pavilion.bays.length, 0);
  const litAt0 = [...at0.litNightBays.values()].reduce((sum, set) => sum + set.size, 0);
  assert.equal(litAt0, totalBays, 'all bays should start lit at nightElapsedMs=0');
  assert.ok(at0.people.every((person) => person.leaving), 'all visible actors at night must be leaving');

  const early = [
    ...pavilionPeopleFrame(plan, 0, 'night', 3000).people,
    ...pavilionPeopleFrame(plan, 0, 'night', 9000).people,
    ...pavilionPeopleFrame(plan, 0, 'night', 15000).people,
  ];
  assert.ok(early.length > 0, 'expected students actively exiting early in night mode');
  assert.ok(early.every((person) => person.leaving), 'no actor may enter classrooms at night');
  assert.ok(early.some((person) => person.stage === 'stair'), 'expected students descending stairs at night');
  assert.ok(early.some((person) => person.stage === 'route' || person.stage === 'patio'), 'expected students heading outward');

  const at60 = pavilionPeopleFrame(plan, 0, 'night', 60_000);
  assert.ok(at60.people.every((person) => person.leaving), 'all remaining actors at 60s must be leaving');
  assert.equal(at60.people.filter((person) => person.inPavilion).length, 0, 'pavilions/stairs should be empty by 60s of night');
  assert.equal(at60.litNightBays.size, 0, 'all classroom lights should be off by 60s of night');

  const done = pavilionPeopleFrame(plan, 0, 'night', plan.nightExitMs);
  assert.equal(done.people.length, 0, 'campus must be empty once nightExitMs elapses');
  assert.equal(done.litNightBays.size, 0, 'no lit bays may remain once nightExitMs elapses');
});

test('continuous visible motion never teleports across 500ms steps in day or night', () => {
  const plan = preparePavilionPeople(scene);

  for (const mode of ['day', 'night'] as const) {
    let previous = new Map<string, { point: readonly [number, number]; z: number; stage: string }>();
    const limit = mode === 'day' ? 60_000 : plan.nightExitMs;
    for (let ms = 0; ms <= limit; ms += 500) {
      const frame = pavilionPeopleFrame(plan, ms, mode, ms);
      const current = new Map<string, { point: readonly [number, number]; z: number; stage: string }>();
      for (const person of frame.people) {
        hasFiniteUnitPose(person.point, person.z, person.tangent);
        current.set(person.id, { point: person.point, z: person.z, stage: person.stage });
        const prev = previous.get(person.id);
        if (!prev) continue;
        const stepDist = Math.hypot(person.point[0] - prev.point[0], person.point[1] - prev.point[1]);
        assert.ok(stepDist <= 1.0, `${mode} ${person.id} jumped ${stepDist.toFixed(3)} m at ${ms}ms (${prev.stage} -> ${person.stage})`);
        const dz = Math.abs(person.z - prev.z);
        assert.ok(dz <= 0.45, `${mode} ${person.id} jumped dz=${dz.toFixed(3)} m at ${ms}ms (${prev.stage} -> ${person.stage})`);
      }
      previous = current;
    }
  }
});
