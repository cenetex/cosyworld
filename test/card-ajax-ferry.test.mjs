import { describe, expect, it } from "vitest";
import { actionCaption } from "../v2/card-game/beats.mjs";
import { availableCards, cardPlay, lockWords } from "../v2/card-game/cards.mjs";
import { applyGeneratedText, narrativeContext } from "../v2/card-game/narrative.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { sceneCast } from "../v2/card-game/scene.mjs";
import { legalActions } from "../v2/card-game/world.mjs";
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

const talkWith = (world, id) =>
  legalActions(world).find((a) => a.kind === "talk" && a.target === id);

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
    { waterBy: null, breadBy: null },
    { waterBy: null, breadBy: "rue" },
    { waterBy: "mara", breadBy: null },
    { waterBy: "mara", breadBy: "rue" },
  ])("generates Ajax’s response with Water from $waterBy and Bread from $breadBy", ({ waterBy, breadBy }) => {
    let world = paidGrave({ waterBy, breadBy });
    for (const id of [FAR_BANK, AETHER_DOOR, ASPHODEL]) world = playCard(world, id);
    world = reload(world);
    expect(sceneCast(world)).toContain(AJAX);
    world = act(world, { key: talkWith(world, AJAX).key });
    const event = world.log.findLast(e => e.verb === "talk" && e.targetId === AJAX);
    expect(event.text).toBe("Vale talks with Ajax.");
    const caption = actionCaption(event, { viewer: "vale", here: ASPHODEL, world });
    if (waterBy) expect(caption).toBeNull();
    else expect(caption.text).toBe("Ajax gestures to Vale.");
    expect(world.log.some(e => e.generated && e.turn === world.turn && e.entityId === AJAX)).toBe(false);
    const context = narrativeContext(world);
    expect(context.speakers).toContain(AJAX);
    const ghost = context.entities.find(e => e.id === AJAX);
    expect(ghost.expression ?? "speech").toBe(waterBy ? "speech" : "movement");
    expect(ghost.facts.filter(fact => fact.endsWith("at Ajax’s grave."))).toEqual([
      "Vale offered Obols at Ajax’s grave.",
      ...(waterBy ? ["Mara offered Water at Ajax’s grave."] : []),
      ...(breadBy ? ["Rue offered Bread at Ajax’s grave."] : []),
    ]);
    expect(context.outcome.avatars.find(a => a.id === AJAX).location).toBe(ASPHODEL);
    const text = waterBy ? "I remember you." : "Ajax nods.";
    const response = { revision: context.revision, model: "test", entries: [{ id: AJAX, text }] };
    world = applyGeneratedText(world, context, response);
    expect(world.log.findLast(e => e.generated && e.entityId === AJAX)).toMatchObject({
      text, locationId: ASPHODEL, kind: waterBy ? "dialogue" : "narration", cast: expect.arrayContaining([AJAX]),
    });
    expect(world.actors[AJAX].place).toBe(AJAX_GRAVE);
  });

  it("publishes the shared reply only at the traveler’s own shade encounter", () => {
    let world = paidGrave({ waterBy: "mara" });
    for (const id of [FAR_BANK, AETHER_DOOR, ASPHODEL]) world = playCard(world, id);
    world.sharedVersion = 1;
    const seats = { actor: "vale", claimed: ["vale", "mara"], present: ["vale", "mara"] };
    const action = talkWith(world, AJAX);
    expect(action).toBeDefined();
    world = dispatchShared({ op: "play", world, ...seats, action }).world;
    const lines = [{ actorId: AJAX, text: "I remember you." }];
    const request = { op: "speech", world, ...seats, room: ASPHODEL, lines };
    expect(() => dispatchShared({ ...request, room: AJAX_GRAVE })).toThrow();
    expect(() => dispatchShared({ ...request, actor: "mara" })).toThrow();
    const published = dispatchShared(request);
    expect(published.lines[0]).toMatchObject({
      actorId: AJAX, text: lines[0].text, locationId: ASPHODEL, cast: expect.arrayContaining([AJAX, "vale"]),
    });
    expect(published.world.actors[AJAX].place).toBe(AJAX_GRAVE);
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
