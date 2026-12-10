import { expect, it } from "vitest";
import { knowsFact } from "../v2/card-game/knowledge.mjs";
import { packDefinition, packTalkChoice } from "../v2/card-game/pack-registry.mjs";
import { knowsLane } from "../v2/card-game/pack-transport.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { decodeSave, encodeSave, legalActions } from "../v2/card-game/world.mjs";
import { greekStart, landRoad, traveler } from "./helpers/open-door.mjs";
import { openGreekGate } from "./helpers/greek-gate.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const LINEN = "greek-shelter-blanket";
const ENTRUST = "greek-tauris-entrust-letter";
const ARGOS = "greek-argive-jury";
const ELECTRA = "greek-electra-aeschylus";
const DELIVERY = "greek-tauris-deliver-letter";
const LETTER = "greek-tauris-orestes-lived";
const TAURIS = "greek-tauris";
const IPHIGENIA = "greek-story-euripides-tauris-first";
const receipts = (t) => t.s.packs[PACK].receipts;

function sailWithDirections(t, speaker, destination, returnTo) {
  const from = t.s.actors.vale.place;
  expect(knowsLane(t.s, "vale", from, destination)).toBe(false);
  t.meetAt(speaker, from).talk(speaker);
  const fact = `lane:${from}>${destination}`;
  expect(knowsLane(t.s, "vale", from, destination)).toBe(true);
  expect(knowsFact(t.s, "vale", fact)).toBe(true);
  expect(t.s.knowledge.known.vale[fact]).toMatchObject({
    kind: "heard",
    teller: speaker,
  });
  t.move("scylla");
  const courses = legalActions(t.s)
    .filter(({ kind }) => kind === "course")
    .map(({ target }) => target);
  expect(new Set(courses)).toEqual(
    new Set(returnTo ? [destination, returnTo] : [destination]),
  );
  t.act("course", { target: destination })
    .act("wait")
    .act("move", { target: destination });
}

it("carries Iphigenia’s word from Tauris to Electra", () => {
  const t = landRoad(traveler(greekStart())).move("pagasae");
  sailWithDirections(t, "greek-pagasae-pilot", "greek-lemnos");
  sailWithDirections(
    t,
    "greek-story-sophocles-philoctetes-first",
    "greek-thrace",
    "greek-pagasae",
  );
  sailWithDirections(
    t,
    "greek-story-euripides-hecuba-first",
    "greek-tauris",
    "greek-lemnos",
  );
  const iphigenia = "greek-story-euripides-tauris-first";
  t.talk(iphigenia).s.items[LINEN].holder = "vale";
  t.give(LINEN, iphigenia);
  expect(t.s.items[LINEN].holder).toBe("greek-tauris");
  expect(packTalkChoice(t.s, { actor: "vale", target: iphigenia })?.choiceId).toBe(ENTRUST);
  t.talk(iphigenia);
  expect(receipts(t)[ENTRUST]).toBe(t.s.turn);
  expect(t.s.knowledge.known.vale[LETTER]).toMatchObject({ teller: iphigenia });
  const oldSave = structuredClone(t.s);
  delete oldSave.knowledge.facts[LETTER];
  for (const known of Object.values(oldSave.knowledge.known)) delete known[LETTER];
  const authored = packDefinition(PACK).choices.find((c) => c.id === ENTRUST);
  oldSave.log = oldSave.log.filter((e) => e.disclosedFactId !== LETTER);
  oldSave.log.findLast((e) => e.verb === "talk" && e.actorId === "vale").text = authored.text;
  oldSave.placeDialogue[TAURIS] = oldSave.placeDialogue[TAURIS]?.filter((e) => e.disclosedFactId !== LETTER) ?? [];
  expect(decodeSave(JSON.stringify(oldSave)).knowledge.known.vale[LETTER].teller).toBe(IPHIGENIA);
  expect(t.s.items[LINEN].holder).toBe("greek-tauris");

  t.move("scylla", "pagasae");
  openGreekGate(t.s);
  t.move("harbor", "argos-sanctuary", ARGOS);
  Object.assign(t.s.actors[ELECTRA], { place: ARGOS, level: 30, xp: 435 });
  const talk = { actor: "vale", target: ELECTRA };
  if (packTalkChoice(t.s, talk)?.choiceId !== DELIVERY) t.talk(ELECTRA);
  expect(packTalkChoice(t.s, talk)?.choiceId).toBe(DELIVERY);
  t.talk(ELECTRA);
  expect(receipts(t)[DELIVERY]).toBe(t.s.turn);
  expect(t.s.actors[ELECTRA].trust.vale).toBe(2);
  expect(
    t.s.packs[PACK].choices["greek-story-euripides-orestes-outcome"],
  ).toBeUndefined();
  expect(packTalkChoice(t.s, talk)?.choiceId).not.toBe(DELIVERY);
}, 60_000);


it("lets Mara carry Vale’s message while an uninformed traveler cannot deliver it", () => {
  const players = ["vale", "mara", "ash"];
  const start = greekStart();
  start.actors.vale.place = TAURIS;
  start.actors.vale.visited.push(TAURIS);
  const context = { claimed: players, present: players };
  let world = dispatchShared({ op: "create", save: encodeSave(start), ...context }).world;
  const travelTo = (actor, place) => {
    world.actors[actor].place = place;
    if (!world.actors[actor].visited.includes(place)) world.actors[actor].visited.push(place);
  };
  const act = (actor, kind, target) => {
    const request = { world, actor, ...context };
    const action = dispatchShared({ ...request, op: "view" }).actions.find(
      (a) => a.kind === kind && a.target === target && (kind !== "give" || a.item === LINEN),
    );
    expect(action, `${actor} can ${kind} with ${target}`).toBeDefined();
    const result = dispatchShared({ ...request, op: "play", action });
    expect(result.ok, result.error).toBe(true);
    world = decodeSave(encodeSave(result.world));
    expect(world).toBeTruthy();
  };

  act("vale", "talk", IPHIGENIA);
  world.items[LINEN].holder = "vale";
  act("vale", "give", IPHIGENIA);
  act("vale", "talk", IPHIGENIA);
  expect(world.knowledge.known.vale[LETTER].teller).toBe(IPHIGENIA);

  travelTo("ash", ARGOS);
  Object.assign(world.actors[ELECTRA], { place: ARGOS, level: 30, xp: 435 });
  expect(packTalkChoice(world, { actor: "ash", target: ELECTRA })?.choiceId).not.toBe(DELIVERY);
  act("ash", "talk", ELECTRA);
  expect(world.packs[PACK].receipts[DELIVERY]).toBeUndefined();

  travelTo("mara", TAURIS);
  act("vale", "talk", "mara");
  expect(world.knowledge.known.mara[LETTER].teller).toBe("vale");
  expect(knowsFact(world, "ash", LETTER)).toBe(false);
  travelTo("mara", ARGOS);
  act("mara", "talk", ELECTRA);
  expect(world.packs[PACK].receipts[DELIVERY]).toBe(world.turn);
  expect(world.knowledge.known[ELECTRA][LETTER].teller).toBe("mara");
  expect(world.log.findLast((e) => e.verb === "talk" && e.actorId === "mara")?.text).toMatch(/Electra thanks Mara/u);

  travelTo("vale", ARGOS);
  act("vale", "talk", ELECTRA);
  expect(world.log.findLast((e) => e.verb === "talk" && e.actorId === "vale")?.text).toMatch(/Mara brought her Iphigenia’s word/u);
}, 60_000);
