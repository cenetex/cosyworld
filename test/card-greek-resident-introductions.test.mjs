import { describe, expect, it } from "vitest";
import { entityActive, packTalkChoice } from "../v2/card-game/pack-registry.mjs";
import { decodeSave, encodeSave, legalActions, residentOffer } from "../v2/card-game/world.mjs";
import { holdQuest } from "../v2/card-game/want.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";
import { completeIntroduction } from "./helpers/greek-introductions.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const scenes = [
  ["aristophanes-assemblywomen", "assembly", "bread", "give"],
  ["aeschylus-seven-thebes", "seven-gates", "ember-pot", "lay"],
  ["euripides-heracles", "heracles-altar", "wool-fillets", "give"],
];
const canTalk = (world, target) => legalActions(world).some((a) => a.kind === "talk" && a.target === target);
const match = (world, target) => packTalkChoice(world, { actor: "vale", target })?.choiceId;

describe.each(scenes)("resident introduction for %s", (story, where, item, verb) => {
  const stem = `greek-story-${story}`;
  const giver = `${stem}-first`, guest = `${stem}-second`, place = `greek-${where}`;
  const requested = `${stem}-offer`, deed = `${stem}-introduction`, outcome = `${stem}-outcome`;
  const start = () => {
    const world = greekStart();
    world.actors.vale.place = place;
    world.actors.vale.visited.push(place);
    return traveler(world);
  };
  const speak = (t, target) => t.act("talk", { target });

  function priorRevision(world) {
    const old = structuredClone(world);
    const state = old.packs[PACK];
    state.revision = 115;
    state.receipts[`${stem}-hear`] = state.receipts[requested];
    delete state.receipts[requested];
    delete state.receipts[deed];
    delete state.flags[`${stem}-request-heard`];
    state.flags[`${stem}-heard`] = true;
    return decodeSave(JSON.stringify(old));
  }

  it("offers the quest, keeps both answers closed, and reveals the guest on the deed", () => {
    const t = start();
    expect(entityActive(t.s, guest)).toBe(false);
    speak(t, giver);
    expect(t.s.packs[PACK].receipts[requested]).toBe(t.s.turn);
    expect(residentOffer(t.s, "vale", giver)?.want).toMatchObject(verb === "lay"
      ? { target: place, step: { verb, items: [`greek-${item}`] } }
      : { target: `greek-${item}`, step: { verb, to: giver } });
    expect(holdQuest(t.s, "vale", residentOffer(t.s, "vale", giver).want, `quest:from:${giver}`)).toBeTruthy();
    t.s = decodeSave(encodeSave(t.s));
    earnTalk(t.s, giver, "vale");
    speak(t, giver);
    expect(t.s.packs[PACK].choices[outcome]).toBeUndefined();
    expect(canTalk(t.s, guest)).toBe(false);
    expect(t.s.packs[PACK].receipts[deed]).toBeUndefined();

    const legacyOpened = priorRevision(t.s);
    expect(entityActive(legacyOpened, guest)).toBe(true);
    expect(match(legacyOpened, giver)).toBe(`${giver}-answer`);
    expect(match(legacyOpened, guest)).toBe(`${guest}-answer`);

    completeIntroduction(t, stem);
    expect(t.s.packs[PACK].receipts[deed]).toBe(t.s.turn);
    expect(t.s.items[`greek-${item}`].holder).toBe(place);
    if (where === "assembly")
      expect(t.s.actors[giver].want?.step?.items).toEqual(["greek-wheat"]);
    expect(t.s.actors.vale.want?.from).not.toBe(`quest:from:${giver}`);
    t.take(item);
    t.s = decodeSave(encodeSave(t.s));
    expect(entityActive(t.s, guest)).toBe(true);
    expect(canTalk(t.s, guest)).toBe(true);
    expect(match(t.s, giver)).toBe(`${giver}-answer`);
    expect(match(t.s, guest)).toBe(`${guest}-answer`);

    for (const branch of ["first", "second"]) {
      const answer = speak(t.fork(), `${stem}-${branch}`).s;
      const after = decodeSave(encodeSave(answer));
      const legacySettled = priorRevision(answer);
      for (const world of [after, legacySettled]) {
        expect(entityActive(world, guest)).toBe(true);
        expect(world.packs[PACK].choices[outcome]).toBe(branch);
        expect(world.packs[PACK].receipts[`${stem}-${branch}-answer`]).toBe(answer.turn);
      }
    }
  }, 90_000);
});

it.each([
  ["aristophanes-assemblywomen", "greek-assembly", "greek-bread"],
  ["euripides-heracles", "greek-heracles-altar", "greek-wool-fillets"],
])("counts a willing trade toward the %s introduction", (story, place, item) => {
  const stem = `greek-story-${story}`, giver = `${stem}-first`, guest = `${stem}-second`;
  const water = "greek-water-jar";
  const world = greekStart();
  world.actors.vale.place = place;
  world.actors.vale.visited.push(place);
  world.items[item].holder = "vale";
  world.usedUp = world.usedUp.filter((id) => id !== item);
  world.items[water].holder = giver;
  const t = traveler(world).talk(giver).trade(item, giver, water);
  expect(t.s.items[water].holder).toBe("vale");
  expect(t.s.items[item].holder).toBe(place);
  expect(t.s.packs[PACK].receipts[`${stem}-introduction`]).toBe(t.s.turn);
  expect(entityActive(decodeSave(encodeSave(t.s)), guest)).toBe(true);
});
