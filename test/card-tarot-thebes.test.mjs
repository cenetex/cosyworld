import { beforeAll, describe, expect, it } from "vitest";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";
import { tarotOffer } from "../v2/card-game/world/holder-tarot.mjs";
import { thebanFocus } from "../v2/card-game/world/theban-story.mjs";
import { createWorld, holdChoice, legalActions, validateWorld } from "../v2/card-game/world.mjs";

const elder = "greek-elder", guard = "greek-guard", sister = "greek-ismene";
const seer = "greek-tiresias", antigone = "greek-antigone";
const grave = "greek-polynices-hollow", well = "greek-well";
const bury = s => reload(act(s, { kind: "give", target: antigone, item: "greek-shovel" }));
const wait = s => act(s, a => a.kind === "wait" && !a.sleep);
function at(s, place, who) {
  s.actors.vale.place = place;
  if (!s.actors.vale.visited.includes(place)) s.actors.vale.visited.push(place);
  if (who) s.actors[who].place = place;
  return s;
}
function talk(s, target, place) {
  return act(at(s, place, target), { kind: "talk", target });
}
function accept(s, holder, place) {
  return reload(act(talk(s, holder, place), { kind: "accept", holder }));
}
function collect(s, number) {
  const saved = reload(act(s, { kind: "accept", tarot: 0, label: "Collect" }));
  expect(saved.actors.vale.arcana.cards["arcanum-" + number]).toBe(1);
  return saved;
}

describe("the hearing for Polynices", () => {
  lifeIn(false);
  let veiled;
  beforeAll(() => { veiled = funeralJourney(greekStart({ full: true })).veiled; }, 60000);

  it("closes only Judgement after a private burial even after a late conversation", () => {
    let s = reload(veiled);
    expect(thebanFocus(s, 20)).toEqual([sister]);
    s = accept(s, elder, well);
    s = bury(at(s, grave, antigone));
    expect(thebanFocus(s, 20)).toEqual([]);
    expect(s.actors.vale.arcana.spread).toBeUndefined();
    s = talk(talk(s, guard, "greek-gate"), elder, well);
    expect(tarotOffer(s, "vale", elder)).toBeNull();
    s = accept(s, sister, "greek-sanctuary");
    expect(wait(at(s, grave)).actors.vale.arcana.spread[0].done).toBeUndefined();
    collect(talk(s, antigone, "greek-courtyard"), 8);
  });

  it("records witnesses before accepting, preserves the account through the change and awards both cards", () => {
    let s = talk(reload(veiled), guard, "greek-gate");
    expect(thebanFocus(s, 20)).toEqual([sister, guard]);
    s = bury(at(s, grave, antigone));
    expect(s.thebanWitnesses).toEqual({ family: sister, watch: true, sealed: true });
    s.items["greek-household-token"].holder = "greek-colonus-keeper";
    s = wait(s);
    expect(s.became[sister]).toBe(seer);
    s = accept(s, elder, well);
    expect(thebanFocus(s, 20)).toEqual([well]);
    s = collect(wait(s), 20);
    s = accept(s, seer, "greek-fates-terrace");
    collect(talk(s, seer, "greek-fates-terrace"), 5);
  });

  it("counts bringing Antigone to the Hollow without making her bury her brother", () => {
    let s = accept(reload(veiled), sister, "greek-sanctuary");
    s = at(s, "greek-battlefield", antigone);
    s.actors[antigone].trust.vale = 3;
    s = act(s, { kind: "accompany", target: antigone, destination: grave });
    expect(s.actors[antigone].place).toBe(grave);
    expect(s.thebanWitnesses.sealed).toBeUndefined();
    collect(s, 8);
  });

  it("accepts the Elder's hearing away from the well only after a witnessed burial", () => {
    let s = accept(talk(reload(veiled), guard, "greek-gate"), elder, well);
    s = talk(s, elder, "greek-courtyard");
    expect(s.actors.vale.arcana.spread[0].done).toBeUndefined();
    s = bury(at(s, grave, antigone));
    collect(talk(s, elder, "greek-courtyard"), 20);
  });

  it("lets the watch hear the outcome at its post when the route to the well is barred", () => {
    let s = accept(talk(reload(veiled), guard, "greek-gate"), elder, well);
    s = talk(s, guard, "greek-gate");
    expect(s.actors.vale.arcana.spread[0].done).toBeUndefined();
    s = bury(at(s, grave, antigone));
    const away = at(s, "greek-courtyard", guard);
    expect(legalActions(away).some((a) => a.kind === "talk" && a.target === guard)).toBe(false);
    expect(s.actors.vale.arcana.spread[0].done).toBeUndefined();
    collect(talk(reload(s), guard, "greek-gate"), 20);
  });

  it("rejects invented witnesses and accepts saves from before the hearing", () => {
    const old = bury(reload(veiled));
    old.thebanWitnesses = { family: guard };
    expect(() => validateWorld(old)).toThrow();
    delete old.thebanWitnesses;
    let s = talk(reload(old), guard, "greek-gate");
    s = talk(s, sister, "greek-sanctuary");
    collect(wait(accept(s, elder, well)), 20);
  });
});

