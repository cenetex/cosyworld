import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import fates from "../v2/card-game/assets/fate-stage/cast.json" with { type: "json" };
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { voidModels } from "../v2/card-game/void-models.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { restPose } from "../v2/card-game/shore-rest.mjs";

const asset = path => readFileSync(new URL("../v2/card-game/" + path, import.meta.url));
const load = path => new Response(asset(path));
const greek = greekModels(load), visitor = voidModels(load);
afterEach(() => vi.unstubAllGlobals());

it.each([
  "vale", "ada", "ash", "mara", "rue", "orin", "nell", "tavi",
  "cast/pip", "cast/keeper", "greek-antigone", "greek-shipmaster", "elysium-claude",
])("keeps %s grounded while breathing, still in repose and unchanged on waking", async id => {
  const bytes = id.startsWith("greek-") ? await greek(id)
    : id.startsWith("elysium-") ? await visitor(id)
    : Uint8Array.from(asset("assets/black-pond/" + id + ".glb")).buffer;
  const gl = new Proxy({}, { get: () => () => ({}) });
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const rig = await shoreRig(gl, bytes, null, id === "greek-antigone" ? 1.66 : undefined);
  const sample = (t, name) => {
    expect(rig.pose(t, name).every(Number.isFinite)).toBe(true);
    expect(rig.skin.every(Number.isFinite)).toBe(true);
    return rig.skin.slice();
  };
  const awake = sample(.28, "Idle");
  const sleep = sample(0, "Sleep");
  expect(sleep).not.toEqual(awake);
  const points = () => rig.soles.map(foot => [...foot()]);
  const contact = points();
  for (const foot of contact) expect(Math.abs(foot[1])).toBeLessThan(.016);
  expect(sample(1.25, "Sleep")).not.toEqual(sleep);
  expect(points()).toEqual(contact);
  expect(sample(0, "Sleep")).toEqual(sleep);
  const still = sample(0, "Repose");
  expect(still).not.toEqual(sleep);
  expect(sample(2.9, "Repose")).toEqual(still);
  expect(sample(.28, "Idle")).toEqual(awake);
  rig.dispose();
});

it.each(["vale", "ada"])("lets %s sit awake and recover the standing pose", async id => {
  const bytes = Uint8Array.from(asset("assets/black-pond/" + id + ".glb")).buffer;
  const gl = new Proxy({}, { get: () => () => ({}) });
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const rig = await shoreRig(gl, bytes);
  const sample = (sit) => {
    rig.pose(0, "Ground Idle", null, 1, null, null, { turn: 0, ray: [0,0,0], sit });
    expect(rig.skin.every(Number.isFinite)).toBe(true);
    return rig.skin.slice();
  };
  const initial = sample(0), mid = sample(.5), seated = sample(1);
  expect(mid).not.toEqual(initial);
  expect(seated).not.toEqual(mid);
  for (const foot of rig.soles) expect(Math.abs(foot()[1])).toBeLessThan(.016);
  rig.pose(0, "Sleep");
  expect(rig.skin).not.toEqual(seated);
  expect(sample(0)).toEqual(initial);
  rig.dispose();
});

it("gives each sleeping Fate a different head tilt and wing fold", () => {
  const poses = Object.values(fates.actors).map(({ appearance }) => {
    const mesh = { extras: { appearance } };
    return restPose("Sleep", 0, new Map(), mesh, 1, true).angles;
  });
  for (const part of ["Head", "Wing.L", "Wing.R"])
    expect(new Set(poses.map(pose => pose[part].join(","))).size).toBe(poses.length);
});

it("holds both eyelids closed and relaxes the lamp grip", () => {
  const extras = { targetNames: ["Grip.L", "Blink.L", "SideEye", "Blink.R"] };
  for (const name of ["Sleep", "Repose"])
    expect(restPose(name, 1, new Map(), { extras }, 1).weights).toEqual([0, 1, 0, 1]);
});

it("fits the hem once per transition and restores the original walking weights", async () => {
  let target;
  const uploads = [];
  const gl = new Proxy({
    createBuffer: () => ({}),
    bindBuffer: (_, buffer) => { target = buffer; },
    bufferData: (_, data) => { target.data = data; },
    bufferSubData: (_, offset, data) => {
      if (data instanceof Uint8Array)
        uploads.push({ data, original: target.data.subarray(offset, offset + data.length) });
    },
  }, { get: (o, key) => o[key] ?? (() => {}) });
  const rig = await shoreRig(gl, await greek("greek-antigone"));
  rig.pose(.3, "Sleep");
  rig.pose(.6, "Sleep");
  expect(uploads).toHaveLength(1);
  expect(uploads[0].data).not.toEqual(uploads[0].original);
  rig.pose(0, "Walk");
  expect(uploads).toHaveLength(2);
  expect(uploads[1].data).toEqual(uploads[0].original);
  rig.dispose();
});
