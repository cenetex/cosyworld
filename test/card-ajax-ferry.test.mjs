import { describe, expect, it } from "vitest";
import { actionCaption } from "../v2/card-game/beats.mjs";
import { availableCards, cardPlay, lockWords } from "../v2/card-game/cards.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { sceneCast } from "../v2/card-game/scene.mjs";
import { AJAX, AJAX_GRAVE } from "../v2/card-game/world/ajax-grave.mjs";
import { AETHER_DOOR, ASPHODEL, FAR_BANK, FARE, LANDING, aetherJourney, riverVoyages } from "../v2/card-game/world/aether.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

function paidGrave(gifts = {}) {
  const world = greekStart({ full: true });
  world.actors[AJAX].place = AJAX_GRAVE;
  world.actors[AJAX].fate = { state: "grave", place: AJAX_GRAVE, home: AJAX_GRAVE, turn: 0, buriedAt: 0 };
  world.actors.vale.place = LANDING;
  world.actors.vale.visited.push(LANDING);
  world.ajaxGrave = { fareBy: "vale", boarded: false, waterBy: null, breadBy: null, ...gifts };
  return world;
}

function playCard(world, id) {
  expect(availableCards(world)).toContain(id);
  const action = cardPlay(world, [id]).action;
  expect(action).toBeDefined();
  return act(world, { key: action.key });
}

describe("Ajax’s crossing and reunion", () => {
  lifeIn(false);

  it("reserves one seat for the mourner and preserves the physical fare and the free return", () => {
    let world = reload(paidGrave());
    expect(lockWords(world, FAR_BANK)).toBeNull();
    expect(riverVoyages(world, LANDING, "mara")).toEqual([]);
    expect(cardPlay(world, [FAR_BANK]).action.phase).toBe("reserved-ferry");
    const fareHolder = world.items[FARE].holder;
    world = reload(playCard(world, FAR_BANK));
    expect(world.ajaxGrave.boarded).toBe(true);
    expect(world.items[FARE].holder).toBe(fareHolder);
    world = playCard(world, LANDING);
    expect(cardPlay(world, [FAR_BANK]).action).toBeFalsy();
    world.items[FARE].holder = "vale";
    expect(cardPlay(world, [FAR_BANK]).action.phase).toBe("pay-ferry");
  });

  it.each([
    { waterBy: null, breadBy: null, gesture: true, words: ["dry lips"] },
    { waterBy: null, breadBy: "rue", gesture: true, words: ["loaf Rue left", "dry lips"] },
    { waterBy: "mara", breadBy: null, gesture: false, words: ["water Mara poured", "asks after his son"] },
    { waterBy: "mara", breadBy: "rue", gesture: false, words: ["water Mara poured", "loaf Rue left", "Did the boy get his breakfast?"] },
  ])("meets him under the olive with Water from $waterBy and Bread from $breadBy", ({ waterBy, breadBy, gesture, words }) => {
    let world = paidGrave({ waterBy, breadBy });
    for (const id of [FAR_BANK, AETHER_DOOR, ASPHODEL]) world = playCard(world, id);
    world = reload(world);
    expect(sceneCast(world)).toContain(AJAX);
    world = playCard(world, AJAX);
    const event = world.log.findLast(e => e.verb === "talk" && e.targetId === AJAX);
    expect(actionCaption(event, { viewer: "vale", here: ASPHODEL, world }).text).toContain(words[0]);
    const context = narrativeContext(world);
    expect(context.speakers).toContain(AJAX);
    const ghost = context.entities.find(e => e.id === AJAX);
    expect(ghost.expression ?? "speech").toBe(gesture ? "movement" : "speech");
    for (const word of words) {
      expect(event.text).toContain(word);
      expect(ghost.facts.join(" ")).toContain(word);
    }
    expect(context.outcome.avatars.find(a => a.id === AJAX).location).toBe(ASPHODEL);
    expect(world.actors[AJAX].place).toBe(AJAX_GRAVE);
  });

  it("keeps an unpaid shade out of Aether and deals the other dead around the reserved meadow", () => {
    const world = paidGrave({ fareBy: null });
    world.actors.ash.fate = { state: "grave" };
    expect(aetherJourney(world, "vale").stops.map(stop => stop.shade)).not.toContain(AJAX);
    world.ajaxGrave.fareBy = "rue";
    for (let turn = 0; turn < 8; turn++) {
      world.turn = turn;
      const stops = aetherJourney(world, "vale").stops;
      expect(stops[1]).toMatchObject({ room: ASPHODEL, shade: AJAX });
      expect(stops.map(stop => stop.shade)).toContain("ash");
    }
  });
});
