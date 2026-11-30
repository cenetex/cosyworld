import { describe, expect, it } from "vitest";
import { knowsFact } from "../v2/card-game/knowledge.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { lanePath } from "../v2/card-game/pack-transport.mjs";
import { decodeSave, exits } from "../v2/card-game/world.mjs";
import { reload } from "./helpers/play.mjs";
import { openGreekGate } from "./helpers/greek-gate.mjs";
import { ajaxTalk } from "./helpers/greek-ajax.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { earnHelenAccounts } from "./helpers/greek-objects.mjs";
import { stowProvisions } from "./helpers/provisions.mjs";

const pack = "greek-drama";
const harbor = "greek-harbor";
const scylla = "greek-scylla";
const pagasae = "greek-pagasae";
const lemnos = "greek-lemnos";
const beach = "greek-troy-beach";
const egypt = "greek-egypt-tomb";
const mark = "greek-helen-egypt-passage-mark";
const notice = "greek-helen-pagasae-report";
const report = "greek-helen-egypt-report-pagasae";
const troyHelen = "greek-helen-troy";
const wine = "greek-wine-skin";
const oldShelterWine = "greek-helen-troy-shelter-wine";

const sail = (t, ...docks) => {
  t.act("move", { target: scylla });
  for (const target of docks) t.act("course", { target }).act("wait");
  return t.act("move", { target: docks.at(-1) });
};

function reachBeach(t) {
  expect(exits(t.s, harbor, "vale")).not.toContain(beach);
  t.move(pagasae).act("ask", { item: "greek-troy-testimony" });
  t.s = ajaxTalk(t.s, `lane:${pagasae}>${lemnos}`, { target: "greek-pagasae-pilot" });
  return sail(t, lemnos, beach);
}

describe("Helen’s passage records", () => {
  it("carries the Egyptian passage mark back on Scylla and posts it at Pagasae", () => {
    const t = earnHelenAccounts(traveler(openGreekGate(greekStart()))).move(harbor);
    t.give("helen-accounts", "shipmaster");
    expect(t.s.packs[pack].choices["greek-helen-account"]).toBe("egypt");
    expect(exits(t.s, harbor, "vale")).not.toContain(egypt);
    expect(entityActive(t.s, mark)).toBe(false);

    stowProvisions(t.s, harbor);
    t.take("provisions").move(pagasae);
    expect(t.s.items["greek-egypt-testimony"].holder).toBe("greek-pagasae-pilot");
    t.act("ask", { item: "greek-egypt-testimony" });
    const voyageTurn = t.s.turn;
    sail(t, egypt);
    t.act("talk", { target: "greek-helen-egypt" });
    t.give("egypt-testimony", "menelaus-egypt");
    expect(t.s.packs[pack].choices["greek-helen-response"]).toBe("passage");
    expect(t.s.usedUp).toContain("greek-provisions");
    expect(t.s.items["greek-egypt-testimony"].holder).toBe(egypt);
    expect(entityActive(t.s, mark)).toBe(true);
    expect(entityActive(t.s, notice)).toBe(false);

    t.take(mark);
    t.s = reload(t.s);
    sail(t, pagasae);
    expect(t.s.items[mark].holder).toBe("vale");
    const aboard = (place) =>
      t.s.log.filter((e) => e.turn >= voyageTurn && e.locationId === place);
    expect(aboard("greek-ship")).toEqual([]);
    expect(aboard(scylla)).not.toEqual([]);
    t.give(mark, "pagasae-pilot");
    expect(t.s.packs[pack].receipts[report]).toBe(t.s.turn);
    expect(t.s.items[mark].holder).toBe(pagasae);
    expect(entityActive(t.s, notice)).toBe(true);
    t.act("read", { item: notice });

    const saved = reload(t.s);
    expect(saved.items[notice].holder).toBe(pagasae);
    expect(knowsFact(saved, "vale", `claim:${pack}:${notice}:${report}`)).toBe(
      true,
    );
  });

  it("keeps the Trojan beach and its shelter apart from the Egyptian voyage", () => {
    const t = earnHelenAccounts(traveler(openGreekGate(greekStart())));
    t.move("well").give("helen-accounts", "elder").move(harbor);
    expect(t.s.packs[pack].choices["greek-helen-account"]).toBe("troy");
    expect(lanePath(t.s, scylla, pagasae, egypt)).toBeNull();
    reachBeach(t).act("talk", { target: troyHelen });
    expect(exits(t.s, beach, "vale")).not.toContain("greek-troy");
    expect(exits(t.s, beach, "vale")).not.toContain("greek-ajax-landing");
    const gateWine = structuredClone(t.s.items[wine]);
    const oldTrust = t.s.actors[troyHelen].trust.vale ?? 0;
    expect(oldTrust).toBeLessThan(2);
    t.give("troy-testimony", troyHelen);
    expect(t.s.packs[pack].choices["greek-helen-response"]).toBe("shelter");
    t.take("troy-testimony").act("read", { item: "greek-troy-testimony" });
    const saved = reload(t.s);
    const shelter = `claim:${pack}:greek-troy-testimony:greek-helen-troy-shelter`;
    expect(knowsFact(saved, "vale", shelter)).toBe(true);
    expect(saved.knowledge.facts[shelter]?.text).toContain("shared her wine");
    expect(saved.actors[troyHelen].trust.vale).toBe(2);
    expect(saved.items[wine]).toEqual(gateWine);
    expect(saved.items[oldShelterWine]).toBeUndefined();

    const old = structuredClone(t.s);
    old.packs[pack].revision = 42;
    old.actors[troyHelen].trust.vale = oldTrust;
    old.items[oldShelterWine] = { holder: "greek-troy-beach", history: [] };
    const migrated = decodeSave(JSON.stringify(old));
    expect(migrated.actors[troyHelen].trust.vale).toBe(2);
    expect(migrated.items[oldShelterWine]).toBeUndefined();
    expect(knowsFact(migrated, "vale", shelter)).toBe(true);

    expect(entityActive(t.s, mark)).toBe(false);
    expect(entityActive(t.s, notice)).toBe(false);
    sail(t, lemnos, pagasae).move(harbor);
    expect(t.s.actors.vale.place).toBe(harbor);
  });

  it("records the Trojan passage and spent provisions in the original tablet", () => {
    const t = earnHelenAccounts(traveler(openGreekGate(greekStart())));
    t.move("well").give("helen-accounts", "elder").move(harbor);
    stowProvisions(t.s, harbor);
    reachBeach(t.take("provisions")).talk("helen-troy");
    t.give("troy-testimony", "menelaus-troy");
    expect(t.s.usedUp).toContain("greek-provisions");
    expect(t.s.items["greek-troy-testimony"].holder).toBe("greek-troy-beach");
    expect(t.s.items["greek-helen-troy-return-tally"]).toBeUndefined();
    t.take("troy-testimony").act("read", { item: "greek-troy-testimony" });
    const saved = reload(t.s);
    const passage = `claim:${pack}:greek-troy-testimony:greek-helen-troy-passage`;
    const shelter = `claim:${pack}:greek-troy-testimony:greek-helen-troy-shelter`;
    expect(knowsFact(saved, "vale", passage)).toBe(true);
    expect(saved.knowledge.facts[passage]?.text).toContain("agreed to passage");
    expect(knowsFact(saved, "vale", shelter)).toBe(false);
    t.s = saved;
    sail(t, lemnos, pagasae);
    expect(t.s.actors.vale.place).toBe(pagasae);
    expect(t.s.usedUp).toContain("greek-provisions");
  });
});
