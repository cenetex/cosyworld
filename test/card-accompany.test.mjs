import { describe, expect, it } from "vitest";
import {
  createWorld,
  play,
  legalActions,
  priorRefusal,
  matchingActions,
  accompanyDecision,
  encodeSave,
  decodeSave,
  holdChoice,
  itemPlace,
  rootHolder,
} from "../v2/card-game/world.mjs";
import {
  cardActions,
  cardPlay,
  invitationPartner,
  pairVerb,
  playLabel,
  settledChoice,
} from "../v2/card-game/cards.mjs";
import {
  narrativeContext,
  applyGeneratedText,
} from "../v2/card-game/narrative.mjs";
import { sceneScript } from "../v2/card-game/scene.mjs";
import { completedInvitation } from "../v2/card-game/hand-state.mjs";
import { profiles } from "../v2/card-game/memory.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { talkCard } from "../v2/card-game/rules.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { recordReaction } from "../v2/card-game/motives.mjs";
// Pip is at the station with Vale and wants to be at the pond.
function together() {
  const world = createWorld();
  world.actors.moth.place = "station";
  world.items.lamp.holder = "vale";
  holdChoice(world, "vale", { item: "lamp", revision: world.revision });
  world.actors.moth.want = { kind: "place", target: "pond", since: 0, refusals: 0 };
  return world;
}
// Pip's quest is the cloth the keeper holds at the pond, not anything Vale carries.
const wantsCloth = (world) => {
  world.items.cloth.holder = "keeper";
  world.actors.keeper.place = "pond";
  world.actors.keeper.want = null;
  world.actors.moth.want = { kind: "item", target: "cloth", since: 0, refusals: 0 };
  return world;
};
const wantsLamp = (world) => {
  world.actors.moth.want = { kind: "item", target: "lamp", since: 0, refusals: 0 };
  return world;
};
function request(world, avatar, destination) {
  const { action } = cardPlay(world, [avatar, destination]);
  expect(action).toMatchObject({
    kind: "accompany",
    target: avatar,
    destination,
  });
  const result = play(world, action, world.revision);
  expect(result.ok).toBe(true);
  return result.state;
}
const reply = (world) => world.log.findLast((e) => e.verb === "accompany");
const wait = (world) => play(world, legalActions(world)[0]).state;

