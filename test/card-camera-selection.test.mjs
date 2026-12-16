import { expect, it } from "vitest";
import { cardCamera, cardShot, selectionShot } from "../v2/card-game/card-camera.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { realmCamera, realmDolly, realmFocus } from "../v2/card-game/black-pond/ink/realm-camera.mjs";
import { fixedCamera } from "../v2/card-game/black-pond/ink/pond-camera.mjs";

const world = { actors: { vale: { place: "well" }, elder: { place: "well" }, pip: { place: "well" } } };
const holder = id => ({ lamp: "vale", jar: "well" })[id];
const select = (ids, play) => selectionShot(world, "vale", ids, holder, play);

it("drops empty and duplicate cards and keeps single-card framing", () => {
  for (const ids of [null, [], [null, ""]]) expect(select(ids)).toBeNull();
  for (const id of ["elder", "vale", "lamp", "jar", "road"]) {
    for (const play of [false, true]) {
      const single = cardShot(world, "vale", id, holder(id), play);
      expect(select(id, play)).toEqual(single);
      expect(select([id, null, id], play)).toEqual(single);
    }
  }
  expect(select(["lamp", "jar"])).toEqual({ kind: "detail", item: "jar" });
});

it("frames the last two distinct people and favors the non-viewer", () => {
  for (const ids of [["vale", "elder"], ["elder", "vale"]])
    expect(select(ids)).toEqual({ kind: "pair", subject: "elder", partner: "vale", preview: true, tight: false });
  expect(select(["vale", "elder", null, "pip", "pip"], true))
    .toEqual({ kind: "pair", subject: "pip", partner: "elder", preview: false, tight: true });
});

it("frames hands for reachable items and both people for an exchange", () => {
  expect(select(["vale", "lamp"])).toEqual({ kind: "hands", subject: "vale", item: "lamp" });
  expect(select(["jar", "elder"])).toEqual({ kind: "hands", subject: "elder", item: "jar" });
  for (const ids of [["lamp", "elder"], ["elder", "lamp"]])
    expect(select(ids)).toEqual({ ...select(["elder", "vale"]), item: "lamp", bias: .14 });
});

it("previews a companion at a crossing and includes the viewer on play", () => {
  expect(select(["elder", "road"])).toEqual({ kind: "face", subject: "elder" });
  expect(select(["road", "elder"], true)).toEqual(select(["elder", "vale"], true));
  expect(select(["vale", "road"], true)).toEqual({ kind: "vista" });
});

it.each([[390, 844], [1280, 800], [844, 390]])("keeps both heads in a biased pair at %i × %i", (w, h) => {
  const a = { x: -.55, y: 1.78, z: .4 }, b = { x: .55, y: 1.64, z: -.8 };
  const floor = shoreFloor(h);
  const frame = (bias, tight) => cardCamera([0, 1.4, 5, 0], { kind: "pair", bias, tight }, a, b, w, h, floor);
  const head = (actor, camera) => projectFoot(actor, camera, w, h, floor);
  expect(frame()).toEqual(frame(0, false));
  expect(head(a, frame(.14)).left).toBeGreaterThan(head(a, frame()).left);
  expect(head(a, frame(0, true)).depth).toBeLessThan(head(a, frame()).depth);
  for (const side of [-1, 1]) {
    const camera = frame(side, true);
    expect(camera).toEqual(frame(side * .25, true));
    for (const actor of [a, b]) {
      const { left, top } = head(actor, camera);
      expect(top).toBeGreaterThan(h < 480 ? 31 : 63);
      expect(Math.min(left, w - left)).toBeGreaterThan(w * .08);
    }
  }
});

it.each([true, false])("holds the realm axis and eases the center toward the subject (left %s)", left => {
  const base = realmCamera("attic", .46);
  const shot = { ...select(["elder", "lamp"]), left };
  const preview = realmFocus(base, shot, .46);
  const tight = realmFocus(base, { ...shot, preview: false, tight: true }, .46);
  expect(tight[3]).toBe(preview[3]);
  expect(Math.sign(tight[3] - base[3])).toBe(left ? -1 : 1);
  expect(tight[4]).toBeGreaterThan(preview[4]);
  expect(Math.sign(tight[6] - base[6])).toBe(left ? 1 : -1);
  const move = realmDolly();
  move("stage", base, 0);
  expect(move("pair", preview, .27)[6]).toBeCloseTo((base[6] + preview[6]) / 2, 6);
  const pond = fixedCamera("stage", .46);
  const fixed = realmFocus(pond, shot, .46, true);
  expect(fixed.slice(0, 4)).toEqual(pond.slice(0, 4));
  expect(fixed[6] - pond[6]).toBeCloseTo(preview[6] - base[6], 6);
});
