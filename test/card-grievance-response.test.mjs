import { describe, expect, it } from "vitest";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { activeGrievances } from "../v2/card-game/motives.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { grievanceMemories, grievancePlay } from "../v2/card-game/world/grievance-response.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { priorRefusal } from "../v2/card-game/world/social.mjs";
import { currentSharedEngine } from "./fixtures/shared-engine.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

import { appeal, ask, electra, farm, farmhouse, orestes, wait } from "./fixtures/card-appeal.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { compareAccounts, talkContext } from "../v2/card-game/world/aftermath.mjs";

const dispute = s => activeGrievances(s, electra).find(g => g.other === "vale");
const reply = s => dispute(s)?.response;

function meal(...args) {
  const s = farmhouse(...args);
  expect(s.packs["greek-drama"].choices).toEqual({ "greek-atreid-offering": "electra" });
  expect(reply(s)).toBeUndefined();
  return reload(s);
}

describe("a dispute after the same meal", () => {
  it("allows quiet, an objection, or pressure on a witness depending on what Vale does", () => {
    const quiet = act(act(meal(3, false), wait), wait);
    expect(dispute(quiet)).toBeUndefined();
    expect(grievanceMemories(quiet, "vale")).toEqual([]);
    const start = meal();
    expect(dispute(start)).toMatchObject({ weight: 1, kind: "pestering" });
    const stopped = reload(act(act(start, wait), wait));
    expect(reply(stopped)).toMatchObject({ target: "vale", result: "direct" });
    expect(stopped.actors[orestes].trust.vale).toBe(2);
    expect(priorRefusal(start, "vale", legal(start, ask))).toBeFalsy();
    const pressed = act(start, ask);
    expect(dispute(pressed)).toMatchObject({ weight: 2, turn: 7 });
    const answered = reload(act(pressed, wait));
    expect(reply(answered)).toMatchObject({ target: orestes, result: "withdraw" });
    expect(answered.actors[orestes].trust.vale).toBe(1);
    expect(grievanceMemories(answered, "mara")).toEqual([]);
    expect(characterSheet(answered, { known: () => true }).accomplishments.at(-1).text).toMatch(/stop vouching.*agrees/);
    const later = reload(act(act(answered, wait), wait));
    expect(reply(later)).toEqual(reply(answered));
    expect(later.actors[orestes].trust.vale).toBe(1);
    for (const branch of [quiet, stopped, later]) {
      expect(levelQuest(branch).seals).toBe(0);
      expect(branch.packs["greek-drama"].choices).toEqual(start.packs["greek-drama"].choices);
    }
  }, 60_000);

  it.each([[2, 3, "decline", 3], [1, 2, "backfire", 0], [0, 2, "decline", 0]])(
    "lets a witness starting at %i and %i weigh both relationships", (support, loyalty, result, remaining) => {
      const before = act(meal(support, true, loyalty), ask);
      expect(before.actors[orestes].trust.vale).toBe(3);
      const s = reload(act(before, wait));
      expect(reply(s)).toMatchObject({ result, target: orestes });
      expect(s.actors[orestes].trust.vale).toBe(before.actors[orestes].trust.vale);
      expect(s.actors[orestes].trust[electra]).toBe(remaining);
    }, 60_000);

  it("requires an active, firsthand incident and a free turn, even for a sympathetic witness", () => {
    const s = act(meal(), ask);
    s.turn++;
    const moves = legalActions(s, electra).filter(a => a.kind === "talk" && a.target === orestes);
    const choose = (kind = "wait") => grievancePlay(s, electra, { kind }, moves);
    expect(choose()?.target).toBe(orestes);
    expect(choose("give")).toBeNull();
    const g = dispute(s), event = s.log.find(e => "event:" + e.seq === g.incident);
    event.generated = true;
    expect(choose()).toBeNull();
    delete event.generated;
    event.witnesses = event.witnesses.filter(id => id !== orestes);
    expect(choose()).toBeNull();
    event.witnesses.push(orestes);
    g.repaired = true;
    expect(choose()).toBeNull();
    g.repaired = false;
    s.turn += 24;
    expect(choose()).toBeNull();
  }, 60_000);

  it("resolves the same Talk on the shared host and rejects a fabricated journal witness", () => {
    const s = act(meal(), ask);
    const seats = { actor: "vale", claimed: ["vale"], present: ["vale"] };
    const world = dispatchShared({ op: "create", ...seats, save: encodeSave(s) }).world;
    const request = { op: "play", ...seats, world, action: legal(world, wait).key, revision: world.revision };
    const remote = JSON.parse(currentSharedEngine().cardShared(JSON.stringify(request)));
    expect(remote.ok, remote.error).toBe(true);
    const local = dispatchShared(request);
    expect(reply(remote.world)).toEqual(reply(local.world));
    expect(reply(local.world)?.result).toBe("withdraw");
    expect(remote.world.actors[orestes].trust.vale).toBe(1);
    reply(local.world).viewers.push("mara");
    expect(() => encodeSave(local.world)).toThrow();
  }, 60_000);
});

