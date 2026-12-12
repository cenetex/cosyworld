import { firstTrust } from "../v2/card-game/world/company.mjs";
import { memoryOf } from "../v2/card-game/memory.mjs";
import { describe, expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { profiles } from "../v2/card-game/memory.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { act, reload } from "./helpers/play.mjs";

const ID = "baudrillard";
const HOME = "greek-academy-gallery";

describe("Baudrillard at the Academy", () => {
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
    expect(loaded.actors[ID].place).toBe(HOME);
    expect(loaded.memories[ID]).toBeDefined();
    expect(loaded.items).toEqual(old.items);
    expect(loaded.log).toEqual(old.log);
    for (const [id, actor] of Object.entries(loaded.actors))
      if (id !== ID) expect(actor.trust[ID]).toBe(firstTrust(id, ID));
    expect(validateWorld(loaded)).toBe(loaded);
  });

  it("answers a legal Talk card with his own identity in the speech context", () => {
    const start = createWorld({ seed: 5 });
    start.actors.vale.place = HOME;
    start.actors[ID].want = { kind: "item", target: "lamp", since: 0, refusals: 0 };
    const world = act(start, { kind: "talk", target: ID });
    const context = narrativeContext(world);
    expect(context.speakers).toContain(ID);
    expect(context.entities.some((entity) => entity.id === ID)).toBe(true);
    expect(profiles[ID].seed).toBe(
      "Jean Baudrillard, a wandering French philosopher of signs, simulation and symbolic exchange. Dry, playful, paradoxical.",
    );
    expect(
      memoryOf(world, ID).some((event) =>
        event.text.includes("conversation"),
      ),
    ).toBe(true);
  });

  it("stays in his own room across player turns and reloads", () => {
    const start = createWorld({ seed: 5 });
    expect(start.actors[ID].place).toBe(HOME);
    expect(homeOf(ID, start)).toBe(HOME);
    const world = act(
      start,
      (action) => action.kind === "wait" && !action.sleep && !action.guards,
    );
    const loaded = reload(reload(world));
    expect(loaded.actors[ID].place).toBe(HOME);
    expect(loaded.actors[ID]).toEqual(world.actors[ID]);
    expect(loaded.memories[ID]).toEqual(world.memories[ID]);
    expect(validateWorld(loaded)).toBe(loaded);
  });
});
