import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { chooseHeldItem } from "../v2/card-game/held-item.mjs";
import { bowIdentities, heroBowItem } from "../v2/card-game/bow-art.mjs";
import { createStageScenery } from "../v2/card-game/stage-scenery.mjs";
import { embeddedProp } from "../v2/card-game/embedded-props.mjs";

it("removes the duplicate bow prop while preserving its accessible held label", () => {
  const world = createWorld({ opening: false, packScopes: { "greek-drama": "full" } });
  const identity = bowIdentities[0], id = identity.actorIds[0];
  world.items[heroBowItem].holder = id;
  chooseHeldItem(world, id, heroBowItem);
  let removed = 0, label;
  const preview = { remove: () => { removed++; } };
  const figure = {
    querySelector: (selector) => {
      if (selector === ".portrait-body > img") return { dataset: { source: `./${identity.reference}` } };
      if (selector === ".portrait-held-item:not([data-trade-prop])") return preview;
      throw new Error("Unexpected portrait selector " + selector);
    },
    setAttribute: (key, value) => { if (key === "aria-label") label = value; },
  };
  const view = createStageScenery({
    backdrop: { addEventListener() {} }, getWorld: () => world,
    knownName: (who) => who === id ? "Heracles" : "Bow of Heracles",
  });
  view.renderHeldItem(figure, { id }, heroBowItem);
  expect(removed).toBe(1);
  expect(label).toBe("Heracles holds Bow of Heracles");
  expect(embeddedProp(world, id, heroBowItem, identity.identityReference)).toBe(false);
  expect(embeddedProp(world, id, "cloth", identity.reference)).toBe(false);
});

it("suppresses painted guard equipment and keeps borrowed shields visible", () => {
  const world = createWorld({ opening: false, packScopes: { "greek-drama": "full" } });
  expect(embeddedProp(world, "greek-guard", "greek-guards-spear",
    "./assets/greek-drama/guard-royal-spear.webp")).toBe(true);
  expect(embeddedProp(world, "greek-guard", "greek-royal-shield",
    "./assets/greek-drama/guard-royal.png")).toBe(true);
  expect(embeddedProp(world, "greek-shieldless-guard", "greek-royal-shield",
    "./assets/greek-drama/guard-shieldless.webp")).toBe(false);
  expect(embeddedProp(world, "vale", "greek-guards-spear", "./assets/vale.png")).toBe(false);
});
