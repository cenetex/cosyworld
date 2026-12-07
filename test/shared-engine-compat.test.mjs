import { describe, expect, it } from "vitest";
import { contentFor, sharedEngine } from "./fixtures/shared-engine.mjs";

const greek = (content) => content.files["v2/card-game/packs.json"].packs.find((p) => p.id === "greek-drama");
const door = (pack) => pack.routes.find((r) => r.to === "greek-underworld");
const hasOpened = (node) => node?.kind === "box_opened" || Boolean(node && typeof node === "object" && Object.values(node).some(hasOpened));

describe("current content in historical shared engines", () => {
  it("keeps the original Void catalog for rules 352 and opens the frontier under 353", () => {
    const elysium = (version) => contentFor(version).files["v2/card-game/packs.json"].packs
      .find((pack) => pack.id === "elysium");
    const older = elysium(352), latest = elysium(353);
    expect(older.revision).toBe(7);
    expect(older.items["elysium-ring-outer"].holder).toBe("elysium-observatory");
    expect(older.places["elysium-void-009"]).toBeUndefined();
    expect(older.avatars["elysium-frontier-resident-010"]).toBeUndefined();
    expect(latest.revision).toBe(8);
    expect(latest.places["elysium-void-009"]).toBeDefined();
  });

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
    const source = contentFor(322), pack = greek(source);
    const war = pack.wars[0];
    war.bough = "Theban Truce Bough";
    pack.items[`${war.id}-bough`].name = war.bough;
    const old = greek(contentFor(321, structuredClone(source)));
    const current = greek(contentFor(322, structuredClone(source)));
    expect(old.wars.find((w) => w.id === war.id)).not.toHaveProperty("bough");
    expect(old.items[`${war.id}-bough`].name).toBe(old.items[war.item].name);
    expect(current.items[`${war.id}-bough`].name).toBe(war.bough);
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

  it.each([324, 325, 326, 339, 340])("loads and creates a world in released engine %s", (version) => {
    const engine = sharedEngine(version);
    const result = JSON.parse(engine.cardShared(JSON.stringify({ op: "create", seed: 17 })));
    expect(result.ok, result.error).toBe(true);
    expect(result.world).toBeDefined();
    const view = JSON.parse(engine.cardShared(JSON.stringify({ op: "view", world: result.world, actor: "vale", claimed: ["vale"], present: ["vale"] })));
    expect(view.ok, view.error).toBe(true);
    expect(view.actions.length).toBeGreaterThan(0);
  });
});
