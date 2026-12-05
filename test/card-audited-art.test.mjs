import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
import { portrait, sceneStaging } from "../v2/card-game/scene.mjs";
import { sleepingPortrait } from "../v2/card-game/sleep-portraits.mjs";
import { combatPortrait } from "../v2/card-game/combat-portraits.mjs";
import { fatePortraitScale } from "../v2/card-game/fate-art.mjs";
import { itemStateArt } from "../v2/card-game/item-art.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { settleForms } from "../v2/card-game/world/forms.mjs";
import { antigoneEpicPortrait } from "../v2/card-game/antigone-art.mjs";
let previousLife;
beforeEach(() => { previousLife = worldLife.on; worldLife.on = true; });
afterEach(() => { worldLife.on = previousLife; });

describe("audited pose states", () => {
  it.each(["blind", "death", "mute", "exile", "raving", "mad"])(
    "keeps Fate %s half size through natural sleep, reload and combat",
    (name) => {
      const id = `fate-${name}`;
      let world = createWorld({ opening: false, seed: 7, packScopes: { "greek-drama": "full" } });
      world.sharedVersion = 1;
      world.controlledActors = world.presentActors = world.heldActors = ["vale"];
      expect(portrait(id, null, world)).toBe(`./assets/fates/avatars/${name}.webp`);
      expect(fatePortraitScale(id)).toBe(0.5);
      expect(fatePortraitScale("vale")).toBe(1);
      world.turn = world.revision = 84;
      const result = play(world, legalActions(world).find((action) => action.kind === "wait" && !action.sleep));
      expect(result.ok, result.error).toBe(true);
      world = decodeSave(encodeSave(result.state));
      expect(world.actors[id].sleeping).toBeDefined();
      expect(sleepingPortrait(world, id)).toBe(`assets/fates/avatars/${name}-sleeping.webp`);
      world.actors[id].place = world.actors.vale.place;
      const staged = sceneStaging(world, { cast: [id] }).actors.find((actor) => actor.id === id);
      expect(staged).toMatchObject({ pose: "sleep", movement: null });
      expect(staged.scale).toBeLessThanOrEqual(0.5);
      for (const pose of ["attack", "guard", "hit"])
        expect(combatPortrait(id, pose, `./assets/fates/avatars/${name}.webp`, "left"))
          .toBe(`./assets/combat/${id}-${pose}.webp`);
      delete world.actors[id].sleeping;
      expect(portrait(id, null, world)).toBe(`./assets/fates/avatars/${name}.webp`);
    },
  );

  it("keeps Antigone's epic costume through sleep and queued combat", () => {
    const world = createWorld({ packScopes: { "greek-drama": "full" } }), id = "greek-antigone";
    world.actors[id].level = rankOf(15);
    settleForms(world, () => {});
    expect(portrait(id, null, world)).toBe(`./${antigoneEpicPortrait}`);
    world.actors[id].sleeping = { since: world.turn, place: world.actors[id].place, until: world.turn + 10 };
    const sleep = "./assets/sleep/residents/greek-story-euripides-phoenician-women-second-sleeping.webp";
    expect(portrait(id, null, world)).toBe(sleep);
    for (const source of [sleep, `./${antigoneEpicPortrait}`, "./assets/combat/greek-antigone-epic-guard.webp"])
      for (const pose of ["attack", "guard", "hit"])
        expect(combatPortrait(id, pose, source, "left")).toBe(`./assets/combat/greek-antigone-epic-${pose}.webp`);
    expect(portrait(id, null, decodeSave(encodeSave(world)))).toBe(sleep);
  });

  it("selects a doused lamp from saved state, preserving the lit source", () => {
    const world = createWorld({ opening: true });
    holdChoice(world, "vale", { item: null, revision: world.revision });
    expect(itemStateArt(decodeSave(encodeSave(world)), "lamp")).toBe("./assets/lamp-card-doused.webp");
    world.items.lamp.lit = true;
    expect(itemStateArt(world, "lamp")).toBeNull();
    expect(itemStateArt(world, "bell")).toBeNull();
  });
});
