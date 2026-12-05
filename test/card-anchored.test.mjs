import { afterEach, expect, it } from "vitest";
import {
  anchored,
  hub,
  packDefinitions,
  packPeople,
  released,
} from "../v2/card-game/pack-registry.mjs";
import { life, rangeOf } from "../v2/card-game/resident-home.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { lifeWorld } from "./helpers/world-life.mjs";

const PACK = "greek-drama";
const id = Object.keys(packPeople).find(
  (k) =>
    packPeople[k].packId === PACK &&
    packPeople[k].anchored === undefined &&
    !packPeople[k].requires &&
    !life.residents[k],
);
const before = packPeople[id].anchored;
afterEach(() => {
  if (before === undefined) delete packPeople[id].anchored;
  else packPeople[id].anchored = before;
});
const flag = (s, value) => {
  s.packs[PACK].flags["anchor-test"] = value;
  return s;
};
const raised = [{ kind: "flag", key: "anchor-test", value: true }];

it("keeps an anchored resident at home, and lets an unanchored one roam", () => {
  const s = lifeWorld();
  expect(anchored(id, s)).toBe(false);
  expect(rangeOf(s, id)).toBeGreaterThan(0);
  packPeople[id].anchored = true;
  expect(anchored(id, s)).toBe(true);
  expect(rangeOf(s, id)).toBe(0);
});

it("releases a resident once its until conditions hold, free to roam", () => {
  packPeople[id].anchored = { until: raised };
  const s = flag(lifeWorld(), false);
  expect([anchored(id, s), released(s, id)]).toEqual([true, false]);
  flag(s, true);
  expect([anchored(id, s), released(s, id)]).toEqual([false, true]);
  expect(rangeOf(s, id)).toBe(Infinity);
});

it("anchors a resident only while its while conditions hold", () => {
  packPeople[id].anchored = { while: raised };
  const s = flag(lifeWorld(), false);
  expect(anchored(id, s)).toBe(false);
  flag(s, true);
  expect(anchored(id, s)).toBe(true);
  expect(released(s, id)).toBe(false);
});

it("releases a resident when its token is returned, drawn or not", () => {
  packPeople[id].anchored = { until: [{ kind: "token_returned" }] };
  const s = lifeWorld();
  expect(anchored(id, s)).toBe(true);
  s.elysiumEncounters = { [id]: { scatteredAt: 1 } };
  expect(anchored(id, s)).toBe(true);
  s.elysiumEncounters = { [id]: { scatteredAt: 1, returnedAt: 3 } };
  expect(anchored(id, s)).toBe(false);
});

it("refuses an anchor that is not true or one until or while list", () => {
  const pack = structuredClone(packDefinitions.find((p) => p.id === PACK));
  const all = (k) => packDefinitions.flatMap((p) => Object.keys(p[k] || {}));
  const problem = `${PACK}: avatar ${id} anchored needs true, or one until or while list`;
  const check = (value) => {
    pack.avatars[id].anchored = value;
    return packProblems(pack, hub, all("places"), all("items"));
  };
  for (const ok of [true, { until: raised }, { while: raised }])
    expect(check(ok)).not.toContain(problem);
  for (const bad of [false, {}, { until: [] }, { until: raised, while: raised }])
    expect(check(bad)).toContain(problem);
});
