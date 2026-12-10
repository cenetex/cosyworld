import { describe, expect, it } from "vitest";
import { itemCopies, packTalkChoice, packWaitChoice } from "../v2/card-game/pack-registry.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { decodeSave, legalActions } from "../v2/card-game/world.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { greekStart, landRoad, traveler } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";
import { THEBES_ARGOS, endWar } from "./helpers/greek-wars.mjs";

const PACK = "greek-drama";
const HONEY = "greek-antigone-grave-honey";
const ELECTRA_STOCK = "greek-aeschylean-electra-offering";
const FURY_STOCK = "greek-areopagus-first-offering";
const OIL = "greek-oil-flask";
const GRAVE = "greek-polynices-hollow";
const COURT = "greek-areopagus";
const QUAY = "greek-piraeus";
const TOMB = "greek-argos-tomb";
const PHERAE = "greek-pherae";
const COURTYARD = "greek-courtyard";
const URN = "greek-ash-urn";
const ELECTRA = "greek-electra-aeschylus";
const REFUSAL = "greek-atreid-aeschylus-refusal";
const TOMB_OFFERING = "greek-electra-tomb-offering";
const ALC = "greek-story-euripides-alcestis";
const EUM = "greek-story-aeschylus-eumenides";
const PILOT = "greek-piraeus-pilot";

function arrive(t, place) {
  const vale = t.s.actors.vale;
  vale.place = place;
  if (!vale.visited.includes(place)) vale.visited.push(place);
  return t;
}

const settle = (t, stem, branch) =>
  t
    .talk(`${stem}-first`)
    .take(`${stem}-object`)
    .give(`${stem}-object`, `${stem}-${branch}`);
const available = (t, id) =>
  [packWaitChoice(t.s, "vale")].find((sign) => sign?.choiceId === id);
const receipts = (t) => t.s.packs[PACK].receipts;
const talkChoice = (t, target) =>
  packTalkChoice(t.s, { actor: "vale", target })?.choiceId;

function meetElectra(t = traveler(greekStart())) {
  Object.assign(t.s.actors[ELECTRA], { place: TOMB, level: 10, xp: 45 });
  return t
    .move("argolid-road", TOMB)
    .talk(ELECTRA)
    .move("argos-palace")
    .act("wait")
    .take(HONEY)
    .move(TOMB)
    .give(HONEY, ELECTRA);
}

describe("Greek Honey offerings", () => {
  it("makes Electra’s and the Furies’ offerings without requiring Polynices’s burial or sharing a second Honey", () => {
    const t = meetElectra();
    expect(itemCopies(HONEY)).not.toContain(ELECTRA_STOCK);
    expect(itemCopies(HONEY)).not.toContain(FURY_STOCK);
    expect(t.s.packs[PACK].flags["greek-burial-performed"]).toBeUndefined();
    expect(talkChoice(t, ELECTRA)).toBe("greek-electra-tomb-offering");
    t.talk(ELECTRA).act("wait");
    expect(receipts(t)[`${ELECTRA_STOCK}-supply`]).toBe(t.s.turn);
    t.take(HONEY);
    expect(receipts(t)["greek-electra-tomb-offering"]).toBeTypeOf("number");
    expect(t.s.items[HONEY].holder).toBe("vale");

    arrive(t, COURT).act("talk", { target: `${EUM}-first` });
    expect(receipts(t)["greek-areopagus-file-atreid-evidence"]).toBe(t.s.turn);
    settle(t, EUM, "second");
    expect(available(t, `${FURY_STOCK}-supply`)).toBeUndefined();
    expect(talkChoice(t, `${EUM}-second`)).toBe(
      "greek-furies-welcome-offering",
    );
    t.talk(`${EUM}-second`);
    expect(receipts(t)["greek-furies-welcome-offering"]).toBe(t.s.turn);
    expect(t.s.items[HONEY].holder).toBe("vale");
    t.act("eat", { item: HONEY, target: null }).act("wait");
    expect(receipts(t)[`${FURY_STOCK}-supply`]).toBe(t.s.turn);
    expect(reload(t.s).items[HONEY].holder).toBe(COURT);
    expect(t.s.items[FURY_STOCK]).toBeUndefined();
    expect(t.s.items[ELECTRA_STOCK]).toBeUndefined();
  });

  it("pours Honey through Antigone, preserves the burial record, and replenishes a later portion", () => {
    const t = traveler(funeralJourney(greekStart()).buried);
    expect(t.s.actors.vale.place).toBe(GRAVE);
    const offering = "greek-polynices-grave-offering";
    const ANTIGONE = "greek-antigone";
    expect(available(t, `${HONEY}-supply`)).toBeUndefined();
    expect(legalActions(t.s).some((a) => a.choiceId === offering)).toBe(false);
    t.s.usedUp = t.s.usedUp.filter((id) => id !== HONEY);
    t.s.items[HONEY].holder = "vale";
    const { action } = cardPlay(t.s, [HONEY, ANTIGONE]);
    expect(action).toMatchObject({ kind: "give", item: HONEY, target: ANTIGONE });
    expect(action.label).toBeUndefined();
    t.give(HONEY, ANTIGONE);
    expect(receipts(t)[offering]).toBe(t.s.turn);
    expect(t.s.packs[PACK].flags["greek-polynices-honey-offered"]).toBe(true);
    expect(reload(t.s).usedUp).toContain(HONEY);
    expect(t.s.items[HONEY].holder).not.toBe(GRAVE);
    const old = structuredClone(t.s);
    old.packs[PACK].revision = 111;
    old.usedUp = old.usedUp.filter((id) => id !== HONEY);
    old.items[HONEY].holder = GRAVE;
    expect(decodeSave(JSON.stringify(old)).packs[PACK].flags["greek-polynices-honey-offered"]).toBe(true);
    for (let i = 0; i < 6 && t.s.usedUp.includes(HONEY); i++) t.act("wait");
    expect(t.s.usedUp).not.toContain(HONEY);
  });

  it("replays receipt prerequisites before accepting a saved offering", () => {
    const t = meetElectra().talk(ELECTRA).move("argos-palace");
    const offeringTurn = receipts(t)[TOMB_OFFERING];
    expect(receipts(t)[REFUSAL]).toBeLessThan(offeringTurn);
    expect(reload(t.s).packs[PACK].receipts[TOMB_OFFERING]).toBe(offeringTurn);

    const old = structuredClone(t.s);
    old.packs[PACK].revision = 42;
    expect(
      decodeSave(JSON.stringify(old)).packs[PACK].receipts[TOMB_OFFERING],
    ).toBe(offeringTurn);

    receipts(t)[REFUSAL] = t.s.turn;
    expect(() => decodeSave(JSON.stringify(t.s))).toThrow(/fresh start/);

    old.packs[PACK].receipts[REFUSAL] = old.turn;
    const upgraded = decodeSave(JSON.stringify(old)).packs[PACK];
    expect(upgraded.receipts[REFUSAL]).toBe(old.turn);
    expect(upgraded.receipts[TOMB_OFFERING]).toBeUndefined();
  });

  it("upgrades a carried revision 42 Honey portion when the original was dormant", () => {
    const old = meetElectra().s;
    old.packs[PACK].revision = 42;
    const held = { holder: "vale", history: [] };
    old.items[HONEY] = { holder: GRAVE, history: [] };
    old.items[ELECTRA_STOCK] = held;
    old.actors.vale.heldItem = ELECTRA_STOCK;
    old.usedUp = old.usedUp.filter((id) => id !== HONEY);

    const migrated = decodeSave(JSON.stringify(old));
    expect(migrated.items[HONEY]).toEqual(held);
    expect(migrated.items[ELECTRA_STOCK]).toBeUndefined();
    expect(migrated.actors.vale.heldItem).toBe(HONEY);
  });
});

