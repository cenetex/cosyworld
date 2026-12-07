import { describe, expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { portrait, sceneStaging } from "../v2/card-game/scene.mjs";
import { scarfItemId } from "../v2/card-game/scarves.mjs";
import {
  sleepingPortrait,
  sleepPortraitAssets,
} from "../v2/card-game/sleep-portraits.mjs";
import {
  flipStagePortrait,
  nativePortraitFacing,
  portraitFraming,
} from "../v2/card-game/portrait-facing.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { imageUrl } from "../v2/card-game/images.mjs";

const choose = (world, pick, actor = "vale") =>
  play(world, legalActions(world, actor).find(pick), world.revision, actor)
    .state;
const wait = (world, actor) => choose(world, (a) => a.kind === "wait", actor);
// Sleep is the Wait offered after a Wait.
const sleep = (world, actor) =>
  choose(wait(world, actor), (a) => a.sleep, actor);
// A shared world, where a sleeper sleeps on while other seats play.
const seated = (ids, place = "glasshouse") => {
  const world = createWorld();
  world.sharedVersion = 1;
  world.controlledActors = world.presentActors = world.heldActors = [...ids];
  for (const id of ids) world.actors[id].place = place;
  return world;
};

describe("sleeping art", () => {
  it.each([
    ["badger", "assets/badger-forest/badger-sleeping.png"],
    ["rati", "assets/sleep/residents/rati-sleeping.webp"],
    [
      "hoppycat-nix-fermata",
      "assets/sleep/residents/hoppycat-nix-fermata-sleeping.webp",
    ],
    ["greek-menelaus-egypt", "assets/sleep/residents/greek-menelaus-egypt-sleeping.webp"],
  ])("stages %s with the published portrait during committed sleep", (id, file) => {
    const world = createWorld();
    world.turn = world.revision = 80;
    const place = world.actors.vale.place;
    world.actors[id] = { ...world.actors[id], place, awake: true };
    expect(sleepingPortrait(world, id)).toBeNull();
    world.actors[id].sleeping = { since: 79, place, until: 90 };

    expect(portrait(id, null, world)).toBe(`./${file}`);
    const staged = sceneStaging(world, { cast: [id] }).actors.find(
      (actor) => actor.id === id,
    );
    expect(staged).toMatchObject({ cutout: `./${file}`, pose: "sleep" });
    expect(publicAssets.some((asset) => asset.file === file)).toBe(true);
  });

  it("shows Dione's approved sleep art on the card and stage until she wakes", () => {
    let world = createWorld({ packScopes: { "greek-drama": "full" } });
    world.turn = world.revision = 91;
    world.actors.vale.place = "greek-courtyard";
    world.actors["greek-baker"].place = "greek-courtyard";
    world.packs["greek-drama"].met["greek-baker"] = 0;
    world.actors["greek-baker"].sleeping = {
      since: 90,
      place: "greek-courtyard",
      until: 96,
    };
    const art = "./assets/sleep/greek-baker-sleeping.png";
    expect(sleepingPortrait(world, "greek-baker")).toBe(art.slice(2));
    expect(portrait("greek-baker", null, world)).toBe(art);
    expect(
      sceneStaging(world, { cast: ["greek-baker"] }).actors[0],
    ).toMatchObject({ id: "greek-baker", cutout: art, pose: "sleep" });
    expect(sleepPortraitAssets).toContain(art.slice(2));
    expect(nativePortraitFacing(art)).toBe("left");
    expect(flipStagePortrait(art, "right")).toBe(true);

    world.turn = world.revision = 95;
    const awake = wait(world, "vale");
    expect(awake.turn).toBe(96);
    expect(awake.actors["greek-baker"].sleeping).toBeUndefined();
    expect(portrait("greek-baker", null, awake)).toBe(
      "./assets/greek-drama/chthonic-baker.png",
    );
    expect(
      sceneStaging(awake, { cast: ["greek-baker"] }).actors[0],
    ).toMatchObject({ cutout: "./assets/greek-drama/chthonic-baker.png" });
  });

  it("follows the committed sleep state until the sleeper wakes", () => {
    let world = sleep(seated(["vale"]), "vale");
    expect(world.actors.vale.sleeping).toBeDefined();
    const file = "./assets/shared/characters/vale-sleeping.webp";
    expect(portrait("vale", null, world)).toBe(file);
    expect(sceneStaging(world, { cast: ["vale"] }).actors[0]).toMatchObject({
      id: "vale",
      cutout: file,
      pose: "sleep",
    });
    // Sleeping on keeps the art; choosing a Wait wakes her first.
    world = choose(world, (a) => a.sleep);
    expect(portrait("vale", null, world)).toBe(file);
    world = choose(world, (a) => a.kind === "wait" && !a.sleep);
    expect(world.actors.vale.sleeping).toBeUndefined();
    expect(sleepingPortrait(world, "vale")).toBeNull();
    expect(portrait("vale", null, world)).toBe(
      "./assets/shared/characters/vale.png",
    );
  });

  it("keeps ordinary Waits and unsupported sleepers on their existing art", () => {
    const world = createWorld();
    world.actors.vale.place = "station";
    expect(sleepingPortrait(wait(world), "vale")).toBeNull();
    // A resident without a sleeping painting keeps its ordinary art.
    const id = "future-unpainted-avatar";
    const before = portrait(id, null, world);
    world.actors[id] = {
      ...world.actors[id],
      place: "station",
      sleeping: { since: 0, place: "station", until: 10 },
    };
    expect(portrait(id, null, world)).toBe(before);
    expect(sleepingPortrait(null, "vale")).toBeNull();
    expect(sleepingPortrait(world, "unknown")).toBeNull();
  });

  it("keeps Antigone's registered sleep painting until a committed wake", () => {
    const id = "greek-antigone";
    const file = "./assets/sleep/residents/greek-antigone-sleeping.png";
    const world = createWorld({ packScopes: { "greek-drama": "full" } });
    world.turn = world.revision = 95;
    world.actors.vale.place = "greek-gate";
    world.actors[id].sleeping = {
      since: 90,
      place: "greek-gate",
      until: 96,
    };
    expect(portrait(id, null, world)).toBe(file);
    expect(sceneStaging(world, { cast: [id] }).actors[0]).toMatchObject({
      id,
      cutout: file,
      pose: "sleep",
    });
    expect(sleepPortraitAssets).toContain(file.slice(2));
    expect(nativePortraitFacing(file)).toBe("left");
    expect(flipStagePortrait(file, "right")).toBe(true);
    expect(publicAssets.map(({ file: asset }) => asset)).toContain(
      file.slice(2),
    );
    expect(imageUrl(file, "card")).toContain(
      `/assets/optimized/card/png/sleep/residents/${id}-sleeping.webp`,
    );
    expect(imageUrl(file, "phone")).toContain(
      `/assets/optimized/phone/png/sleep/residents/${id}-sleeping.webp`,
    );
    const awake = wait(world, "vale");
    expect(awake.turn).toBe(96);
    expect(awake.actors[id].sleeping).toBeUndefined();
    expect(sleepingPortrait(awake, id)).toBeNull();
    expect(portrait(id, null, awake)).toBe(
      "./assets/greek-drama/chthonic-antigone.png",
    );
    expect(sceneStaging(awake, { cast: [id] }).actors[0]).toMatchObject({
      cutout: "./assets/greek-drama/chthonic-antigone.png",
    });
  });

  it.each(humanAvatarIds)(
    "preserves %s's scarf custody and permanent upgrade",
    (id) => {
      const world = sleep(seated([id]), id);
      expect(world.actors[id].sleeping).toBeDefined();
      const asleep = structuredClone(world);
      const plain = `assets/shared/characters/${id}-sleeping.webp`;
      const scarf = `assets/shared/characters/${id}-sleeping-scarf.webp`;
      expect(sleepingPortrait(world, id)).toBe(plain);
      world.items[scarfItemId(id)] = { holder: id };
      expect(sleepingPortrait(world, id)).toBe(scarf);
      world.items[scarfItemId(id)].holder = "station";
      expect(sleepingPortrait(world, id)).toBe(plain);
      world.actors[id].upgrades = ["scarf"];
      expect(sleepingPortrait(world, id)).toBe(scarf);
      // Choosing another play wakes the sleeper first.
      const awake = choose(asleep, (a) => a.kind === "move", id);
      expect(awake.actors[id].sleeping).toBeUndefined();
      awake.actors[id].upgrades = ["scarf"];
      expect(sleepingPortrait(awake, id)).toBeNull();
      expect(portrait(id, null, awake)).toBe(
        `./assets/shared/characters/${id}-scarf.png`,
      );
    },
  );

  it("publishes the complete pack and never mirrors the keeper's clock", () => {
    expect(new Set(sleepPortraitAssets).size).toBe(sleepPortraitAssets.length);
    const published = new Set(publicAssets.map(({ file }) => file));
    for (const file of sleepPortraitAssets) {
      expect(published.has(file), file).toBe(true);
      expect(portraitFraming(file), file).toBe("wide");
    }
    // Pip and the keeper retain their registered sleeping paintings.
    const world = createWorld();
    for (const id of ["moth", "keeper"]) {
      world.actors[id].sleeping = { since: 0, place: "attic", present: [] };
      expect(portrait(id, null, world)).toBe(
        `./assets/sleep/${id}-sleeping.webp`,
      );
    }
    for (const facing of ["left", "right"])
      expect(flipStagePortrait(portrait("keeper", facing, world), facing)).toBe(
        false,
      );
    expect(flipStagePortrait(portrait("moth", "right", world), "right")).toBe(
      true,
    );
  });
});
