import { expect, it } from "vitest";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { decodeSave, encodeSave, legalActions } from "../v2/card-game/world.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const THETIS = "greek-thetis";
const STEM = "greek-story-euripides-andromache";
const ANDROMACHE = `${STEM}-first`;
const PELEUS = `${STEM}-second`;
const ALTAR = `${STEM}-first-answer`;
const ROOF = `${STEM}-second-answer`;
const WINE = "greek-unmixed-wine";

const offered = (t, id) =>
  legalActions(t.s).some((a) => a.kind === "choose" && a.choiceId === id);
const outcome = (t) => t.s.packs[PACK].choices[`${STEM}-outcome`];
function heard() {
  const world = greekStart();
  world.actors.vale.place = THETIS;
  world.actors.vale.visited.push(THETIS);
  return traveler(world).talk(ANDROMACHE);
}

it("lets Andromache hold Thetis's altar once she trusts the traveler", () => {
  const t = heard();
  expect(offered(t, ALTAR)).toBe(false);
  expect(offered(t, ROOF)).toBe(true);
  t.s.items[WINE].holder = "vale";
  t.drop(WINE);
  expect(t.s.actors[ANDROMACHE].trust.vale).toBe(1);
  expect(offered(t, ALTAR)).toBe(true);
  t.act("choose", { choiceId: ALTAR });
  expect(outcome(t)).toBe("first");
  expect(offered(t, ROOF)).toBe(false);
  t.talk(ANDROMACHE);
  expect(t.s.packs[PACK].receipts["greek-thetis-stand-with-andromache"]).toBe(t.s.turn);
  expect(decodeSave(encodeSave(t.s)).packs[PACK].choices[`${STEM}-outcome`]).toBe("first");
});

it("lets Peleus take Andromache and her son under his roof", () => {
  const t = heard();
  expect(entityActive(t.s, "greek-thetis-cheese")).toBe(false);
  t.act("choose", { choiceId: ROOF });
  expect(outcome(t)).toBe("second");
  expect(entityActive(t.s, "greek-thetis-cheese")).toBe(true);
  expect(offered(t, ALTAR)).toBe(false);
});
