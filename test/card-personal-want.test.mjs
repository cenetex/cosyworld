import { describe, expect, it } from "vitest";
import "./helpers/still-cast.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { createSleepSequence, dreamFallback, sleepPlan, sleepWake } from "../v2/card-game/sleep-presentation.mjs";
import { rest } from "./fixtures/card-rest.mjs";
import { reflectionContext, applySharedReflections } from "../v2/card-game/reflections.mjs";
import { dreamCard } from "../v2/card-game/world/arcana.mjs";
import { restAccomplishment } from "../v2/card-game/world/minor-quests.mjs";
import { recall } from "../v2/card-game/scene-cast.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import {
  personalInvalid, personalMet, personalWant, validPersonal,
} from "../v2/card-game/world/personal-want.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

const lab = "ruby-high-science-lab", home = "ruby-high-homeroom", library = "ruby-high-library";
const ravi = "ruby-high-ravi", sally = "ruby-high-sally-science";
const helped = { kind: "avatar", source: ravi, place: lab, turn: 0, actor: "vale" };
const carried = { kind: "item", source: "oil", place: "station", turn: 0, actor: "vale" };
const walk = target => ({ kind: "move", target, item: null });

function school() {
  const s = createWorld({ seed: 7 });
  s.crossings["station-ruby-high-courtyard"].discovered = true;
  s.actors.vale.place = home;
  s.actors.vale.visited.push(home, lab, library);
  return s;
}

function station() {
  const s = createWorld({ seed: 7 });
  s.actors.vale.place = "behind-station";
  s.actors.vale.visited.push("behind-station");
  s.items.oil.holder = "vale";
  return s;
}

