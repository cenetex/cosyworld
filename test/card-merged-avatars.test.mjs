import { describe, expect, it } from "vitest";
import merged from "../v2/card-game/merged-avatars.json" with { type: "json" };
import { createWorld } from "../v2/card-game/world.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { mergeAvatars } from "../v2/card-game/migrations/merged-avatars.mjs";

const A = "greek-academy-plato",
  B = "greek-academy-aristotle",
  TO = "merged-one";
const people = { [TO]: { exile: true } };
const merges = { [A]: TO, [B]: TO };

describe("folding avatars into one in a save", () => {
  it("names only removed avatars and surviving ones", () => {
    for (const [old, to] of Object.entries(merged)) {
      if (!packPeople[to]) continue;
      expect(packPeople[old], old).toBeUndefined();
    }
  });

  it("gives the first old avatar's record to the survivor and drops the rest", () => {
    const s = createWorld({ seed: 3 });
    const item = Object.keys(s.items)[0];
    s.items[item].holder = B;
    s.actors[A].place = "greek-agora";
    s.log.push({ seq: 999, cast: [A, B, "vale"] });
    expect(mergeAvatars(s, merges, people)).toEqual([TO]);
    expect(s.actors[A]).toBeUndefined();
    expect(s.actors[B]).toBeUndefined();
    expect(s.actors[TO]).toMatchObject({ place: "greek-agora", exile: null });
    expect(s.actors[TO].trust[TO]).toBeUndefined();
    expect(s.actors.vale.trust[TO]).toBeTypeOf("number");
    expect(s.actors.vale.trust[A]).toBeUndefined();
    expect(s.items[item].holder).toBe(TO);
    expect(s.log.at(-1).cast).toEqual([TO, "vale"]);
    expect(s.memories[TO]).toBeDefined();
  });

  it("leaves a world without the old avatars alone", () => {
    const s = createWorld({ seed: 3 });
    const before = JSON.stringify(s);
    expect(mergeAvatars(s, { gone: TO }, people)).toEqual([]);
    expect(mergeAvatars(s, merges, {})).toEqual([]);
    expect(JSON.stringify(s)).toBe(before);
  });
});
