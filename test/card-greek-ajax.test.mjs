import { describe, expect, it } from "vitest";
import { encodeSave, exits, legalActions, play } from "../v2/card-game/world.mjs";
import { reload } from "./helpers/play.mjs";
import { standAside } from "./helpers/greek-gate.mjs";
import {
  entityActive,
  packDefinition,
} from "../v2/card-game/pack-registry.mjs";
import { knowsFact } from "../v2/card-game/knowledge.mjs";
import { recitalPoem } from "../v2/card-game/pack-recital.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import {
  narrativeContext,
  applyGeneratedText,
} from "../v2/card-game/narrative.mjs";
import { greekStart, playGreek as playOpenDoor } from "./helpers/open-door.mjs";
import { greekTravelTargets, trailNeedsDaylight } from "./helpers/greek-travel.mjs";
import { learnLane } from "../v2/card-game/pack-transport.mjs";
import {
  AJAX_RESIDENT_WAIT,
  ajaxStart,
  ajaxCamp,
  ajaxShieldKeeper,
  ajaxPlea,
  ajaxGrave,
  ajaxAccount,
  ajaxBuried,
  ajaxJourney,
  ajaxChoice,
  ajaxTalk,
  ajaxMove,
  ajaxState,
  waitBeside,
} from "./helpers/greek-ajax.mjs";

const pack = packDefinition("greek-drama");
const campLane = "greek-trojan-camp-lane";
const ditchPath = "greek-road-ditch-path";
const graveRite = (world) => legalActions(world).find((a) => a.kind === "bury" && a.target === "greek-ajax")?.choiceId;
// A deed is a committed pack choice: its receipt turn and its actor.
const deed = (world, choice) => ({
  turn: ajaxState(world).receipts[`greek-ajax-${choice}`],
  actorId: world.log.find((e) => e.choiceId === `greek-ajax-${choice}`)
    ?.actorId,
});
const buried = (world) => ajaxState(world).flags["greek-ajax-buried"];
const verses = (world) =>
  recitalPoem(world, pack).stanzas.filter((v) =>
    v.id.startsWith("greek-ajax-"),
  );

function shieldDelivered() {
  let world = ajaxShieldKeeper(ajaxCamp());
  world = playOpenDoor(world, "take", { item: "greek-ajax-shield" });
  world = ajaxMove(world, "greek-ajax-household");
  return ajaxMove(ajaxChoice(world, "deliver-shield"), "greek-greek-camp");
}

