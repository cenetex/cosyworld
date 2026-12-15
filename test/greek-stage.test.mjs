import { expect, it } from "vitest";
import { storyPortrait } from "../v2/card-game/greek-stage.mjs";
import {
  inkRegion,
  stageModelAllowed,
} from "../v2/card-game/greek-stage-policy.mjs";

it("animates Oedipus's story forms and the guard's encounters", () => {
  const actor = { id: "greek-colonus-keeper" };
  for (const form of ["blind", "exile"]) {
    expect(storyPortrait({ ...actor, cutout: `./assets/greek-drama/oedipus-${form}.webp` })).toBe(false);
  }
  expect(storyPortrait({ id: "greek-guard", cutout: "./assets/greek-drama/guard-royal-spear.webp" })).toBe(false);
  expect(storyPortrait({ id: "greek-ismene", cutout: "./assets/greek-drama/chthonic-ismene.png" })).toBe(false);
  expect(storyPortrait({ id: "greek-story-aristophanes-thesmophoria-second", role: "greek-story-aristophanes-thesmophoria-second", cutout: "./assets/greek-drama/repertoire-greek-story-aristophanes-thesmophoria-second.webp" })).toBe(false);
});

it("preserves authored portraits outside ordinary stage poses", () => {
  const portrait = "assets/greek-drama/chthonic-antigone.png";
  const actor = {
    id: "greek-antigone",
    presence: "present",
    pose: "speak",
    cutout: "./" + portrait,
  };
  const state = { locationId: "greek-gate" };
  expect(inkRegion("pond")).toBe("pond");
  expect(inkRegion("theatre", "shared-homes")).toBe("pond");
  expect(inkRegion("elysium-void-099")).toBe("void");
  expect(inkRegion("greek-academy-porch")).toBe("greek");
  expect(inkRegion("forest-trail")).toBeNull();
  expect(
    stageModelAllowed(actor, portrait, {
      ...state,
      held: "lamp",
      prop: "lamp",
    }),
  ).toBe(true);
  expect(
    stageModelAllowed(actor, portrait, { ...state, held: "lamp", prop: "oil" }),
  ).toBe(false);
  expect(stageModelAllowed(actor, portrait, state)).toBe(true);
  for (const flag of [
    "obscured",
    "reviewing",
    "drawn",
    "held",
    "combat",
  ]) {
    expect(stageModelAllowed(actor, portrait, { ...state, [flag]: true })).toBe(
      false,
    );
  }
  for (const change of [
    { presence: "departed" },
    { pose: "sleep" },
    { pose: "guard" },
    { cutout: "./custom.png" },
    { movement: { kind: "leave" } },
  ]) {
    expect(stageModelAllowed({ ...actor, ...change }, portrait, state)).toBe(
      false,
    );
  }
  expect(
    stageModelAllowed(actor, portrait, { locationId: "solar-sun-gate" }),
  ).toBe(false);
});

it("picks 3D story forms from world state over the default cutout", async () => {
  const { stageRole } = await import("../v2/card-game/greek-stage.mjs");
  const world = { actors: {
    "greek-colonus-keeper": { curses: { exile: {} } },
    "greek-ajax": { curses: { mad: {} } },
    "greek-tiresias": { exile: null },
  }, items: {} };
  const cutout = "./assets/greek-drama/default.webp";
  expect(stageRole({ id: "greek-colonus-keeper", cutout }, world).role).toBe("greek-colonus-keeper-exile");
  expect(stageRole({ id: "greek-ajax", cutout }, world).role).toBe("greek-ajax-mad");
  expect(stageRole({ id: "greek-tiresias", cutout }, world).role).toBe("greek-tiresias-exile");
  expect(stageRole({ id: "greek-ajax", cutout }, { actors: {}, items: {} }).role).toBe("greek-ajax");
});
