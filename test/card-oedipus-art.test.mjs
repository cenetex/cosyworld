import { afterEach, describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { settleForms } from "../v2/card-game/world/forms.mjs";
import { settleGuardShields } from "../v2/card-game/guard-shields.mjs";
import { portrait } from "../v2/card-game/scene.mjs";
import { portraitFraming } from "../v2/card-game/portrait-facing.mjs";
import variants from "../v2/card-game/image-variants.json" with { type: "json" };
import {
  oedipusSleepArt,
  oedipusCombatArt,
  oedipusPoseAssets,
  oedipusCombatIdentities,
} from "../v2/card-game/oedipus-art.mjs";

const actor = "greek-colonus-keeper";
const path = (family, role) => `assets/greek-drama/oedipus-${family}-${role}.png`;
const previous = new Map(oedipusPoseAssets.map((file) => [file, variants.images[file]]));
afterEach(() => {
  for (const [file, entry] of previous)
    if (entry) variants.images[file] = entry;
    else delete variants.images[file];
});
const publish = () => {
  for (const file of oedipusPoseAssets) variants.images[file] = { stage: file };
};
function fixture(family) {
  let world = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  const at = (id, level) => {
    world.actors[id].level = rankOf(level);
    settleForms(world, () => {});
  };
  at(actor, 7);
  if (family !== "king") {
    world.items["greek-household-token"].holder = actor;
    settleForms(world, () => {});
    at("greek-tiresias", 6);
    world.actors["greek-story-euripides-phoenician-women-first"].fate = { state: "shade", place: "greek-jocasta-rooms", turn: world.turn };
    settleGuardShields(world);
    at(actor, 10);
    at(actor, 11);
  }
  world.actors[actor].place = world.actors.vale.place = family === "exile"
    ? "greek-colonus" : "greek-oedipus-court";
  return decodeSave(encodeSave(world));
}

describe("Oedipus pose identity", () => {
  it("publishes separate king, blind and exile families", () => {
    expect(new Set(oedipusPoseAssets).size).toBe(12);
    for (const file of oedipusPoseAssets) expect(portraitFraming(file)).toBe("wide");
    expect(oedipusCombatIdentities.map((identity) => identity.id)).toEqual(["king", "blind", "exile"]);
    for (const identity of oedipusCombatIdentities)
      for (const pose of identity.poses)
        expect(identity.files[pose]).toBe(path(identity.id, pose));
  });

  it.each(["king", "blind", "exile"])("sleeps in the active %s form and survives a save", (family) => {
    publish();
    const world = fixture(family);
    const identity = oedipusCombatIdentities.find((row) => row.id === family);
    expect(portrait(actor, null, world)).toBe(`./${identity.reference}`);
    expect(oedipusSleepArt(world, actor)).toBeNull();
    world.actors[actor].sleeping = { since: world.turn, place: world.actors[actor].place, until: world.turn + 12 };
    expect(oedipusSleepArt(world, actor)).toBe(path(family, "sleep"));
    expect(oedipusSleepArt(decodeSave(encodeSave(world)), actor)).toBe(path(family, "sleep"));
  });

  it("uses the active form rather than Oedipus's level alone", () => {
    publish();
    const world = fixture("king");
    world.actors[actor].level = rankOf(21);
    world.actors[actor].sleeping = { since: world.turn, place: world.actors[actor].place, until: world.turn + 12 };
    expect(oedipusSleepArt(world, actor)).toBe(path("king", "sleep"));
  });

  it.each(["king", "blind", "exile"])("keeps the %s family across queued combat poses", (family) => {
    publish();
    const identity = oedipusCombatIdentities.find((row) => row.id === family);
    for (const source of [identity.reference, ...["sleep", "attack", "guard", "hit"].map((role) => path(family, role))])
      for (const pose of ["attack", "guard", "hit"])
        expect(oedipusCombatArt(actor, pose, `./${source}`)).toBe(path(family, pose));
  });

  it.each(["king", "blind", "exile"])("preserves the %s identity while new art is unavailable", (family) => {
    for (const file of oedipusPoseAssets) delete variants.images[file];
    const world = fixture(family);
    const identity = oedipusCombatIdentities.find((row) => row.id === family);
    world.actors[actor].sleeping = { since: world.turn, place: world.actors[actor].place, until: world.turn + 12 };
    expect(oedipusSleepArt(world, actor)).toBe(identity.reference);
    expect(oedipusCombatArt(actor, "hit", identity.reference)).toBe(identity.reference);
  });

  it("keeps King Oedipus in his king family at Colonus before his blind form activates", () => {
    publish();
    const world = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
    const at = (id, level) => {
      world.actors[id].level = rankOf(level);
      settleForms(world, () => {});
    };
    at(actor, 7);
    world.items["greek-household-token"].holder = actor;
    settleForms(world, () => {});
    at("greek-tiresias", 6);
    world.actors["greek-story-euripides-phoenician-women-first"].fate = { state: "shade", place: "greek-jocasta-rooms", turn: world.turn };
    settleGuardShields(world);
    world.actors[actor].place = world.actors.vale.place = "greek-colonus";
    expect(portrait(actor, null, world)).toBe(`./${oedipusCombatIdentities[0].reference}`);
    world.actors[actor].sleeping = { since: world.turn, place: "greek-colonus", until: world.turn + 12 };
    expect(oedipusSleepArt(world, actor)).toBe(path("king", "sleep"));
  });

  it("shows the blind family when the Blind Fate strikes before Oedipus changes form", () => {
    publish();
    const world = fixture("king");
    world.actors[actor].curses = { blind: { by: "greek-tiresias", turn: world.turn } };
    expect(portrait(actor, null, world)).toBe(`./${oedipusCombatIdentities[1].reference}`);
    world.actors[actor].sleeping = { since: world.turn, place: world.actors[actor].place, until: world.turn + 12 };
    expect(oedipusSleepArt(world, actor)).toBe(path("blind", "sleep"));
  });

  it("leaves unrelated actors and unsupported states to their own selectors", () => {
    expect(oedipusSleepArt(null, actor)).toBeNull();
    expect(oedipusSleepArt(fixture("king"), "greek-elder")).toBeNull();
    expect(oedipusCombatArt(actor, "walk", oedipusCombatIdentities[0].reference)).toBeNull();
    expect(oedipusCombatArt("greek-elder", "hit", oedipusCombatIdentities[0].reference)).toBeNull();
    expect(oedipusCombatArt(actor, "hit", "./assets/greek-drama/chthonic-elder.png")).toBeNull();
  });
});