describe("Earth Beside the Ships", () => {
  it.each([
    ["opening", greekStart],
    ["full", ajaxStart],
  ])(
    "opens the landing with a lasting ship invitation in %s scope",
    (scope, start) => {
      const harbor = ajaxMove(start(), "greek-harbor");
      expect(ajaxState(harbor).scope).toBe(scope);
      expect(
        ajaxState(harbor).receipts["greek-ajax-invitation"],
      ).toBeUndefined();
      expect(entityActive(harbor, "greek-ajax-landing")).toBe(false);
      expect(entityActive(harbor, campLane)).toBe(false);
      expect(entityActive(harbor, "greek-ajax-teucer")).toBe(false);
      expect(exits(harbor, "greek-troy").includes("greek-greek-camp")).toBe(scope === "full");
      expect(exits(harbor, "greek-greek-camp")).not.toContain("greek-ajax-landing");
      expect(exits(harbor, "greek-greek-camp")).not.toContain(campLane);
      expect(exits(harbor, "greek-ship")).not.toContain("greek-ajax-landing");
      expect(exits(harbor, "greek-scylla")).not.toContain("greek-ajax-landing");
      expect(legalActions(harbor).filter((a) => a.kind === "choose")).toEqual(
        [],
      );
      const world = ajaxChoice(harbor, "invitation");
      expect(ajaxState(world).choices["greek-ajax-frame"]).toBe(
        "trojan-after-ajax",
      );
      const saved = reload(world);
      expect(entityActive(saved, "greek-ajax-landing")).toBe(true);
      expect(entityActive(saved, campLane)).toBe(true);
      expect(exits(saved, "greek-troy")).toContain("greek-greek-camp");
      expect(exits(world, "greek-harbor")).not.toContain("greek-road-north");
      expect(exits(world, "greek-ship")).not.toContain("greek-ajax-landing");
      expect(exits(world, "greek-scylla")).toContain("greek-ajax-landing");
      const talkedAgain = playOpenDoor(world, "talk", {
        target: "greek-shipmaster",
      });
      expect(ajaxState(talkedAgain).receipts["greek-ajax-invitation"]).toBe(
        world.turn,
      );
      expect(world.transports["greek-scylla"].dock).toBe("greek-pagasae");
    },
  );
  it.each(["public", "household", "appeal"])(
    "brings the %s burial home through the ship and source conversations",
    (route) => {
      const world = ajaxJourney(route);
      expect(world.actors.vale.place).toBe("greek-courtyard");
      expect(world.transports["greek-scylla"].dock).toBe("greek-pagasae");
      expect(ajaxState(world).flags).toMatchObject({
        "greek-ajax-open": true,
        "greek-ajax-buried": true,
        "greek-ajax-returned": true,
      });
      expect(ajaxState(world).choices).toMatchObject({
        "greek-ajax-route": route,
        "greek-ajax-ending": route,
        "greek-ajax-return": route,
      });
      expect(world.items["greek-ajax-tools"].holder).toBe("greek-ajax-grave");
      const shield = world.items["greek-ajax-shield"].holder;
      if (shield !== "greek-ajax-household") {
        expect(shield).not.toBe("greek-ajax-grave");
        expect(world.actors[shield]).toBeUndefined();
      }
      expect(world.usedUp).toContain("greek-shelter-blanket");
      for (const choice of [
        "deliver-shield",
        "deliver-plea",
        `bury-${route}`,
        `return-${route}`,
      ])
        expect(Number.isSafeInteger(deed(world, choice).turn)).toBe(true);
      expect(knowsFact(world, "vale", "greek-ajax-plea")).toBe(true);
      expect(knowsFact(world, "vale", `greek-ajax-account-${route}`)).toBe(
        true,
      );
      expect(verses(world).map((v) => v.id)).toEqual([
        "greek-ajax-deliver-shield",
        "greek-ajax-deliver-plea",
        `greek-ajax-bury-${route}`,
        `greek-ajax-return-${route}`,
      ]);
      expect(legalActions(world).filter((a) => a.kind === "choose")).toEqual(
        [],
      );
      expect(verses(playOpenDoor(world, "wait"))).toEqual(verses(world));
    },
  );
  it("lets Tecmessa welcome the traveler after the household burial", () => {
    const home = ajaxMove(ajaxBuried("household"), "greek-ajax-household");
    const welcomed = ajaxChoice(home, "household-receives-traveler");
    expect(welcomed.actors["greek-ajax-tecmessa"].trust.vale).toBe(2);
    expect(welcomed.items["greek-ajax-tecmessa-water"]).toBeUndefined();
  });

  it("keeps the appeal open through a saved vigil, witness, and prepared grave", () => {
    let world = ajaxGrave("appeal", false);
    expect(buried(world)).toBeUndefined();
    expect(graveRite(world)).toBe("greek-ajax-bury");
    const before = encodeSave(world);
    world = reload(world);
    expect(encodeSave(world)).toBe(before);
    world = ajaxMove(world, "greek-greek-camp");
    world = ajaxChoice(world, "witness-appeal");
    expect(buried(world)).toBeUndefined();
    expect(ajaxState(world).flags["greek-ajax-buried"]).toBeUndefined();
    world = ajaxMove(reload(world), "greek-ajax-grave");
    expect(graveRite(world)).toBe("greek-ajax-bury-appeal");
    world = ajaxChoice(world, "bury-appeal");
    expect(deed(world, "bury-appeal").turn).toBe(world.turn);
    expect(verses(world).at(-1).id).toBe("greek-ajax-bury-appeal");
  });

  it("commits each of the seven testimony and record choices after its speaker's line", () => {
    const talkIds = [
      "learn-shield-teucer",
      "learn-shield-odysseus",
      "learn-shield-tecmessa",
      "hear-plea",
      "record-public",
      "record-household",
      "record-appeal",
    ].map((id) => `greek-ajax-${id}`);
    for (const id of talkIds)
      expect(pack.choices.find((c) => c.id === id).on).toBe("talk");
    expect(
      pack.choices.filter(
        (c) => c.workId === "sophocles-ajax" && !c.archived && c.on === undefined,
      ),
    ).toEqual([]);
    const chooses = (w) => legalActions(w).filter((a) => a.kind === "choose");
    const talkTo = (world, target, topic) => {
      expect(chooses(world)).toEqual([]);
      const next = ajaxTalk(world, `greek-ajax-${topic}`, { target });
      expect(chooses(next)).toEqual([]);
      return next;
    };
    const camp = ajaxCamp();
    for (const [speaker, place] of [
      ["teucer", "greek-greek-camp"],
      ["odysseus", "greek-greek-camp"],
      ["tecmessa", "greek-ajax-household"],
    ]) {
      const world = talkTo(
        ajaxMove(camp, place),
        speaker === "odysseus" ? "greek-odysseus" : `greek-ajax-${speaker}`,
        `shield-${speaker}`,
      );
      expect(
        ajaxState(world).receipts[`greek-ajax-learn-shield-${speaker}`],
      ).toBe(world.turn);
      expect(ajaxState(world).flags["greek-ajax-shield-keeper-heard"]).toBe(
        true,
      );
    }
    // Teucer's Talk commits the plea, then the signed record for each route.
    let world = ajaxMove(shieldDelivered(), "greek-greek-camp");
    world = talkTo(world, "greek-ajax-teucer", "plea");
    expect(ajaxState(world).receipts["greek-ajax-hear-plea"]).toBe(world.turn);
    expect(ajaxState(world).flags["greek-ajax-plea-heard"]).toBe(true);
    for (const route of ["public", "household", "appeal"]) {
      let signed = ajaxMove(ajaxBuried(route), "greek-greek-camp");
      signed = talkTo(signed, "greek-ajax-teucer", `account-${route}`);
      expect(ajaxState(signed).receipts[`greek-ajax-record-${route}`]).toBe(
        signed.turn,
      );
      expect(ajaxState(signed).flags["greek-ajax-account-ready"]).toBe(true);
    }
  });
  it("requires the actual cloth and tools when the burial is performed", () => {
    let world = ajaxGrave();
    world = playOpenDoor(world, "take", { item: "greek-shelter-blanket" });
    expect(graveRite(world)).toBe("greek-ajax-bury-public");
    world = playOpenDoor(world, "wait");
    expect(buried(world)).toBeUndefined();
    world = playOpenDoor(world, "drop", {
      item: "greek-shelter-blanket",
      target: "greek-ajax-grave",
    });
    world = playOpenDoor(world, "take", { item: "greek-ajax-tools" });
    expect(graveRite(world)).toBe("greek-ajax-bury-public");
    world = playOpenDoor(world, "drop", {
      item: "greek-ajax-tools",
      target: "greek-ajax-grave",
    });
    expect(graveRite(world)).toBe("greek-ajax-bury-public");
  });
  it("records the exact plea on Talk before any optional narration", () => {
    let world = waitBeside(shieldDelivered(), "greek-ajax-teucer");
    const topic = pack.topics.find(({ id }) => id === "greek-ajax-plea");
    expect(world.items["greek-ajax-plea"]).toBeUndefined();
    const talk = legalActions(world).find(
      (a) => a.kind === "talk" && a.target === "greek-ajax-teucer",
    );
    world = play(world, talk).state;
    const talked = world.log.findLast((e) => e.verb === "talk");
    expect(talked).toMatchObject({ actorId: "vale", targetId: topic.speaker, locationId: topic.at });
    expect(talked.exchanged).toContainEqual({ from: topic.speaker, to: "vale",
      cards: [expect.objectContaining({ kind: "topic", factId: topic.id, fresh: true })] });
    expect(world.log.some((e) => e.disclosedFactId === topic.id || e.text === topic.text)).toBe(false);
    expect(world.knowledge.known.vale[topic.id]).toMatchObject({
      kind: "heard", teller: topic.speaker, eventSeq: talked.seq,
    });
    expect(world.packs[pack.id].receipts[topic.choiceId]).toBe(world.turn);

    const context = narrativeContext(world, talk);
    expect(context.disclosures?.some(({ factId }) => factId === topic.id)).toBeFalsy();
    expect(context.outcome.card).toMatchObject({
      kind: "talk",
      target: "greek-ajax-teucer",
    });
    const response = {
      revision: context.revision,
      model: "fixture",
      entries: context.entities.map(({ id }) => ({
        id,
        text: id === topic.speaker ? "The tide is turning." : "I am here.",
      })),
    };
    const narrated = applyGeneratedText(world, context, response);
    expect(knowsFact(narrated, "vale", topic.id)).toBe(true);
    expect(narrated.knowledge).toEqual(world.knowledge);
    expect(ajaxState(narrated).receipts[topic.choiceId]).toBe(world.turn);
    expect(knowsFact(narrated, "vale", "greek-ajax-plea")).toBe(true);
  });
  it("walks through Camp Lane in both directions between the main camp, tent and grave", () => {
    const camp = "greek-greek-camp";
    const landing = "greek-ajax-landing";
    const tent = "greek-ajax-household";
    const grave = "greek-ajax-grave";
    const world = ajaxCamp();
    expect(exits(world, camp).sort()).toEqual(
      ["greek-troy", landing, ditchPath].sort(),
    );
    expect(exits(world, landing)).toContain(camp);
    expect(pack.places[tent].name).toContain("Household");
    const walk = (at, target) => playOpenDoor(at, "move", { target });
    const atLane = walk(walk(world, ditchPath), campLane);
    expect(exits(atLane, campLane).sort()).toEqual([ditchPath, tent, grave].sort());
    for (const place of [tent, grave]) {
      const atSite = walk(atLane, place);
      expect(atSite.actors.vale.place).toBe(place);
      expect(exits(atSite, place)).toEqual([campLane]);
      expect(walk(walk(walk(atSite, campLane), ditchPath), camp).actors.vale.place).toBe(camp);
    }
  });
});

