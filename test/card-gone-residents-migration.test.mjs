import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, validateWorld } from "../v2/card-game/world.mjs";
import "../v2/card-game/shared-world-entry.mjs";

const OLD_JOCASTA = "greek-story-sophocles-oedipus-tyrannus-first";
const KEPT_JOCASTA = "greek-story-euripides-phoenician-women-first";
const OLD_HELEN = "greek-helen-egypt";
const KEPT_HELEN = "solar-flit";
const UNFOLDED = "greek-story-euripides-phoenician-women-second";

function baseWorld({ shared = true } = {}) {
  const s = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  if (shared) s.sharedVersion = 1;
  s.turn = s.revision = 30;
  s.eventSeq = 20;
  s.opening = { version: 2, crossed: true, met: { vale: 0, moth: 1 } };
  s.packs["greek-drama"].revision = 105;
  return s;
}

describe("gone-residents migration preserves validity across all world records", () => {
  it("cleans opening, life, knowledge, log, actors, memories, and top-level maps for folded and non-folded residents", () => {
    const s = baseWorld({ shared: true });
    for (const [id, place] of [
      [OLD_JOCASTA, "greek-oedipus-court"],
      [OLD_HELEN, "greek-egypt-tomb"],
      [UNFOLDED, "greek-jocasta-rooms"],
    ]) {
      s.actors[id] = { ...structuredClone(s.actors[KEPT_JOCASTA]), place, trust: { vale: 2 }, talked: ["vale"], xp: 3 };
      s.memories[id] = structuredClone(s.memories[KEPT_JOCASTA]);
      s.peaceUntil[id] = 0;
      s.motives.grievances[id] = [];
      s.routeKnowledge[id] = [];
      s.opening.met[id] = s.packs["greek-drama"].met[id] = 4;
    }

    s.life.actors.vale.experiences.push(
      { kind: "talk", turn: 5, other: OLD_JOCASTA, item: null, place: "greek-oedipus-court" },
      { kind: "talk", turn: 6, other: UNFOLDED, item: null, place: "greek-jocasta-rooms" },
    );
    Object.assign(s.life.actors.vale.attachments, {
      lamp: { from: OLD_JOCASTA, turn: 5 },
      bell: { from: UNFOLDED, turn: 6 },
    });
    Object.assign(s.life.actors.vale.company, { [OLD_JOCASTA]: 32, [UNFOLDED]: 32 });
    s.life.actors[OLD_JOCASTA] = { experiences: [], attachments: {}, company: {} };

    const qId = `quest:${OLD_JOCASTA}:greek-oedipus-court`;
    const src = (kind, seq, actorId, locationId, witnesses) => ({
      kind, eventSeq: seq, turn: seq, actorId, locationId, witnesses: witnesses.sort(), topic: null,
    });
    s.knowledge = {
      version: 1,
      facts: {
        "event:5": { id: "event:5", text: "Jocasta spoke at the forecourt.", source: src("event", 5, OLD_JOCASTA, "greek-oedipus-court", [OLD_JOCASTA, "vale"]) },
        "event:6": { id: "event:6", text: "The second witness spoke at the loom.", source: src("event", 6, UNFOLDED, "greek-jocasta-rooms", [UNFOLDED, "vale"]) },
        "event:7": { id: "event:7", text: "Vale rang the bell by the pond.", source: src("event", 7, "vale", "pond", [OLD_JOCASTA, "vale"]) },
        [qId]: { id: qId, text: "Jocasta wants to meet at the forecourt.", source: src("quest", 8, OLD_JOCASTA, "greek-oedipus-court", [OLD_JOCASTA, "vale"]) },
      },
      known: {
        vale: {
          "event:5": { kind: "witnessed", teller: null, eventSeq: 5, learnedTurn: 5 },
          "event:6": { kind: "witnessed", teller: null, eventSeq: 6, learnedTurn: 6 },
          "event:7": { kind: "heard", teller: OLD_JOCASTA, eventSeq: 8, learnedTurn: 8 },
          [qId]: { kind: "witnessed", teller: null, eventSeq: 8, learnedTurn: 8 },
        },
        moth: { "event:7": { kind: "heard", teller: UNFOLDED, eventSeq: 9, learnedTurn: 9 } },
        [OLD_JOCASTA]: { "event:5": { kind: "witnessed", teller: null, eventSeq: 5, learnedTurn: 5 } },
      },
      pending: [{ factId: "event:5", speaker: OLD_JOCASTA, listener: "vale", eventSeq: 5, turn: 5, locationId: "greek-oedipus-court", commitChoice: false }],
    };

    Object.assign(s.actors.vale, {
      want: { kind: "person", target: KEPT_JOCASTA, since: 4, refusals: 0 },
      under: [
        { kind: "person", target: OLD_JOCASTA, since: 5, refusals: 0 },
        { kind: "person", target: UNFOLDED, since: 6, refusals: 0 },
      ],
      told: [OLD_JOCASTA],
      foreseen: [OLD_JOCASTA, UNFOLDED].sort(),
      offered: { from: OLD_JOCASTA, turn: 10 },
      gift: UNFOLDED,
      rumours: [{ subject: OLD_JOCASTA, kind: "person", at: "greek-oedipus-court", holder: null, teller: null, hops: 0, day: 0 }],
      sleeping: { place: "pond", present: [OLD_JOCASTA, UNFOLDED].sort(), since: 28 },
    });
    Object.assign(s.actors.moth, {
      rumours: [{ subject: UNFOLDED, kind: "person", at: "greek-jocasta-rooms", holder: null, teller: null, hops: 0, day: 0 }],
      told: [UNFOLDED],
      offered: { from: UNFOLDED, turn: 10 },
    });

    s.invitedPlaces = { [OLD_JOCASTA]: ["pond"], [UNFOLDED]: ["pond"] };
    s.defeats = { [OLD_JOCASTA]: 1, [UNFOLDED]: 1 };
    s.gateOpen = { "greek-gate": [OLD_JOCASTA, UNFOLDED] };
    s.memories.vale.learning = [{
      seq: 5, turn: 5, kind: "ask", target: OLD_JOCASTA, item: "lamp", destination: null,
      key: `ask:${OLD_JOCASTA}:lamp:`, expected: true, observed: false,
      strategy: "offer_trade", conditions: "[]", evidence: "Vale asks Jocasta for Lamp.",
    }];
    s.motives.grievances.vale = [
      { other: OLD_JOCASTA, kind: "noise", reason: "loud", turn: 5, weight: 1 },
      { other: UNFOLDED, kind: "noise", reason: "loud", turn: 6, weight: 1 },
    ];
    s.conversations = [
      { actors: [OLD_JOCASTA, "vale"].sort(), seq: 5, turn: 5 },
      { actors: [UNFOLDED, "vale"].sort(), seq: 6, turn: 6 },
    ];
    s.log = [
      { seq: 5, turn: 5, kind: "action", verb: "talk", speaker: "World", text: "Vale talks with Jocasta.", actorId: "vale", targetId: OLD_JOCASTA, locationId: "greek-oedipus-court", witnesses: [OLD_JOCASTA, "vale"] },
      { seq: 10, turn: 10, kind: "action", verb: "want_met", speaker: "World", text: "Vale met Jocasta.", actorId: "vale", targetId: OLD_JOCASTA, locationId: "greek-oedipus-court", wantMet: { kind: "person", target: OLD_JOCASTA }, wantKey: `vale:person:${OLD_JOCASTA}:4`, items: [{ id: "lamp", holder: OLD_JOCASTA }] },
      { seq: 11, turn: 11, kind: "action", verb: "ask", accepted: false, reason: "wants-something-else", wantId: OLD_JOCASTA, speaker: "World", text: "Refused.", actorId: "vale", targetId: "moth", locationId: "pond" },
      { seq: 12, turn: 12, kind: "action", verb: "accompany", accepted: true, speaker: "World", text: "Accompanied.", actorId: OLD_JOCASTA, targetId: KEPT_JOCASTA, fromLocationId: "greek-oedipus-court", destinationId: "greek-jocasta-rooms", locationId: "greek-jocasta-rooms" },
      { seq: 13, turn: 13, kind: "action", verb: "want_met", speaker: "World", text: "Second witness.", actorId: UNFOLDED, targetId: "vale", locationId: "greek-jocasta-rooms", wantMet: { kind: "person", target: "vale" }, wantKey: `${UNFOLDED}:person:vale:1` },
    ];

    const upgraded = decodeSave(JSON.stringify(s));
    expect(() => validateWorld(upgraded)).not.toThrow();
    expect([upgraded.opening.met[OLD_JOCASTA], upgraded.opening.met[UNFOLDED], upgraded.opening.met[KEPT_JOCASTA]]).toEqual([undefined, undefined, 4]);
    expect([upgraded.packs["greek-drama"].met[KEPT_JOCASTA], upgraded.opening.met[OLD_HELEN], upgraded.opening.met[KEPT_HELEN]]).toEqual([4, undefined, 4]);
    expect([upgraded.actors.vale.rumours, upgraded.actors.moth.rumours, upgraded.actors.vale.under, upgraded.actors.moth.told, upgraded.actors.moth.offered]).toEqual([undefined, undefined, undefined, undefined, undefined]);
    expect([upgraded.actors.vale.told, upgraded.actors.vale.offered]).toEqual([[KEPT_JOCASTA], { from: KEPT_JOCASTA, turn: 10 }]);
    expect([upgraded.life.actors.vale.attachments.lamp.from, upgraded.life.actors.vale.attachments.bell]).toEqual([KEPT_JOCASTA, undefined]);
    expect(upgraded.life.actors.vale.experiences.map((e) => e.other)).toEqual([KEPT_JOCASTA, null]);
    expect(upgraded.log.find((e) => e.seq === 10)).toMatchObject({ wantKey: `vale:person:${KEPT_JOCASTA}:4`, items: [{ id: "lamp", holder: KEPT_JOCASTA }] });
    expect(upgraded.log.some((e) => e.seq === 12 || e.seq === 13)).toBe(false);
    expect(upgraded.memories.vale.learning).toEqual([]);
  });

  it("upgrades a v1.2.180 save with non-human resident dream arcana and solo opening.met sync", () => {
    const s = baseWorld({ shared: false });
    s.actors[OLD_JOCASTA] = { ...structuredClone(s.actors[KEPT_JOCASTA]), place: "greek-oedipus-court" };
    s.memories[OLD_JOCASTA] = structuredClone(s.memories[KEPT_JOCASTA]);
    s.peaceUntil[OLD_JOCASTA] = 0;
    s.motives.grievances[OLD_JOCASTA] = [];
    s.opening.met[OLD_JOCASTA] = s.packs["greek-drama"].met[OLD_JOCASTA] = 3;
    Object.assign(s.actors.moth, {
      arcana: { proved: ["arcanum-0"], did: [], level: 1 },
      upgrades: ["arcanum-0"],
      glimpse: { level: 1, kind: "arcanum", id: "arcanum-0", at: "pond" },
    });
    s.memories.moth.innerLife = { persona: null, thoughts: [], dreams: [{ turn: 20, card: "arcanum-0", text: null }] };

    const upgraded = decodeSave(JSON.stringify(s));
    expect(() => validateWorld(upgraded)).not.toThrow();
    expect([upgraded.opening.met[KEPT_JOCASTA], upgraded.packs["greek-drama"].met[KEPT_JOCASTA]]).toEqual([3, 3]);
    expect(upgraded.actors.moth.arcana.proved).toEqual(["arcanum-0"]);
  });

  it("reports the validateWorld check category without leaking entity IDs", () => {
    const s = baseWorld({ shared: true });
    s.opening.met["unknown-actor"] = 1;
    const result = JSON.parse(globalThis.cardShared(JSON.stringify({ op: "view", world: s, actor: "vale" })));
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/\(validateWorld:\d+ < decodeSave:\d+.*; opening\)$/);
  });
});
