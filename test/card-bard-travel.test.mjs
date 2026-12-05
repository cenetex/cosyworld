import "./helpers/still-cast.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import {
  recitalContext,
  validRecitals,
} from "../v2/card-game/pack-recital.mjs";
import { describe, it, expect } from "vitest";
import {
  createWorld,
  legalActions,
  play,
  decodeSave,
  exits,
} from "../v2/card-game/world.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { needsVoyage, sailTo } from "./helpers/voyage.mjs";
import { freeToRoam } from "./helpers/world-life.mjs";
import { act as playAct, lifeFor, reload } from "./helpers/play.mjs";
const singer = "greek-rhapsode";
function untilSinger(s, place, limit = 8) {
  for (let turn = 0; turn < limit && s.actors[singer].place !== place; turn++)
    s = act(s);
  return s;
}
// The Bard wants to be somewhere; its own want, not a quest record, sends it.
function wants(s, place) {
  s.actors[singer].want = newWant("place", place, s.turn);
  delete s.actors[singer].metTurn;
  return freeToRoam(s, singer);
}
function act(s, kind = "wait", fields = {}, actor = "vale") {
  if (
    kind === "move" &&
    Object.keys(fields).join() === "target" &&
    needsVoyage(s, actor, fields.target)
  )
    return sailTo(s, fields.target, { actor });
  return playAct(s, { kind, ...fields }, actor);
}
describe("ordinary bard travel", () => {
  it("starts at the active harbor and preserves an introduced bard's saved place", () => {
    const fresh = createWorld();
    expect(fresh.actors[singer].place).toBe("greek-harbor");
    const old = createWorld();
    old.packs["greek-drama"].scope = "full";
    old.actors[singer].place = "greek-argolid-road";
    old.actors[singer].lastTalk = 0;
    delete old.routeKnowledge;
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.actors[singer].place).toBe("greek-argolid-road");
    expect(loaded.actors[singer].lastTalk).toBe(0);
  });
  it("walks one legal step toward its want and never boards a ship alone", () => {
    const was = lifeFor(true);
    try {
      let s = createWorld();
      s.turn = s.revision = 54;
      s.actors.vale.place = "pond";
      s.actors[singer].place = "greek-harbor";
      wants(s, "greek-well");
      const legal = exits(s, "greek-harbor", singer);
      s = untilSinger(s, "greek-road-thebes", 12);
      expect(legal).toContain("greek-road-thebes");
      expect(s.actors[singer].place).toBe("greek-road-thebes");
      let away = createWorld();
      away.turn = away.revision = 54;
      away.actors.vale.place = "station";
      away.actors[singer].place = "greek-harbor";
      away.crossings["pond-greek-harbor"].discovered = true;
      wants(away, "pond");
      for (let i = 0; i < 12; i++) away = act(away);
      expect(away.actors[singer].place).not.toBe("greek-ship");
    } finally {
      lifeFor(was);
    }
  });
  it("sings a deed when its author arrives where the Bard is, and never fetches him", () => {
    let s = funeralJourney().buried;
    const record = s.packs["greek-drama"].recitals["greek-return-water-jar"];
    record.actor = "vale";
    record.visit = null;
    const here = s.actors.vale.place;
    const [next] = exits(s, here, "vale");
    s.actors[singer].place = "greek-harbor";
    let moved = act(reload(s), "move", { target: next });
    expect(moved.actors[singer].place).toBe("greek-harbor");
    expect(moved.packs["greek-drama"].recitals["greek-return-water-jar"].visit).toBe(null);
    s.actors[singer].place = next;
    moved = act(reload(s), "move", { target: next });
    expect(moved.packs["greek-drama"].recitals["greek-return-water-jar"].visit).toBe(moved.turn);
    expect(moved.log.some((e) => e.actorId === singer && /song of/u.test(e.text))).toBe(true);
  });
  it("keeps a known AI verse author through save reload and uses truthful song facts", () => {
    const s = funeralJourney().buried;
    const pack = packDefinition("greek-drama");
    const record = s.packs[pack.id].recitals["greek-return-water-jar"];
    record.actor = "keeper";
    record.visit = s.turn;
    expect(validRecitals(s, pack)).toBe(true);
    const loaded = reload(s);
    expect(
      recitalContext(loaded, [pack], singer).stanzas.find(
        (v) => v.id === "greek-return-water-jar",
      ),
    ).toMatchObject({ authorId: "keeper", authorName: "The keeper" });
    record.actor = null;
    expect(
      recitalContext(s, [pack], singer).stanzas.find(
        (v) => v.id === "greek-return-water-jar",
      ),
    ).toMatchObject({ authorId: null, authorName: "an earlier traveler" });
  });
});
