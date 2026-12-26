import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { heldItem } from "../v2/card-game/held-item.mjs";
import { objectModel } from "../v2/card-game/realms/pond-world.mjs";
import { actorProps, stageProps, propKit, propMount } from "../v2/card-game/shore-props.mjs";

const guard = "greek-theban-guard", shield = "greek-theban-shield", spear = "greek-guards-spear";
const worn = { item: shield, variant: "", slot: "shield" };
const held = { item: spear, variant: "", slot: "held" };

it.each([
  [spear, "Hand.R", 1.24],
  ["greek-heralds-wand", "Hand.R", 1.24],
  ["greek-shovel", "Hand.R", 1.24],
  ["greek-ajax-tools", "Hand.R", 1.24],
  ["greek-story-euripides-bacchae-object", "Hand.R", 1.24],
  ["greek-story-aristophanes-frogs-chorus-staff", "Hand.R", 1.24],
  ["willows-paddle", "Hand.R", 1.24],
  [shield, "Forearm.L", .66],
  ["greek-ion-gorgon", "Forearm.L", .66],
  ["greek-strung-bow", "Hand.L", .92],
  ["greek-story-sophocles-philoctetes-object", "Hand.L", .92],
  ["greek-water-jar", "Grip", .36],
  ["greek-jurors-pay", "Grip", .15],
  ["forest-wolfprint-charm", "Grip", .18],
  ["wilderness-moss-locket", "Grip", .18],
  ["ruby-high-hall-pass", "Grip", .18],
])("mounts %s on %s with real geometry", (item, bone, scale) => {
  expect(propMount(item)).toMatchObject({ bone, scale });
  expect(objectModel(item).triangles.length).toBeGreaterThan(0);
});

it("rests an orb on an open palm", () => {
  expect(propMount("wilderness-fire-orb")).toMatchObject({ bone: "Grip", palm: true });
  expect(propMount("greek-gold-cup").palm).toBeUndefined();
});

it("keeps the guard's shield separate from the held item and the lamp", () => {
  const world = { items: { [shield]: { holder: guard }, [spear]: { holder: guard } } };
  expect(actorProps(world, guard, spear)).toEqual([worn, held]);
  expect(actorProps(world, guard, shield)).toEqual([worn]);
  expect(actorProps(world, guard, "lamp")).toEqual([worn]);
  world.items[shield].holder = "greek-seven-gates";
  expect(actorProps(world, guard, spear)).toEqual([held]);
  expect(actorProps(world, guard, "lamp")).toEqual([]);
  expect(actorProps(world, guard, null)).toEqual([]);
});

it("mounts both the royal guard's equipped shield and held spear", () => {
  const world = createWorld({seed:31,packScopes:{"greek-drama":"full"}});
  expect(actorProps(world, "greek-guard", heldItem(world, "greek-guard")).map(e => e.item))
    .toEqual(["greek-royal-shield", spear]);
});

it("shows equipped gear during a fight without revealing covered inventory on stage", () => {
  const world = createWorld({seed:31,packScopes:{"greek-drama":"full"}});
  const id = "greek-guard", covered = () => true;
  const gear = stageProps(world, id, heldItem(world, id), covered);
  expect(gear.props).toEqual([]);
  expect(gear.combatProps.map(p => p.item)).toEqual(["greek-royal-shield", spear]);
  world.items["greek-wine-skin"].holder = id;
  world.actors[id].heldItem = "greek-wine-skin";
  expect(stageProps(world, id, "greek-wine-skin", covered).combatProps.map(p => p.item))
    .toEqual(["greek-royal-shield"]);
});

it("keeps faction colors on the held Signal Kite", () => {
  const world = {
    actors: { vale: {}, [guard]: { trust: { vale: 2 } } },
    items: { kite: { holder: "vale" } },
  };
  expect(actorProps(world, "vale", "kite")[0].variant).toContain("kite-theban.webp");
});

it("keeps the sprite until a held mesh has a mount and releases least recently used props", () => {
  const live = new Set();
  const allocate = () => {
    const token = {};
    live.add(token);
    return token;
  };
  const release = token => expect(live.delete(token)).toBe(true);
  const gl = new Proxy({
    createBuffer: allocate, createTexture: allocate, createVertexArray: allocate,
    deleteBuffer: release, deleteTexture: release, deleteVertexArray: release,
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const kit = propKit(gl, () => {
    const token = allocate();
    return { dispose: () => release(token) };
  });
  const grip = {}, left = Float32Array.of(1,0,0,0,0,1,0,0,0,0,1,0,.25,1,.55,1), right = left.slice();
  right[14] = -.03;
  const model = { bone: name => ({ "Forearm.L": left, "Hand.L": left, "Hand.R": right })[name] };
  const mount = (...props) => kit(model, grip, props);
  expect(mount(worn, { ...held, item: "missing" }).hasHeld).toBe(false);
  expect(kit({ bone: () => null }, grip, [held]).hasHeld).toBe(false);
  const both = mount(worn, held);
  expect(both.hasHeld).toBe(true);
  expect(both[0].matrix[14]).toBeGreaterThan(.62);
  expect(both[1].matrix[13]).toBeCloseTo(1.045);
  expect(kit(model, grip, [held], { weapon: "spear", thrust: 1 })[0].matrix[6]).toBeGreaterThan(1.35);
  expect(kit(model, grip, [held], { weapon: "unarmed", thrust: 1 })[0].matrix[6]).toBeLessThan(.3);
  const jar = variant => mount({ ...held, item: "greek-water-jar", variant })[0];
  const first = jar("0");
  expect(first.matrix).toBe(grip);
  for (let i = 1; i <= 15; i++) jar(String(i));
  expect(jar("0").draw).toBe(first.draw);
  const count = live.size;
  jar("16");
  expect(live.size).toBe(count);
  expect(jar("0").draw).toBe(first.draw);
  const bow = release => kit(model, grip, [{...held, item:"greek-strung-bow"}], { weapon:"bow", draw:1, release });
  expect(bow(-1).map(p => p.item)).toEqual(["greek-strung-bow","@cord","@cord","@arrow"]);
  expect(bow(-1)[3].matrix[14]).toBeCloseTo(right[14]);
  expect(bow(.8)[3].matrix[14]).toBeGreaterThan(1);
  expect(bow(1)[3].matrix[14]).toBeCloseTo(1.57);
  expect(mount({...held, item:"greek-strung-bow"})).toHaveLength(3);
  kit.dispose();
  expect(live.size).toBe(0);
});
