import { describe, expect, it } from "vitest";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { availableCards } from "../v2/card-game/cards.mjs";
import { humanAvatars } from "../v2/card-game/human-cast.mjs";
import { tableType } from "../v2/card-game/mystery-view.mjs";
import { playerGraveArt, shadeAppearance } from "../v2/card-game/player-fate-art.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { aetherJourney } from "../v2/card-game/world/aether.mjs";
import { portrait, sceneCast, sceneStaging } from "../v2/card-game/scene.mjs";
import { deathAt } from "../v2/card-game/combat-beats.mjs";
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

  it("paints Ajax’s shade in Asphodel and keeps the surface corpse and the living portrait distinct", () => {
    const world = createWorld(), ajax = "greek-ajax", grave = "greek-ajax-grave", meadow = "greek-aether-asphodel";
    const actor = world.actors[ajax];
    const living = portrait(ajax, null, world);
    world.actors.vale.place = grave;
    actor.place = grave;
    actor.fate = { state: "shade", home: grave, place: grave, turn: 0, heard: true };
    for (const turn of [DAY, NIGHT]) {
      world.turn = turn;
      expect(shadeAppearance(world, ajax)).toBeNull();
      expect(sceneStaging(world).actors.find(({ id }) => id === ajax)).toMatchObject({
        cutout: living, pose: "sleep",
      });
    }
    actor.fate.state = "grave";
    expect(portrait(ajax, null, world)).toBe(living);
    world.ajaxGrave = { fareBy: "vale", boarded: true, waterBy: null, breadBy: null };
    const journey = aetherJourney(world, "vale");
    const stop = journey.stops.find(({ shade }) => shade === ajax);
    expect(stop).toMatchObject({ room: meadow });
    world.actors.vale.place = stop.room;
    journey.depth = stop.depth;
    world.wilderness ??= { active: {} };
    world.wilderness.active.vale = journey;
    expect(shadeAppearance(world, ajax)).toBe("painted");
    expect(sceneStaging(world).actors.find(({ id }) => id === ajax)?.cutout)
      .toBe("./assets/greek-drama/ajax-shade.webp");
    for (const id of ["greek-antigone", "greek-polynices-shade", "mara"]) {
      world.actors[id].fate = { state: "grave", place: grave };
      world.packs["greek-drama"].flags["greek-burial-performed"] = true;
      stop.shade = id;
      expect(shadeAppearance(world, id)).toBe(id === "greek-antigone" ? "spectral" : "painted");
    }
  });

  it("uses the two poets’ shade portraits at the Landing and restores the poet sent to Athens", () => {
    const world = createWorld(), story = "greek-story-aristophanes-frogs", at = "greek-underworld";
    world.actors.vale.place = at;
    for (const [side, name] of [["first", "aeschylus"], ["second", "euripides"]]) {
      const id = `${story}-${side}`;
      world.actors[id].place = at;
      expect(shadeAppearance(world, id)).toBe("painted");
      expect(portrait(id, null, world)).toBe(`./assets/greek-drama/${name}-shade.webp`);
    }
    world.packs["greek-drama"].choices[`${story}-outcome`] = "first";
    expect(shadeAppearance(world, `${story}-first`)).toBeNull();
    expect(portrait(`${story}-first`, null, world)).toBe(portrait(`${story}-first`));
    expect(shadeAppearance(world, `${story}-second`)).toBe("painted");
    world.actors.vale.place = "greek-assembly";
    expect(shadeAppearance(world, `${story}-second`)).toBeNull();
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
    for (const rite of ["anoint", "shroud", undefined]) {
      const burial = legalActions(world, "mara").find((a) => a.kind === "bury" && a.target === "vale" && a.rite === rite);
      expect(burial).toBeTruthy();
      const buried = play(world, burial);
      expect(buried.ok, buried.error).toBe(true);
      world = decodeSave(encodeSave(buried.state));
    }
    expect(tableType(world, "vale")).toBe("grave");
    expect(playerGraveArt(world, "vale")).toBe(graveArt);
    expect(characterSheet({ ...world, playerActorId: "vale" })).toMatchObject({ portrait: graveArt, condition: "Buried" });
    expect(availableCards({ ...world, turn: DAY })).toContain("vale");
    expect(sceneStaging(world, { cast }).actors.map(({ id }) => id)).not.toContain("vale");
  });
  it("shows a fresh shade its own body, prone and in fog, beside the upright shade", () => {
    let world = createWorld({ seed: 17 });
    world.turn = world.revision = NIGHT;
    const home = homeOf("vale", world);
    Object.assign(world.actors.vale, {
      place: home,
      doom: { by: "greek-rhapsode", turn: 0, remaining: 0 },
      arcana: { ...world.actors.vale.arcana, did: [], proved: [], level: 6 },
    });
    const before = world;
    world = play(world, legalActions(world, "vale").find(({ kind }) => kind === "wait")).state;
    expect(world.actors.vale.fate).toMatchObject({ state: "shade", home });
    // Played here or brought by the shared table, the death gets its own screen once.
    expect(deathAt(before, world, home)).toMatchObject({ title: "You have died.", cards: ["vale"], locationId: home });
    expect(deathAt(world, world, home)).toBeNull();
    const actors = sceneStaging(world).actors.filter(({ id }) => id === "vale");
    expect(actors.map(({ key = "shade", pose, cutout }) => [key, pose, cutout])).toEqual([
      ["shade", expect.not.stringMatching("sleep"), shadeArt("vale")],
      ["vale:body", "sleep", "./assets/shared/characters/vale-sleeping.webp"],
    ]);
    // The living see one Vale, and away from the body the shade stands alone.
    world.sharedVersion = 1;
    world.controlledActors = world.presentActors = ["mara", "vale"];
    world.playerActorId = "mara";
    world.actors.mara.place = home;
    expect(sceneStaging(world, { cast: ["mara", "vale"] }).actors.some(({ body }) => body)).toBe(false);
  });
});
