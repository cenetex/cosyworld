import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import cast from "../v2/card-game/assets/greek-stage/cast.json" with { type: "json" };
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { greekHead } from "../v2/card-game/shore-actor-render.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const files = new Set(publicAssets.map(({ file }) => file));
const load = greekModels((file) => {
  expect(files.has(file)).toBe(true);
  return new Response(readFileSync(new URL("../v2/card-game/" + file, import.meta.url)));
});

it.each(Object.keys(cast.variants))("loads and poses %s on the shore rig", async (id) => {
  const gl = new Proxy({}, { get: () => () => {} });
  const rig = await shoreRig(gl, await load(id));
  expect(rig.soles).toHaveLength(2);
  for (const clip of ["Idle", "Walk"]) {
    expect(rig.pose(0.25, clip).every(Number.isFinite)).toBe(true);
    expect(rig.skin.every(Number.isFinite)).toBe(true);
  }
  rig.dispose();
});

it("reads fates for accessories and resolves story forms to 3D models", async () => {
  const { actorFates, wornAccessories } = await import("../v2/card-game/shore-accessories.mjs");
  const { stageRole, storyPortrait } = await import("../v2/card-game/greek-stage.mjs");
  const world = { actors: { "greek-colonus-keeper": { place: "greek-colonus", curses: { blind: {}, mute: {} } },
    "solar-flit": { place: "greek-agora" } }, items: {} };
  const fates = actorFates(world, "greek-colonus-keeper");
  expect(fates).toMatchObject({ blind: true, mute: true, mad: false, doomed: false });
  expect(actorFates(world, "nobody")).toBeNull();
  expect(wornAccessories("greek-colonus-keeper", fates, null)).toEqual(["blindfold", "walking-staff", "mouth-wrap"]);
  expect(wornAccessories("fate-blind", fates, "lamp")).toEqual(["mouth-wrap"]);
  for (const form of ["blind", "exile"]) {
    const actor = { id: "greek-colonus-keeper", pose: "speak", cutout: `./assets/greek-drama/oedipus-${form}.webp` };
    expect(stageRole(actor, world).role).toBe("greek-colonus-keeper-exile");
    expect(storyPortrait(stageRole(actor, world))).toBe(false);
  }
  for (const mood of ["", "-happy", "-sad"]) {
    const actor = { id: "solar-flit", pose: "listen", cutout: `./assets/solar-temple/midsummer/helen${mood}.webp` };
    expect(stageRole(actor, world).role).toBe("solar-helen");
  }
  for (const cutout of ["guard-theban-spear", "guard-argive-spear", "odysseus-bow", "heracles-bow"])
    expect(storyPortrait({ id: "greek-guard", role: "greek-guard", cutout: `./assets/greek-drama/${cutout}.webp` })).toBe(false);
});

it("exposes posed bones in actor space", async () => {
  const gl = new Proxy({}, { get: () => () => {} });
  const rig = await shoreRig(gl, await load("greek-colonus-keeper-exile"));
  rig.pose(0.25, "Idle");
  const head = rig.bone("Head");
  expect(head).toHaveLength(16);
  expect(head[13]).toBeGreaterThan(1.2);
  rig.ground = 0.1;
  expect(rig.bone("Head")[13]).toBeCloseTo(head[13] - 0.1, 5);
  expect(rig.bone("Tail")).toBeNull();
  rig.dispose();
});

it.each(["greek-ismene", "greek-creon", "greek-guard"])("keeps %s looking level along the body turn", async id => {
  const gl = new Proxy({}, { get: () => () => {} });
  const rig = await shoreRig(gl, await load(id));
  rig.pose(0, "Idle", null, 1, { Head: greekHead });
  const head = rig.skin.subarray(7 * 16);
  const [x, y, z] = [0, 1, 2].map(i =>
    .513767 * head[i] + .139472 * head[4+i] + .846517 * head[8+i]);
  expect(Math.abs(Math.atan2(y, Math.hypot(x, z)))).toBeLessThan(.04);
  expect(Math.abs(Math.atan2(x, z))).toBeLessThan(.15);
  rig.dispose();
});
