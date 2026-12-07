import { expect, it } from "vitest";
import { knowsFact } from "../v2/card-game/knowledge.mjs";
import { packTalkChoice } from "../v2/card-game/pack-registry.mjs";
import { knowsLane } from "../v2/card-game/pack-transport.mjs";
import { legalActions } from "../v2/card-game/world.mjs";
import { greekStart, landRoad, traveler } from "./helpers/open-door.mjs";
import { openGreekGate } from "./helpers/greek-gate.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const LINEN = "greek-shelter-blanket";
const ENTRUST = "greek-tauris-entrust-letter";
const ARGOS = "greek-argive-jury";
const ELECTRA = "greek-electra-aeschylus";
const DELIVERY = "greek-tauris-deliver-letter";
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
