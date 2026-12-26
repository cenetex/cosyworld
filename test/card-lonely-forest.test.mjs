import { selectLamp } from "./fixtures/card-attic-opening.mjs";
import { describe, expect, it, vi } from "vitest";
import { isLockedBox } from "../v2/card-game/locked-box.mjs";
import { lockText } from "./helpers/lock-text.mjs";
import { readFileSync } from "node:fs";

// Exercise the authored source before the release build mounts its art.
// The same compiler joins this pack and bridge for the shipping registry.
vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const original = (await importOriginal()).default;
  const { readFileSync } = await import("node:fs");
  const read = (name) =>
    JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
  const source = read("../v2/content/lonely-forest/card-world.json");
  const joined = read("../v2/worlds/lonely-forest/card-bridge.json");
  const { schemaVersion, pack, id, description, entries, ...bridge } = joined;
  return {
    default: {
      ...original,
      packs: [
        ...original.packs.filter((p) => p.id !== source.id),
        { ...source, bridge: { id, description }, ...bridge },
      ],
    },
  };
});

import {
  createWorld,
  encodeSave,
  exits,
  reflectionOpen,
  placeText,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import {
  availableCards,
  cardChoices,
  sealedReason,
} from "../v2/card-game/cards.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { hub, packDefinition } from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import {
  currentScene,
  backdrop,
  portrait,
  locationVariant,
  sceneCast,
  sceneStaging,
} from "../v2/card-game/scene.mjs";
import {
  narrativeContext,
  applyGeneratedText,
} from "../v2/card-game/narrative.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { talkCard } from "../v2/card-game/rules.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";
import { act, reload } from "./helpers/play.mjs";
import { goTo, seek } from "./helpers/c-find.mjs";
import { beside } from "./helpers/find-person.mjs";

const PACK = "lonely-forest";
const COTTAGE = "forest-cottage",
  GARDEN = "forest-garden",
  TRAIL = "forest-trail",
  OAK = "forest-oak";
const state = (world) => world.packs[PACK];
const move = (world, target) => act(world, { kind: "move", target });
const take = (world, item) => act(world, { kind: "take", item });
const wait = (world) => act(world, { kind: "wait", actor: "vale" });
const CHARM = "forest-wolfprint-charm";
const go = (world, place) => {
  world = goTo(world, place);
  expect(world.actors.vale.place).toBe(place);
  return world;
};
const find = (world, id) => {
  world = seek(world, id);
  expect(beside(world, id)).toBe(true);
  return world;
};
const talk = (world, target) => act(find(world, target), { kind: "talk", target });
// The drain is Whiskerwind's: she goes to Oak about it, or is brought there.
function clearDrain(world) {
  if (world.actors.whiskerwind.place !== OAK)
    world = act(world, { kind: "accompany", target: "whiskerwind", destination: OAK });
  else if (world.actors.vale.place !== OAK) world = move(world, OAK);
  return move(act(world, { kind: "talk", target: "oak" }), GARDEN);
}
function attic() {
  const world = enableMotives(createWorld());
  world.actors.vale.place = "attic";
  world.items.cloth.holder = "vale";
  world.items.lamp.holder = "vale";
  world.actors.vale.heldItem = "lamp";
  world.items.lamp.lit = true;
  world.items.lamp.fuel = 12;
  return world;
}
// Talk with RATi after arriving is the welcome; the arrival itself hides
// Vale's button.
function welcome() {
  return talk(move(attic(), COTTAGE), "rati");
}
function charmAtOak() {
  let world = clearDrain(move(welcome(), GARDEN));
  world = talk(world, "skull");
  world = take(go(world, TRAIL), CHARM);
  return talk(go(world, OAK), "oak");
}
// Carry the charm past Oak and home to RATi's hearth.
function homeWithCharm() {
  let world = clearDrain(move(welcome(), GARDEN));
  world = talk(world, "skull");
  world = take(go(world, TRAIL), CHARM);
  world = talk(go(world, OAK), "oak");
  return go(reload(world), COTTAGE);
}
function chapter() {
  return act(find(homeWithCharm(), "rati"), { kind: "give", item: CHARM,
    target: "rati",
  });
}

