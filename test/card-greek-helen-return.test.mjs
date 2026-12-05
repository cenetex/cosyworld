import { describe, expect, it } from "vitest";
import { knowsFact } from "../v2/card-game/knowledge.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { lanePath, learnLane } from "../v2/card-game/pack-transport.mjs";
import { decodeSave, exits } from "../v2/card-game/world.mjs";
import { reload } from "./helpers/play.mjs";
import { ajaxTalk } from "./helpers/greek-ajax.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { hearHelenSongs } from "./helpers/greek-objects.mjs";
import { stowProvisions } from "./helpers/provisions.mjs";

const pack = "greek-drama";
const harbor = "greek-harbor";
const scylla = "greek-scylla";
const pagasae = "greek-pagasae";
const lemnos = "greek-lemnos";
const thrace = "greek-thrace";
const beach = "greek-troy-beach";
const egypt = "greek-egypt-tomb";
const linen = "greek-shelter-blanket";
const report = "greek-helen-egypt-report-pagasae";
const troyHelen = "greek-helen-troy";
const wine = "greek-wine-skin";
const oldShelterWine = "greek-helen-troy-shelter-wine";

const passageStart = () =>
  traveler(greekStart())
    .take(wine)
    .move("gate")
    .give(wine, "guard")
    .waitForDeparture("guard", "gate");

const sail = (t, ...docks) => {
  t.act("move", { target: scylla });
  for (const target of docks) t.act("course", { target }).act("wait");
  return t.act("move", { target: docks.at(-1) });
};

function reachBeach(t) {
  expect(exits(t.s, harbor, "vale")).not.toContain(beach);
  t.move(pagasae);
  t.s = ajaxTalk(t.s, `lane:${pagasae}>${lemnos}`, { target: "greek-pagasae-pilot" });
  learnLane(t.s, "vale", lemnos, thrace);
  return sail(t, lemnos, thrace, beach);
}

describe("Helen’s passage records", () => {
  it("tells Philon of the Egyptian passage when the traveler sails back to Pagasae", () => {
    const t = hearHelenSongs(passageStart()).move(harbor);
    t.act("talk", { target: "greek-shipmaster" });
    expect(t.s.packs[pack].receipts["greek-helen-egypt"]).toBe(t.s.turn);
    expect(t.s.packs[pack].choices["greek-helen-account"]).toBe("egypt");
    expect(exits(t.s, harbor, "vale")).not.toContain(egypt);

    stowProvisions(t.s, harbor);
    t.move(harbor).take("provisions").move(pagasae);
    const voyageTurn = t.s.turn;
    sail(t, egypt);
    t.act("talk", { target: "greek-helen-egypt" });
    t.give("provisions", "menelaus-egypt");
    expect(t.s.packs[pack].choices["greek-helen-response"]).toBe("passage");
    expect(t.s.usedUp).toContain("greek-provisions");

    t.s = reload(t.s);
    sail(t, pagasae);
    const aboard = (place) =>
      t.s.log.filter((e) => e.turn >= voyageTurn && e.locationId === place);
    expect(aboard("greek-ship")).toEqual([]);
    expect(aboard(scylla)).not.toEqual([]);
    t.talk("pagasae-pilot");
    expect(t.s.packs[pack].receipts[report]).toBe(t.s.turn);
    expect(t.s.actors["greek-pagasae-pilot"].trust.vale).toBeGreaterThan(0);
    expect(reload(t.s).packs[pack].receipts[report]).toBe(t.s.turn);
  });

  it("keeps the Trojan beach and its shelter apart from the Egyptian voyage", () => {
    const t = hearHelenSongs(passageStart());
    t.move("well").act("talk", { target: "greek-elder" }).move(harbor);
    expect(t.s.packs[pack].choices["greek-helen-account"]).toBe("troy");
    expect(lanePath(t.s, scylla, pagasae, egypt)).toBeNull();
    reachBeach(t).act("talk", { target: troyHelen });
    expect(exits(t.s, beach, "vale")).not.toContain("greek-troy");
    expect(exits(t.s, beach, "vale")).not.toContain("greek-ajax-landing");
    const gateWine = structuredClone(t.s.items[wine]);
    const oldTrust = t.s.actors[troyHelen].trust.vale ?? 0;
    expect(oldTrust).toBeLessThan(2);
    t.s.items[linen].holder = "vale";
    t.give(linen, troyHelen);
    expect(t.s.packs[pack].choices["greek-helen-response"]).toBe("shelter");
    expect(t.s.items[linen].holder).toBe(beach);
    const saved = reload(t.s);
    expect(saved.actors[troyHelen].trust.vale).toBe(2);
    expect(saved.items[wine]).toEqual(gateWine);
    expect(saved.items[oldShelterWine]).toBeUndefined();

    const old = structuredClone(t.s);
    old.packs[pack].revision = 42;
    old.actors[troyHelen].trust.vale = oldTrust;
    old.items[oldShelterWine] = { holder: "greek-troy-beach", history: [] };
    old.log.findLast((e) => e.verb === "give" && e.itemId === linen).itemId = "greek-troy-testimony";
    old.items["greek-troy-testimony"] = { holder: beach, history: [] };
    const migrated = decodeSave(JSON.stringify(old));
    expect(migrated.actors[troyHelen].trust.vale).toBe(2);
    expect(migrated.items[oldShelterWine]).toBeUndefined();

    expect(t.s.packs[pack].receipts[report]).toBeUndefined();
    sail(t, thrace, lemnos, pagasae).move(harbor);
    expect(t.s.actors.vale.place).toBe(harbor);
  });

  it("spends the provisions on the Trojan passage", () => {
    const t = hearHelenSongs(passageStart());
    t.move("well").act("talk", { target: "greek-elder" }).move(harbor);
    stowProvisions(t.s, harbor);
    reachBeach(t.take("provisions")).talk("helen-troy");
    t.give("provisions", "menelaus-troy");
    expect(t.s.usedUp).toContain("greek-provisions");
    expect(t.s.packs[pack].choices["greek-helen-response"]).toBe("passage");
    expect(t.s.items["greek-helen-troy-return-tally"]).toBeUndefined();
    const saved = reload(t.s);
    t.s = saved;
    sail(t, thrace, lemnos, pagasae);
    expect(t.s.actors.vale.place).toBe(pagasae);
    expect(t.s.usedUp).toContain("greek-provisions");
  });
});
