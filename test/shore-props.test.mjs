import { expect, it } from "vitest";
import { objectModel } from "../v2/card-game/black-pond/ink/pond-world.mjs";
import { actorProps, propKit, propMount } from "../v2/card-game/shore-props.mjs";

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
])("mounts %s on %s with real geometry", (item, bone, scale) => {
  expect(propMount(item)).toMatchObject({ bone, scale });
  expect(objectModel(item).triangles.length).toBeGreaterThan(0);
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
  const grip = {}, left = {}, right = {};
  const model = { bone: name => ({ "Forearm.L": left, "Hand.R": right })[name] };
  const mount = (...props) => kit(model, grip, props);
  expect(mount(worn, { ...held, item: "missing" }).hasHeld).toBe(false);
  expect(kit({ bone: () => null }, grip, [held]).hasHeld).toBe(false);
  const both = mount(worn, held);
  expect(both.hasHeld).toBe(true);
  expect(both.map(p => p.matrix)).toEqual([left, right]);
  const jar = variant => mount({ ...held, item: "greek-water-jar", variant })[0];
  const first = jar("0");
  expect(first.matrix).toBe(grip);
  for (let i = 1; i <= 15; i++) jar(String(i));
  expect(jar("0").draw).toBe(first.draw);
  const count = live.size;
  jar("16");
  expect(live.size).toBe(count);
  expect(jar("0").draw).toBe(first.draw);
  kit.dispose();
  expect(live.size).toBe(0);
});
