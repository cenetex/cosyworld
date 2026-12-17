import { expect, it } from "vitest";
import { act, lifeFor, reload } from "./helpers/play.mjs";
import { ATHENS_SPARTA, endWar, standAt } from "./helpers/greek-wars.mjs";
import { handOver } from "./helpers/greek-objects.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { demosFocus } from "../v2/card-game/world/demos-story.mjs";
import { packWaitChoice } from "../v2/card-game/pack-registry.mjs";

const stem = "greek-story-aristophanes-knights";
const demos = stem + "-first", seller = stem + "-second", basket = stem + "-object";
const kitchen = stem + "-kitchen-hands-bread-supply";
const house = "greek-demos-house";
const slot = s => s.actors.vale.arcana.spread[0];
const focus = s => demosFocus(s, "vale");
const talk = s => act(s, { kind: "talk", target: demos });
const help = s => reload(act(s, { kind: "accept", holder: demos }));
const drop = (s, item) => act(s, { kind: "drop", item });
const take = (s, item) => act(s, { kind: "take", item });
const choose = (s, target) => reload(act(s, { kind: "give", item: basket, target }));
function opening() {
  lifeFor(false);
  return talk(standAt(greekStart(), house));
}
function collect(s) {
  expect(slot(s)).toMatchObject({ story: 10, face: "reward" });
  const saved = reload(act(s, { kind: "accept", tarot: 0, label: "Collect" }));
  expect(saved.actors.vale.arcana.cards["arcanum-15"]).toBe(1);
}

it("takes the marked basket to the Assembly after the public reckoning", () => {
  let s = help(opening());
  expect(focus(s)).toEqual([basket, house]);
  s = drop(handOver(s, "greek-honey-cake"), "greek-honey-cake");
  expect(slot(s).story).toBe(0);
  s = standAt(s, "greek-acharnae");
  expect(focus(s)).toEqual(["greek-olive-branch", "greek-acropolis"]);
  s = endWar(s, ATHENS_SPARTA);
  const merchant = "greek-story-aristophanes-acharnians";
  s = act(standAt(s, "greek-acharnae"), { kind: "talk", target: merchant + "-first" });
  const wine = "greek-wine-skin";
  expect(focus(s)).toEqual([wine, merchant + "-first", merchant + "-second"]);
  s = act(handOver(s, wine), { kind: "give", item: wine, target: merchant + "-second" });
  expect(focus(s)).toEqual([basket, "greek-acharnae"]);
  s = standAt(take(s, basket), house);
  expect(focus(s)).toEqual([basket, demos, seller]);
  s = choose(s, seller);
  expect(packWaitChoice(s, "vale")?.choiceId).toBe(kitchen);
  expect(focus(s)).toEqual([basket, house]);
  s = take(s, basket);
  expect(focus(s)).toEqual([basket]);
  s = drop(s, basket);
  expect(slot(s).done).toBeUndefined();
  s = act(take(s, basket), { kind: "move", target: "greek-assembly", item: null });
  expect(focus(s)).toEqual([basket]);
  collect(drop(s, basket));
});

it("honors a private supper before Help and makes the traveler feed the cooks", () => {
  let s = choose(handOver(opening(), basket), demos);
  expect(s.gone).toContain(basket);
  expect(packWaitChoice(s, "vale")?.choiceId).not.toBe(kitchen);
  s = help(talk(s));
  expect(focus(s)).toEqual([house]);
  s = act(s, a => a.kind === "wait" && !a.sleep);
  expect(slot(s).done).toBeUndefined();
  collect(drop(handOver(s, "greek-bread"), "greek-bread"));
});

it("counts the marked basket at a market, but not food there or evidence at home", () => {
  let s = choose(handOver(help(opening()), basket), seller);
  s = standAt(take(s, basket), "greek-athens");
  s = drop(handOver(s, "greek-figs"), "greek-figs");
  expect(slot(s).done).toBeUndefined();
  collect(drop(s, basket));
});

it("allows a different food at home but excludes drinks and unrelated places", () => {
  let s = choose(handOver(help(opening()), basket), demos);
  s = drop(handOver(s, "greek-water-jar"), "greek-water-jar");
  s = drop(handOver(standAt(s, "greek-athens"), "greek-figs"), "greek-figs");
  expect(slot(s).done).toBeUndefined();
  s = standAt(take(s, "greek-figs"), house);
  expect(focus(s)).toEqual([house, "greek-figs"]);
  collect(drop(s, "greek-figs"));
});

it("counts a shared supper and excludes a traveler eating alone", () => {
  let s = choose(handOver(help(opening()), basket), demos);
  const item = "greek-figs";
  for (const id of [demos, seller]) s.actors[id].trust.vale = 0;
  s = act(handOver(s, item), { kind: "eat", item, target: null });
  expect(slot(s).done).toBeUndefined();
  s.actors[demos].trust.vale = 1;
  s = act(handOver(s, item), { kind: "eat", item, target: demos });
  expect(s.log.findLast(e => e.verb === "eat").accepted).toBe(true);
  collect(s);
});