describe("Tea beneath the oak", () => {
  it("paints a backdrop resident once while keeping its card and dialogue", () => {
    let world = welcome();
    world = move(world, GARDEN);
    world = move(world, OAK);
    world = act(world, { kind: "talk", target: "oak" });
    const context = narrativeContext(world);
    world = applyGeneratedText(world, context, {
      revision: world.revision,
      model: "forest-presentation-test",
      entries: context.entities.map(({ id }) => ({
        id,
        text:
          id === "oak"
            ? "Root counts the footsteps beside the garden."
            : "I can see the path from here.",
      })),
    });
    const scene = currentScene(world);
    expect(sceneCast(world)).toContain("oak");
    expect(sceneStaging(world).actors.map((a) => a.id)).not.toContain("oak");
    expect(scene.background).toBe("./assets/lonely-forest/oak.png");
    expect(portrait("oak", null, world)).toBe(
      "./assets/lonely-forest/oakheart.webp",
    );
    expect(scene.lines.some((line) => line.actorId === "oak")).toBe(true);
    expect(availableCards(world)).toContain("oak");
    expect(talkCard(world, "vale", "oak").state).toBe("none");
    earnTalk(world, "oak", "vale");
    expect(
      legalActions(world).some((a) => a.kind === "talk" && a.target === "oak"),
    ).toBe(true);
    const pack = structuredClone(packDefinition(PACK));
    pack.avatars.oak.presentation = "unknown";
    expect(packProblems(pack, hub).join(" ")).toMatch(/presentation/);
    pack.avatars.oak.presentation = "backdrop";
    delete pack.avatars.oak.anchored;
    expect(packProblems(pack, hub).join(" ")).toMatch(/fixed backdrop/);
  });

  it("opens Oak's shortcut with the charm nearby and keeps the trail's return free", () => {
    let world = move(move(welcome(), GARDEN), OAK);
    expect(exits(world, OAK, "vale")).not.toContain(TRAIL);
    // The shut way lies in the hand as a locked box with its reason.
    expect(availableCards(world)).toContain(TRAIL);
    expect(isLockedBox(world, TRAIL)).toBe(true);
    expect(lockText(world, TRAIL)).toMatch(/Wolfprint Charm here/u);
    world = clearDrain(move(world, GARDEN));
    world = move(world, TRAIL);
    world = take(world, CHARM);
    world = move(world, OAK);
    world = reload(world);
    expect(exits(world, OAK, "vale")).toContain(TRAIL);
    expect(availableCards(world)).toContain(TRAIL);
    const stale = legalActions(world).find(
      (a) => a.kind === "move" && a.target === TRAIL,
    );

    world = act(world, { kind: "drop", item: CHARM });
    expect(world.items[CHARM].holder).toBe(OAK);
    world = move(world, TRAIL);
    world = move(world, OAK);
    world = take(world, CHARM);
    world = move(world, TRAIL);
    world = act(world, { kind: "drop", item: CHARM });
    expect(world.items[CHARM].holder).toBe(TRAIL);
    world = move(world, OAK);
    expect(exits(world, OAK, "vale")).not.toContain(TRAIL);
    expect(isLockedBox(world, TRAIL)).toBe(true);
    expect(play(world, stale).ok).toBe(false);

    // The original garden route still lets a traveler recover the charm.
    world = move(move(world, GARDEN), TRAIL);
    world = take(world, CHARM);
    world = move(world, OAK);
    world = act(world, { kind: "give", item: CHARM, target: "oak" });
    expect(world.items[CHARM].holder).toBe("oak");
    world = reload(world);
    expect(exits(world, OAK, "vale")).toContain(TRAIL);
    world = move(move(world, TRAIL), OAK);
    expect(world.items[CHARM].holder).toBe("oak");
  });

  // An away holder stays at Oak as a resident with the charm (#1846).
  it("counts a shared charm holder standing at Oak, present or away, and a charm left there", () => {
    let world = dispatchShared({
      op: "create",
      save: encodeSave(charmAtOak()),
    }).world;
    world.actors.mara.place = OAK;
    const command = (actor, present, fields = {}) =>
      dispatchShared({
        op: "view",
        world,
        actor,
        claimed: ["vale", "mara"],
        present,
        ...fields,
      });
    expect(command("mara", ["mara"]).exits).toContain(TRAIL);
    expect(command("mara", ["vale", "mara"]).exits).toContain(TRAIL);
    const drop = command("vale", ["vale", "mara"]).actions.find(
      (a) => a.kind === "drop" && a.item === CHARM,
    );
    expect(drop).toBeDefined();
    const placed = command("vale", ["vale", "mara"], {
      op: "play",
      action: drop,
    });
    expect(placed.ok, placed.error).toBe(true);
    world = reload(placed.world);
    expect(world.items[CHARM].holder).toBe(OAK);
    expect(command("mara", ["mara"]).exits).toContain(TRAIL);
  });

  it("validates the source cast, routes, choices and mirror crossing", () => {
    const pack = packDefinition(PACK);
    const greekItems = Object.keys(packDefinition("greek-drama").items);
    expect(packProblems(pack, hub, [], greekItems)).toEqual([]);
    expect(packProblems(pack, hub).join(" ")).toContain("attic-forest-cottage");
    expect(Object.keys(pack.places)).toEqual([COTTAGE, GARDEN, TRAIL, OAK]);
    expect(
      Object.fromEntries(
        Object.entries(pack.avatars).map(([id, a]) => [id, a.expression]),
      ),
    ).toEqual({
      rati: "speech",
      skull: "movement",
      whiskerwind: "emoji",
      oak: "speech",
    });
  });

  it("opens with light and cloth in the attic and keeps the cottage return after the cloth moves", () => {
    let world = attic();
    expect(exits(world, "attic", "vale")).toContain(COTTAGE);
    expect(availableCards(world)).toContain(COTTAGE);
    world = move(world, COTTAGE);
    expect(world.items.cloth.holder).toBe("vale");
    expect(exits(world, "attic", "vale")).not.toContain(COTTAGE);
    expect(exits(world, COTTAGE, "vale")).toContain("attic");
    world = reload(world);
    world = move(world, "attic");
    expect(world.items.cloth.holder).toBe("vale");
    expect(exits(world, "attic", "vale")).toContain(COTTAGE);
    world.items.cloth.holder = "pond";
    expect(exits(world, "attic", "vale")).not.toContain(COTTAGE);
  });

  it.each(["attic", "vale", "moth", "bell"])(
    "uses the cloth held by %s in the lit attic without moving it",
    (holder) => {
      const world = attic();
      world.actors.moth.place = "attic";
      world.items.bell.holder = "attic";
      world.items.cloth.holder = holder;
      const restored = reload(world);
      // Lit with the cloth: only the cottage; the mirror shows only the room.
      expect(exits(restored, "attic", "vale")).toEqual([COTTAGE]);
      expect(reflectionOpen(restored, "attic")).toBe(false);
      expect(availableCards(restored)).toContain(COTTAGE);
      // The pond lies shut in the hand; the lit mirror does not open it.
      expect(isLockedBox(restored, "pond")).toBe(true);
      expect(backdrop("attic", restored)).toBe(
        "./assets/shared/places/attic-lit-cottage.webp",
      );
      expect(locationVariant(restored, "attic")).toBe("attic-forest-cottage");
      const next = move(restored, COTTAGE);
      expect(next.actors.vale.place).toBe(COTTAGE);
      expect(next.items.cloth.holder).toBe(holder);
    },
  );

  // A sewn scarf is active once its flag is set; the world is not reloaded
  // because the sewing receipt is skipped here.
  const scarfed = (scarf, holder) => {
    const world = attic();
    world.items.cloth.holder = "pond";
    world.packs["lonely-forest"].flags[`${scarf}-sewn`] = true;
    world.items[scarf].holder = holder;
    return world;
  };
  it.each([
    ["Vale's own scarf", "forest-scarf-vale", "vale"],
    ["another traveler's scarf", "forest-scarf-mara", "vale"],
    ["a companion's scarf", "forest-scarf-ash", "moth"],
  ])(
    "opens only the cottage from the lit attic with %s",
    (_, scarf, holder) => {
      const world = scarfed(scarf, holder);
      world.actors.moth.place = "attic";
      expect(backdrop("attic", world)).toBe(
        "./assets/shared/places/attic-lit-cottage.webp",
      );
      expect(exits(world, "attic", "vale")).toEqual([COTTAGE]);
      expect(isLockedBox(world, "pond")).toBe(true);
      expect(
        legalActions(world).some(
          (a) => a.kind === "move" && a.target === COTTAGE,
        ),
      ).toBe(true);
      world.items.lamp.lit = false;
      expect(backdrop("attic", world)).toBe("./assets/attic/attic-doused.webp");
      expect(exits(world, "attic", "vale")).toEqual(["pond"]);
    },
  );

  it("keeps the stairs shut for a scarf left on the floor or still unsewn", () => {
    expect(
      exits(scarfed("forest-scarf-vale", "attic"), "attic", "vale"),
    ).toEqual([]);
    const unsewn = scarfed("forest-scarf-vale", "vale");
    delete unsewn.packs["lonely-forest"].flags["forest-scarf-vale-sewn"];
    expect(exits(unsewn, "attic", "vale")).toEqual([]);
  });

  it("opens the cottage stairs for Linen carried into the lit attic", () => {
    const world = attic();
    world.items.cloth.holder = "pond";
    expect(exits(world, "attic", "vale")).toEqual([]);
    world.items["greek-shelter-blanket"].holder = "vale";
    expect(exits(world, "attic", "vale")).toEqual([COTTAGE]);
    expect(
      legalActions(world).some(
        (a) => a.kind === "move" && a.target === COTTAGE,
      ),
    ).toBe(true);
  });

  it.each(["unlit", "empty", "covered", "at the pond", "at the station"])(
    "closes the cottage stairs when the lamp is %s; only a dark lamp here opens the mirror",
    (condition) => {
      const world = attic();
      const stale = legalActions(world).find(
        (a) => a.kind === "move" && a.target === COTTAGE,
      );
      expect(stale).toBeDefined();
      if (condition === "unlit") {
        world.items.lamp.holder = "vale";
        Object.assign(world, selectLamp(world));
      }
      if (condition === "empty") {
        world.items.lamp.fuel = 0;
        world.items.lamp.fuelRooms = 0;
        world.items.lamp.lit = false;
      }
      if (condition === "covered") world.items.cloth.holder = "lamp";
      if (condition === "at the pond") world.items.lamp.holder = "pond";
      if (condition === "at the station") world.items.lamp.holder = "station";
      const before = encodeSave(world);
      const restored = reload(world);
      const dark = ["unlit", "empty", "covered"].includes(condition);
      expect(reflectionOpen(restored, "attic")).toBe(true);
      expect(exits(restored, "attic", "vale")).toEqual(["pond"]);
      expect(availableCards(restored)).not.toContain(COTTAGE);
      expect(availableCards(restored)).toContain("pond");
      expect(backdrop("attic", restored)).toBe(
        dark
          ? "./assets/attic/attic-doused.webp"
          : "./assets/shared/places/attic-dark.webp",
      );
      expect(locationVariant(restored, "attic")).toBe(
        dark ? "attic-doused" : "attic-dark",
      );
      expect(placeText(restored, "attic")).toContain("black shore");
      const result = play(world, stale);
      expect(result.ok).toBe(false);
      expect(result.state).toBe(world);
      expect(encodeSave(world)).toBe(before);
    },
  );

  it("keeps the lit attic shut when the cloth leaves until the lamp is doused", () => {
    const world = attic();
    const stale = legalActions(world).find(
      (a) => a.kind === "move" && a.target === COTTAGE,
    );
    world.items.cloth.holder = "pond";
    const restored = reload(world);
    // Lit without the cloth: neither way.
    expect(exits(restored, "attic", "vale")).toEqual([]);
    expect(availableCards(restored)).not.toContain(COTTAGE);
    expect(isLockedBox(restored, "pond")).toBe(true);
    expect(backdrop("attic", restored)).toBe("./assets/attic/attic-lit.webp");
    expect(locationVariant(restored, "attic")).toBe("attic-lit");
    expect(placeText(restored, "attic")).toContain("Dust gathers");
    expect(play(restored, stale).ok).toBe(false);
    restored.items.lamp.holder = "vale";
    const doused = selectLamp(restored);
    expect(placeText(doused, "attic")).toContain(
      "mirror opens onto a black shore",
    );
    expect(move(doused, "pond").actors.vale.place).toBe("pond");
  });

  it("rejects a shared cottage crossing after another player puts out the lamp", () => {
    let world = dispatchShared({
      op: "create",
      save: encodeSave(attic()),
    }).world;
    world.actors.mara.place = "attic";
    world.items.lamp.holder = "vale";
    world = selectLamp(world, "lamp");
    const command = (actor, fields = {}) =>
      dispatchShared({
        op: "view",
        world,
        actor,
        claimed: ["vale", "mara"],
        present: ["vale", "mara"],
        ...fields,
      });
    const stale = command("mara").actions.find(
      (a) => a.kind === "move" && a.target === COTTAGE,
    );
    expect(stale).toBeDefined();
    const dark = command("vale", {
      op: "hold",
      choice: { item: null, revision: world.revision },
    });
    expect(dark.ok, dark.error).toBe(true);
    world = reload(dark.world);
    expect(command("mara").exits).not.toContain(COTTAGE);
    const rejected = command("mara", { op: "play", action: stale });
    expect(rejected.ok).toBe(false);
    expect(rejected.world.actors.mara.place).toBe("attic");
    expect(rejected.world.items.cloth.holder).toBe("vale");
    expect(backdrop("attic", rejected.world)).toBe(
      "./assets/attic/attic-doused.webp",
    );
  });

  it("offers no story buttons and follows ordinary plays", () => {
    const pack = packDefinition(PACK);
    expect(pack.choices.filter((c) => c.on === undefined)).toEqual([]);
    for (const id of ["forest-hear-walkers-rati", "forest-hear-walkers-oak"])
      expect(pack.choices.find((c) => c.id === id).on).toBe("talk");
    let world = move(attic(), COTTAGE);
    // Vale's button is somewhere else, so RATi cannot sew it yet.
    expect(world.items["forest-button-vale"].holder).not.toBe(COTTAGE);
    expect(state(world).flags["forest-welcomed"]).toBeUndefined();
    world = talk(world, "rati");
    expect(state(world).flags["forest-welcomed"]).toBe(true);
    expect(state(world).receipts["forest-stay-for-tea"]).toBe(world.turn);
    world = go(world, GARDEN);
    expect(exits(world, GARDEN, "vale")).not.toContain(TRAIL);
    expect(isLockedBox(world, TRAIL)).toBe(true);
    expect(lockText(world, TRAIL)).not.toBe("A locked box.");
    // Waiting does not clear it: it is a resident's want, met by a play.
    world = wait(world);
    expect(state(world).flags["forest-path-cleared"]).toBeUndefined();
    world = clearDrain(world);
    expect(exits(world, GARDEN, "vale")).toContain(TRAIL);
    expect(isLockedBox(world, TRAIL)).toBe(false);
    expect(state(world).flags["forest-watch-shared"]).toBeUndefined();
    world = talk(world, "skull");
    expect(state(world).flags["forest-watch-shared"]).toBe(true);
    // Oak hears the account only from a traveler carrying the charm.
    world = talk(go(world, OAK), "oak");
    expect(state(world).flags["forest-oak-heard"]).toBeUndefined();
    expect(legalActions(world).some((a) => a.kind === "choose")).toBe(false);
  });

  it("clears the drain only as a resident's want met with her there", () => {
    const [{ want, when }] = packDefinition(PACK).avatars.whiskerwind.wants;
    expect(when).toEqual([
      { kind: "flag", key: "forest-path-cleared", value: false },
    ]);
    let world = move(welcome(), GARDEN);
    expect(want).toEqual({ kind: "person", target: "oak" });
    world = go(world, OAK);
    world.actors.whiskerwind.place = GARDEN;
    const alone = legalActions(world).find((a) => a.kind === "talk" && a.target === "oak");
    if (alone) world = act(world, { kind: "talk", target: "oak" });
    expect(state(world).flags["forest-path-cleared"]).toBeUndefined();
    world.actors.whiskerwind.place = OAK;
    world = act(world, { kind: "talk", target: "oak" });
    expect(state(world).flags["forest-path-cleared"]).toBe(true);
  });

  it("saves the chapter's deeds and gives the charm to the hearth", () => {
    let world = chapter();
    expect(state(world).flags).toMatchObject({
      "forest-welcomed": true,
      "forest-path-cleared": true,
      "forest-watch-shared": true,
      "forest-oak-heard": true,
      "forest-homecoming-shared": true,
    });
    expect(state(world).choices).toEqual({});
    expect(world.items[CHARM].holder).toBe(world.actors.vale.place);
    world.log = [];
    world = reload(world);
    expect(state(world).receipts["forest-leave-charm"]).toBeGreaterThan(0);
    expect(exits(world, COTTAGE, "vale")).toContain("attic");
  });

  it("closes Oak's way once RATi keeps the charm by the hearth", () => {
    let world = charmAtOak();
    expect(exits(world, OAK, "vale")).toContain(TRAIL);
    world = act(find(world, "rati"), { kind: "give", item: CHARM, target: "rati" });
    expect(state(world).receipts["forest-leave-charm"]).toBe(world.turn);
    const hearth = world.actors.vale.place;
    expect(hearth).not.toBe(OAK);
    expect(world.items[CHARM].holder).toBe(hearth);
    world = reload(go(world, OAK));
    expect(exits(world, OAK, "vale")).not.toContain(TRAIL);
    world = go(world, TRAIL);
    // Taking the charm back and Waiting beside RATi ends nothing more.
    world = find(take(go(world, hearth), CHARM), "rati");
    world = wait(world);
    expect(state(world).receipts["forest-keep-charm"]).toBeUndefined();
  });

  it("lets Vale keep the charm by Waiting at the hearth with it", () => {
    let world = find(homeWithCharm(), "rati");
    expect(state(world).receipts["forest-keep-charm"]).toBeUndefined();
    // Waiting at the hearth is a long rest, so the clock moves on after it.
    world = wait(world);
    const kept = state(world).receipts["forest-keep-charm"];
    expect(kept).toBeGreaterThan(0);
    expect(state(world).flags["forest-homecoming-shared"]).toBe(true);
    expect(world.items[CHARM].holder).toBe("vale");
    expect(
      world.log.find(
        (e) => e.verb === "wait" && e.actorId === "vale" && e.turn === kept,
      )?.text,
    ).toContain("kept the Wolfprint Charm");
    // The visit has ended: a later gift to RATi is no second ending.
    world = reload(world);
    const given = act(world, { kind: "give", item: CHARM, target: "rati" });
    expect(state(given).receipts["forest-leave-charm"]).toBeUndefined();
    // The kept charm still opens Oak's way when carried there.
    world = go(world, OAK);
    expect(exits(world, OAK, "vale")).toContain(TRAIL);
  });

  it("keeps a second human's deed author through reload", () => {
    const start = move(welcome(), GARDEN);
    start.actors.whiskerwind.place = OAK;
    let world = dispatchShared({ op: "create", save: encodeSave(start) }).world;
    world.actors.mara.place = OAK;
    const people = { actor: "mara", claimed: ["vale", "mara"], present: ["vale", "mara"] };
    const view = dispatchShared({ op: "view", world, ...people });
    const action = view.actions.find(
      (a) => a.kind === "talk" && a.actor === "mara" && a.target === "oak",
    );
    expect(action).toBeTruthy();
    const done = dispatchShared({ op: "play", world: view.world, ...people, action });
    expect(done.ok, done.error).toBe(true);
    world = reload(done.world);
    expect(state(world).flags["forest-path-cleared"]).toBe(true);
    expect(world.log.findLast((e) => e.actorId === "mara" && e.verb === "talk").text)
      .toContain("Mara");
  });
});

