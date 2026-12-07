import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { entityActive, packDefinition } from "../v2/card-game/pack-registry.mjs";
import { formHome, residentForm, settleForms } from "../v2/card-game/world/forms.mjs";
import { armFates, fateKeeper, passFateCards } from "../v2/card-game/world/fate-cards.mjs";
import { useUp } from "../v2/card-game/item-use.mjs";
import { portrait } from "../v2/card-game/scene.mjs";
import { sleepingPortrait } from "../v2/card-game/sleep-portraits.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { actorLevel } from "../v2/card-game/pack-rules.mjs";
import { legalActions, play } from "../v2/card-game/rules.mjs";
import { ATHENS_SPARTA, THEBES_ARGOS, givePeace, takeBough } from "./helpers/greek-wars.mjs";

const PACK = "greek-drama", HELEN = "solar-flit", MENELAUS = "greek-menelaus-egypt";
const TIRESIAS = "greek-tiresias", BOUGH = "greek-olive-branch";
const RETIRED_ACTORS = ["greek-helen-egypt", "greek-helen-troy", "greek-menelaus-troy"];
const RETIRED_BOUGHS = ["greek-war-thebes-argos-bough", "greek-war-athens-sparta-bough"];
const fresh = () => createWorld({ seed: 11, packScopes: { [PACK]: "full" } });
const setLevel = (s, id, level) => {
  const rank = rankOf(level);
  Object.assign(s.actors[id], { level: rank, xp: (rank * (rank - 1)) / 2 });
  settleForms(s, () => {});
  return s;
};