it.each([true, false])("walks from a fresh attic to the funeral with guard testimony = %s", hasGuard => {
  let s = createWorld({ opening: true, seed: 17 });
  const play = (kind, fields) => { s = act(s, { kind, ...fields }); };
  const go = target => play("move", { target, item: null });
  const talkTo = target => play("talk", { target });
  const give = (item, target) => play("give", { item, target });
  const hold = item => holdChoice(s, "vale", { item, revision: s.revision });
  const until = turn => { while (s.turn < turn) s = wait(s); };
  const help = holder => { talkTo(holder); play("accept", { holder }); };

  hold(null);
  go("pond");
  help("moth");
  hold("lamp");
  give("lamp", "moth");
  go("station");
  play("accept", { label: "Collect" });
  talkTo("keeper");
  play("ask", { item: "lamp" });
  talkTo("moth");
  play("ask", { item: "cloth" });
  hold("lamp");
  go("pond");
  hold("cloth");
  play("drop", { item: "lamp" });
  play("take", { item: "lamp" });
  go("greek-ship");
  play("course", { target: "greek-harbor" });
  s = wait(s);
  go("greek-harbor");
  talkTo("greek-shipmaster");
  go("greek-road-thebes");
  go("greek-courtyard");
  go(well);
  help(elder);
  go("greek-courtyard");
  help(sister);
  play("take", { item: "greek-wine-skin" });
  go("greek-gate");
  if (hasGuard) talkTo(guard);
  else s = wait(s);
  give("greek-wine-skin", guard);
  hold("lamp");
  until(33);
  go("greek-battlefield");
  until(36);
  talkTo("greek-polynices-shade");
  go("greek-gate");
  play("drop", { item: "lamp" });
  play("take", { item: "greek-shovel" });
  go("greek-courtyard");
  play("take", { item: "greek-oil-flask" });
  go("greek-gate");
  until(48);
  go("greek-battlefield");
  go(grave);
  if (hasGuard) talkTo(antigone);
  else give("greek-oil-flask", antigone);
  play("accept", { label: "Collect" });
  expect(s.actors.vale.arcana.cards["arcanum-8"]).toBe(1);
  if (hasGuard) give("greek-oil-flask", antigone);
  else talkTo(antigone);
  give("cloth", antigone);
  s = reload(s);
  expect(Boolean(s.thebanWitnesses.watch)).toBe(hasGuard);
  expect(s.thebanWitnesses.sealed).toBeUndefined();
  s = bury(s);
  go("greek-battlefield");
  go("greek-gate");
  go("greek-courtyard");
  go(well);
  s = wait(s);
  if (hasGuard) collect(s, 20);
  else {
    expect(s.actors.vale.arcana.spread).toBeUndefined();
    expect(s.actors.vale.arcana.invitations).not.toContain("arcanum-20");
    expect(tarotOffer(s, "vale", elder)).toBeNull();
  }
}, 30000);
