import { describe, expect, it } from "vitest";
import {
  entityActive,
  packTalkChoice,
} from "../v2/card-game/pack-registry.mjs";
import {
  decodeSave,
  encodeSave,
  legalActions,
} from "../v2/card-game/world.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const pack = "greek-drama";
const account = "greek-atreid-account";
const heard = "greek-story-aeschylus-eumenides-heard";
const outcome = "greek-story-aeschylus-eumenides-outcome";
const athena = "greek-story-aeschylus-eumenides-first";
const fury = "greek-story-aeschylus-eumenides-second";
const ballot = "greek-story-aeschylus-eumenides-object";
const place = "greek-areopagus";
const file = "greek-areopagus-file-atreid-evidence";
const admit = "greek-areopagus-admit-atreid-witnesses";
const choices = (t) => t.s.packs[pack].choices;
const receipts = (t) => t.s.packs[pack].receipts;
const hasFileAction = (t) =>
  legalActions(t.s).some((a) => a.kind === "choose" && a.choiceId === file);

function goToCourt(t = traveler(greekStart())) {
  return t
    .move("courtyard", "well")
    .take("water-jar")
    .move("courtyard")
    .give("water-jar", "baker")
    .act("ask", { item: "greek-household-token" })
    .move("sanctuary")
    .give("household-token", "ismene")
    .walkWith("ismene", "palace")
    .talk("creon")
    .move("gate")
    .waitFor("guard")
    .give("creon-writ", "guard")
    .move("battlefield", "cithaeron", "eleusis", "athens", "acropolis", place);
}

function openAccount(keeper, spot, choice) {
  return traveler(greekStart())
    .move("harbor", "argolid-road")
    .move(spot)
    .waitFor(keeper)
    .act("choose", { choiceId: `greek-atreid-${choice}` })
    .move("argolid-road");
}

describe("Aeschylean household evidence at the Areopagus", () => {
  it("opens the ordinary hearing independently of any Atreid account", () => {
    const court = goToCourt();
    expect(entityActive(court.s, fury)).toBe(true);
    court.talk(athena);
    expect(choices(court)[account]).toBeUndefined();
    expect(hasFileAction(court)).toBe(false);
    court.take(ballot).give(ballot, athena);
    expect(choices(court)[outcome]).toBe("first");
    expect(court.s.usedUp).toContain(ballot);
    court.talk(athena);
    expect(court.s.log.findLast((e) => e.verb === "talk" && e.actorId === "vale").text).toBe(
      "Athena cast her stone for Orestes and the Areopagus declared him acquitted.",
    );
    expect(receipts(court)[file]).toBeUndefined();
  });

  it("files what Electra told and secures witness space before the ballot", () => {
    const source = openAccount("ismene", "sanctuary", "aeschylus")
      .move("argos-tomb")
      .talk("electra-aeschylus");
    const court = goToCourt(source);
    expect(choices(court)[account]).toBe("aeschylus");
    expect(hasFileAction(court)).toBe(true);
    expect(packTalkChoice(court.s, { actor: "vale", target: fury })).toBeNull();

    court.act("choose", { choiceId: file });
    expect(receipts(court)[file]).toBe(court.s.turn);
    expect(court.s.packs[pack].flags[heard]).toBeUndefined();
    expect(choices(court)[outcome]).toBeUndefined();
    expect(hasFileAction(court)).toBe(false);

    expect(packTalkChoice(court.s, { actor: "vale", target: fury })?.choiceId).toBe(admit);
    court.talk(fury);
    expect(receipts(court)[admit]).toBe(court.s.turn);
    expect(choices(court)[outcome]).toBeUndefined();
    expect(court.s.items["greek-areopagus-waiting-water"]).toBeUndefined();
    expect(court.s.actors[fury].trust.vale).toBe(2);
    court.talk(athena);
    court.take(ballot).give(ballot, fury);
    const world = decodeSave(encodeSave(court.s));
    expect(world.packs[pack].choices[outcome]).toBe("second");
    expect(world.packs[pack].receipts[admit]).toBe(receipts(court)[admit]);
  });

  it("admits a traveler who saw Cassandra's palace outcome", () => {
    const stem = "greek-story-aeschylus-agamemnon";
    const source = openAccount("ismene", "sanctuary", "aeschylus")
      .move("argos-tomb", "argos-palace")
      .talk(`${stem}-first`)
      .take(`${stem}-object`)
      .give(`${stem}-object`, `${stem}-second`);
    expect(source.s.packs[pack].choices[`${stem}-outcome`]).toBe("second");

    const court = goToCourt(source);
    expect(hasFileAction(court)).toBe(true);
    court.act("choose", { choiceId: file });
    expect(receipts(court)[file]).toBe(court.s.turn);
    expect(court.s.packs[pack].flags[heard]).toBeUndefined();
    expect(choices(court)[outcome]).toBeUndefined();
  });

  it("files from Electra's account before either local scene opens", () => {
    const source = openAccount("ismene", "sanctuary", "aeschylus")
      .move("argos-tomb")
      .talk("electra-aeschylus");
    const court = goToCourt(source).act("choose", { choiceId: file });
    const { flags } = court.s.packs[pack];
    expect(flags["greek-atreid-heard-aeschylus"]).toBe(true);
    expect(choices(court)["greek-atreid-response"]).toBeUndefined();
    expect(flags[heard]).toBeUndefined();
    expect(receipts(court)[file]).toBe(court.s.turn);
    court.talk(fury);
    expect(receipts(court)[admit]).toBe(court.s.turn);
    expect(choices(court)[outcome]).toBeUndefined();
  });

  it("keeps the rival palace Electra's account outside this filing", () => {
    const source = openAccount("creon", "palace", "sophocles")
      .move("mycenae-palace")
      .talk("electra-sophocles");
    const court = goToCourt(source).talk(athena);
    expect(choices(court)[account]).toBe("sophocles");
    expect(hasFileAction(court)).toBe(false);
  });
});
