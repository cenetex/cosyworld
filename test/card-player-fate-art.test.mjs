import { describe, expect, it } from "vitest";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { availableCards } from "../v2/card-game/cards.mjs";
import { humanAvatars } from "../v2/card-game/human-cast.mjs";
import { tableType } from "../v2/card-game/mystery-view.mjs";
import { playerGraveArt } from "../v2/card-game/player-fate-art.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { portrait, sceneCast, sceneStaging } from "../v2/card-game/scene.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";

const NIGHT = 30;
const DAY = 6;
const graveArt = "./assets/shared/characters/grave.webp";
const shadeArt = (id) => `./assets/shared/characters/${id}-shade.webp`;

describe("player fate artwork", () => {
  it.each(humanAvatars.map(({ id, image }) => [id, image]))(
    "uses %s's own shade even after sleep or costume changes",
    (id, image) => {
      const world = createWorld({ seed: 17 });
      const actor = world.actors[id];
      expect(portrait(id, null, world)).toBe(`./${image}`);
      actor.fate = { state: "shade", place: actor.place, turn: 0 };
      actor.upgrades = ["scarf"];
      actor.sleeping = { until: 10 };
      expect(portrait(id, null, world)).toBe(shadeArt(id));
    },
  );

  it("keeps the existing authored Polynices shade", () => {
    const world = createWorld({ seed: 17 });
    const id = "greek-polynices-shade";
    const actor = world.actors[id];
    actor.fate = { state: "shade", place: actor.place, turn: 0 };
    expect(portrait(id, null, world)).toBe("./assets/greek-drama/polynices-shade.webp");
    expect(playerGraveArt(world, id)).toBeUndefined();
  });

  it("shows the shade after prophecy, keeps it off other players' day stage, and renders burial as a grave card", () => {
    let world = createWorld({ seed: 17 });
    world.turn = world.revision = NIGHT;
    const home = homeOf("vale", world);
    Object.assign(world.actors.vale, {
      place: home,
      doom: { by: "greek-rhapsode", turn: 0, remaining: 0 },
      arcana: { ...world.actors.vale.arcana, did: [], proved: [], level: 6 },
    });
    const result = play(world, legalActions(world, "vale").find(({ kind }) => kind === "wait"));
    expect(result.ok, result.error).toBe(true);
    world = decodeSave(encodeSave(result.state));
    expect(portrait("vale", null, world)).toBe(shadeArt("vale"));
    expect(characterSheet(world)).toMatchObject({ portrait: shadeArt("vale"), condition: "Shade" });
    expect(sceneStaging(world).actors).toContainEqual(expect.objectContaining({
      id: "vale", cutout: shadeArt("vale"),
    }));

    world.sharedVersion = 1;
    world.controlledActors = world.presentActors = ["vale", "mara"];
    world.playerActorId = "mara";
    world.actors.mara.place = home;
    for (const id of ["greek-oil-flask", "greek-shelter-blanket", "greek-shovel"])
      world.items[id].holder = home;
    const day = { ...world, turn: DAY };
    const cast = ["vale", "mara"];
    expect(availableCards(day)).not.toContain("vale");
    expect(sceneCast(day, undefined, cast)).not.toContain("vale");
    expect(sceneStaging(day, { cast }).actors.map(({ id }) => id)).not.toContain("vale");

    expect(availableCards(world)).toContain("vale");
    expect(sceneStaging(world, { cast }).actors).toContainEqual(expect.objectContaining({
      id: "vale", cutout: shadeArt("vale"),
    }));
    const burial = legalActions(world, "mara").find(({ kind, target }) => kind === "bury" && target === "vale");
    expect(burial).toBeTruthy();
    const buried = play(world, burial);
    expect(buried.ok, buried.error).toBe(true);
    world = decodeSave(encodeSave(buried.state));
    expect(tableType(world, "vale")).toBe("grave");
    expect(playerGraveArt(world, "vale")).toBe(graveArt);
    expect(characterSheet({ ...world, playerActorId: "vale" })).toMatchObject({ portrait: graveArt, condition: "Buried" });
    expect(availableCards({ ...world, turn: DAY })).toContain("vale");
    expect(sceneStaging(world, { cast }).actors.map(({ id }) => id)).not.toContain("vale");
  });
});
