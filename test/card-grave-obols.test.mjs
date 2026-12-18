import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { itemPlace } from "../v2/card-game/world/items.mjs";

const FARE = "greek-jurors-pay",
  LANDING = "greek-underworld",
  FAR_BANK = "greek-aether-bank";

// Vale buried at home, waiting at the Landing, with the clock just before dawn.
function buriedVale() {
  const s = createWorld({ opening: false, seed: 17, packScopes: { "greek-drama": "full" } });
  s.sharedVersion = 1;
  s.controlledActors = s.presentActors = s.heldActors = ["vale", "mara"];
  const home = homeOf("vale", s);
  s.actors.vale.fate = { state: "grave", place: home, home, turn: 0, rites: ["anoint", "shroud", "bury"] };
  s.actors.vale.place = LANDING;
  s.actors.mara.place = home;
  s.turn = s.revision = 46;
  return { s, home };
}
const waitAll = (s, turns) => {
  for (let i = 0; i < turns; i++) {
    const who = i % 2 ? "mara" : "vale";
    s = play(s, legalActions(s, who).find((a) => a.kind === "wait"), s.revision, who).state;
  }
  return s;
};
const ferry = (s) => legalActions(s, "vale").find((a) => a.kind === "expedition");

describe("the Obols for the dead", () => {
  it("leaves a buried player waiting while no Obols lie at the grave", () => {
    let { s } = buriedVale();
    s = waitAll(s, 2);
    expect(legalActions(s, "vale").map((a) => a.kind).every((k) => k === "wait")).toBe(true);
  });

  it("gives the shade Obols left at the grave overnight, then Charon takes them", () => {
    let { s, home } = buriedVale();
    s.items[FARE].holder = home;
    s = waitAll(s, 2);
    expect(s.items[FARE].holder).toBe("vale");
    expect(s.log.some((e) => /Obols left at Vale's grave pass to Vale's shade/.test(e.text))).toBe(true);
    const crossing = ferry(s);
    expect(crossing?.label).toBe("Give the Obols to Charon");
    s = play(s, crossing, s.revision, "vale").state;
    expect(s.actors.vale.place).toBe(FAR_BANK);
    // The Obols scatter back into the world; the dead stay dead.
    expect(itemPlace(s, FARE)).not.toBe("vale");
    expect(s.items[FARE].holder).not.toBe("vale");
    expect(s.actors.vale.fate.state).toBe("grave");
    // No boat back: only the Aether is ahead.
    const labels = legalActions(s, "vale").map((a) => a.label);
    expect(labels).toContain("Enter Aether");
    expect(labels).not.toContain("Take the return boat");
    validateWorld(s);
    expect(decodeSave(encodeSave(s)).actors.vale.place).toBe(FAR_BANK);
  });

  it("does not pass Obols taken from the grave before dawn", () => {
    let { s, home } = buriedVale();
    s.items[FARE].holder = home;
    s = waitAll(s, 1);
    s.items[FARE].holder = "greek-assembly";
    s = waitAll(s, 1);
    expect(s.items[FARE].holder).not.toBe("vale");
    expect(ferry(s)).toBeUndefined();
  });
});
