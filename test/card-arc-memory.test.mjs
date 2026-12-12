import { describe, expect, it } from "vitest";
import stories from "../v2/card-game/arc-stories.json" with { type: "json" };
import { settleHeldItems } from "../v2/card-game/held-item.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { createWorld, holdChoice, validateWorld } from "../v2/card-game/world.mjs";
import { arcMemories, rememberArcs, validArcMemory } from "../v2/card-game/world/arc-memory.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { publishPipReply } from "./helpers/pip-clue.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

const lab = "ruby-high-science-lab", garden = "ruby-high-greenhouse", room = "ruby-high-homeroom";
const flask = "ruby-high-lab-flask", cards = "ruby-high-flashcards", lyra = "ruby-high-lyra";
const ravi = "ruby-high-ravi", sally = "ruby-high-sally-science";
const walk = (s, target) => act(s, { kind: "move", target, item: null });
const talk = (s, target) => act(s, { kind: "talk", target });
const give = (s, item, target) => act(s, { kind: "give", item, target });
const memories = s => arcMemories(s).map(m => m.id);

// Playback of saved facts checks the exact order independently of NPC timing.
function returnLine(...ids) {
  const arcMemory = ids.map((id, index) => ({
    id, place: stories[id].place, turn: index + 1, seq: index + 1,
    ...(id === "farm-return" && ids.slice(0, index).includes("farm-bread") && { reprise: true }),
  }));
  const s = { actors: { vale: { arcMemory } }, turn: ids.length, eventSeq: ids.length, log: [] };
  expect(validArcMemory(s, "vale")).toBe(true);
  return arcMemories(s).find(m => m.id === "farm-return").text;
}

function classVisit() {
  const s = createWorld({ seed: 7 });
  s.crossings["station-ruby-high-courtyard"].discovered = true;
  s.items[cards].holder = "vale";
  s.actors.vale.place = garden;
  s.actors.vale.visited.push(garden);
  for (const id of [ravi, sally, lyra]) s.actors[id].trust.vale = 2;
  settleHeldItems(s);
  return walk(act(s, { kind: "take", item: flask }), lab);
}

function borrowAndCall() {
  let s = createLandingWorld(null, 17);
  const hold = item => holdChoice(s, "vale", { item, revision: s.revision });
  function speak(marked) {
    const action = legal(s, { kind: "talk", target: "moth" });
    s = talk(s, "moth");
    s = publishPipReply(s, narrativeContext(s, action), marked ? undefined : { text: "The air has turned cool." });
  }
  hold(null);
  s = act(s, { kind: "move", target: "pond", item: "lamp" });
  speak(false);
  hold("lamp");
  s = give(s, "lamp", "moth");
  s = act(s, { kind: "ask", target: "moth", item: "cloth" });
  speak(true);
  s = act(s, { kind: "ask", target: "moth", item: "lamp" });
  hold("cloth");
  expect(memories(s)).toEqual([]);
  return act(reload(s), { kind: "drop", item: "lamp", target: "pond" });
}