describe("shared Ajax testimony", () => {
  it("lets a second carrier learn Teucer's account and carry it to Dione", () => {
    const original = ajaxAccount("public");
    let world = dispatchShared({
      op: "create",
      save: encodeSave(original),
    }).world;
    world.actors.mara.place = "greek-ajax-landing";
    // Mara sailed in before the fixture starts; her port chart reflects that trip.
    learnLane(world, "mara", "greek-pagasae", "greek-lemnos");
    const claimed = ["vale", "mara"];
    const request = (op, actor, fields = {}) => {
      const result = dispatchShared({
        op,
        world,
        actor,
        claimed,
        present: claimed,
        ...fields,
      });
      expect(result.ok, result.error).toBe(true);
      world = result.world;
      return result;
    };
    const available = (actor, kind, fields = {}) =>
      request("view", actor).actions.find(
        (a) =>
          a.kind === kind &&
          Object.entries(fields).every(([k, v]) => a[k] === v),
      );
    const act = (actor, kind, fields = {}) => {
      standAside(world, kind, fields, actor);
      while (kind === "move" && trailNeedsDaylight(world, fields.target, actor)) {
        request("play", actor, { action: available(actor, "wait") });
        standAside(world, kind, fields, actor);
      }
      const action = available(actor, kind, fields);
      expect(action, `${actor} ${kind} ${JSON.stringify(fields)}`).toBeTruthy();
      return request("play", actor, { action });
    };
    act("mara", "move", { target: "greek-greek-camp" });
    expect(knowsFact(world, "mara", "greek-ajax-account-public")).toBe(false);
    const receipt = ajaxState(world).receipts["greek-ajax-record-public"];
    // The signed record survives loss of the facts from the shared cache.
    delete world.knowledge.facts["greek-ajax-account-public"];
    for (const known of Object.values(world.knowledge.known))
      delete known["greek-ajax-account-public"];
    const teucer = { target: "greek-ajax-teucer" };
    for (const topic of ["greek-ajax-plea", "greek-ajax-account-public"]) {
      for (let n = 0; n < AJAX_RESIDENT_WAIT && !available("mara", "talk", teucer); n++)
        act("mara", "wait");
      const { events } = act("mara", "talk", teucer);
      const cards = events.flatMap((e) => e.exchanged ?? [])
        .filter((e) => e.from === "greek-ajax-teucer" && e.to === "mara").flatMap((e) => e.cards);
      expect(cards).toContainEqual(expect.objectContaining({ kind: "topic", factId: topic, fresh: true }));
      expect(events.some((e) => e.disclosedFactId === topic)).toBe(false);
    }
    expect(knowsFact(world, "mara", "greek-ajax-account-public")).toBe(true);
    expect(ajaxState(world).receipts["greek-ajax-record-public"]).toBe(receipt);
    act("mara", "move", { target: "greek-ajax-landing" });
    act("mara", "move", { target: "greek-scylla" });
    for (const target of ["greek-lemnos", "greek-pagasae"]) {
      act("mara", "course", { target });
      act("mara", "wait");
    }
    act("mara", "move", { target: "greek-pagasae" });
    for (const target of greekTravelTargets("greek-pagasae", "greek-courtyard"))
      act("mara", "move", { target });
    const dione = { target: "greek-baker" };
    for (let n = 0; n < AJAX_RESIDENT_WAIT && !available("mara", "talk", dione); n++)
      act("mara", "wait");
    act("mara", "talk", dione);
    expect(ajaxState(world).receipts["greek-ajax-return-public"]).toBe(
      world.turn,
    );
  });
});
