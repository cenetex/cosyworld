import { describe, expect, it } from "vitest";
import { blindSight, createBlindView } from "../v2/card-game/blind-view.mjs";
import { addLog, createWorld } from "../v2/card-game/world.mjs";

const actor = "greek-colonus-keeper";
const token = "greek-household-token";
const here = "greek-gate";
const path = "greek-courtyard";
const take = "I take the Household Token from Vale.";

function thebanGate() {
  const world = createWorld({ packScopes: { "greek-drama": "full" } });
  world.playerActorId = actor;
  world.actors[actor].curses = { blind: { by: "greek-tiresias", turn: 0 } };
  world.actors[actor].place = world.actors.vale.place = here;
  world.actors[actor].visited = [here, path];
  world.actors[actor].heldItem = null;
  world.items[token].holder = "vale";
  return world;
}

function talk(world, speaker, listener, locationId = here) {
  addLog(world, "World", "A conversation starts.", {
    kind: "action", verb: "talk", actorId: speaker, targetId: listener, locationId,
  });
}

describe("blind point of view", () => {
  it("keeps visited destinations and the item and holder in a Take caption unknown", () => {
    const world = thebanGate();
    const sight = blindSight(world, actor);
    expect(sight.kind(path)).toBe("path");
    expect(sight.kind(here)).toBeNull();
    expect(sight.kind(actor)).toBeNull();
    expect(sight.kind("vale")).toBe("person");
    expect(sight.kind(token)).toBe("item");
    expect(sight.text(take)).toBe("I take something from someone.");
    delete world.actors[actor].curses;
    expect(blindSight(world, actor).text(take)).toBe(take);
  });

  it("names the current local Talk partner and forgets their face on the next turn", () => {
    const world = thebanGate();
    talk(world, "vale", "greek-tiresias");
    talk(world, actor, "vale", path);
    expect(blindSight(world, actor).kind("vale")).toBe("person");
    talk(world, "vale", actor);
    expect(blindSight(world, actor).kind("vale")).toBeNull();
    expect(blindSight(world, actor).text(take)).toBe("I take something from Vale.");
    world.turn++;
    expect(blindSight(world, actor).kind("vale")).toBe("person");
  });

  it("keeps the chosen Talk partner when someone else calls out during the turn", () => {
    const world = thebanGate();
    world.actors.moth.place = here;
    talk(world, actor, "vale");
    talk(world, "moth", actor);
    const sight = blindSight(world, actor);
    expect(sight.kind("vale")).toBeNull();
    expect(sight.kind("moth")).toBe("person");
  });

  it("refreshes the name on holding or stowing an owned item", () => {
    const world = thebanGate();
    const view = createBlindView(() => world);
    world.items[token].holder = actor;
    expect(view.sightKind(token)).toBe("item");
    const empty = view.sightKey();
    world.actors[actor].heldItem = token;
    expect(view.sightKind(token)).toBeNull();
    expect(view.sightText(take)).toBe("I take the Household Token from someone.");
    expect(view.sightKey()).not.toBe(empty);
    world.actors[actor].heldItem = null;
    expect(view.sightKey()).toBe(empty);
    expect(view.sightKind(token)).toBe("item");
  });
});