describe("accompany card requests", () => {
  it("retires only the played pair on arrival, never a new choice or a dialogue refresh", () => {
    const world = together(), to = "behind-station", pair = ["moth", to];
    const refused = request(world, ...pair);
    expect(completedInvitation(world, refused, "vale", pair)).toBe(false);
    world.actors.moth.want.target = to;
    const arrived = request(world, ...pair);
    expect(completedInvitation(world, arrived, "vale", pair)).toBe(true);
    expect(completedInvitation(world, arrived, "vale", [to, "moth"])).toBe(true);
    for (const choice of [[to], ["moth"], ["lamp", to], ["keeper", to], ["moth", "station"]])
      expect(completedInvitation(world, arrived, "vale", choice)).toBe(false);
    expect(completedInvitation(world, arrived, "moth", pair)).toBe(false);
    const spoken = structuredClone(arrived);
    spoken.log.push({ seq: ++spoken.eventSeq, kind: "dialogue", actorId: "moth", generated: true });
    expect(completedInvitation(world, spoken, "vale", pair)).toBe(true);
    expect(completedInvitation(arrived, spoken, "vale", pair)).toBe(false);
    const solo = play(world, cardPlay(world, [to]).action).state;
    expect(completedInvitation(world, solo, "vale", pair)).toBe(false);
  });
  it("reminds the player of a disclosed trip when pairing Pip with the current station", () => {
    const world = together(), to = "behind-station";
    world.actors.moth.want.target = to;
    const cards = ["moth", "station"], visible = () => true;
    expect(cardActions(world, cards, visible).hint).toBe("Pip has a card for you.");
    learnTold(world, "moth", "vale");
    const reminder = { actions: [], hint: "Bring Pip to Behind the Station" };
    expect(cardActions(world, cards, visible)).toEqual(reminder);
    expect(cardActions(world, ["station", "moth"], visible)).toEqual(reminder);
    expect(cardActions(world, cards, id => id !== to).hint).not.toContain("Behind the Station");
    expect(cardActions(world, ["moth", to], visible).actions[0]).toMatchObject({ kind: "accompany", destination: to });
    world.actors.moth.sleeping = { since: 0, place: "station", until: 4 };
    expect(cardActions(world, cards, visible)).toEqual({ actions: [], hint: "Pip is asleep" });
  });
  it("forgets the disclosed destination on an old refusal when Pip changes his mind", () => {
    const start = together();
    start.actors.moth.want.target = "behind-station";
    learnTold(start, "moth", "vale");
    const world = request(start, "moth", "pond");
    const invite = cardPlay(world, ["moth", "pond"]).action;
    expect(reply(world).wantId).toBe("behind-station");
    expect(priorRefusal(world, "vale", invite)).toBe("Pip wants to be at Behind the Station.");
    world.actors.moth.want.target = "attic";
    expect(priorRefusal(world, "vale", invite)).toBe("Pip wants something else.");
  });
  it("reopens a refused invitation to Pip's requested place during a truce", () => {
    const start = together(), to = "behind-station";
    start.peaceUntil.moth = start.turn + 3;
    const refused = request(start, "moth", to);
    expect(reply(refused).accepted).toBe(false);
    refused.actors.moth.want.target = to;
    learnTold(refused, "moth", "vale");
    const world = decodeSave(encodeSave(refused));
    const invite = cardPlay(world, [to, "moth"]).action;
    expect(priorRefusal(world, "vale", invite)).toBe("");
    expect(pairVerb(world, ["moth"], to, () => true)).toBe("Invite");
    const arrived = request(world, "moth", to);
    expect(reply(arrived).accepted).toBe(true);
    expect(arrived.actors.vale.place).toBe(to);
    expect(arrived.actors.moth.place).toBe(to);
    expect(arrived.peaceUntil.moth).toBe(start.peaceUntil.moth);

    recordReaction(world, { kind: "snuff", actor: "vale", item: "lamp" }, ["moth"], false, reply(world));
    expect(priorRefusal(world, "vale", invite)).toBe("Pip holds a grudge.");
    expect(cardActions(world, ["station", "moth"], () => true).hint).not.toContain("Bring Pip");
    expect(reply(request(world, "moth", to))).toMatchObject({ accepted: false, reason: "grudge" });
  });
  it("previews either card order freely and keeps each destination distinct", () => {
    const world = together(),
      before = encodeSave(world);
    const trip = cardPlay(world, ["moth", "pond"]).action;
    expect(cardPlay(world, ["pond", "moth"]).action).toEqual(trip);
    expect(matchingActions(world, ["moth", "pond"])).toEqual([trip]);
    expect(playLabel(trip)).toBe("Invite Pip along");
    expect(trip.text).toContain("asks Pip to accompany");
    expect(cardPlay(world, ["moth", "attic"]).action).toBeNull();
    accompanyDecision(world, "vale", "moth", "pond");
    expect(encodeSave(world)).toBe(before);
    expect(cardPlay(world, ["vale", "pond"]).action.kind).toBe("move");
    expect(cardPlay(world, ["vale", "station"]).action.kind).toBe("wait");
    expect(cardPlay(world, ["moth", "station"]).action).toBeUndefined();
    expect(legalActions(world).some((a) => a.kind === "talk" && a.target === "moth")).toBe(true);
  });
  it("keeps a sleeping resident's invitation blocked instead of showing Travel or Talk", () => {
    const world = together();
    world.actors.moth.sleeping = { since: 0, place: "station", until: 4 };
    const cards = ["moth", "pond"];
    expect(settledChoice(world, cards, "pond")).toEqual(cards);
    expect(cardActions(world, cards)).toEqual({
      actions: [],
      hint: "Pip is asleep",
    });
    expect(talkCard(world, "vale", "moth")).toEqual({ state: "locked", lock: "Asleep" });
    expect(legalActions(world).some((a) => a.kind === "talk" && a.target === "moth")).toBe(false);
    expect(cardPlay(world, ["pond"]).action?.kind).toBe("move");
  });
  it("unlocks the Silver Resident's explicit invitation when the Keystone is returned", () => {
    let world = createWorld({ opening: true, seed: 17 });
    const resident = "elysium-resident",
      room = "elysium-void-001";
    const spiral = "elysium-gold-spiral",
      keystone = "elysium-keystone",
      wayfinder = "elysium-wayfinder";
    holdChoice(world, "vale", { item: null, revision: world.revision });
    const act = (...cards) => {
      const { action, hint } = cardPlay(world, cards);
      expect(action, hint).toBeTruthy();
      const result = play(world, action, world.revision);
      expect(result.ok, result.error).toBe(true);
      world = result.state;
    };
    act("pond");
    world.items[wayfinder].holder = "pond";
    act(wayfinder);
    world.turn = world.revision = DAYLIGHT_TURNS;
    act(room);
    expect(cardActions(world, [resident, "elysium-keystone-ledge"])).toEqual({
      actions: [],
      hint: "The Silver Resident stays here",
    });
    const talk = legalActions(world).find((a) => a.kind === "talk" && a.target === resident);
    expect(talk).toBeTruthy();
    world = play(world, talk, world.revision).state;
    act("elysium-keystone-ledge");
    act(keystone);
    act(room);
    act(keystone, room);

    expect(cardPlay(world, [spiral]).action?.kind).toBe("move");
    expect(world.items[wayfinder].holder).toBe("vale");
    expect(invitationPartner(world, [wayfinder, resident], spiral)).toBe(
      resident,
    );
    expect(invitationPartner(world, [wayfinder, spiral], resident)).toBe(spiral);
    expect(invitationPartner(world, [wayfinder, resident], room)).toBeUndefined();
    const invite = cardPlay(world, [resident, spiral]).action;
    expect(invite).toMatchObject({
      kind: "accompany",
      target: resident,
      destination: spiral,
    });
    expect(playLabel(invite)).toBe("Invite the Silver Resident along");
    const legacy = structuredClone(world);
    legacy.actors.vale.companion = resident;
    expect(cardPlay(legacy, [spiral, resident]).action).toEqual(invite);
    act(resident, spiral);
    expect(world.actors[resident].place).toBe(spiral);
    expect(reply(world)).toMatchObject({ accepted: true });
  });
  it("takes one shared trip toward its want while the other avatar acts", () => {
    const start = together(),
      before = encodeSave(start);
    const world = request(start, "moth", "pond");
    expect(world.turn).toBe(1);
    expect(world.revision).toBe(start.revision + 1);
    expect(world.actors.vale.place).toBe("pond");
    expect(world.actors.moth.place).toBe("pond");
    expect(world.actors.keeper.place).toBe("station");
    expect(world.items.lamp.holder).toBe("vale");
    expect(world.items.cloth.holder).toBe("moth");
    expect(reply(world)).toMatchObject({
      accepted: true,
      destinationId: "pond",
      fromLocationId: "station",
    });
    expect(
      world.log.filter(
        (e) =>
          e.turn === 1 &&
          e.kind === "action" &&
          e.actorId === "moth" &&
          !e.dream,
      ),
    ).toHaveLength(0);
    expect(encodeSave(start)).toBe(before);
  });
  it("declines an unrelated trip and asks a trusted friend for the wanted item next turn", () => {
    const start = wantsCloth(together());
    start.actors.moth.trust.keeper = start.actors.keeper.trust.moth = 1;
    start.actors.vale.place = start.actors.moth.place = "pond";
    start.items.lamp.lit = true;
    const world = request(start, "moth", "attic");
    expect(reply(world).accepted).toBe(false);
    expect(reply(world).reason).toBe("wants-something-else");
    expect(world.actors.vale.place).toBe("pond");
    expect(world.actors.moth.place).toBe("pond");
    const next = wait(world);
    expect(
      next.log.some(
        (e) =>
          e.turn === 2 &&
          e.actorId === "moth" &&
          e.verb === "ask" &&
          e.itemId === "cloth",
      ),
    ).toBe(true);
    expect(next.items.cloth.holder).toBe("moth");
  });
  it("asks to collect a wanted item here before leaving it behind", () => {
    const start = wantsLamp(together());
    holdChoice(start, "vale", { item: null, revision: start.revision });
    start.items.lamp.holder = "station";
    const world = request(start, "moth", "behind-station");
    expect(reply(world).accepted).toBe(false);
    expect(world.items.lamp.holder).toBe("station");
    expect(wait(world).items.lamp.holder).toBe("moth");
  });
  it("joins a trip toward a distant wanted item", () => {
    const start = wantsLamp(together());
    start.actors.vale.place = start.actors.moth.place = "pond";
    start.items.lamp.holder = "station";
    const world = request(start, "moth", "station");
    expect(reply(world).accepted).toBe(true);
    expect(wait(world).items.lamp.holder).toBe("moth");
  });
  it("crosses an open reflection with both inventories and spends one room of fuel", () => {
    // The lamp shining on the shore opens the pond's way back (#1600).
    const start = together();
    start.actors.vale.place = start.actors.moth.place = "pond";
    start.actors.moth.want.target = "attic";
    start.actors.vale.heldItem = "lamp";
    Object.assign(start.items.lamp, {
      lit: true, fuel: 12, fuelRooms: 3, fuelPlace: "pond", fuelVisit: true,
    });
    start.items.bell.holder = "moth";
    start.items.cloth.holder = "bell";
    const world = request(start, "moth", "attic");
    expect(world.actors.vale.crossed).toBe(1);
    expect(world.actors.moth.crossed).toBe(1);
    expect(world.items.lamp).toMatchObject({
      fuelRooms: 2, fuel: 8, fuelPlace: "attic", lit: true,
    });
    expect(rootHolder(world, "cloth")).toBe("moth");
    expect(itemPlace(world, "cloth")).toBe("attic");
    expect(decodeSave(encodeSave(world))).toEqual(world);
    expect(request(decodeSave(encodeSave(start)), "moth", "attic")).toEqual(
      world,
    );
  });
  it("uses present avatars and open paths, and checks stale or forged requests", () => {
    const start = together(),
      action = cardPlay(start, ["moth", "pond"]).action;
    const later = wait(start),
      before = encodeSave(later);
    expect(play(later, action, start.revision).ok).toBe(false);
    expect(play(later, { ...action, key: action.key + ":forged" }).ok).toBe(
      false,
    );
    expect(encodeSave(later)).toBe(before);
    const closed = together();
    closed.actors.vale.place = closed.actors.moth.place = "attic";
    closed.items.lamp.lit = true;
    expect(cardPlay(closed, ["moth", "pond"]).action?.kind).not.toBe("accompany");
    expect(cardPlay(createWorld(), ["moth", "pond"]).action).toBeFalsy();
    const agreed = request(start, "moth", "pond");
    for (const patch of [
      { accepted: "yes" },
      { destinationId: "elsewhere" },
      { actorId: null },
      { targetId: "lamp" },
      { locationId: "station" },
    ]) {
      const broken = structuredClone(agreed);
      Object.assign(reply(broken), patch);
      expect(() => decodeSave(JSON.stringify(broken))).toThrow();
    }
  });
  it("offers no trip while a standoff locks the room", () => {
    const start = together();
    const threat = legalActions(start).find(
      (a) => a.kind === "threaten" && a.target === "moth",
    );
    const standoff = play(start, threat).state;
    expect(standoff.standoffs).toHaveLength(1);
    expect(legalActions(standoff).some((a) => a.kind === "accompany")).toBe(
      false,
    );
  });
  it("gives the model the recorded refusal even after an earlier promise", () => {
    const start = wantsCloth(together());
    start.actors.vale.place = start.actors.moth.place = "pond";
    start.items.lamp.lit = true;
    const world = request(start, "moth", "attic");
    world.memories.moth.text = "I will go with you.";
    const context = narrativeContext(world);
    expect(context.action).toContain("Pip declines the trip");
    // A refusal is the refuser's occasion alone.
    expect(context.occasion).toBe("refused");
    expect(context.speakers).toEqual(["moth"]);
    for (const id of ["vale", "moth"]) {
      const entity = context.entities.find((e) => e.id === id);
      expect(entity.facts[0]).toContain(
        "Pip declined Vale's invitation to Mirror attic",
      );
      expect(entity.facts.length).toBeLessThanOrEqual(16);
      expect(entity.facts.every((fact) => fact.length <= 240)).toBe(true);
    }
    expect(context.entities.find((e) => e.id === "moth").previous).toContain(
      "will go",
    );
  });
  it("generates both speakers from the agreed result and exports the joint trip", () => {
    const world = request(together(), "moth", "pond");
    const context = narrativeContext(world);
    expect(context.location).toBe("pond");
    // The companion speaks on arrival, and so does Vale, who met Pip's want.
    expect(context.occasion).toBe("companion");
    expect(context.speakers).toEqual(["vale", "moth"]);
    expect(context.action).toContain("Pip agrees");
    expect(context.entities.find((e) => e.id === "moth").facts.join("\n")).toContain(
      "Pip agreed to Vale's invitation to Black pond",
    );
    const next = applyGeneratedText(world, context, {
      revision: world.revision,
      model: "fixture-model",
      entries: context.entities.map(({ id }) => ({
        id,
        text: `${profiles[id].name} recalls the joint trip.`,
      })),
    });
    expect(
      next.log
        .filter((e) => e.generated && e.turn === next.turn && e.actorId)
        .map((e) => e.actorId),
    ).toEqual(["vale", "moth"]);
    expect(
      sceneScript(next).beats.find((e) => e.verb === "accompany"),
    ).toMatchObject({
      targetId: "moth",
      destinationId: "pond",
      accepted: true,
      performance: { pose: "walk" },
    });
    expect(decodeSave(encodeSave(next))).toEqual(next);
  });
});