describe("who hears the rest of the story", () => {
  const talk = target => ({ kind: "talk", target });
  const late = () => reload(appeal(3, true, 3, true));

  it("lets a bystander learn from an ordinary Talk without changing the Assist or adding a verb", () => {
    const s = act(late(), { kind: "assist", target: farm });
    expect(talkContext(s, "vale", electra)?.minor.title).toBe("Three of Bells");
    expect(talkContext(s, "vale", electra, id => id !== orestes)).toBeNull();
    const move = legal(s, talk(electra));
    expect(priorRefusal(s, "vale", move)).toBeFalsy();
    const heard = reload(act(s, talk(electra)));
    expect(dispute(heard).comparison).toMatchObject({ lost: true, viewers: ["vale"], turn: 9 });
    expect(heard.actors[orestes].trust.vale).toBe(2);
    expect(levelQuest(heard)).toMatchObject({ seals: 0, assist: { source: farm } });
    expect(play(heard, move, s.revision).ok).toBe(false);
    expect(grievanceMemories(heard, "mara")).toEqual([]);
    const away = reload(act(heard, a => a.kind === "move" && !a.item));
    expect(dispute(away)).toBeUndefined();
    expect(away.actors[orestes].trust.vale).toBe(2);
    expect(grievanceMemories(away, "vale").slice(-2).map(row => row.minor))
      .toEqual(["three-of-bells", "nine-of-bells"]);
    dispute(heard).comparison.viewers.push("mara");
    expect(() => encodeSave(heard)).toThrow();
  }, 60_000);

  it("waits for an actual conversation when the listener only heard the last refusal", () => {
    const s = late();
    expect(talkContext(s, "vale", orestes)?.minor.title).toBe("Seven of Bells");
    const first = reload(act(s, talk(orestes)));
    expect(first.actors[orestes].trust.vale).toBe(3);
    const event = first.log.findLast(e => e.verb === "talk" && e.actorId === electra);
    compareAccounts(first, { ...event, seq: first.eventSeq + 1, generated: true }, () => { throw Error(); });
    expect(dispute(first).comparison).toBeUndefined();
    first.actors[electra].want = { ...newWant("person", orestes, first.turn), step: { verb: "talk" } };
    const later = reload(act(first, wait));
    expect(dispute(later).comparison).toMatchObject({ turn: 10, lost: true });
    expect(later.actors[orestes].trust.vale).toBe(2);
    const again = reload(act(later, talk(electra)));
    expect(dispute(again).comparison).toEqual(dispute(later).comparison);
    expect(again.actors[orestes].trust.vale).toBe(2);
  }, 60_000);

  it("can cost Vale support after leaving, while only Mara hears what changed", () => {
    const s = reload(act(late(), a => a.kind === "move" && !a.item));
    expect(dispute(s).space).toBeUndefined();
    expect(s.actors[orestes].trust.vale).toBe(3);
    const seats = ["vale", "mara"];
    s.sharedVersion = 1;
    s.actors.mara.place = farm;
    s.actors[electra].want = { ...newWant("person", orestes, s.turn), step: { verb: "talk" } };
    const result = dispatchShared({
      op: "play", world: s, actor: "mara", claimed: seats, present: seats,
      action: legal(s, wait, "mara").key, revision: s.revision,
    });
    expect(result.ok, result.error).toBe(true);
    const after = result.world;
    expect(after.actors[orestes].trust.vale).toBe(2);
    expect(dispute(after).comparison.viewers).toEqual(["mara"]);
    expect(after.actors.mara.minorChart["three-of-bells"]).toBe(after.turn);
    expect(after.actors.vale.minorChart["three-of-bells"]).toBeUndefined();
    expect(grievanceMemories(after, "mara").map(row => row.minor)).toEqual(["three-of-bells"]);
    expect(grievanceMemories(after, "vale").map(row => row.minor)).toEqual(["nine-of-bells"]);
  }, 60_000);

  it("leaves a full witness alone and never charges an earlier withdrawal twice", () => {
    const present = reload(act(appeal(), talk(electra)));
    expect(dispute(present).comparison).toBeUndefined();
    expect(present.actors[orestes].trust.vale).toBe(1);
    const s = appeal(3, true, 2, true);
    expect(reply(s).result).toBe("withdraw");
    const later = reload(act(s, talk(electra)));
    expect(dispute(later).comparison.lost).toBe(false);
    expect(later.actors[orestes].trust.vale).toBe(s.actors[orestes].trust.vale);
  }, 60_000);

  it("settles the same audience and consequence on the shared host", () => {
    const seats = { actor: "vale", claimed: ["vale"], present: ["vale"] };
    const world = dispatchShared({ op: "create", ...seats, save: encodeSave(late()) }).world;
    const request = { op: "play", ...seats, world, action: legal(world, talk(electra)).key, revision: world.revision };
    const remote = JSON.parse(currentSharedEngine().cardShared(JSON.stringify(request)));
    expect(remote.ok, remote.error).toBe(true);
    expect(dispute(remote.world).comparison.lost).toBe(true);
    expect(remote).toEqual(dispatchShared(request));
  }, 60_000);
});
