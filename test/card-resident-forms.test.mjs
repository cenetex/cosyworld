import { afterEach, describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import {
  applyPackChoice,
  conditionsMet,
  entityActive,
  hub,
  packDefinition,
  packPeople,
  packPlaces,
  packThings,
} from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { newWant, levelFor } from "../v2/card-game/want.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { portrait as scenePortrait, residentPose } from "../v2/card-game/scene.mjs";
import { residentForm, settleForms } from "../v2/card-game/world/forms.mjs";
import { settleGuardShields } from "../v2/card-game/guard-shields.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";

const resident = "greek-rhapsode",
  pack = packPeople[resident].packId,
  home = "greek-sanctuary",
  later = "greek-palace";
const original = structuredClone(packPeople[resident]);
const choices = packDefinition(pack).choices,
  released = packDefinition(pack).release?.choices;
const restore = () => {
  if (released?.at(-1) === "test-bury-rhapsode") released.pop();
  for (const key of Object.keys(packPeople[resident]))
    delete packPeople[resident][key];
  Object.assign(packPeople[resident], structuredClone(original));
  const at = choices.findIndex((c) => c.id === "test-bury-rhapsode");
  if (at >= 0) choices.splice(at, 1);
};
const portrait = packPeople[resident].portrait;
const atLevel = (min) => [{ kind: "level", actor: resident, min }];
const author = (poses) =>
  Object.assign(packPeople[resident], { home, poses });
const banked = () => {
  const s = createWorld({ seed: 17 });
  s.actors.vale.place = "pond";
  const xp = [...Array(40).keys()].find((n) => levelFor(n) === 3);
  Object.assign(s.actors[resident], {
    place: home,
    xp,
    level: 2,
    want: newWant("place", "greek-well", 0),
  });
  return s;
};
const wait = (s) => {
  const result = play(s, legalActions(s).find((a) => a.kind === "wait"));
  expect(result.ok, result.error).toBe(true);
  return result.state;
};

describe("level-tier forms", () => {
  afterEach(restore);

  it("reads a resident's level against a tier or a number", () => {
    const s = banked();
    expect(conditionsMet(s, pack, atLevel(2), resident)).toBe(true);
    expect(conditionsMet(s, pack, atLevel(3), resident)).toBe(false);
    expect(conditionsMet(s, pack, [{ kind: "level", actor: resident, tier: "common" }])).toBe(true);
    expect(conditionsMet(s, pack, [{ kind: "level", actor: resident, tier: "rare" }])).toBe(false);
    expect(conditionsMet(s, pack, [{ kind: "fate", actor: resident, state: "alive" }])).toBe(true);
  });

  it("takes its form when the level lands at home, then walks to the form's home", () => {
    author([{ portrait, requires: atLevel(3), home: later, want: { kind: "place", target: later } }]);
    let s = banked();
    expect(residentForm(s, resident)).toBeNull();
    expect(homeOf(resident, s)).toBe(home);
    s = wait(s);
    expect(s.actors[resident]).toMatchObject({ level: 3, form: 0 });
    expect(homeOf(resident, s)).toBe(later);
    expect(s.actors[resident].want?.target).toBe(later);
    s = decodeSave(encodeSave(s));
    expect(residentForm(s, resident)?.home).toBe(later);
  });

  it("leaves a shade where a fated form dies, and a burial lays it to rest", () => {
    author([{ portrait, requires: atLevel(3), home, fate: "shade" }]);
    let s = banked();
    expect(residentPose(s, resident)).toBeNull();
    s = wait(s);
    expect(s.actors[resident].fate).toMatchObject({ state: "shade", place: home });
    expect(s.actors[resident].want).toBeNull();
    expect(residentPose(s, resident)?.fate).toBe("shade");
    for (let i = 0; i < 6; i++) s = wait(s);
    expect(s.actors[resident].place).toBe(home);
    expect(conditionsMet(s, pack, [{ kind: "fate", actor: resident, state: "shade" }])).toBe(true);
    choices.push({
      id: "test-bury-rhapsode",
      at: home,
      subject: resident,
      on: "talk",
      requires: [{ kind: "fate", actor: resident, state: "shade" }],
      effects: [{ kind: "bury", actor: resident }],
    });
    released?.push("test-bury-rhapsode");
    s.actors.vale.place = home;
    applyPackChoice(s, { packId: pack, choiceId: "test-bury-rhapsode", actor: "vale" }, { mode: "talk" });
    expect(s.actors[resident].fate.state).toBe("grave");
    expect(entityActive(s, resident)).toBe(false);
  });

  it("accepts forms, the level and fate conditions and the bury effect, and refuses bad ones", () => {
    const definition = structuredClone(packDefinition(pack));
    const problems = () =>
      packProblems(definition, hub, Object.keys(packPlaces), Object.keys(packThings)).filter((p) =>
        /rhapsode|test-/u.test(p),
      );
    const person = definition.avatars[resident];
    person.poses = [
      { portrait: person.portrait, requires: atLevel(3), home: later, senses: ["blind"], seed: "A blind singer." },
      { portrait: person.portrait, requires: [{ kind: "level", actor: resident, tier: "epic" }], home, fate: "shade" },
    ];
    definition.choices.push({
      id: "test-bury",
      at: home,
      subject: resident,
      on: "talk",
      requires: [{ kind: "fate", actor: resident, state: "shade" }],
      effects: [{ kind: "bury", actor: resident }],
    });
    expect(problems()).toEqual([]);
    person.poses[1] = { portrait: person.portrait, requires: atLevel(3), fate: "shade" };
    expect(problems().length).toBeGreaterThan(0);
    person.poses[1] = { portrait: person.portrait, at: home, home };
    expect(problems().length).toBeGreaterThan(0);
    person.poses[1] = { portrait: person.portrait, requires: [{ kind: "level", actor: resident, min: 3, tier: "rare" }] };
    expect(problems().length).toBeGreaterThan(0);
  });
});

it("shows blind Oedipus only once his form holds, and in exile at Colonus", () => {
  const oedipus = "greek-colonus-keeper";
  const at = (s, id, level) => {
    s.actors[id].level = rankOf(level);
    settleForms(s, () => {});
    return s;
  };
  let s = at(createWorld({ seed: 17, packScopes: { "greek-drama": "full" } }), oedipus, 7);
  s.actors.vale.place = "pond";
  expect(scenePortrait(oedipus, null, s)).toBe(`./${packPeople[oedipus].portrait}`);

  s.items["greek-household-token"].holder = oedipus;
  settleForms(s, () => {});
  at(s, "greek-tiresias", 6);
  s.actors["greek-story-euripides-phoenician-women-first"].fate = { state: "shade", place: "greek-jocasta-rooms", turn: s.turn };
  settleGuardShields(s);
  at(s, oedipus, 10);
  expect(residentForm(s, oedipus)).toBeNull();
  expect(scenePortrait(oedipus, null, s)).toBe(`./${packPeople[oedipus].portrait}`);

  at(s, oedipus, 11);
  expect(residentForm(s, oedipus).senses).toEqual(["blind"]);
  if (s.actors[oedipus].place === "greek-colonus") s.actors[oedipus].place = "greek-oedipus-court";
  expect(scenePortrait(oedipus, null, s)).toBe("./assets/greek-drama/oedipus-blind.webp");

  s.actors[oedipus].place = "greek-colonus";
  s = decodeSave(encodeSave(s));
  expect(scenePortrait(oedipus, null, s)).toBe("./assets/greek-drama/oedipus-exile.webp");
  expect(residentForm(s, oedipus)).toMatchObject({ home: "greek-colonus", senses: ["blind"] });
});
