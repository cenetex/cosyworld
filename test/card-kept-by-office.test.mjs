import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { guardShields } from "../v2/card-game/guard-shields.mjs";
import { homeLures, keptByOffice, officePrice, sendsOf } from "../v2/card-game/world/watch.mjs";
import { act, lifeFor } from "./helpers/play.mjs";

describe("kept by office on a made-up warden", () => {
  const warden = "office-test-warden";
  beforeAll(() => (packPeople[warden] = {
    watchItem: "office-test-staff",
    homeWhen: { requires: [{ kind: "holding", item: "office-test-mead", actor: warden }] },
    wants: [{
      want: { kind: "item", target: "office-test-seal", step: { verb: "give", to: "office-test-lord" } },
      when: [{ kind: "holding", item: "office-test-seal", actor: warden }],
    }],
  }));
  afterAll(() => delete packPeople[warden]);
  const s = { items: { "office-test-staff": { holder: warden }, "office-test-cup": { holder: warden } } };

  it("keeps only the item it watches while holding it", () => {
    expect(keptByOffice(s, warden, "office-test-staff")).toBe(true);
    expect(keptByOffice(s, warden, "office-test-cup")).toBe(false);
    expect(keptByOffice({ items: { "office-test-staff": { holder: "vale" } } }, warden, "office-test-staff")).toBe(false);
  });

  it("prices it at the lure that sends the warden home, not his errands", () => {
    expect(homeLures(warden)).toEqual(["office-test-mead"]);
    expect(sendsOf(warden)).toEqual(["office-test-mead", "office-test-seal"]);
    expect(officePrice(warden, "office-test-mead")).toBe(true);
    expect(officePrice(warden, "office-test-seal")).toBe(false);
  });
});

const watchers = Object.entries(packPeople)
  .filter(([, a]) => a.watchItem)
  .map(([id, a]) => [id, a.watchItem, homeLures(id)[0]])
  .filter(([, , lure]) => lure);

function atPost(id, kept, carry) {
  const s = createWorld({ seed: 13 });
  if (id === "greek-argive-guard") s.packs["greek-drama"].met["greek-adrastus"] = 0;
  if (id === "greek-oedipus-guard") s.items["greek-household-token"].holder = "greek-colonus-keeper";
  const shield = guardShields().find((f) => f.guard === id);
  if (shield) s.items[shield.shield].holder = id;
  s.packs[packPeople[id].packId].met[id] = s.turn;
  s.actors.vale.place = s.actors[id].place;
  for (const item of Object.keys(s.items))
    if (s.items[item].holder === "vale") s.items[item].holder = s.actors[id].place;
  s.items[kept].holder = id;
  delete s.items[kept].watchClaim;
  for (const item of carry) s.items[item].holder = "vale";
  return s;
}

const saves = (s) => {
  try {
    return Boolean(decodeSave(encodeSave(s)));
  } catch {
    return false;
  }
};
const priciest = (id, kept) =>
  [...new Set(watchers.filter(([, item]) => item === kept)
    .flatMap(([other]) => [...Object.keys(packPeople[other].values || {}), ...sendsOf(other)]))]
    .filter((item) => item !== kept && !officePrice(id, item));

describe("an item kept by office", () => {
  it("has residents who keep one", () => expect(watchers.length).toBeGreaterThan(0));

  it.each(watchers)("%s never offers %s on Ask", (id, kept, lure) => {
    const s = atPost(id, kept, [lure]);
    const actions = legalActions(s, "vale");
    expect(actions.some((a) => a.kind === "ask" && a.item === kept)).toBe(false);
    const forced = play(s, { kind: "ask", actor: "vale", item: kept, target: id, key: "ask:forced" }, s.revision, "vale");
    expect(forced.ok ? forced.state.items[kept].holder : id).toBe(id);
  });

  it.each(watchers)("%s refuses anything but the lure for %s", (id, kept) => {
    let tried = 0;
    for (const other of priciest(id, kept)) {
      const s = atPost(id, kept, [other]);
      s.actors[id].trust.vale = 3;
      const trade = legalActions(s, "vale").find((a) => a.kind === "trade" && a.item === other && a.receive === kept);
      if (!trade) continue;
      tried++;
      if (!saves(s)) continue;
      const next = play(s, trade, s.revision, "vale");
      expect(next.ok, `${other}: ${next.error}`).toBe(true);
      expect(next.state.items[kept].holder, other).toBe(id);
    }
    expect(tried).toBeGreaterThan(0);
  });

  it("trades for the lure, and then the keeper wants it back", () => {
    lifeFor(true);
    const [id, kept, lure] = watchers[0];
    let s = act(atPost(id, kept, [lure]), { kind: "trade", item: lure, receive: kept });
    expect(s.items[kept]).toMatchObject({ holder: "vale", watchClaim: id });
    for (let i = 0; i < 80 && s.actors[id].want?.target !== kept; i++)
      s = act(s, (a) => a.kind === "wait" && !a.sleep && !a.guards);
    expect(s.actors[id].want?.target).toBe(kept);
  });

  it("leaves the keeper's other things to the normal Ask rules", () => {
    const [id, kept] = watchers[0];
    const s = atPost(id, kept, []);
    const spare = Object.keys(s.items).find((item) =>
      item !== kept && !packPeople[id].values?.[item] && typeof s.items[item].holder === "string" &&
      !s.actors[s.items[item].holder] && !s.items[s.items[item].holder]);
    expect(spare).toBeDefined();
    s.items[spare].holder = id;
    const ask = legalActions(s, "vale").find((a) => a.kind === "ask" && a.item === spare);
    expect(ask).toBeDefined();
    expect(play(s, ask, s.revision, "vale").state.items[spare].holder).toBe("vale");
  });
});
