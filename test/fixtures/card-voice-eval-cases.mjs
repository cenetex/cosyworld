// Voice-context eval scenes (#1537): every narrative-contract case, plus a
// scripted conversation that builds real table history through the rules,
// the save's memories and the browser request builder. Rust's voice eval
// reads these to measure prompt sections; no model is called.
// Scripted for a cast that walks on at once (rules 132); dwell is held off.
import "../helpers/no-dwell.mjs";
import { createWorld, legalActions, play } from "../../v2/card-game/world.mjs";
import { newWant } from "../../v2/card-game/want.mjs";
import { gateGuardIds } from "../../v2/card-game/gate-presence.mjs";
import { enableMotives } from "../../v2/card-game/motives.mjs";
import {
  narrativeContext,
  applyGeneratedText,
  voicesNobody,
} from "../../v2/card-game/narrative.mjs";
import {
  narrativeContractCases,
  playCard,
} from "./card-narrative-contexts.mjs";
import { atticOpening, selectLamp } from "./card-attic-opening.mjs";
import { sailTo } from "../helpers/voyage.mjs";

// Recorded lines, one per speaker and turn, standing in for model replies.
const recorded = {
  vale: [
    "Pip, what are you hoping to find out here?",
    "I could carry the lamp for you a while.",
    "The keeper looks tired tonight.",
    "Tell me again what the pond wants.",
    "I'll stay close until the light returns.",
    "Do you still want the lamp?",
  ],
  moth: [
    "I only want to see the far shore by lamplight.",
    "The lamp would help, if you trust me with it.",
    "He always looks tired. It's the oil.",
    "It wants quiet. Mostly it wants quiet.",
    "Then stay. I like company in the dark.",
    "More than anything, yes.",
  ],
  keeper: [
    "Mind the oil, both of you.",
    "I've kept this station longer than the lamp has burned.",
    "Tired is a kind word for it.",
    "The pond keeps its own counsel.",
    "Light returns when it returns.",
    "Ask her yourself, traveller.",
  ],
};

function step(world, kind, target, turnIndex) {
  const action = legalActions(world).find(
    (candidate) =>
      candidate.kind === kind && (!target || candidate.target === target),
  );
  if (!action) throw new Error(`Missing eval action: ${kind} ${target}`);
  const result = play(world, action);
  if (!result.ok) throw new Error(`Rejected eval action: ${kind}`);
  const context = narrativeContext(result.state);
  const entries = context.entities.map(({ id }) => ({
    id,
    text: recorded[id]?.[turnIndex % recorded[id].length] ?? "Quiet.",
  }));
  return {
    context,
    // This turn's recorded lines: a Talk's target answers the actor's line.
    lines: Object.fromEntries(entries.map(({ id, text }) => [id, text])),
    world: applyGeneratedText(result.state, context, {
      revision: context.revision,
      model: "voice-eval-fixture",
      entries,
    }),
  };
}

/** A station conversation: Vale talks with Pip turn after turn. */
function freshWantTalk(world, target) {
  const known = world.knowledge?.known?.vale;
  if (!known) return;
  for (const id of Object.keys(known))
    if (id.startsWith(`quest:${target}:`)) delete known[id];
}

export function stationConversation(turns = 6) {
  let world = enableMotives(createWorld());
  world.actors.moth.place = "station";
  world.actors.keeper.place = "station";
  world.items.lamp.holder = "vale";
  world.items.oil.holder = "keeper";
  const cases = [];
  for (let i = 0; i < turns; i++) {
    const kind = i % 3 === 2 ? "wait" : "talk";
    if (kind === "talk") freshWantTalk(world, "moth");
    const next = step(world, kind, kind === "talk" ? "moth" : null, i);
    cases.push({
      name: `station talk ${i + 1}`,
      context: next.context,
      lines: next.lines,
    });
    world = next.world;
  }
  return cases;
}

/** A return visit (#2078): Vale talks with Pip, threatens Pip over the
 * Black cloth, and after the fight and a quiet spell talks with Pip again. */
export function returnVisit() {
  const { before, world } = beforeReturn();
  freshWantTalk(world, "moth");
  const after = step(world, "talk", "moth", 3);
  return [
    {
      name: "return visit before",
      context: before.context,
      lines: before.lines,
    },
    { name: "return visit after", context: after.context, lines: after.lines },
    ...pondVisit(world),
  ];
}

