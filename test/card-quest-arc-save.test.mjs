import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, play, validateWorld } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { arcanaLevel } from "../v2/card-game/world/arcana-record.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { currentSharedEngine } from "./fixtures/shared-engine.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

const yard = "behind-station";
const walk = target => ({ kind: "move", target, item: null });
const help = target => ({ kind: "assist", target });
const journey = [help("oil"), walk("station"), help("station"), walk(yard), walk("station"), walk("pond"), walk("station")];
function start() {
  const s = createWorld({ opening: false, seed: 17 });
  s.actors.vale.place = yard;
  s.actors.vale.visited.push(yard);
  s.actors.moth.trust.vale = 1;
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  s.items.oil.holder = "vale";
  s.items.lamp.holder = "vale";
  s.actors.vale.heldItem = "lamp";
  return s;
}

describe("a saved personal level", () => {
  it("keeps the same receipts, reason and goal in local play, shared dispatch and the host bundle", () => {
    const host = currentSharedEngine();
    const seats = { actor: "vale", claimed: ["vale"], present: ["vale"] };
    let solo = start(), world = dispatchShared({ op: "create", ...seats, save: encodeSave(solo) }).world;
    for (const pick of [...journey, walk(yard)]) {
      const action = legal(solo, pick);
      solo = reload(act(solo, pick));
      const request = { op: "play", ...seats, world, action: action.key, revision: world.revision };
      const remote = JSON.parse(host.cardShared(JSON.stringify(request)));
      const local = dispatchShared(request);
      expect(remote.ok, remote.error).toBe(true);
      expect(local.ok, local.error).toBe(true);
      world = reload(local.world);
      expect(remote.world.actors.vale.levelQuest).toEqual(world.actors.vale.levelQuest);
      expect(world.actors.vale.levelQuest).toEqual(solo.actors.vale.levelQuest);
      expect(arcanaLevel(world, "vale")).toBe(1);
    }
    expect(levelQuest(world).receipts[1].discovery).toBe("pond");
    expect(levelQuest(world)).toMatchObject({ phase: "rest", pendingRest: true, seals: 2 });
    expect(world.actors.vale.arcana.questCount).toBe(3);
  }, 60_000);

  it("rejects inconsistent tallies, made-up origins and rest before the personal act", () => {
    const open = journey.reduce((s, pick) => act(s, pick), start());
    expect(levelQuest(open)).toMatchObject({ phase: "personal", seals: 2, root: { target: yard } });
    for (const edit of [
      r => { r.version = 3; },
      r => { r.phase = "rest"; r.pendingRest = true; },
      r => { r.phase = "helping"; },
      r => { r.earnedLevel++; },
      r => { r.earned.pop(); },
      r => { r.receipts[1].discovery = "station"; },
      r => { r.receipts[1].discovery = "greek-harbor"; },
      r => { r.receipts[0].discovery = "pond"; },
      r => { r.receipts[1].eventId = r.receipts[0].eventId; },
      r => { r.receipts[0].actor = "mara"; },
      r => { r.receipts[0].seq = r.receipts[1].seq; },
      r => { r.receipts[0].seq = 0; },
      r => { r.receipts[1].seq = open.eventSeq + 1; },
      r => { r.receipts[0].start = "pond"; },
      r => { r.personal.revision--; },
      r => { r.personal.eventId = "vale:9999"; },
      r => { delete r.personal; },
      r => { r.personal.want.target = "pond"; },
      r => { r.blocked = true; },
    ]) {
      const copy = structuredClone(open);
      edit(copy.actors.vale.levelQuest);
      expect(() => decodeSave(JSON.stringify(copy))).toThrow();
    }
    const repeated = play(open, legal(open, walk(yard)), open.revision - 1);
    expect(repeated.ok).toBe(false);
    expect(repeated.state).toBe(open);
    open.actors.vale.arcana.questCount++;
    expect(() => validateWorld(open)).toThrow(expect.objectContaining({ check: "actor:vale:level-quest" }));
  });

  it("migrates an empty record but preserves the old quota even after setting aside a legacy selection", () => {
    const s = start(), vale = s.actors.vale;
    vale.levelQuest = { level: 2, since: 0, target: "attic", earned: [] };
    const fresh = act(reload(s), help("oil"));
    expect(levelQuest(fresh)).toMatchObject({ required: 2, phase: "helping" });
    vale.levelQuest.assist = fresh.actors.vale.levelQuest.assist;
    const released = reload(act(reload(s), "unassist"));
    expect(levelQuest(released)).toMatchObject({ required: 1, seals: 0 });
    const earned = reload(act(act(released, help("oil")), walk("station")));
    expect(levelQuest(earned)).toMatchObject({ pendingRest: true, seals: 1 });
  });
});
