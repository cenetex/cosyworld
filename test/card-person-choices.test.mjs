import { describe, expect, it } from "vitest";
import { exits } from "../v2/card-game/world.mjs";
import {
  anchored,
  choiceAt,
  crossings,
  entityActive,
  packDefinitions,
  packIdOf,
  packPeople,
  packTalkChoice,
} from "../v2/card-game/pack-registry.mjs";
import { rangeOf } from "../v2/card-game/resident-home.mjs";
import { equipTrailLamp } from "./helpers/greek-travel.mjs";
import { lifeWorld } from "./helpers/world-life.mjs";

const choices = packDefinitions.flatMap((pack) =>
  (pack.choices || []).map((c) => ({ pack, c })),
);
const talkTo = (s, target) =>
  packTalkChoice(s, { kind: "talk", actor: "vale", target });

describe("a choice about a person plays where that person is", () => {
  it("follows a roaming person away from home", () => {
    const s = lifeWorld();
    const found = choices.find(
      ({ pack, c }) =>
        pack.id === "greek-drama" &&
        c.on === "talk" &&
        !c.requires?.length &&
        !(pack.topics || []).some((t) => t.choiceId === c.id) &&
        packPeople[c.subject]?.home === c.at &&
        rangeOf(s, c.subject) === Infinity &&
        entityActive(s, c.subject) &&
        exits(s, c.at, "vale").some((p) => entityActive(s, p)),
    );
    expect(found).toBeTruthy();
    const { c } = found;
    const away = exits(s, c.at, "vale").find((p) => entityActive(s, p));
    s.actors[c.subject].place = away;
    s.actors.vale.place = away;
    expect(choiceAt(s, c)).toBe(away);
    expect(talkTo(s, c.subject)?.choiceId).toBe(c.id);
    s.actors[c.subject].place = c.at;
    expect(choiceAt(s, c)).toBe(c.at);
    expect(talkTo(s, c.subject)?.choiceId).not.toBe(c.id);
  });

  it("keeps a choice bound to another place, and a play on its stage", () => {
    const s = lifeWorld();
    const elsewhere = choices.find(
      ({ c }) =>
        c.on === "talk" &&
        packPeople[c.subject] &&
        packPeople[c.subject].home !== c.at,
    ).c;
    s.actors[elsewhere.subject].place = packPeople[elsewhere.subject].home;
    expect(choiceAt(s, elsewhere)).toBe(elsewhere.at);
    const staged = choices.find(
      ({ c }) =>
        c.on === "talk" &&
        packPeople[c.subject]?.anchored?.while &&
        anchored(c.subject, s) &&
        packPeople[c.subject].home === c.at,
    ).c;
    s.actors[staged.subject].place = "greek-harbor";
    expect(choiceAt(s, staged)).toBe(staged.at);
  });

  it("lets an aftermath invitation follow its speaker once the stage anchor releases", () => {
    const s = lifeWorld();
    const { c } = choices.find(
      ({ c }) => c.id === "greek-acharnae-hear-quay-invitation",
    );
    const away = exits(s, c.at, "vale").find((p) => entityActive(s, p));
    expect(away).toBeTruthy();
    s.actors[c.subject].place = away;
    s.actors.vale.place = away;
    expect(choiceAt(s, c)).toBe(c.at);
    s.packs["greek-drama"].flags["greek-story-aristophanes-acharnians-heard"] = true;
    s.packs["greek-drama"].choices["greek-story-aristophanes-acharnians-outcome"] = "second";
    expect(choiceAt(s, c)).toBe(away);
    expect(talkTo(s, c.subject)?.choiceId).toBe(c.id);
  });
});

describe("roamers cross pack borders", () => {
  it("lets a roaming resident take an open crossing out of its pack", () => {
    const s = lifeWorld();
    const roamerOf = (pack) =>
      Object.keys(packPeople).find(
        (id) =>
          packPeople[id].packId === pack &&
          entityActive(s, id) &&
          rangeOf(s, id) === Infinity,
      );
    const crossing = crossings.find(
      (c) =>
        c.travelers === "any" &&
        !c.transport &&
        !c.requires?.length &&
        packIdOf(c.from) &&
        packIdOf(c.to) !== packIdOf(c.from) &&
        entityActive(s, c.from) &&
        roamerOf(packIdOf(c.from)),
    );
    expect(crossing).toBeTruthy();
    s.crossings[crossing.id].discovered = true;
    const walker = roamerOf(packIdOf(crossing.from));
    s.actors[walker].place = crossing.from;
    equipTrailLamp(s, walker);
    expect(exits(s, crossing.from, walker)).toContain(crossing.to);
  });
});
