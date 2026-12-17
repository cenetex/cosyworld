import { expect, it } from "vitest";
import {
  addLog, createWorld, LOG_LIMIT,
  encodeSave,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { earnTarot } from "../v2/card-game/world/arcana-record.mjs";
import { DAY_TURNS } from "../v2/card-game/resident-home.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { actionCaption } from "../v2/card-game/beats.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { act as playOne, reload } from "./helpers/play.mjs";

const act = (s, kind, target = null, item = null) =>
  playOne(
    s,
    (a) =>
      a.kind === kind &&
      !a.sleep &&
      (!target || a.target === target) &&
      (!item || a.item === item),
  );
function meeting() {
  const s = createWorld({ seed: 7 });
  s.actors.moth.place = "station";
  s.actors.keeper.place = "pond";
  s.items.lamp.holder = "vale";
  s.items.cloth.holder = "attic";
  s.actors.moth.want = { ...newWant("item", "lamp", 0), refusals: 1 };
  s.actors.keeper.want = null;
  delete s.actors.moth.metTurn;
  return s;
}
const demand = () => act(act(meeting(), "wait"), "wait");
it("records a wanted handover from the actual threat without gift affection", () => {
  let s = reload(demand());
  const threat = s.log.findLast((e) => e.verb === "threaten");
  expect(s.standoffs[0].sourceSeq).toBe(threat.seq);
  const life = structuredClone(s.life.actors.moth);
  s = act(s, "give", "moth", "lamp");
  const event = s.log.findLast((e) => e.verb === "give");
  expect(event).toMatchObject({
    accepted: true,
    handover: {
      kind: "pressure",
      sourceSeq: threat.seq,
      openedTurn: threat.turn,
    },
  });
  expect(event.text).toContain("under pressure");
  expect(s.placeMemory.station.find(e => e.seq === event.seq).example).toBeUndefined();
  expect(actionCaption(event, { viewer: "vale", here: "station" }).text).toContain(
    "under pressure",
  );
  expect(s.actors.moth.trust.vale).toBe(0);
  expect(s.life.actors.moth).toEqual(life);
  expect(s.standoffs).toEqual([]);
  expect(s.items.lamp.holder).toBe("moth");
  expect(s.log.some((e) => e.verb === "attack")).toBe(false);
});

it("keeps a voluntary wanted gift's trust, keepsake and company", () => {
  const before = meeting();
  const past = { kind: "talk", turn: 0, other: "vale", item: null, place: "station" };
  before.life.actors.moth.experiences.push(past);
  const s = act(reload(before), "give", "moth", "lamp");
  expect(s.log.find((e) => e.verb === "give").handover).toBeUndefined();
  expect(s.actors.moth.trust.vale).toBe(1);
  expect(s.life.actors.moth.attachments.lamp.from).toBe("vale");
  expect(s.life.actors.moth.company.vale).toBeGreaterThan(s.turn);
  expect(s.life.actors.moth.experiences).toEqual([past]);
});
it("keeps both actual threat grievances open after the pressured handover", () => {
  let s = meeting();
  s.actors.moth.want = null;
  s.actors.moth.metTurn = 0;
  s = act(act(s, "threaten", "moth"), "guard");
  while (s.peaceUntil.moth > s.turn) s = act(s, "wait");
  s.actors.moth.want = { ...newWant("item", "lamp", s.turn), refusals: 1 };
  delete s.actors.moth.metTurn;
  s = act(act(s, "wait"), "wait");
  const old = s.motives.grievances.moth.find(
    (g) => g.other === "vale",
  ).incident;
  s = act(s, "give", "moth", "lamp");
  expect(
    s.motives.grievances.moth.find((g) => g.incident === old).repaired,
  ).toBe(false);
  expect(
    s.motives.grievances.vale.find((g) => g.other === "moth").repaired,
  ).toBe(false);
  expect(
    Object.values(s.knowledge.facts).some((f) => f.source.kind === "repair"),
  ).toBe(false);
});
it("meets the real Give quest at once, and gives no trust for a coerced gift", () => {
  let s = demand();
  s.actors.vale.visited.push("pond");
  s.actors.vale.want = {
    ...newWant("item", "lamp", s.turn),
    step: { verb: "give", to: "moth" },
  };
  const before = s.actors.vale.xp;
  s = act(s, "give", "moth", "lamp");
  expect(s.actors.vale.xp).toBe(before);
  expect(s.actors.vale.want).toBeNull();
  expect(s.actors.vale.questRewards).toBeUndefined();
  expect(s.actors.moth.trust.vale).toBe(0);
});
it("gives one more trust, and no XP, for a voluntary gift that meets Pip's want", () => {
  const s0 = meeting();
  const before = s0.actors.vale.xp;
  const s = act(s0, "give", "moth", "lamp");
  expect(s.actors.vale.xp).toBe(before);
  expect(s.actors.moth.trust.vale).toBe(1);
});
it("rejects a full recipient and unrelated item or recipient requests", () => {
  const s = demand();
  for (const key of ["give:vale:cloth:moth", "give:vale:lamp:keeper"])
    expect(play(s, { key }).ok).toBe(false);
  for (const id of ["cloth", "bell", "oil"]) s.items[id].holder = "moth";
  expect(play(s, { key: "give:vale:lamp:moth" }).ok).toBe(false);
  expect(s.items.lamp.holder).toBe("vale");
  expect(s.log.some((e) => e.handover)).toBe(false);
});
it("keeps a declined Give separate from a pressured transfer", () => {
  const s = meeting();
  s.items.bell.holder = "vale";
  const result = act(s, "give", "moth", "bell");
  expect(result.log.find((e) => e.verb === "give")).toMatchObject({
    accepted: false,
  });
  expect(result.log.some((e) => e.handover)).toBe(false);
  expect(result.items.bell.holder).toBe("vale");
});
it("preserves real source anchors after log trimming and marks older battles unknown", () => {
  const s = demand(),
    source = s.standoffs[0].sourceSeq;
  s.log = s.log.filter((e) => e.seq !== source);
  expect(
    act(reload(s), "give", "moth", "lamp").log.find((e) => e.handover).handover
      .sourceSeq,
  ).toBe(source);
  delete s.standoffs[0].sourceSeq;
  const old = act(reload(s), "give", "moth", "lamp");
  expect(old.log.find((e) => e.handover).handover.sourceSeq).toBeNull();
  const forged = demand();
  forged.standoffs[0].sourceSeq = forged.log.find((e) => e.verb === "ask").seq;
  expect(() => validateWorld(forged)).toThrow();
  const event = old.log.find((e) => e.handover);
  event.handover.sourceSeq = event.seq;
  expect(() => validateWorld(old)).toThrow();
});
it.each([
  ["actorId", "keeper"],
  ["itemId", "cloth"],
  ["locationId", "pond"],
  ["generated", true],
])("rejects a retained threat source with changed %s", (field, value) => {
  const s = demand();
  s.log.find((e) => e.seq === s.standoffs[0].sourceSeq)[field] = value;
  expect(() => validateWorld(s)).toThrow();
});
it("rejects extra handover metadata", () => {
  const s = act(demand(), "give", "moth", "lamp");
  s.log.find((e) => e.handover).handover.guessed = true;
  expect(() => validateWorld(s)).toThrow();
});
it("preserves the shared player's threat and the NPC's custody", () => {
  const s = meeting();
  s.items.lamp.holder = "moth";
  s.actors.moth.want = null;
  const world = dispatchShared({ op: "create", save: encodeSave(s) }).world;
  const context = { actor: "vale", claimed: ["vale"], present: ["vale"] };
  const action = dispatchShared({ op: "view", world, ...context }).actions
    .find((a) => a.kind === "threaten" && a.target === "moth");
  const r = dispatchShared({ op: "play", world, ...context, action, expectedRevision: world.revision });
  expect(r.ok, r.error).toBe(true);
  expect(r.world.items.lamp.holder).toBe("moth");
  expect(r.world.standoffs[0].sourceSeq).toBe(r.world.log.find((e) => e.verb === "threaten").seq);
  expect(r.world.log.some((e) => e.handover)).toBe(false);
});

it("reflects once at dawn on a witnessed gift after its log entry rolls off, locally and shared", () => {
  const s = meeting();
  s.actors.keeper.place = "station";
  s.turn = s.revision = DAY_TURNS - 2;
  const gave = act(s, "give", "moth", "lamp");
  expect(gave.actors.keeper.trust.vale).toBe(0);
  const gift = gave.placeMemory.station.find(e => e.verb === "give");
  expect(gift.example).toEqual(["vale", "moth"]);
  expect(gift.witnesses).toContain("keeper");
  const legacy = structuredClone(gave);
  delete legacy.placeMemory.station.find(e => e.seq === gift.seq).example;
  expect(act(reload(legacy), "wait").actors.keeper.trust.vale).toBe(0);
  for (let i = 0; i <= LOG_LIMIT; i++) addLog(gave, "World", "The day passes.");
  expect(gave.log.some(e => e.seq === gift.seq)).toBe(false);
  const restored = reload(gave);
  const dawn = act(restored, "wait");
  expect(dawn.actors.keeper.trust.vale).toBe(1);
  expect(dawn.actors.moth.trust.vale).toBe(1);
  expect(dawn.actors.badger.trust.vale).toBe(0);
  dawn.turn = dawn.revision = 2 * DAY_TURNS - 1;
  expect(act(reload(dawn), "wait").actors.keeper.trust.vale).toBe(1);
  const world = dispatchShared({ op: "create", save: encodeSave(restored) }).world;
  const context = { actor: "vale", claimed: ["vale"], present: ["vale"], world };
  const action = dispatchShared({ op: "view", ...context }).actions.find(a => a.kind === "wait" && !a.sleep);
  const shared = dispatchShared({ op: "play", ...context, action, expectedRevision: world.revision });
  expect(shared.ok, shared.error).toBe(true);
  expect(shared.world.actors.keeper.trust.vale).toBe(1);
  restored.motives.grievances.keeper.push({
    other: "vale", kind: "light", reason: "It took the light.", turn: restored.turn,
    weight: 1, incident: `event:${gift.seq}`, lastTouched: restored.turn, repaired: false,
  });
  expect(act(restored, "wait").actors.keeper.trust.vale).toBe(0);
});

it("never draws a Major for handing over the lamp under pressure", () => {
  const s = demand();
  for (let n = 0; n < 22; n++) earnTarot(s.actors.vale, `arcanum-${n}`);
  const after = act(s, "give", "moth", "lamp");
  expect(after.log.findLast(e => e.verb === "give").handover.kind).toBe("pressure");
  expect(after.actors.vale.majorCounts).toBeUndefined();
});
