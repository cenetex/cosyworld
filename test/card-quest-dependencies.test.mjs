import { describe, expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { settleHeldItems } from "../v2/card-game/held-item.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { holdQuest, newWant } from "../v2/card-game/want.mjs";
import { wantFact } from "../v2/card-game/want-talk.mjs";
import { nameOf } from "../v2/card-game/world/catalog.mjs";
import { questFor } from "../v2/card-game/talk-quest.mjs";
import { createWorld, play } from "../v2/card-game/world.mjs";
import { memoryMinor, questMinor, receiptMinor } from "../v2/card-game/world/minor-quests.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { currentSharedEngine } from "./fixtures/shared-engine.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

const electra = "greek-electra-aeschylus", orestes = "greek-orestes-aeschylus";
const cheese = "greek-agora-cheese", farm = "greek-argive-farm";
const ravi = "ruby-high-ravi", sally = "ruby-high-sally-science";
const flask = "ruby-high-lab-flask", lab = "ruby-high-science-lab";
const give = (item, target) => ({ kind: "give", item, target });
const askBoth = (s, first, second) =>
  act(act(s, { kind: "talk", target: first }), { kind: "talk", target: second });
const reaction = s => s.log.findLast(e => e.suit);

function scene(place, item, seed = 7) {
  const s = createWorld({ seed });
  s.crossings[place === farm ? "pond-greek-harbor" : "station-ruby-high-courtyard"].discovered = true;
  const vale = s.actors.vale;
  vale.place = place;
  vale.visited.push(place);
  vale.arcana = { proved: [], did: [], questCount: 3, readings: 0 };
  for (const resident of Object.values(s.actors))
    if (resident.place === place && resident !== vale) resident.trust.vale = 2;
  s.items[item].holder = "vale";
  settleHeldItems(s);
  return s;
}

describe("one item and two requests", () => {
  it.each([
    [electra, orestes, "electra"],
    [orestes, electra, "orestes"],
  ])("honors the choice of %s and gives the other sibling a conversation", (winner, other, outcome) => {
    const heard = askBoth(scene(farm, cheese), electra, orestes);
    const s = reload(act(heard, { kind: "assist", target: winner }));
    const preview = cardPlay(s, [cheese, winner]);
    expect(preview.hint).toContain(packPeople[other].name);
    expect(preview.hint).toContain(packPeople[winner].name);
    expect(preview.hint).not.toMatch(/revenge|hearing|refus/i);
    expect(preview.action.decision).toEqual({ other, authored: true });
    const after = reload(act(s, give(cheese, winner)));
    expect(after.packs["greek-drama"].choices["greek-atreid-offering"]).toBe(outcome);
    expect(after.packs["greek-drama"].choices["greek-atreid-response"]).toBeUndefined();
    expect(after.items[cheese].holder).toBe("greek-athens");
    expect(after.actors[winner].want).toBeNull();
    expect(after.actors[other].want).toMatchObject({
      kind: "person", target: winner, step: { verb: "talk" },
    });
    expect(reaction(after)).toMatchObject({ suit: "Scarf", actorId: other });
    expect(after.log.some(e => e.actorId === other && e.wantMet?.target === farm)).toBe(false);
    expect(levelQuest(after)).toMatchObject({ seals: 1, assist: null });
    const [receipt] = levelQuest(after).receipts;
    expect(receipt.use).toBe("first");
    expect(receiptMinor(receipt).title).toBe("Two of Bells");
    const later = reload(act(after, "wait"));
    expect(later.log.some(e => e.actorId === other && e.wantMet?.target === winner)).toBe(true);
    for (const sibling of [electra, orestes])
      expect(wantFact(later, sibling, nameOf, "vale")).toBeNull();
    expect(later.packs["greek-drama"].choices["greek-atreid-offering"]).toBe(outcome);
    expect(later.packs["greek-drama"].choices["greek-atreid-response"]).toBeUndefined();
    expect(levelQuest(later).seals).toBe(1);
  });

  it("leaves placement cooperative and awards just the chosen seal", () => {
    const heard = askBoth(scene(farm, cheese), electra, orestes);
    const s = act(heard, { kind: "assist", target: orestes });
    expect(cardPlay(s, [cheese, farm]).hint).toMatch(/Electra and Orestes/);
    const after = reload(act(s, { kind: "drop", item: cheese }));
    for (const id of [electra, orestes]) expect(after.actors[id].want).toBeNull();
    expect(after.packs["greek-drama"].choices["greek-atreid-offering"]).toBeUndefined();
    expect(after.packs["greek-drama"].choices["greek-atreid-response"]).toBeUndefined();
    expect(levelQuest(after)).toMatchObject({ seals: 1, assist: null });
    const [receipt] = levelQuest(after).receipts;
    expect(receipt.use).toBe("shared");
    expect(receiptMinor(receipt).title).toBe("Three of Lamps");
    expect(reaction(after)).toBeUndefined();
  });

  it("deals first use from live requests, expires an unchosen assist and replays deterministically", () => {
    const first = act(scene(lab, flask), { kind: "talk", target: ravi });
    expect(legal(first, give(flask, ravi)).decision).toBeUndefined();
    const heard = act(first, { kind: "talk", target: sally });
    const s = act(heard, { kind: "assist", target: sally });
    const action = legal(s, give(flask, ravi));
    expect(action.shown).toMatch(/first use.*Sally Science/);
    const result = act(s, give(flask, ravi));
    expect(act(reload(s), give(flask, ravi))).toEqual(result);
    expect(result.items[flask].holder).toBe(ravi);
    expect(result.actors[sally].want).toMatchObject({ kind: "place", target: "ruby-high-greenhouse" });
    expect(reaction(result)).toMatchObject({ actorId: sally, suit: "Moth" });
    expect(levelQuest(result)).toMatchObject({ seals: 0, assist: null });
    expect(play(result, action, s.revision)).toMatchObject({ ok: false, state: result });
  });

  it("lets the second resident obtain a replenishing item even if the client sends a false decision", () => {
    const s = scene(lab, cheese);
    for (const id of [ravi, sally]) s.actors[id].want = newWant("item", cheese, 0);
    const heard = askBoth(s, ravi, sally);
    const action = legal(heard, give(cheese, ravi));
    expect(action.decision).toBeUndefined();
    const after = play(heard, { ...action, decision: { other: sally, authored: false } });
    expect(after.ok).toBe(true);
    expect(after.state.items[cheese].holder).toBe(sally);
    for (const id of [ravi, sally])
      expect(after.state.log.some(e => e.actorId === id && e.wantMet?.target === cheese)).toBe(true);
    expect(reaction(after.state)).toBeUndefined();
  });

  it("leaves an ordinary unique notebook free to pass between both claimants", () => {
    const room = "ruby-high-homeroom", notebook = "ruby-high-notebook";
    const noor = "ruby-high-noor", ruby = "ruby-high-ruby";
    const s = scene(room, notebook, 1);
    s.actors[noor].place = room;
    const heard = askBoth(s, noor, ruby);
    expect(legal(heard, give(notebook, noor)).decision).toBeUndefined();
    const after = reload(act(heard, give(notebook, noor)));
    expect(reaction(after)).toBeUndefined();
    expect(after.actors[ruby].want?.target === notebook ||
      after.log.some(e => e.actorId === ruby && e.wantMet?.target === notebook)).toBe(true);
  });

  it("lets Vale answer the Bell follow-up by talking to the resident", () => {
    const s = askBoth(scene(lab, flask, 1), ravi, sally);
    const after = reload(act(s, give(flask, ravi)));
    expect(reaction(after)).toMatchObject({ suit: "Bell", actorId: sally });
    expect(reaction(after).text).toContain("ask Vale why Ravi went first");
    expect(after.actors[sally].want).toMatchObject({ kind: "person", target: "vale", step: { verb: "talk" } });
    const answered = act(after, { kind: "talk", target: sally });
    expect(answered.log.some(e => e.actorId === sally && e.wantMet?.target === "vale")).toBe(true);
  });

  it("reads the same witnessed request after reloading a pre-rename save", () => {
    const s = act(askBoth(scene(lab, flask, 1), ravi, sally), give(flask, ravi));
    Object.assign(reaction(s), { suit: "Swords", minor: "page-of-swords" });
    const saved = reload(s);
    const question = { ...questFor(saved, sally, saved.actors[sally].want), from: `quest:from:${sally}` };
    expect(questMinor(saved, "vale", question).title).toBe("Page of Bells");
    expect(memoryMinor(saved, "vale", { minor: reaction(saved).minor }).title).toBe("Page of Bells");
    expect(reaction(saved).suit).toBe("Swords");
    const answered = act(saved, { kind: "talk", target: sally });
    expect(answered.log.some(e => e.actorId === sally && e.wantMet?.target === "vale")).toBe(true);
  });

  it("uses a newly enabled stage ahead of a random response", () => {
    const s = askBoth(scene(lab, flask), ravi, sally);
    const person = packPeople[sally];
    const old = person.wants;
    try {
      person.wants = [
        { want: person.want },
        { want: { kind: "item", target: "ruby-high-flashcards" },
          when: [{ kind: "holding", actor: ravi, item: flask }] },
      ];
      const after = act(s, give(flask, ravi));
      expect(after.actors[sally].want).toMatchObject({ kind: "item", target: "ruby-high-flashcards" });
      expect(reaction(after)).toBeUndefined();
    } finally {
      if (old) person.wants = old;
      else delete person.wants;
    }
  });

  it("releases another traveler's old card without granting them credit", () => {
    const s = askBoth(scene(farm, cheese), electra, orestes);
    const seats = ["vale", "mara"];
    s.sharedVersion = 1;
    s.actors.mara.place = farm;
    const card = questFor(s, orestes, s.actors[orestes].want);
    holdQuest(s, "mara", card, `quest:from:${orestes}`);
    const request = {
      op: "play", world: s, actor: "vale", claimed: seats, present: seats,
      action: legal(s, give(cheese, electra)), revision: s.revision,
    };
    const result = dispatchShared(structuredClone(request));
    expect(result.ok, result.error).toBe(true);
    expect(JSON.parse(currentSharedEngine().cardShared(JSON.stringify(request)))).toEqual(result);
    expect(result.world.actors.mara.want).toBeNull();
    expect(result.world.actors.mara.closed?.[`quest:from:${orestes}`]).toBeUndefined();
    expect(result.world.actors[orestes].want?.target).toBe(electra);
  });
});