describe("Greek Olive Oil", () => {
  it("uses the Pherae vigil oil locally while the portable flask remains in hand", () => {
    const t = traveler(greekStart()).take(OIL);
    expect(itemCopies(OIL)).toEqual([OIL]);
    const lampOil = structuredClone(t.s.items.oil);
    t.s.items["greek-shelter-blanket"].holder = "vale";
    arrive(t, PHERAE).talk(`${ALC}-first`).give("greek-shelter-blanket", `${ALC}-first`);
    const servant = `${ALC}-first`;
    t.s.actors[servant].place = PHERAE;
    expect(talkChoice(t, servant)).toBe("greek-pherae-tend-vigil-lamp");
    t.talk(servant);
    expect(t.s.actors[servant].trust.vale).toBeGreaterThanOrEqual(1);
    expect(t.s.items[OIL].holder).toBe("vale");
    expect(t.s.items.oil).toEqual(lampOil);
    expect(t.s.items["greek-pherae-vigil-oil"]).toBeUndefined();
    expect(talkChoice(t, servant)).toBeUndefined();
  });

  it("uses Iphis’s quay oil locally after laying the crafted urn, leaving portable Oil spent", () => {
    const t = landRoad().move("battlefield", "cithaeron", "eleusis");
    t.give(OIL, "aethra").s = endWar(t.s, THEBES_ARGOS);
    t.take("olive-branch")
      .atHome("aethra")
      .give("olive-branch", "aethra")
      .take(URN)
      .move("athens", QUAY);
    expect(talkChoice(t, PILOT)).not.toBe("greek-piraeus-tend-iphis-lamp");
    t.s.actors["greek-argive-mother"].place = "greek-eleusis";
    t.drop(URN);
    expect(t.s.items[URN].holder).toBe(QUAY);
    expect(t.s.items[OIL].holder).toBe(COURTYARD);
    expect(t.s.usedUp).toContain(OIL);
    const spentOil = structuredClone(t.s.items[OIL]);
    t.meetAt(PILOT, QUAY);
    expect(talkChoice(t, PILOT)).toBe("greek-piraeus-tend-iphis-lamp");
    t.talk(PILOT);
    expect(t.s.actors[PILOT].trust.vale).toBeGreaterThanOrEqual(1);
    const saved = reload(t.s);
    expect(saved.items[OIL]).toEqual(spentOil);
    expect(saved.usedUp).toContain(OIL);
    expect(saved.items["greek-piraeus-iphis-quay-oil"]).toBeUndefined();
  });
});
