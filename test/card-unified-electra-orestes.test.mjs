import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { entityActive, packDefinition } from "../v2/card-game/pack-registry.mjs";
import { formHome, residentForm, settleForms } from "../v2/card-game/world/forms.mjs";
import { armFates, fateKeeper, passFateCards } from "../v2/card-game/world/fate-cards.mjs";
import { portrait } from "../v2/card-game/scene.mjs";
import { sleepingPortrait } from "../v2/card-game/sleep-portraits.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { actorLevel } from "../v2/card-game/pack-rules.mjs";

const PACK = "greek-drama", ELECTRA = "greek-electra-aeschylus", ORESTES = "greek-orestes-aeschylus";
const CLYTEMNESTRA = "greek-story-aeschylus-agamemnon-first", TIRESIAS = "greek-tiresias";
const RETIRED = [
  "greek-electra-sophocles", "greek-electra-euripides", "greek-story-euripides-orestes-first",
  "greek-orestes-sophocles", "greek-orestes-euripides",
];
const fresh = () => createWorld({ seed: 11, packScopes: { [PACK]: "full" } });
const setLevel = (s, id, level) => {
  const rank = rankOf(level);
  Object.assign(s.actors[id], { level: rank, xp: (rank * (rank - 1)) / 2 });
  settleForms(s, () => {});
  return s;
};