// The same pair talking again at the pond, where "Recent talk here" is
// empty, so the last words between them show under "Between us".
function pondVisit(world) {
  world = step(world, "accompany", "moth", 4).world;
  // Returning the cloth repairs Pip's grudge. Vale can then lead with the lamp.
  world = selectLamp(playCard(world, "give", "cloth", "moth"), "lamp");
  const trip = legalActions(world).find(
    (a) => a.kind === "accompany" && a.target === "moth" && a.destination === "pond",
  );
  if (!trip) throw new Error("Missing lamplit trip with Pip");
  world = play(world, trip).state;
  if (world.actors.vale.place !== "pond" || world.actors.moth.place !== "pond")
    throw new Error("Vale and Pip did not reach the pond together");
  freshWantTalk(world, "moth");
  const talk = step(world, "talk", "moth", 5);
  return [
    { name: "return visit pond", context: talk.context, lines: talk.lines },
  ];
}

// The world just after the return Talk is played.
export function returnVisitWorld() {
  const { world } = beforeReturn();
  freshWantTalk(world, "moth");
  const action = legalActions(world).find(
    (a) => a.kind === "talk" && a.target === "moth",
  );
  return play(world, action).state;
}

function beforeReturn() {
  let world = enableMotives(createWorld());
  world.actors.moth.want = newWant("item", "lamp", world.turn);
  world.actors.moth.place = "station";
  world.actors.keeper.place = "station";
  world.items.lamp.holder = "vale";
  world.items.oil.holder = "keeper";
  // This pair remembers a gift. Pip wants the lamp itself, outside the standing trade for a lit one.
  delete world.actors.moth.want.lit;
  const before = step(world, "talk", "moth", 0);
  world = step(before.world, "threaten", "moth", 1).world;
  const talks = (w) => {
    const ready = structuredClone(w);
    freshWantTalk(ready, "moth");
    return legalActions(ready).some((a) => a.kind === "talk" && a.target === "moth");
  };
  for (let i = 0; i < 10 && !talks(world); i++)
    world = step(world, "wait", null, 2).world;
  for (let i = 0; i < 8; i++) world = step(world, "wait", null, 2).world;
  return { before, world };
}

// Two scenes from .dev where a character answered its own context back as
// "you" (2026-11-03): Myrto at the harbor beside Vale (who holds the black
// cloth and the uncovered Lamp) and Pip, and Dione, who wants the
// Olive Oil that Vale carries.
export function assistantRoleScenes() {
  let world = selectLamp(enableMotives(atticOpening()));
  world = selectLamp(playCard(world, "move", null, "pond"), "lamp");
  world.items.cloth.holder = "vale";
  world = selectLamp(playCard(world, "drop", "lamp"), "cloth");
  world = sailTo(playCard(world, "move", null, "greek-ship"), "greek-harbor");
  world.actors.moth.place = "greek-harbor";
  // Pip sees Vale holding the lamp and asks for it at the harbor.
  world.items.lamp.holder = "vale";
  world = selectLamp(world, "lamp");
  world.actors.moth.want = { kind: "item", target: "lamp", lit: true, since: world.turn, refusals: 2 };
  const harbor = (kind, target, i) => step(world, kind, target, i).context;
  // The remaining voice cases concern their own speakers, not Pip's lamp pursuit.
  const onward = selectLamp(world);
  Object.assign(onward.actors.moth, { want: null, content: true, metTurn: onward.turn });
  const road = playCard(onward, "move", null, "greek-road-thebes");
  const bakery = playCard(road, "move", null, "greek-courtyard");
  bakery.actors["greek-creon"].place = "greek-courtyard";
  bakery.actors["greek-ismene"].place = "greek-sanctuary";
  bakery.items["greek-oil-flask"].holder = "vale";
  bakery.items["greek-household-token"].holder = "greek-sanctuary";
  bakery.actors["greek-baker"].want = {
    kind: "item",
    target: "greek-oil-flask",
    since: bakery.turn,
    refusals: 0,
  };
  bakery.actors["greek-baker"].trust.vale = 1;
  const dione = step(bakery, "talk", "greek-baker", 0);
  // Antigone at the city gate, who read back "Vale and Antigone are both at
  // Theban City Gate".
  const gate = playCard(road, "move", null, "greek-courtyard");
  const antigone = playCard(gate, "move", null, "greek-gate");
  const shore = enableMotives(createWorld());
  shore.items.cloth.holder = "vale";
  shore.items.lamp.holder = "vale";
  shore.actors.vale.heldItem = "lamp";
  const pond = step(shore, "move", "pond", 0).world;
  return [
    {
      name: "Black pond wait",
      context: step(playCard(shore, "move", null, "pond"), "wait", null, 0)
        .context,
    },
    {
      name: "Black pond talk",
      context: step(pond, "talk", "moth", 0).context,
      lines: { vale: "The pond is very still tonight, Pip." },
    },
    { name: "harbor wait with Myrto", context: harbor("wait", null, 0) },
    {
      name: "harbor talk with Myrto",
      context: harbor("talk", "greek-shipmaster", 1),
      lines: { vale: "Are you sailing tonight?" },
    },
    {
      name: "Dione wants the Olive Oil",
      context: dione.context,
      lines: { vale: "Good evening, Dione. What are you baking?" },
    },
    {
      name: "Antigone at the gate",
      context: step(antigone, "talk", "greek-antigone", 0).context,
      lines: { vale: "Antigone? What are you doing out here?" },
    },
    {
      name: "Dione waits for the Olive Oil",
      context: step(dione.world, "wait", null, 2).context,
    },
  ].map(({ name, context, lines = {} }) => ({ name, context, lines }));
}

