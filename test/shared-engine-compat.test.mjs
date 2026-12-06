import { describe, expect, it } from "vitest";
import { contentFor, sharedEngine } from "./fixtures/shared-engine.mjs";

const packFrom = (content, id) => content.files["v2/card-game/packs.json"].packs.find((p) => p.id === id);
const greek = (content) => packFrom(content, "greek-drama");
const door = (pack) => pack.routes.find((r) => r.to === "greek-underworld");
const hasOpened = (node) => node?.kind === "box_opened" || Boolean(node && typeof node === "object" && Object.values(node).some(hasOpened));

describe("current content in historical shared engines", () => {
  it("retains the live door condition before rules326 and preserves the new permanent record from326", () => {
    const source = contentFor(326), pack = greek(source);
    const holding = { kind: "holding", item: "greek-doom-card", role: "actor" };
    const opened = { kind: "box_opened", box: "greek-underworld" };
    door(pack).travelerRequires = [{ kind: "any", conditions: [holding, opened] }];
    pack.places["greek-eleusis-lower-precinct"].backdrops.push({
      backdrop: pack.places["greek-eleusis-lower-precinct"].backdrop,
      requires: [{ kind: "any", conditions: [holding, opened] }],
    });
    const old = greek(contentFor(325, structuredClone(source)));
    const current = greek(contentFor(326, structuredClone(source)));
    expect(hasOpened(old)).toBe(false);
    expect(door(old).travelerRequires).toEqual([holding]);
    expect(old.places["greek-eleusis-lower-precinct"].backdrops.at(-1).requires).toEqual([holding]);
    expect(door(current).travelerRequires[0].conditions[1]).toEqual(opened);
    expect(hasOpened(current)).toBe(true);
  });

  it("preserves main's named war boughs from rules322", () => {
    const old = greek(contentFor(321)), current = greek(contentFor(322));
    const named = current.wars.filter((war) => war.bough !== undefined);
    expect(named.length).toBeGreaterThan(0);
    for (const war of named) {
      expect(old.wars.find((w) => w.id === war.id)).not.toHaveProperty("bough");
      expect(old.items[`${war.id}-bough`].name).toBe(old.items[war.item].name);
      expect(current.items[`${war.id}-bough`].name).toBe(war.bough);
    }
  });

  it("loads the fuel-item engine with current content", () => {
    expect(typeof sharedEngine(251).cardShared).toBe("function");
  });

  it("gives released rules 350 the original guards and rules 351 their shields", () => {
    const old = greek(contentFor(350)), current = greek(contentFor(351));
    expect(old.avatars["greek-guard"].requires).toBeUndefined();
    expect(old.avatars["greek-shieldless-guard"]).toBeUndefined();
    expect(old.items["greek-royal-shield"]).toBeUndefined();
    expect(current.avatars["greek-guard"].requires).toContainEqual({ kind: "guard_ready", actor: "greek-guard" });
    expect(current.items["greek-royal-shield"].holder).toBe("greek-guard");
    expect(typeof sharedEngine(350).cardShared).toBe("function");
  });

  it("maps canonical Press recipes to their historical maker only before rules326", () => {
    const source = contentFor(326), pack = greek(source);
    const recipes = [
      ["greek-wine-skin", "greek-wine-press", "greek-grapes"],
      ["greek-oil-flask", "greek-olive-press", "greek-agora-olives"],
    ];
    expect(pack.items["greek-acharnae-wine"]).toBeUndefined();
    expect(pack.items["greek-acharnae-oil"]).toBeUndefined();
    for (const [id, place, input] of recipes) {
      pack.items[id].home = place;
      pack.items[id].locked = { by: place, consumes: [input] };
    }
    const old = greek(contentFor(325, structuredClone(source)));
    const current = greek(contentFor(326, structuredClone(source)));
    for (const [id] of recipes) {
      expect(old.items[id].locked.by).toBe("greek-story-aristophanes-acharnians-first");
      expect(old.items[id].home).toBe(pack.items[id].home);
      expect(old.items[id].locked.consumes).toEqual(pack.items[id].locked.consumes);
      expect(current.items[id]).toEqual(pack.items[id]);
    }
  });

  it("keeps the Piraeus starter Bowstring in released rules", () => {
    const old = greek(contentFor(339)), current = greek(contentFor(340));
    expect(old.items["greek-bowstring"].holder).toBe("greek-piraeus");
    expect(old.items["greek-bowstring"]).not.toHaveProperty("startsUsed");
    expect(old.items["greek-bowstring"]).not.toHaveProperty("locked");
    expect(current.items["greek-bowstring"].startsUsed).toBe(true);
    expect(current.items["greek-bowstring"].locked.by).toBe("greek-story-euripides-phoenician-women-first");
  });

  it("keeps the former weavers and heirloom on rules 351 and reveals the shared Loom on rules 352", () => {
    const oldContent = contentFor(351), newContent = contentFor(352);
    const old = greek(oldContent), current = greek(newContent);
    const loom = "greek-loom", bow = "greek-story-sophocles-philoctetes-object", string = "greek-bowstring";
    expect(old.revision).toBe(103);
    expect(packFrom(oldContent, "willows").revision).toBe(11);
    expect(old.avatars["greek-penelope"]).toBeUndefined();
    expect(old.choices.some((choice) => choice.subject === "greek-penelope")).toBe(false);
    expect(old.avatars["greek-odysseus"].heirloom).toEqual([loom, bow, string]);
    expect(old.items[loom].scattersAboard).toBe(true);
    expect(old.items[string]).toMatchObject({
      scattersAboard: true,
      locked: { by: "greek-story-euripides-phoenician-women-first", tool: loom },
    });
    expect(old.items[string].locked.requires).toBeUndefined();
    expect(packFrom(oldContent, "willows").items["willows-rope"].locked.by).toBe("willows-swede");
    expect(current.avatars["greek-penelope"].place).toBe("greek-pagasae");
    expect(current.choices.some((choice) => choice.subject === "greek-penelope" && choice.on === "talk")).toBe(true);
    expect(current.avatars["greek-odysseus"].heirloom).toEqual([bow, "greek-strung-bow"]);
    expect(current.items[loom].scattersAboard).toBeUndefined();
    expect(current.items[string].locked).toMatchObject({
      by: "greek-penelope",
      requires: [{ kind: "item_used_up", item: "greek-strung-bow" }],
    });
    expect(packFrom(newContent, "willows").items["willows-rope"].locked.by).toBe("greek-story-euripides-phoenician-women-first");
  });

  it.each([324, 351, 352])("starts every opening history with the cast for rules %s", (version) => {
    const engine = sharedEngine(version);
    const histories = engine.cardContent.files["v2/card-game/world-history.json"].worlds;
    for (const index of histories.keys()) {
      const seed = histories.length + index;
      const { ok, error, world } = JSON.parse(engine.cardShared(JSON.stringify({ op: "create", seed, history: true })));
      expect(ok, error).toBe(true);
      expect(world.turn).toBeGreaterThan(0);
      expect(Object.hasOwn(world.actors, "greek-penelope")).toBe(version >= 352);
    }
  });

  it.each([324, 325, 326, 339, 340, 351])("loads and creates a world in released engine %s", (version) => {
    const engine = sharedEngine(version);
    const result = JSON.parse(engine.cardShared(JSON.stringify({ op: "create", seed: 17 })));
    expect(result.ok, result.error).toBe(true);
    expect(result.world).toBeDefined();
    const view = JSON.parse(engine.cardShared(JSON.stringify({ op: "view", world: result.world, actor: "vale", claimed: ["vale"], present: ["vale"] })));
    expect(view.ok, view.error).toBe(true);
    expect(view.actions.length).toBeGreaterThan(0);
  });
});