describe("unified Electra and Orestes", () => {
  it("unifies cast, tiers, homes, items, portraits, and sleep art across all Argive sites", () => {
    const s = fresh();
    for (const id of RETIRED) expect(s.actors[id]).toBeUndefined();
    for (const id of ["greek-argive-farm", "greek-argos-tomb", "greek-argos-palace", "greek-mycenae-palace", "greek-argive-jury", CLYTEMNESTRA])
      expect(entityActive(s, id), id).toBe(true);
    expect(portrait(ELECTRA, null, s)).toBe("./assets/greek-drama/repertoire-greek-electra-euripides.png");
    expect(portrait(ORESTES, null, s)).toBe("./assets/greek-drama/repertoire-greek-orestes-euripides.png");

    setLevel(s, ELECTRA, 6);
    expect(formHome(s, ELECTRA)).toBe("greek-argos-tomb");
    expect(residentForm(s, ELECTRA).want.step.items).toEqual(["greek-antigone-grave-honey"]);
    expect(portrait(ELECTRA, null, s)).toBe("./assets/greek-drama/repertoire-greek-electra-aeschylus.png");
    s.actors[ELECTRA].place = "greek-argive-jury";
    expect(portrait(ELECTRA, null, s)).toBe("./assets/greek-drama/repertoire-greek-story-euripides-orestes-first.png");
    expect(sleepingPortrait(s, ELECTRA, true)).toBe("assets/sleep/residents/greek-story-euripides-orestes-first-sleeping.webp");
    s.actors[ELECTRA].place = "greek-argive-farm";

    setLevel(s, ORESTES, 6);
    expect(portrait(ORESTES, null, s)).toBe("./assets/greek-drama/repertoire-greek-orestes-aeschylus.png");
    setLevel(s, ORESTES, 11);
    expect(formHome(s, ORESTES)).toBe("greek-mycenae-palace");
    expect(residentForm(s, ORESTES).want.step.items).toEqual(["greek-ash-urn"]);
    expect(portrait(ORESTES, null, s)).toBe("./assets/greek-drama/repertoire-greek-orestes-sophocles.png");
    setLevel(s, ORESTES, 15);
    expect(formHome(s, ORESTES)).toBe("greek-areopagus");
    expect(portrait(ORESTES, null, s)).toBe("./assets/greek-drama/chthonic-orestes.png");

    setLevel(s, ELECTRA, 15);
    expect(formHome(s, ELECTRA)).toBe("greek-argive-jury");
    expect(portrait(ELECTRA, null, s)).toBe("./assets/greek-drama/repertoire-greek-story-euripides-orestes-first.png");
    setLevel(s, ELECTRA, 21);
    expect(portrait(ELECTRA, null, s)).toBe("./assets/greek-drama/chthonic-electra.png");
  });

  it.each([undefined, "electra", "orestes"])("never derives Fates from the new offering %s", recipient => {
    const s = fresh();
    if (recipient) s.packs[PACK].choices["greek-atreid-offering"] = recipient;
    setLevel(s, ELECTRA, 11);
    expect(formHome(s, ELECTRA)).toBe("greek-mycenae-palace");
    expect(s.actors[TIRESIAS].fateQueue ?? []).toEqual([]);
  });

  it("honors an old hearing or refusal in saves from before the offering changed", () => {
    const s = fresh();
    s.packs[PACK].choices["greek-atreid-response"] = "hearing";
    expect(fateKeeper(s)).toBe(TIRESIAS);
    setLevel(s, ELECTRA, 11);
    expect(s.actors[CLYTEMNESTRA].curses).toBeUndefined();
    expect(s.actors[ORESTES].curses).toBeUndefined();
    expect(s.actors[TIRESIAS].fateQueue).toEqual(expect.arrayContaining([
      expect.objectContaining({ fate: "death", for: CLYTEMNESTRA, by: ELECTRA }),
      expect.objectContaining({ fate: "mad", for: ORESTES, by: ELECTRA }),
      expect.objectContaining({ fate: "exile", for: ORESTES, by: ELECTRA }),
    ]));

    s.became = { "greek-elder": TIRESIAS };
    s.actors[TIRESIAS].place = "greek-fates-terrace";
    armFates(s, () => Object.keys(packDefinition(PACK).places));
    for (const id of ["fate-death", "fate-mad", "fate-exile"]) expect(s.actors[id].fateStack).toHaveLength(1);
    s.actors["fate-death"].place = s.actors[CLYTEMNESTRA].place;
    s.actors["fate-mad"].place = s.actors["fate-exile"].place = s.actors[ORESTES].place;
    passFateCards(s, (w, id) => actorLevel(w.actors[id]));
    expect(s.actors[CLYTEMNESTRA].doom.by).toBe(ELECTRA);
    expect(s.actors[ORESTES].curses.mad.by).toBe(ELECTRA);
    expect(s.actors[ORESTES].curses.exile.by).toBe(ELECTRA);
    expect(portrait(ORESTES, null, s)).toBe("./assets/greek-drama/chthonic-orestes.png");

    const refused = fresh();
    refused.packs[PACK].choices["greek-atreid-response"] = "refusal";
    setLevel(refused, ELECTRA, 11);
    expect(formHome(refused, ELECTRA)).toBe("greek-mycenae-palace");
    expect(refused.actors[TIRESIAS].fateQueue ?? []).toEqual([]);
  });

  it("folds retired Electra and Orestes clones cleanly when upgrading a pre-rev-107 save", () => {
    const saved = fresh(), stub = (place, trust, xp = 0, level) => ({
      place, trust, talked: ["vale"], visited: [place], heldItem: null, lastTalk: 1, crossed: 0, ...(xp ? { xp, level } : {}),
    });
    saved.packs[PACK].revision = 106;
    saved.packs[PACK].choices["greek-atreid-account"] = "sophocles";
    saved.actors["greek-electra-sophocles"] = stub("greek-mycenae-palace", { vale: 3 }, 15, 6);
    saved.actors["greek-story-euripides-orestes-first"] = stub("greek-argive-jury", { vale: 2 });
    saved.actors["greek-orestes-euripides"] = stub("greek-argive-farm", { vale: 2 });
    saved.actors.vale.trust["greek-electra-sophocles"] = 3;
    saved.actors.vale.trust["greek-orestes-euripides"] = 2;

    const upgraded = decodeSave(JSON.stringify(saved));
    for (const id of RETIRED) expect(upgraded.actors[id]).toBeUndefined();
    expect(upgraded.actors[ELECTRA].trust.vale).toBe(3);
    expect(upgraded.actors[ELECTRA].level).toBe(6);
    expect(upgraded.actors[ORESTES].trust.vale).toBe(2);
    expect(upgraded.packs[PACK].choices["greek-atreid-account"]).toBeUndefined();
    expect(validateWorld(upgraded)).toBeTruthy();
  });
});