// Perception scenes (P3): a crowded place, a return visit after a change,
// a want that points through an exit, and a moment alone.
export function perceptionScenes() {
  const crowd = enableMotives(createWorld());
  for (const id of ["wittgenstein", "baudrillard"])
    crowd.actors[id].want = null;
  crowd.actors.keeper.want = { kind: "item", target: "bell", since: crowd.turn, refusals: 0 };
  for (const id of ["moth", "keeper", "wittgenstein"]) crowd.actors[id].place = "station";
  for (const id of ["bell", "oil", "cloth"]) crowd.items[id].holder = "station";
  crowd.items.lamp.holder = "vale";
  // The keeper wants the pond, one path away.
  const pull = enableMotives(createWorld());
  pull.actors.keeper.place = "station";
  pull.items.lamp.holder = "keeper";
  pull.actors.keeper.heldItem = "lamp";
  pull.actors.keeper.want = {
    kind: "place",
    target: "pond",
    since: pull.turn,
    refusals: 0,
  };
  // Vale returns to the same pond cast to notice the Bell.
  let back = enableMotives(createWorld());
  const lampWant = back.actors.moth.want;
  Object.assign(back.actors.moth, { place: "pond", want: null });
  for (const id of ["wittgenstein", "baudrillard"])
    back.actors[id].place = "station";
  back.items.lamp.holder = "vale";
  back.actors.vale.heldItem = "lamp";
  back = step(back, "move", "pond", 0).world;
  back = step(back, "move", "station", 0).world;
  back.items.bell.holder = "pond";
  back = playCard(back, "move", null, "pond");
  back.actors.moth.want = lampWant;
  const alone = structuredClone(back);
  for (const id of ["moth", "keeper", "wittgenstein", "baudrillard"])
    alone.actors[id].place = "greek-courtyard";
  return [
    {
      name: "P1 crowded station",
      context: step(crowd, "talk", "moth", 0).context,
      lines: { vale: "Busy tonight, isn't it?" },
    },
    {
      name: "P2 back at the pond",
      context: step(back, "talk", "moth", 0).context,
      lines: { vale: "Did you ring that bell?" },
    },
    {
      name: "P3 the pond pulls",
      context: step(pull, "talk", "keeper", 0).context,
      lines: { vale: "You look restless tonight." },
    },
    {
      name: "P4 alone at the pond",
      context: step(alone, "wait", null, 0).context,
    },
  ].map(({ name, context, lines = {} }) => ({ name, context, lines }));
}

// The Theban City Gate shut with its guard, then open while guards are away.
// Each speaker hears the way as the rules have it.
export function gateScenes() {
  let world = selectLamp(enableMotives(atticOpening()));
  world = selectLamp(playCard(world, "move", null, "pond"), "lamp");
  world.items.cloth.holder = "vale";
  world = selectLamp(playCard(world, "drop", "lamp"), "cloth");
  world = sailTo(playCard(world, "move", null, "greek-ship"), "greek-harbor");
  const court = playCard(
    playCard(world, "move", null, "greek-road-thebes"),
    "move",
    null,
    "greek-courtyard",
  );
  const opened = structuredClone(court);
  for (const id of gateGuardIds()) opened.actors[id].place = "greek-harbor";
  const open = playCard(opened, "move", null, "greek-gate");
  return [
    {
      name: "gate shut",
      context: step(playCard(court, "move", null, "greek-gate"), "talk", "greek-guard", 0).context,
      lines: { vale: "Will you open the gate for us?" },
    },
    { name: "gate open", context: step(open, "wait", null, 0).context, lines: {} },
  ];
}

// A silent play (Light, Put down, Take, ...) sends no voice request, so only
// scenes that voice someone are measured.
export function voiceEvalCases() {
  return [
    ...narrativeContractCases().map(({ name, context }) => ({
      name,
      context,
      lines: {},
    })),
    ...stationConversation(),
    ...returnVisit(),
    ...assistantRoleScenes(),
    ...perceptionScenes(),
    ...gateScenes(),
  ].filter(({ context }) => !voicesNobody(context));
}
