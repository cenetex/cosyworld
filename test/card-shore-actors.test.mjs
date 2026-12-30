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
  expect(wornAccessories("fate-blind", fates, "lamp")).toEqual(["blindfold", "mouth-wrap"]);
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

it.each(["nell", "ada"])("steps secondary physics and eye weights on %s via shoreRig", async (id) => {
  const gl = new Proxy({}, { get: () => () => {} });
  const bytes = new Uint8Array(readFileSync(new URL(`../v2/card-game/assets/black-pond/${id}.glb`, import.meta.url)));
  const rig = await shoreRig(gl, bytes.buffer);
  expect(typeof rig.secondary).toBe("function");
  rig.pose(0.25, "Walk");
  rig.secondary(1 / 60, true, true);
  rig.secondary(1 / 60, true, false);
  expect(rig.skin.every(Number.isFinite)).toBe(true);
  rig.pose(0.25, "Idle", null, 1, null, null, { eyeWeights: { eye: 0.2, lid: 1, blink: 1 } });
  expect(rig.blink).toEqual([1, 1]);
  rig.dispose();
});

it("places sculpted procedural creatures across both terrain and room casts", async () => {
  const { advance, companyRig, placement, sceneRig } = await import("../v2/card-game/shore-route.mjs");
  const { companyHome } = await import("../v2/card-game/shore-company.mjs");
  const { scenes } = await import("../v2/card-game/shore-scenes.mjs");
  for (const id of ["badger", "listener", "rati", "wilderness-briar-boar", "hoppycat-glim-twice"]) {
    expect(companyRig(id), id).toBe(true);
    expect(sceneRig(id, false), id).toBe(id);
    expect(sceneRig(id, true), id).toBe(id);
  }
  const site = scenes.get("wilderness-whispering-glade");
  const camera = site.region.camera({ leg: site.leg, u: site.u }, 1280, 720, 0.74);
  const noop = () => {};
  const makeEl = (id) => ({
    dataset: { avatar: id },
    hasAttribute: () => false,
    style: { setProperty: noop, removeProperty: noop },
  });
  const actors = [
    { id: "vale", pose: "listen", figure: makeEl("vale") },
    { id: "wilderness-briar-boar", pose: "listen", figure: makeEl("wilderness-briar-boar") },
  ];
  const cast = { children: actors.map(a => a.figure), getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) };
  advance({ site, region: site.region, traveler: "vale", actors }, null, camera, 0.74, 1, { left: 0, top: 0, width: 1280, height: 720 }, cast);
  expect(Number.isFinite(placement.get(actors[1].figure).point.y)).toBe(true);
  expect(Number.isFinite(companyHome(site, { id: "wilderness-briar-boar", slot: 1 }, 0).x)).toBe(true);
});

it("keeps everyone with a 3D model in 3D when their card has a drawing", async () => {
  const { flatOnStage } = await import("../v2/card-game/shore-route.mjs");
  const { packPeople, people } = await import("../v2/card-game/rules.mjs");
  for (const id of new Set([...Object.keys(people), ...Object.keys(packPeople)]))
    expect(flatOnStage(id, "/card-game/art/drawn"), id).toBe(false);
  expect(flatOnStage("someone-without-a-model", "/card-game/art/drawn")).toBe(true);
  expect(flatOnStage("someone-without-a-model", null)).toBe(false);
});
