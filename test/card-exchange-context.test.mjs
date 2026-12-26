import { describe, it, expect } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { act } from "./helpers/play.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { groupBeats } from "../v2/card-game/beats.mjs";

const card = (id, extra = {}) => ({ kind: "topic", id, factId: `f:${id}`, fresh: true, ...extra });

describe("card exchange context", () => {
  it("sends up to three shared cards per speaker as cardExchange", () => {
    const world = act(act(createWorld(), { kind: "take", item: "lamp" }), { kind: "talk", target: "keeper" });
    const entry = world.log.findLast((e) => e.verb === "talk");
    entry.exchanged = [
      { from: "vale", to: "keeper", cards: ["lamp", "oil", "pond", "bell"].map((id) => card(id)) },
      { from: "keeper", to: "vale", cards: [card("pond", { kind: "want", owner: "keeper", targetKind: "location" })] },
    ];
    entry.exchanged[1].cards.push(card("lamp", { fresh: false }), card("bell", { kind: "boundary", fresh: false }));
    world.log.push({ ...entry, seq: ++world.eventSeq, actorId: "moth", targetId: "keeper", exchanged: [] });
    const { cardExchange } = narrativeContext(world);
    expect(cardExchange.filter((c) => c.from === "vale").map((c) => c.id)).toEqual(["lamp", "oil", "pond"]);
    expect(cardExchange.at(-1)).toEqual({ from: "keeper", to: "vale", kind: "want", id: "pond", owner: "keeper", targetKind: "location" });
    delete entry.exchanged;
    expect(narrativeContext(world).cardExchange).toBeUndefined();
  });

  it("keeps pending replies off the earlier speaker and withholds private cards from bystanders", () => {
    const talk = { seq: 1, turn: 1, kind: "action", verb: "talk", actorId: "vale", targetId: "moth", locationId: "pond",
      exchanged: [
        { from: "vale", to: "moth", cards: [card("bell")] },
        { from: "moth", to: "vale", cards: [card("lamp"), card("well", { fresh: false }), card("oil", { kind: "boundary", fresh: false })] },
      ] };
    const line = (id, seq) => ({ seq, turn: 1, kind: "dialogue", generated: true, actorId: id, entityId: id, text: "Hello.", locationId: "pond" });
    const log = [talk, line("vale", 2), line("moth", 3)];
    const shown = (viewer, through) => groupBeats(log, { viewer, here: "pond", hiddenSpeech: e => e.seq > through })
      .flatMap(b => b.cards ?? []).map(c => [c.id, c.dir]);
    expect(shown("vale", 2)).toEqual([["bell", "give"]]);
    expect(shown("vale", 3)).toEqual([["bell", "give"], ["lamp", "receive"]]);
    expect(shown("moth", 3)).toEqual([["bell", "receive"], ["lamp", "give"]]);
    expect(shown("keeper", 3)).toEqual([]);
  });

  it("puts exchanged cards on the speaker's beat instead of want prose", () => {
    const talk = { seq: 1, turn: 1, kind: "action", verb: "talk", actorId: "vale", targetId: "moth", text: "Vale talks with Pip.", locationId: "pond", fromLocationId: "pond",
      exchanged: [{ from: "moth", to: "vale", cards: [{ kind: "want", id: "lamp", owner: "moth" }] }] };
    const reply = { seq: 2, turn: 1, kind: "dialogue", generated: true, actorId: "moth", entityId: "moth", speaker: "Pip", text: "I need light.", locationId: "pond" };
    const world = { turn: 1, log: [talk, reply], knowledge: { known: { vale: { "quest:moth:lamp": { teller: "moth", learnedTurn: 1 } } }, facts: { "quest:moth:lamp": { text: "Pip wants to see the Lamp." } } } };
    const options = { viewer: "vale", here: "pond", world, players: ["vale"] };
    expect(groupBeats([talk], options)).toEqual([]);
    expect(groupBeats(world.log, { ...options, hiddenSpeech: () => true })).toEqual([]);
    const beats = groupBeats(world.log, options);
    expect(beats).toHaveLength(1);
    const [beat] = beats;
    expect(beat).toMatchObject({ line: reply, actions: [] });
    expect(beat.cards).toEqual([{ kind: "want", id: "lamp", owner: "moth", dir: "receive" }]);
    expect(JSON.stringify(beat)).not.toContain("wants to see");
  });
});