describe("the personal card", () => {
  function returnFlashcards() {
    const lyra = "ruby-high-lyra", cards = "ruby-high-flashcards";
    const s = school();
    s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
    s.actors[lyra].trust.vale = 2;
    s.items[cards].holder = "vale";
    const heard = act(s, { kind: "talk", target: lyra });
    const offered = act(heard, { kind: "assist", target: lyra });
    return act(offered, { kind: "give", target: lyra, item: cards });
  }

  it("uses the same witnessed return in a dream and a reflection back at home", () => {
    const returned = reload(returnFlashcards());
    const { seq } = levelQuest(returned).receipts[0];
    const awake = reload(rest(returned, { dream: true }));
    const { deed, minor } = restAccomplishment(awake, "vale");
    expect(deed).toMatchObject({ seq, verb: "give" });
    expect(minor.suit).toBe("Scarf");
    expect(awake.actors.vale.glimpse.id).toBe("arcanum-17");
    const wake = sleepWake(awake, "vale");
    const offline = createSleepSequence({ plan: sleepPlan(wake), fallback: dreamFallback(awake, wake) });
    offline.failed();
    expect(offline.state().text).toContain("You give something to a stranger");
    expect(dreamFallback(awake, { ...wake, reading: true })).toBeNull();
    expect(recall(awake, "vale").some(e => e.seq === seq)).toBe(false);
    const memories = reflectionContext(awake).entities.find(e => e.id === "vale").memories;
    const evidence = memories.filter(m => m.kind === "event").map(m => m.seq);
    expect(evidence).toContain(seq);
    expect(restAccomplishment(awake, "mara")).toBeNull();
    const generated = structuredClone(awake);
    applySharedReflections(generated, [{ id: "vale", reflection: {
      thought: "I returned the cards.", persona: "I like to help.", dream: "I saw a star.", evidence,
    } }]);
    expect(reload(generated).memories.vale.reflections.at(-1).sources).toContainEqual({
      seq, turn: deed.turn, text: deed.text,
    });
    expect(generated.actors).toEqual(awake.actors);
    expect(restAccomplishment(awake, "vale", awake.turn + 1)).toBeNull();
    awake.actors.vale.arcana.spread = [{ card: "arcanum-17", face: "down" }];
    expect(dreamCard(awake, "vale")).not.toBe("arcanum-17");
    awake.placeMemory[home].find(e => e.seq === seq).witnesses = [];
    expect(restAccomplishment(awake, "vale")).toBeNull();
  });

  it("favours a bond earned by the traveler when equally meaningful returns compete", () => {
    const s = school();
    const trip = { kind: "route", source: library, place: library, turn: 1, actor: "vale" };
    const choices = [trip, { ...helped, turn: 2 }];
    s.actors[ravi].trust.vale = 3;
    expect(personalWant(s, "vale", choices).source).toBe(library);
    s.actors.vale.trust[ravi] = 2;
    expect(personalWant(s, "vale", choices).source).toBe(ravi);
  });

  it("remembers Lyra's Flashcards through a separate walk, then asks to meet her again", () => {
    const lyra = "ruby-high-lyra", helped = returnFlashcards();
    const walkBack = act(act(helped, walk(lab)), { kind: "assist", target: lab });
    const open = reload(act(act(walkBack, walk("ruby-high-greenhouse")), walk(lab)));
    const { personal, receipts } = levelQuest(open);
    expect(personal).toMatchObject({
      source: lyra, eventId: receipts[0].eventId,
      want: { kind: "person", target: lyra, step: { verb: "meet", at: home } },
    });
    expect(personal.reason).toMatch(/Lyra.*Flashcards/);
    const otherPlace = { ...personal.want, step: { verb: "meet", at: library } };
    expect(validPersonal(open, "vale", { ...personal, want: otherPlace })).toBe(false);
    const arrived = reload(act(open, walk(home)));
    expect(levelQuest(arrived)).toMatchObject({ phase: "personal", seals: 2, personal });
    const met = reload(act(arrived, { kind: "talk", target: lyra }));
    expect(levelQuest(met)).toMatchObject({ phase: "rest", seals: 2 });
  });

  it("saves a Bring after two seals and requires a new arrival with the same object", () => {
    const s = station();
    s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
    s.actors.moth.trust.vale = 1;
    s.items.lamp.holder = "vale";
    s.actors.vale.heldItem = "lamp";
    const help = act(s, { kind: "assist", target: "oil" });
    expect(narrativeContext(help).focus).toBe("oil");
    const carried = act(help, walk("station"));
    const away = act(carried, walk("behind-station"));
    const route = act(away, { kind: "assist", target: "behind-station" });
    expect(narrativeContext(route).scenery).toBe(true);
    const pond = act(act(route, walk("station")), walk("pond"));
    const open = reload(act(act(pond, walk("station")), walk("behind-station")));
    const { personal, receipts } = levelQuest(open);
    expect(personal).toMatchObject({
      source: "oil", eventId: receipts[0].eventId,
      want: { kind: "item", target: "oil", step: { verb: "bring", at: "station" } },
    });
    const arrived = reload(act(open, walk("station")));
    expect(levelQuest(arrived)).toMatchObject({ phase: "rest", seals: 2 });
  });

  it("follows a witnessed change over an earlier trip and keeps the chosen memory on the card", () => {
    const s = school();
    s.turn = s.revision = 3;
    s.actors.vale.arcMemory = [
      { id: "flask-ravi", place: lab, turn: 2, seq: 4 },
      { id: "flask-cards", place: home, turn: 3, seq: 6 },
    ];
    const trip = { kind: "route", source: library, place: library, turn: 1, actor: "vale" };
    const receipts = [trip, { ...helped, turn: 2 }];
    const goal = personalWant(s, "vale", receipts);
    expect(goal).toMatchObject({ source: ravi, revision: 3, turn: 2, want: { kind: "place", target: lab } });
    expect(goal.reason).toMatch(/Ravi.*Lab Flask/);
    expect(validPersonal(s, "vale", goal)).toBe(true);
    expect(personalWant(s, "vale", receipts.toReversed())).toEqual(goal);
    expect(personalWant(s, "vale", [trip, { ...helped, source: sally, turn: 2 }]).source).toBe(library);
    expect(personalWant(s, "vale", [trip, { ...helped, actor: "other", turn: 2 }]).source).toBe(library);
  });

  it("settles a Return only on a fresh entrance by the traveler", () => {
    const s = school();
    const goal = personalWant(s, "vale", [{ kind: "route", source: lab, place: lab, turn: 0 }]);
    const action = legal(s, walk(lab)), after = act(s, { key: action.key });
    expect(personalMet(s, after, "vale", goal, action)).toBe(true);
    expect(personalMet(s, after, "vale", goal, { ...action, actor: "other" })).toBe(false);
    expect(personalMet(s, after, "vale", { ...goal, revision: after.revision }, action)).toBe(false);
    expect(personalMet(s, after, "vale", goal, { ...action, kind: "wait" })).toBe(false);
    expect(personalMet(after, after, "vale", goal, action)).toBe(false);
  });

  it("requires a later conversation at the meeting place, not a passing encounter", () => {
    const s = school(), goal = personalWant(s, "vale", [helped]);
    expect(goal.want).toMatchObject({ kind: "person", target: ravi, step: { verb: "meet", at: lab } });
    expect(validPersonal(s, "vale", goal)).toBe(true);
    const action = legal(s, walk(lab)), arrival = act(s, { key: action.key });
    expect(personalMet(s, arrival, "vale", goal, action)).toBe(false);
    const talk = legal(arrival, { kind: "talk", target: ravi }), after = act(arrival, { key: talk.key });
    expect(personalMet(arrival, after, "vale", goal, talk)).toBe(true);
    expect(personalMet(arrival, after, "vale", goal, { ...talk, target: sally })).toBe(false);
  });

  it("recognizes an accepted invitation and preserves the meeting after a refusal", () => {
    const s = school();
    s.actors[ravi].place = home;
    s.actors[ravi].trust.vale = 2;
    const goal = personalWant(s, "vale", [helped]);
    expect(goal.want.kind).toBe("person");
    const invitation = legal(s, { kind: "accompany", target: ravi, destination: lab });
    const after = act(s, { key: invitation.key });
    expect(personalMet(s, after, "vale", goal, invitation)).toBe(true);
    s.actors[ravi].trust.vale = 0;
    s.items["ruby-high-lab-flask"].holder = library;
    const refused = act(s, { key: invitation.key });
    expect(refused.log.find(e => e.verb === "accompany").accepted).toBe(false);
    expect(personalMet(s, refused, "vale", goal, invitation)).toBe(false);
    expect(personalInvalid(refused, "vale", goal)).toBe(false);
    expect(personalWant(s, "vale", [helped]).want.kind).toBe("place");
  });

  it("requires custody of the selected instance before and after the journey", () => {
    const s = station(), goal = personalWant(s, "vale", [carried]);
    expect(goal.want).toMatchObject({ kind: "item", target: "oil", step: { verb: "bring", at: "station" } });
    expect(validPersonal(s, "vale", goal)).toBe(true);
    const action = legal(s, walk("station")), after = act(s, { key: action.key });
    expect(personalMet(s, after, "vale", goal, action)).toBe(true);
    after.items.oil.holder = "station";
    expect(personalMet(s, after, "vale", goal, action)).toBe(false);
    expect(personalInvalid(after, "vale", goal)).toBe(false);
    after.items.oil.holder = "vale";
    s.items.oil.holder = "station";
    expect(personalMet(s, after, "vale", goal, action)).toBe(false);
    expect(personalWant(s, "vale", [carried]).want.kind).toBe("place");
    s.gone = ["oil"];
    expect(personalInvalid(s, "vale", goal)).toBe(true);
    expect(personalWant(s, "vale", [carried])).toMatchObject({
      source: "oil", want: { kind: "place", target: "station" },
    });
  });

  it("waits for renewable stock and replaces a permanently departed companion", () => {
    const s = school(), goal = personalWant(s, "vale", [helped]);
    const cheese = "greek-agora-cheese";
    s.usedUp = [cheese];
    expect(personalInvalid(s, "vale", {
      want: { kind: "item", target: cheese, step: { verb: "bring", at: "greek-athens" } },
    })).toBe(false);
    s.actors[ravi].fate = { state: "grave" };
    expect(personalInvalid(s, "vale", goal)).toBe(true);
    expect(personalWant(s, "vale", [helped])).toMatchObject({
      source: ravi, want: { kind: "place", target: lab },
    });
  });

  it("keeps a stranded traveler blocked and lets a traveler at home rest", () => {
    const s = createWorld({ seed: 7 });
    // The Empty station is a sanctuary: Vale can rest at the start.
    expect(personalWant(s, "vale", [])).toMatchObject({ rest: true, source: "station" });
    // Behind it, knowing no sanctuary and with the attic dark, Vale is stranded.
    s.actors.vale.place = "behind-station";
    s.actors.vale.visited = ["behind-station"];
    expect(personalWant(s, "vale", [])).toBeNull();
    s.actors.vale.place = "attic";
    expect(personalWant(s, "vale", [])).toMatchObject({ rest: true, source: "attic" });
  });

  it("rejects malformed goals, future unlocks and substitutions for the person helped", () => {
    const s = school(), goal = personalWant(s, "vale", [helped]);
    const { want } = goal;
    for (const patch of [
      { revision: 1 }, { turn: 1 }, { eventId: "" }, { reason: "" }, { unknown: "data" },
      { want: { ...want, target: sally } }, { want: { ...want, since: 1 } },
      { want: { ...want, step: { verb: "meet", at: "nowhere" } } },
      { want: { ...want, step: { ...want.step, hidden: true } } },
    ]) expect(validPersonal(s, "vale", { ...goal, ...patch })).toBe(false);
  });
});
