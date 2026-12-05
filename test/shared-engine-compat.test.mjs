import { describe, expect, it } from "vitest";
import { contentFor, sharedEngine } from "./fixtures/shared-engine.mjs";

const greek = (content) => content.files["v2/card-game/packs.json"].packs.find((p) => p.id === "greek-drama");
const door = (pack) => pack.routes.find((r) => r.to === "greek-underworld");
const hasOpened = (node) => node?.kind === "box_opened" || Boolean(node && typeof node === "object" && Object.values(node).some(hasOpened));

describe("current content in historical shared engines", () => {
  it("keeps the live card condition and downgrades the new permanent record before rules 322", () => {
    const old = greek(contentFor(321)), current = greek(contentFor(322));
    expect(hasOpened(old)).toBe(false);
    expect(door(old).travelerRequires[0])
      .toEqual({ kind: "holding", item: "greek-doom-card", role: "actor" });
    expect(hasOpened(current)).toBe(true);
    expect(door(current).travelerRequires[0].conditions[1])
      .toEqual({ kind: "box_opened", box: "greek-underworld" });
  });

  it("loads the fuel-item engine with current route and backdrop conditions", () => {
    expect(typeof sharedEngine(251).cardShared).toBe("function");
  });

  it("maps the Press places to their historical NPC maker only before rules 323", () => {
    const source = contentFor(323), pack = greek(source);
    for (const [id, place] of [
      ["greek-wine-skin", "greek-wine-press"],
      ["greek-acharnae-wine", "greek-wine-press"],
      ["greek-acharnae-oil", "greek-olive-press"],
    ]) {
      pack.items[id].locked.by = place;
      pack.items[id].home = place;
    }
    const old = greek(contentFor(322, structuredClone(source)));
    const current = greek(contentFor(323, structuredClone(source)));
    for (const id of ["greek-wine-skin", "greek-acharnae-wine", "greek-acharnae-oil"]) {
      expect(old.items[id].locked.by).toBe("greek-story-aristophanes-acharnians-first");
      expect(current.items[id]).toEqual(pack.items[id]);
      expect(old.items[id].home).toBe(pack.items[id].home);
      expect(old.items[id].locked.consumes).toEqual(pack.items[id].locked.consumes);
    }
  });

  it.each([321, 322])("loads and creates a world in released engine %s", (version) => {
    const engine = sharedEngine(version);
    const result = JSON.parse(engine.cardShared(JSON.stringify({ op: "create", seed: 17 })));
    expect(result.ok, result.error).toBe(true);
    expect(result.world).toBeDefined();
    const view = JSON.parse(engine.cardShared(JSON.stringify({ op: "view", world: result.world, actor: "vale", claimed: ["vale"], present: ["vale"] })));
    expect(view.ok, view.error).toBe(true);
    expect(view.actions.length).toBeGreaterThan(0);
  });
});