describe("the traveler's witnessed memories", () => {
  it.each([
    ["farm-electra", "shore-vote", "Electra"],
    ["farm-electra", "shore-pledge", "Electra"],
    ["farm-orestes", "shore-vote", "Orestes"],
    ["farm-orestes", "shore-pledge", "Orestes"],
  ])("recalls %s alongside %s only if both preceded this return", (meal, civic, recipient) => {
    expect(stories[meal].text).toBe(`I gave ${recipient} the Cheese.`);
    const text = returnLine(meal, civic, "farm-return");
    expect(text).toContain(`handed ${recipient} the Cheese`);
    expect(text).toMatch(civic === "shore-vote" ? /citizens raise their hands/u : /Pelasgus gave his word/u);
    expect(text).not.toMatch(/bread|revenge|promise|hearing|refus/iu);
    expect(text).not.toMatch(civic === "shore-vote" ? /Pelasgus/u : /citizens/u);
    const bread = returnLine(meal, "farm-bread", civic, "farm-return");
    expect(bread).toContain("The bread was still there.");
    expect(bread).toContain(`handed ${recipient} the Cheese`);
    expect(returnLine(meal, "farm-return", civic)).toBe(returnLine(meal, "farm-return"));
    expect(returnLine("farm-shared", civic, "farm-return")).toBe(returnLine("farm-shared", "farm-return"));
    expect(returnLine(meal, "shore-escort", "farm-return")).toBe(returnLine(meal, "farm-return"));
  });

  it.each([true, false])("records only a witnessed exchange, either sibling can start it (recipient first %s)", starts => {
    const id = "farm-electra", { place, source, other } = stories[id];
    const [actorId, targetId] = starts ? [source, other] : [other, source];
    function conversation(change) {
      const first = { id, place, turn: 3, seq: 12 };
      const log = [{ actorId, targetId, verb: "talk", kind: "action", turn: 4, seq: 13, locationId: place,
        witnesses: [actorId, targetId, "vale"], ...change }];
      const s = { turn: 4, eventSeq: 13, actors: { vale: { arcMemory: [first] } }, log };
      rememberArcs({ eventSeq: 12 }, s, "vale", { kind: "wait" });
      expect(validArcMemory(s, "vale")).toBe(true);
      return arcMemories(s).slice(1);
    }
    // They can talk without a completed request. The conversation’s subject stays private.
    expect(conversation({})).toMatchObject([{
      id: "farm-talk", origin: 12, source: actorId, text: "I heard Electra and Orestes talking at the farmhouse.",
    }]);
    expect(conversation({ generated: true })).toEqual([]);
    expect(conversation({ witnesses: [actorId, targetId] })).toEqual([]);
    expect(conversation({ targetId: "vale" })).toEqual([]);
    expect(conversation({ verb: "want_met" })).toEqual([]);
  });

  it("mentions bread on a return only when observed both times", () => {
    const place = stories["farm-orestes"].place;
    function revisit(sawBread, holder) {
      const arcMemory = [{ id: "farm-orestes", place, turn: 3, seq: 12 }];
      if (sawBread) arcMemory.push({ id: "farm-bread", place, turn: 4, seq: 13 });
      const log = [{ verb: "move", kind: "action", turn: 8, seq: 20, locationId: place,
        fromLocationId: "greek-argive-jury", actorId: "vale", witnesses: ["vale"],
        items: [{ id: "greek-bread", holder }] }];
      const s = { turn: 8, eventSeq: 20, actors: { vale: { arcMemory } }, log };
      rememberArcs({ eventSeq: 19 }, s, "vale", { kind: "move" });
      expect(validArcMemory(s, "vale")).toBe(true);
      return arcMemories(s).at(-1).text;
    }
    expect(revisit(true, place)).toMatch(/bread/u);
    expect(revisit(false, place)).not.toMatch(/bread/u);
    expect(revisit(true, "greek-electra-aeschylus")).not.toMatch(/bread|Electra/u);
  });

  it.each([[ravi, sally, "flask-ravi"], [sally, ravi, "flask-sally"]])(
    "records first use by %s, then waits for a real Talk with %s", (winner, other, id) => {
      const heard = talk(talk(classVisit(), ravi), sally);
      const given = give(heard, flask, winner);
      expect(arcMemories(given)).toMatchObject([{ id, source: winner, arc: "flask", place: lab, turn: 5 }]);
      const origin = arcMemories(given)[0].seq;
      const home = talk(walk(given, room), lyra);
      const returned = reload(walk(give(home, cards, lyra), lab));
      expect(memories(returned)).toEqual([id, "flask-cards", "flask-return"]);
      expect(returned.actors[other].want?.step?.verb).toBe("talk");
      const spoke = reload(talk(returned, other));
      expect(arcMemories(spoke).at(-1)).toMatchObject({ id: "flask-talk", turn: 10, source: other, origin });
      expect(arcMemories(spoke, "mara")).toEqual([]);
      expect(levelQuest(spoke).seals).toBe(levelQuest(returned).seals);
      expect(memories(talk(spoke, other))).toEqual([id, "flask-cards", "flask-return", "flask-talk"]);
    },
  );

  it("leaves a simple gift alone and never promotes a generated line or a private event to evidence", () => {
    const heard = talk(classVisit(), ravi);
    expect(memories(give(heard, flask, ravi))).toEqual([]);
    const both = talk(heard, sally);
    const action = legal(both, { kind: "give", item: flask, target: ravi });
    for (const override of [{ generated: true }, { witnesses: [ravi] }, { accepted: false }]) {
      const after = give(both, flask, ravi);
      Object.assign(after.log.find(e => e.turn === after.turn && e.actorId === "vale" && e.verb === "give"), override);
      expect(validArcMemory(after, "vale")).toBe(false);
      delete after.actors.vale.arcMemory;
      rememberArcs(both, after, "vale", action);
      expect(memories(after)).toEqual([]);
    }
  });

  it("keeps the witnessed line after its log entry has rolled off", () => {
    const heard = talk(talk(classVisit(), ravi), sally);
    const given = give(heard, flask, ravi);
    const first = arcMemories(given);
    given.log = given.log.filter(e => e.seq > first[0].seq);
    expect(validArcMemory(given, "vale")).toBe(true);
    expect(arcMemories(reload(given))).toEqual(first);
  });

  it.each([true, false])("remembers Pip only on an observed return, immediate handback %s", immediate => {
    const visit = s => walk(reload(walk(s, "attic")), "pond");
    let s = borrowAndCall();
    expect(memories(s)).toEqual(["pond-call"]);
    expect(s.actors.keeper.completedQuest.by).toBe("vale");
    if (!immediate) {
      s = visit(s);
      expect(memories(s)).toEqual(["pond-call", "pond-waiting"]);
    }
    const given = give(act(s, { kind: "take", item: "lamp" }), "lamp", "moth");
    expect(memories(given)).toEqual(memories(s));
    const back = reload(visit(given));
    expect(memories(back)).toEqual([...memories(s), "pond-return"]);
    expect(arcMemories(back).at(-1)).toMatchObject({ source: "moth", origin: arcMemories(s)[0].seq });
    expect(back.actors.vale.arcana.questCount).toBe(s.actors.vale.arcana.questCount);
    expect(levelQuest(back).seals).toBe(0);
  });

  it("rejects invented prose, conflicting outcomes, impossible order and pasting a memory onto a resident", () => {
    const s = classVisit();
    expect(validArcMemory(s, "vale")).toBe(true);
    const row = { id: "flask-ravi", place: lab, turn: 1, seq: 1 };
    const later = { ...row, turn: 2, seq: 2 };
    for (const records of [
      [], null, [{ ...row, id: "invented" }], [{ ...row, text: "Secret" }], [{ ...row, place: "void" }],
      [{ ...row, seq: s.eventSeq + 1 }], [{ ...row, turn: s.turn + 1 }],
      [row, later], [row, { ...later, id: "flask-sally" }], [{ ...row, id: "flask-talk" }],
      [later, { ...row, id: "flask-cards" }], [{ ...row, id: "farm-bread", place: "greek-argive-farm" }],
    ]) {
      s.actors.vale.arcMemory = records;
      expect(validArcMemory(s, "vale")).toBe(false);
      expect(() => validateWorld(s)).toThrow();
    }
    delete s.actors.vale.arcMemory;
    s.actors[ravi].arcMemory = [row];
    expect(validArcMemory(s, ravi)).toBe(false);
    expect(() => validateWorld(s)).toThrow();
  });
});
