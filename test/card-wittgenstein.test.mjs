import { describe, expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { profiles } from "../v2/card-game/memory.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  plan,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { act, reload } from "./helpers/play.mjs";

const ID = "wittgenstein";

describe("Wittgenstein the wanderer", () => {
  it("joins an older save without changing its possessions or journal", () => {
    const old = JSON.parse(encodeSave(createWorld({ seed: 5 })));
    for (const field of [
      "actors",
      "peaceUntil",
      "memories",
      "routeKnowledge",
      "knowledge",
    ])
      if (old[field]) delete old[field][ID];
    delete old.life.actors[ID];
    delete old.motives.grievances[ID];
    for (const actor of Object.values(old.actors)) delete actor.trust[ID];

    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.actors[ID].place).toBe("station");
    expect(loaded.memories[ID]).toBeDefined();
    expect(loaded.life.actors[ID]).toBeDefined();
    expect(loaded.items).toEqual(old.items);
    expect(loaded.log).toEqual(old.log);
    for (const [id, actor] of Object.entries(loaded.actors))
      if (id !== ID) expect(actor.trust[ID]).toBe(0);
    expect(validateWorld(loaded)).toBe(loaded);
  });

  it("answers a legal Talk card with his own identity in the speech context", () => {
    const world = act(createWorld({ seed: 5 }), { kind: "talk", target: ID });
    const context = narrativeContext(world);
    expect(context.speakers).toContain(ID);
    expect(context.entities.some((entity) => entity.id === ID)).toBe(true);
    expect(profiles[ID].seed).toBe(
      "Ludwig Wittgenstein, a vagabond philosopher.",
    );
    expect(
      world.memories[ID].events.some((event) =>
        event.text.includes("conversation"),
      ),
    ).toBe(true);
  });

  it("takes his planned walk on a player turn and keeps it across reloads", () => {
    const start = createWorld({ seed: 5 });
    expect(plan(start, ID).action).toMatchObject({
      kind: "move",
      target: "pond",
    });
    const world = act(
      start,
      (action) => action.kind === "wait" && !action.sleep && !action.guards,
    );
    expect(world.actors[ID].place).toBe("pond");
    expect(world.log).toContainEqual(
      expect.objectContaining({
        actorId: ID,
        verb: "move",
        fromLocationId: "station",
        locationId: "pond",
      }),
    );
    const loaded = reload(reload(world));
    expect(loaded.actors[ID]).toEqual(world.actors[ID]);
    expect(loaded.memories[ID]).toEqual(world.memories[ID]);
    expect(loaded.life.actors[ID]).toEqual(world.life.actors[ID]);
    expect(validateWorld(loaded)).toBe(loaded);
  });
});