// The three walkers: a Talk middle with two independent speakers.
function hear(world, speaker, fact) {
  world = act(world, { kind: "talk", target: speaker });
  const context = narrativeContext(world);
  const disclosure = context.disclosures?.[0];
  expect(disclosure?.factId).toBe(fact);
  const { factId, listener, eventSeq } = disclosure;
  expect(state(world).flags["forest-walkers-heard"]).toBeUndefined();
  return applyGeneratedText(world, context, {
    revision: context.revision,
    model: "forest-walkers-test",
    entries: context.entities.map(({ id }) => ({
      id,
      text: id === speaker ? disclosure.text : "I will remember that.",
      ...(id === speaker && {
        disclosed: { factId, listener, speaker, eventSeq },
      }),
    })),
  });
}

describe("Three walkers, one old root", () => {
  it.each([
    ["rati", "forest-walkers-rati"],
    ["oak", "forest-walkers-oak"],
  ])(
    "learns the walkers from %s before the watch with Skull",
    (speaker, fact) => {
      let world = chapter();
      expect(state(world).receipts["forest-sit-watch"]).toBeUndefined();
      world = speaker === "oak" ? go(world, OAK) : find(world, speaker);
      world = hear(world, speaker, fact);
      expect(state(world).flags["forest-walkers-heard"]).toBe(true);
      expect(
        state(world).receipts[`forest-hear-walkers-${speaker}`],
      ).toBeTruthy();
      expect(legalActions(world).filter((a) => a.kind === "choose")).toEqual(
        [],
      );
      world = reload(world);
      world = wait(find(world, "skull"));
      expect(state(world).flags["forest-watch-kept"]).toBe(true);
      expect(state(world).receipts["forest-sit-watch"]).toBe(world.turn);
    },
  );

  it("keeps the watch closed until someone has told the walkers' story", () => {
    const world = wait(find(chapter(), "skull"));
    expect(state(world).receipts["forest-sit-watch"]).toBeUndefined();
    expect(
      cardChoices(find(world, "whiskerwind"), "whiskerwind").some((a) =>
        a.choiceId?.startsWith("forest-hear-walkers"),
      ),
    ).toBe(false);
  });
});
