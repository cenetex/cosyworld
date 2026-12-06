import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { learningFacts } from "../v2/card-game/learning.mjs";
import { inCharacter, innerLifeChain, placeMemories } from "../v2/card-game/inner-life.mjs";
import { rememberEvent, storeDream } from "../v2/card-game/memory.mjs";

function reflective() {
  const world = createWorld();
  world.memories.vale.innerLife = {
    persona: "I turn the unlit lamp in my hand and study the empty mirror.",
    thoughts: [
      { turn: 3, text: "The keeper keeps the oil close." },
      {
        turn: 9,
        text: "Hm. The Lamp's already mine, and the mirror's still empty.",
      },
    ],
    dreams: [
      { turn: 4, text: "It sounds like you're outlining a scene for Vale." },
      { turn: 9, text: "A vast void. I wake. An echo." },
    ],
  };
  world.memories.vale.learning = [
    { goal: "attic", action: "invite", outcome: "reached", turn: 9 },
  ];
  return world;
}

describe("inner life panel", () => {
  it("keeps the authored identity, evolving persona and dreams distinct", () => {
    const chain = innerLifeChain(reflective(), "vale");
    expect(chain.im).toBe("I'm Vale. The Lamplighter.");
    // One current intention: the newest grounded thought.
    expect(chain.becoming).toEqual([
      "Hm. The Lamp's already mine, and the mirror's still empty.",
    ]);
    expect(chain.dreams).toEqual([{ text: "A vast void. I wake. An echo." }]);
    expect(chain.name).toBe("Vale");
    expect(chain.description).toContain("A traveller");
    expect(chain.persona).toBe("I turn the unlit lamp in my hand and study the empty mirror.");
    expect(chain.memories).toEqual([]);
  });

  it("keeps the card from each dream across save and reload", () => {
    const world = createWorld();
    world.turn = world.revision = 9;
    storeDream(world, "vale", 3, { card: "arcanum-1", text: null });
    storeDream(world, "vale", 8, { card: "arcanum-2", text: null });
    storeDream(world, "vale", 3, { text: "I saw a torch in the rain." });
    const saved = decodeSave(encodeSave(world));
    expect(innerLifeChain(saved, "vale").dreams).toEqual([
      { card: "arcanum-2", text: "" },
      { card: "arcanum-1", text: "I saw a torch in the rain." },
    ]);
  });

  it("keeps measured attempts out of the panel", () => {
    const world = reflective();
    const shown = JSON.stringify(innerLifeChain(world, "vale"));
    for (const fact of learningFacts(world, "vale", (id) => id))
      expect(shown).not.toContain(fact);
    expect(shown).not.toMatch(/measured|attempt/i);
  });

  it("hides assistant talk and needs no reflection to name the avatar", () => {
    expect(inCharacter("Let's see what the mirror holds.")).toBe(true);
    expect(inCharacter("It seems Vale is looking for a path.")).toBe(false);
    expect(inCharacter("  ")).toBe(false);
    const chain = innerLifeChain(createWorld(), "vale");
    expect(chain).toMatchObject({ becoming: [], dreams: [], persona: "" });
    expect(chain.im).toBe("I'm Vale. The Lamplighter.");
  });

  it("hides narration, broken quotes and invented items (#1850)", () => {
    const world = createWorld();
    world.memories.vale.innerLife = {
      persona: "I am becoming a lamplighter who listens.",
      thoughts: [
        { turn: 1, text: "Myrto, the shipmaster, is a practical sort." },
        { turn: 2, text: "Signal Jetty first,\u201d she called. I go." },
        { turn: 3, text: "The map's right here. My compass is ready." },
      ],
      dreams: [
        { turn: 1, text: "The quays need a compass, and I hold none." },
        { turn: 2, text: "I dream of the Bell under water." },
      ],
    };
    const chain = innerLifeChain(world, "vale");
    expect(chain.becoming).toEqual([
      "I am becoming a lamplighter who listens.",
    ]);
    expect(chain.dreams).toEqual([{ text: "I dream of the Bell under water." }]);
  });

  it("lists what the avatar saw by place, newest first, naming its people and things", () => {
    const world = reflective();
    const deed = (seq, fields) => {
      world.eventSeq = Math.max(world.eventSeq, seq);
      world.turn = Math.max(world.turn, seq);
      rememberEvent(world, { seq, turn: seq, speaker: "World", kind: "action", ...fields });
    };
    deed(10, { verb: "give", text: "Pip gives the Black cloth to Vale.", actorId: "moth", targetId: "vale",
      itemId: "cloth", locationId: "station", cast: ["vale", "moth"] });
    deed(11, { verb: "take", text: "Vale takes the Bell.", actorId: "vale", itemId: "bell",
      locationId: "pond", cast: ["vale"] });
    deed(12, { verb: "take", text: "Mara takes the Oil flask.", actorId: "mara", itemId: "oil",
      locationId: "station", cast: ["mara"] });
    const places = placeMemories(world, "vale");
    expect(places.map((p) => p.id)).toEqual(["pond", "station"]);
    expect(places[1].lines).toEqual([{ text: "Pip gives the Black cloth to Vale.", mentions: ["moth", "cloth"] }]);
    expect(JSON.stringify(places)).not.toContain("Oil flask");
    expect(placeMemories(world, "vale", (id) => id !== "cloth")[1].lines[0].mentions).toEqual(["moth"]);
    expect(placeMemories(world, "vale", (id) => id !== "station").map((p) => p.id)).toEqual(["pond"]);
    const chain = innerLifeChain(world, "vale");
    expect(chain.memories[1]).toEqual({ id: "station", name: "Empty station", evidence: "Pip gives the Black cloth to Vale.",
      lines: [{ text: "Pip gives the Black cloth to Vale.", marks: ["Pip", "Black cloth"] }] });
  });

  it("puts places where only passing happened last, with no lines", () => {
    const world = reflective();
    const deed = (seq, fields) => {
      world.eventSeq = Math.max(world.eventSeq, seq);
      rememberEvent(world, { seq, turn: seq, speaker: "World", kind: "action", ...fields });
    };
    deed(10, { verb: "take", text: "Vale takes the Bell.", actorId: "vale", itemId: "bell",
      locationId: "pond", cast: ["vale"] });
    deed(11, { verb: "move", text: "Vale goes to Empty station.", actorId: "vale",
      fromLocationId: "pond", locationId: "station", cast: ["vale"] });
    expect(placeMemories(world, "vale").map((p) => [p.id, p.lines.length])).toEqual([["pond", 1], ["station", 0]]);
  });

  it("shows the same place memories after saving a legal play, without changing state", () => {
    const world = createWorld();
    const action = legalActions(world).find((a) => a.kind === "take");
    const result = play(world, action).state;
    const before = encodeSave(result);
    expect(placeMemories(result, "vale").length).toBeGreaterThan(0);
    expect(placeMemories(decodeSave(before), "vale")).toEqual(placeMemories(result, "vale"));
    expect(encodeSave(result)).toBe(before);
  });

  it("names a cast member without a title plainly", () => {
    expect(innerLifeChain(createWorld(), "keeper").im).toMatch(/^I'm [^.]+\.$/);
  });
});
