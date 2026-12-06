import { describe, expect, it } from "vitest";
import { addLog, createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { memoryOf, PLACE_MEMORY_LIMIT, RECALL_LIMIT, forgetWitness, witnessedDialogue, rememberEvent, upgradePlaceMemory, witnessedBy } from "../v2/card-game/memory.mjs";
import { recall, speechMemories } from "../v2/card-game/scene-cast.mjs";
import { privateView } from "../v2/card-game/learning.mjs";

const act = (s, test) => {
  const action = legalActions(s).find(test);
  expect(action).toBeTruthy();
  return play(s, action).state;
};
const deed = (world, fields) => {
  world.eventSeq += 1;
  const entry = { seq: world.eventSeq, turn: world.turn, speaker: "World", kind: "action", ...fields };
  rememberEvent(world, entry);
  return entry;
};

describe("place memory", () => {
  it("keeps one copy of a deed at its place, naming its cards and witnesses", () => {
    const world = act(createWorld(), (a) => a.kind === "take" && a.item === "lamp");
    const [record, ...rest] = world.placeMemory.station.filter((r) => r.text.includes("Vale takes the Lamp"));
    expect(rest).toEqual([]);
    expect(record.mentions).toEqual(expect.arrayContaining(["vale", "lamp"]));
    expect(record.witnesses).toContain("vale");
    expect(record.witnesses.every((id) => world.actors[id])).toBe(true);
    expect(Object.values(world.memories).every((m) => !("events" in m))).toBe(true);
  });

  it("keeps deeds only: no speech, no plain waits", () => {
    const world = createWorld();
    const before = JSON.stringify(world.placeMemory);
    deed(world, { kind: "dialogue", text: "Hello.", actorId: "vale", locationId: "station", cast: ["vale"] });
    deed(world, { generated: true, text: "I take it.", actorId: "vale", locationId: "station", cast: ["vale"] });
    deed(world, { verb: "wait", text: "Vale waits one turn.", actorId: "vale", locationId: "station", cast: ["vale"] });
    expect(JSON.stringify(world.placeMemory)).toBe(before);
  });

  it("keeps what only its witness learned out of the place's and the thing's memory", () => {
    const world = createWorld();
    deed(world, { kind: "narration", consequence: true, text: "The keeper learns the bell is gone.",
      actorId: "keeper", entityId: "bell", locationId: "station", witnesses: ["keeper"], cast: ["keeper", "vale"] });
    expect(witnessedBy(world, "keeper").some((r) => r.text.includes("bell is gone"))).toBe(true);
    expect(witnessedBy(world, "vale")).toEqual([]);
    for (const id of ["station", "bell"]) expect(memoryOf(world, id)).toEqual([]);
  });

  it("is recalled only by those who saw it", () => {
    const world = createWorld();
    deed(world, { verb: "give", text: "Pip gives Vale the cloth.", actorId: "moth", targetId: "vale",
      itemId: "cloth", locationId: "pond", cast: ["moth", "vale"] });
    expect(witnessedBy(world, "vale").some((r) => r.text.includes("cloth"))).toBe(true);
    expect(witnessedBy(world, "keeper").some((r) => r.text.includes("cloth"))).toBe(false);
    expect(memoryOf(world, "cloth").some((r) => r.text.includes("cloth"))).toBe(true);
    const view = privateView(world, "keeper");
    expect(JSON.stringify(view.placeMemory)).not.toContain("Pip gives Vale the cloth");
  });

  it("recalls what names the room, the people and things in it, or the want", () => {
    const world = createWorld();
    world.actors.vale.place = "attic";
    world.actors.vale.want = { kind: "item", target: "bell" };
    deed(world, { verb: "take", text: "Vale takes the Bell.", actorId: "vale", itemId: "bell",
      locationId: "station", cast: ["vale"] });
    deed(world, { verb: "take", text: "Vale takes the Oil flask.", actorId: "vale", itemId: "oil",
      locationId: "station", cast: ["vale"] });
    const texts = recall(world, "vale").map((r) => r.text);
    expect(texts).toContain("World: Vale takes the Bell.");
    expect(texts).not.toContain("World: Vale takes the Oil flask.");
  });

  it("caps each place, landmarks last to leave, and recalls a few with landmarks first", () => {
    const world = createWorld();
    deed(world, { verb: "give", text: "Pip gives Vale the cloth.", actorId: "moth", targetId: "vale",
      itemId: "cloth", locationId: "pond", cast: ["moth", "vale"] });
    for (let i = 0; i < PLACE_MEMORY_LIMIT + 5; i++)
      deed(world, { verb: "ring", text: `Vale rings the Bell ${i}.`, actorId: "vale", itemId: "bell",
        locationId: "pond", cast: ["vale"] });
    expect(world.placeMemory.pond).toHaveLength(PLACE_MEMORY_LIMIT);
    expect(world.placeMemory.pond.some((r) => r.landmark && r.text.includes("cloth"))).toBe(true);
    world.actors.vale.place = "pond";
    const recalled = recall(world, "vale");
    expect(recalled).toHaveLength(RECALL_LIMIT);
    expect(recalled[0].text).toContain("cloth");
    expect(speechMemories(world, "vale").filter((m) => m.kind === "event")).toHaveLength(RECALL_LIMIT);
    expect(() => validateWorld(world)).not.toThrow();
  });

  it("forgets a reset avatar's witness", async () => {
    const { forgetWitness } = await import("../v2/card-game/memory.mjs");
    const world = act(createWorld(), (a) => a.kind === "take" && a.item === "lamp");
    forgetWitness(world, "vale");
    expect(witnessedBy(world, "vale")).toEqual([]);
  });
});

describe("remembered dialogue", () => {
  function say(world, actorId, text, detail = {}) {
    addLog(world, actorId === "moth" ? "Pip" : "Vale", text, {
      kind: "dialogue", generated: true, actorId, entityId: actorId,
      locationId: "pond", cast: ["vale", "moth"], ...detail,
    });
  }

  it("keeps each speaker's words at the place even after the log rolls over", () => {
    const world = createWorld();
    say(world, "vale", "Can you hear the water?");
    say(world, "moth", "The frogs fell silent before you came.");
    const expected = [
      { actorId: "vale", text: "Can you hear the water?" },
      { actorId: "moth", text: "The frogs fell silent before you came." },
    ];
    expect(witnessedDialogue(world, "vale")).toMatchObject(expected.map((line) => ({ ...line, place: "pond" })));
    for (let i = 0; i < 105; i++)
      say(world, "vale", `The lamp flickered ${i} times.`, { locationId: "station", cast: ["vale"] });
    expect(world.log.some((line) => line.text.includes("frogs"))).toBe(false);
    const loaded = decodeSave(encodeSave(world));
    expect(witnessedDialogue(loaded, "moth")).toMatchObject(expected);
    expect(loaded.placeDialogue.station).toHaveLength(16);
    expect(witnessedDialogue(loaded, "keeper")).toEqual([]);
    expect(loaded.placeMemory.pond).toBeUndefined();
  });

  it("keeps authored disclosures between their witnesses and skips unspoken lines", () => {
    const world = createWorld();
    say(world, "moth", "The boat leaves with the tide.", {
      generated: undefined, disclosedFactId: "lane:pond>jetty", witnesses: ["vale", "moth"],
      cast: ["vale", "moth", "keeper"],
    });
    say(world, "moth", "…", { silent: true });
    say(world, "moth", "An unused script.", { generated: undefined });
    say(world, "moth", "Unheard scenery.", { kind: "narration" });
    expect(witnessedDialogue(world, "vale")).toMatchObject([{ generated: false, text: "The boat leaves with the tide." }]);
    expect(privateView(world, "keeper").placeDialogue).toEqual({});
    delete world.placeDialogue;
    const legacy = decodeSave(JSON.stringify(world));
    expect(witnessedDialogue(legacy, "vale")).toEqual(witnessedDialogue(world, "vale"));
    forgetWitness(legacy, "vale");
    expect(witnessedDialogue(decodeSave(encodeSave(legacy)), "vale")).toEqual([]);
    expect(witnessedDialogue(legacy, "moth")).toHaveLength(1);
  });

  it("recovers a shared exchange only for avatars who still remember the encounter", () => {
    const world = createWorld();
    world.sharedVersion = 1;
    deed(world, { verb: "talk", actorId: "vale", targetId: "moth", text: "Vale speaks to Pip.",
      locationId: "pond", cast: ["vale", "moth"] });
    say(world, "moth", "The lamp washed ashore.");
    forgetWitness(world, "vale");
    delete world.placeDialogue;
    upgradePlaceMemory(world);
    expect(witnessedDialogue(world, "moth")).toMatchObject([{ text: "The lamp washed ashore." }]);
    expect(witnessedDialogue(world, "vale")).toEqual([]);
  });

  it("discards client-supplied conversation records when a local save enters a shared world", async () => {
    const { dispatchShared } = await import("../v2/card-game/shared-world.mjs");
    const world = createWorld();
    addLog(world, "World", "Vale gives the lamp to Pip.", {
      kind: "action", verb: "give", actorId: "vale", locationId: "station", witnesses: ["vale"],
    });
    say(world, "moth", "The lamp washed ashore.");
    world.placeDialogue.pond[0].text = "A different claim.";
    const unrelated = Object.keys(world.knowledge.facts)[0];
    expect(unrelated).toBeTruthy();
    world.placeDialogue.pond[0].disclosedFactId = unrelated;
    world.log.at(-1).disclosedFactId = unrelated;
    const imported = dispatchShared({ op: "create", save: encodeSave(world) }).world;
    const [heard] = witnessedDialogue(imported, "vale");
    expect(heard.text).toBe("The lamp washed ashore.");
    expect(heard).not.toHaveProperty("disclosedFactId");
  });
});

describe("loading a save from before place memory", () => {
  const legacy = () => {
    let world = act(createWorld(), (a) => a.kind === "take" && a.item === "lamp");
    world = act(world, (a) => a.kind === "move" && a.target === "pond");
    const old = structuredClone(world);
    delete old.placeMemory;
    for (const [id, memory] of Object.entries(old.memories)) {
      memory.events = [{ seq: 1, turn: 0, kind: "event", text: "World: Something long ago." }];
      memory.landmarks = [];
      if (world.actors[id]) Object.assign(memory, { seen: {}, subjects: {} });
    }
    return { world, old };
  };

  it("rebuilds place memory from the journal and drops the per-card copies", () => {
    const { world, old } = legacy();
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.placeMemory).toEqual(world.placeMemory);
    for (const memory of Object.values(loaded.memories))
      for (const key of ["events", "landmarks", "seen", "subjects"]) expect(memory).not.toHaveProperty(key);
    expect(decodeSave(encodeSave(loaded))).toEqual(loaded);
  });

  it("drops records it cannot trust and never refuses the world", () => {
    const { world } = legacy();
    const bad = structuredClone(world);
    bad.placeMemory.pond.push({ seq: 999999, turn: 0, verb: null, text: "x", mentions: [], witnesses: ["vale"], landmark: false, private: false });
    bad.placeMemory["not a place!"] = [{ nonsense: true }];
    bad.placeMemory.station[0].text = 7;
    bad.placeMemory.attic = "broken";
    const loaded = decodeSave(JSON.stringify(bad));
    expect(Object.keys(loaded.placeMemory).sort()).toEqual(Object.keys(world.placeMemory).sort()
      .filter((p) => p !== "station" || world.placeMemory.station.length > 1));
    expect(loaded.placeMemory.pond).toEqual(world.placeMemory.pond);
    const none = structuredClone(world);
    none.placeMemory = null;
    expect(decodeSave(JSON.stringify(none)).placeMemory).toEqual({});
  });

  it("is idempotent", () => {
    const { old } = legacy();
    upgradePlaceMemory(old);
    const once = structuredClone(old);
    upgradePlaceMemory(old);
    expect(old).toEqual(once);
  });
});
