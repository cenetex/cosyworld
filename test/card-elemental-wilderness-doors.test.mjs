import { expect, it } from "vitest";
import { crossings, entityActive, groupAwake } from "../v2/card-game/pack-registry.mjs";
import { travelCard, wayCarving } from "../v2/card-game/scene.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";

const entrances = [
  ["earth", "forest-trail"],
  ["water", "hoppycat-signal-jetty"],
  ["wind", "solar-cloud-landing"],
  ["fire", "willows-camp"],
  ["aether", "elysium-observatory"],
];
const enter = w => legalActions(w, "vale").find(a => a.phase === "enter");
const step = (w, a) => {
  expect(a).toBeDefined();
  const result = play(w, a);
  expect(result.ok, result.error).toBe(true);
  return result.state;
};

function atDoor(element, host, seed) {
  const w = createWorld({ seed });
  w.actors.vale.place = host;
  const orb = "wilderness-" + element + "-orb";
  w.usedUp = w.usedUp.filter(id => id !== orb);
  w.items[orb].holder = "vale";
  return { w, orb, door: crossings.find(c => c.from === host && c.journey) };
}

it.each(entrances)("opens and returns through the %s carving", (element, host) => {
  const { w, orb, door } = atDoor(element, host, 4);
  expect(entityActive(w, host)).toBe(true);
  expect(enter(w)).toBeUndefined();
  expect(wayCarving(w, door.to)).toBe("./" + door.scenery.carving.shut);
  w.items[orb].holder = host;
  expect(wayCarving(w, door.to)).toBe("./" + door.scenery.carving.open);
  const inside = step(w, enter(w));
  const route = inside.wilderness.active.vale;
  expect(route.from).toBe(host);
  expect(inside.actors.vale.place).toBe(route.stops[0].room);
  expect(inside.items[orb].holder).not.toBe(host);
  inside.turn = inside.revision = 36;
  const actions = legalActions(inside, "vale");
  expect(actions.filter(a => a.kind === "move").map(a => a.target))
    .not.toContain("forest-trail");
  const back = step(inside, actions.find(a => a.phase === "backtrack" && a.target === host));
  const saved = decodeSave(encodeSave(back));
  expect(saved.actors.vale.place).toBe(host);
  expect(saved.wilderness.active.vale).toEqual(route);
  expect(wayCarving(saved, door.to)).toBe("./" + door.scenery.carving.open);
  expect(travelCard(saved, door.to, () => false).name).toBe(door.scenery.cardName);
});

it("each independent host can keep the wilderness open", () => {
  for (const only of ["hoppy", "cottage", "sea", "shore"]) {
    const off = ["cottage", "hoppy", "sea", "shore"].filter(host => host !== only);
    expect(groupAwake(off, "wilderness"), only).toBe(true);
  }
  expect(groupAwake(["cottage", "hoppy", "sea", "shore"], "wilderness")).toBe(false);
});

it("returns the traveler to their own host when the wilderness closes", () => {
  const { w, orb } = atDoor("water", "hoppycat-signal-jetty", 4);
  w.items[orb].holder = w.actors.vale.place;
  const inside = step(w, enter(w));
  const closed = step(inside, { kind: "pack", pack: "wilderness", enable: false });
  expect(closed.actors.vale.place).toBe("hoppycat-signal-jetty");
  expect(closed.wilderness.active.vale).toBeUndefined();
});

it("takes the party out of the clearing when its home world closes", () => {
  const { w, orb } = atDoor("water", "hoppycat-signal-jetty", 4);
  w.items[orb].holder = w.actors.vale.place;
  const inside = step(w, enter(w));
  const { room, monster } = inside.wilderness.active.vale.stops[0];
  inside.actors.keeper.place = room;
  const closed = step(inside, { kind: "pack", pack: "hoppy", enable: false });
  expect(closed.actors.vale.place).not.toBe(room);
  expect(entityActive(closed, closed.actors.vale.place)).toBe(true);
  expect(closed.actors.keeper.place).toBe(closed.actors.vale.place);
  expect(closed.actors[monster].place).toBe(room);
  expect(closed.wilderness.active.vale).toBeUndefined();
});