describe("unified Helen, Menelaus, and Olive Branch", () => {
  it("unifies Flit/Helena/Helen and Menelaus across Solar Temple, Egypt, and Troy", () => {
    const s = fresh();
    for (const id of RETIRED_ACTORS) expect(s.actors[id]).toBeUndefined();
    for (const id of ["greek-egypt-tomb", "greek-troy-beach", HELEN, MENELAUS])
      expect(entityActive(s, id), id).toBe(true);
    expect(packDefinition(PACK).factions["greek-spartans"].members).toContain(MENELAUS);
    expect(packDefinition(PACK).continuity.groups).toEqual([]);

    expect(portrait(HELEN, null, s)).toBe("./assets/solar-temple/midsummer/flit.webp");
    s.actors[HELEN].place = "greek-divine-heights";
    expect(portrait(HELEN, null, s)).toBe("./assets/solar-temple/midsummer/helen.webp");
    s.actors[HELEN].place = "greek-egypt-tomb";
    expect(portrait(HELEN, null, s)).toBe("./assets/greek-drama/repertoire-greek-helen-egypt.png");
    expect(sleepingPortrait(s, HELEN, true)).toBe("assets/sleep/residents/greek-helen-egypt-sleeping.webp");
    s.actors[HELEN].place = "greek-troy-beach";
    expect(portrait(HELEN, null, s)).toBe("./assets/greek-drama/repertoire-greek-helen-troy.png");

    setLevel(s, HELEN, 6);
    expect(formHome(s, HELEN)).toBe("greek-egypt-tomb");
    expect(residentForm(s, HELEN).want.step.items).toEqual(["greek-shelter-blanket"]);
    s.actors[HELEN].place = "greek-athens";
    expect(portrait(HELEN, null, s)).toBe("./assets/greek-drama/repertoire-greek-helen-egypt.png");
    setLevel(s, HELEN, 11);
    expect(formHome(s, HELEN)).toBe("greek-troy-beach");
    expect(residentForm(s, HELEN).want.step.items).toEqual([BOUGH]);
    expect(portrait(HELEN, null, s)).toBe("./assets/greek-drama/repertoire-greek-helen-troy.png");
    setLevel(s, HELEN, 21);
    expect(portrait(HELEN, null, s)).toBe("./assets/greek-drama/chthonic-helen.png");

    expect(portrait(MENELAUS, null, s)).toBe("./assets/greek-drama/repertoire-greek-menelaus-egypt.png");
    s.actors[MENELAUS].place = "greek-troy-beach";
    expect(portrait(MENELAUS, null, s)).toBe("./assets/greek-drama/repertoire-greek-menelaus-troy.png");
    setLevel(s, MENELAUS, 11);
    expect(formHome(s, MENELAUS)).toBe("greek-troy-beach");
    expect(residentForm(s, MENELAUS).want.step.items).toEqual([BOUGH]);
    setLevel(s, MENELAUS, 15);
    expect(portrait(MENELAUS, null, s)).toBe("./assets/greek-drama/chthonic-menelaus.png");
  });

  it("dispatches only the Fates when Helen or Menelaus hits Rare unsettled", () => {
    const s = fresh();
    expect(fateKeeper(s)).toBe(TIRESIAS);
    setLevel(s, HELEN, 11);
    setLevel(s, MENELAUS, 11);
    expect(s.actors[MENELAUS].curses).toBeUndefined();
    expect(s.actors[HELEN].curses).toBeUndefined();
    expect(s.actors[TIRESIAS].fateQueue).toEqual(expect.arrayContaining([
      expect.objectContaining({ fate: "exile", for: MENELAUS, by: HELEN }),
      expect.objectContaining({ fate: "raving", for: HELEN, by: MENELAUS }),
    ]));

    s.became = { "greek-elder": TIRESIAS };
    s.actors[TIRESIAS].place = "greek-fates-terrace";
    s.actors[HELEN].place = "greek-troy-beach";
    armFates(s, () => Object.keys(packDefinition(PACK).places));
    s.actors["fate-exile"].place = s.actors[MENELAUS].place;
    s.actors["fate-raving"].place = s.actors[HELEN].place;
    passFateCards(s, (w, id) => actorLevel(w.actors[id]));
    expect(s.actors[MENELAUS].curses.exile.by).toBe(HELEN);
    expect(s.actors[HELEN].curses.raving.by).toBe(MENELAUS);
    expect(portrait(MENELAUS, null, s)).toBe("./assets/greek-drama/chthonic-menelaus.png");
    expect(portrait(HELEN, null, s)).toBe("./assets/greek-drama/chthonic-helen.png");

    const settled = fresh();
    settled.items["greek-shelter-blanket"].holder = "greek-troy-beach";
    settled.packs[PACK].choices["greek-helen-response"] = "shelter";
    setLevel(settled, HELEN, 11);
    setLevel(settled, MENELAUS, 11);
    expect(settled.actors[TIRESIAS].fateQueue ?? []).toEqual([]);
  });

  it("unifies all Olive Boughs into greek-olive-branch and re-binds it at Colonus", () => {
    let s = fresh();
    for (const id of RETIRED_BOUGHS) expect(s.items[id]).toBeUndefined();
    expect(s.items[BOUGH].holder).toBe("greek-jocasta-rooms");

    s = takeBough(s, THEBES_ARGOS);
    expect(s.items[BOUGH].holder).toBe("vale");

    s = givePeace(s, THEBES_ARGOS);
    expect(s.packs[PACK].receipts["greek-war-thebes-argos-peace"]).toBeDefined();
    expect(s.items[BOUGH].holder).toBe("greek-eleusis");

    s = takeBough(s, ATHENS_SPARTA);
    s = givePeace(s, ATHENS_SPARTA);
    expect(s.packs[PACK].receipts["greek-war-athens-sparta-peace"]).toBeDefined();

    useUp(s, BOUGH, "greek-jocasta-rooms");
    s.items["greek-olive-sprig"].holder = "greek-colonus";
    s.items["greek-wool-fillets"].holder = "vale";
    s.actors.vale.place = "greek-colonus";
    const dropWool = legalActions(s).find((a) => a.kind === "drop" && a.item === "greek-wool-fillets");
    const crafted = play(s, dropWool, s.revision);
    expect(crafted.ok, crafted.error).toBe(true);
    s = crafted.state;
    expect(s.usedUp).not.toContain(BOUGH);
    expect(s.items[BOUGH].holder).toBe("greek-colonus");
  });

  it("folds retired Helen/Menelaus clones and war boughs when upgrading a pre-rev-109 save", () => {
    const saved = fresh(), stub = (place, trust, xp = 0, level) => ({
      place, trust, talked: ["vale"], visited: [place], heldItem: null, lastTalk: 1, crossed: 0, ...(xp ? { xp, level } : {}),
    });
    saved.packs[PACK].revision = 108;
    saved.packs[PACK].choices["greek-helen-account"] = "troy";
    saved.actors["greek-helen-troy"] = stub("greek-troy-beach", { vale: 3 }, 15, 6);
    saved.actors["greek-menelaus-troy"] = stub("greek-troy-beach", { vale: 2 });
    saved.actors.vale.trust["greek-helen-troy"] = 3;
    saved.actors.vale.trust["greek-menelaus-troy"] = 2;
    saved.items[BOUGH].holder = "greek-theseus";
    saved.items["greek-war-thebes-argos-bough"] = { holder: "vale", history: ["vale"] };

    const upgraded = decodeSave(JSON.stringify(saved));
    for (const id of RETIRED_ACTORS) expect(upgraded.actors[id]).toBeUndefined();
    for (const id of RETIRED_BOUGHS) expect(upgraded.items[id]).toBeUndefined();
    expect(upgraded.actors[HELEN].trust.vale).toBe(3);
    expect(upgraded.actors[HELEN].level).toBe(6);
    expect(upgraded.actors[MENELAUS].trust.vale).toBe(2);
    expect(upgraded.items[BOUGH].holder).toBe("vale");
    expect(upgraded.packs[PACK].choices["greek-helen-account"]).toBeUndefined();
    expect(validateWorld(upgraded)).toBeTruthy();
  });
});
