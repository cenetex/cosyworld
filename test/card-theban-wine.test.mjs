import { describe, expect, it } from "vitest";
import { exits } from "../v2/card-game/world.mjs";
import { gateHeld } from "../v2/card-game/gate-presence.mjs";
import { worldLife, homeOf } from "../v2/card-game/resident-home.mjs";
import { settleThebanWine } from "../v2/card-game/migrations/theban-wine.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { askCreonWithIsmene } from "./helpers/b-thebes.mjs";

const GUARD = "greek-guard",
  WINE = "greek-wine-skin",
  WRIT = "greek-creon-writ",
  TOKEN = "greek-household-token";
const out = (t) =>
  exits(t.s, "greek-gate", "vale").includes("greek-battlefield");
const lastText = (t) => t.s.log.at(-1)?.text ?? "";
const living = (run) => {
  const was = worldLife.on;
  worldLife.on = true;
  try {
    return run();
  } finally {
    worldLife.on = was;
  }
};

describe("the guard's Wine", () => {
  it("finds the Wine away from the gate and the guard asking for it", () => {
    const t = traveler(greekStart());
    expect(t.s.items[WINE].holder).toBe("greek-courtyard");
    expect(t.s.actors[GUARD].want).toMatchObject({ kind: "item", target: WINE });
    t.move("gate").talk("guard");
    expect(t.s.log.some((e) => /Bring me Wine/u.test(e.text ?? ""))).toBe(true);
    expect(out(t)).toBe(false);
  });

  it("sends the guard to drink with Myrto and opens the gate while he is away", () =>
    living(() => {
      const t = traveler(greekStart());
      t.take("wine-skin").move("gate").give("wine-skin", "guard");
      expect(homeOf(GUARD, t.s)).toBe("greek-harbor");
      for (let i = 0; i < 4 && !out(t); i++) t.act("wait");
      expect(t.s.actors[GUARD].place).not.toBe("greek-gate");
      expect(out(t)).toBe(true);
      t.move("battlefield");
      expect(t.s.actors.vale.place).toBe("greek-battlefield");
    }));

  it("has Myrto expect him, then the guard drinks with her and goes back to his post", () =>
    living(() => {
      const t = traveler(greekStart());
      t.take("wine-skin").move("gate").give("wine-skin", "guard");
      t.move("harbor");
      for (let i = 0; i < 3 && !/second cup/u.test(lastText(t)); i++)
        t.talk("shipmaster");
      expect(lastText(t)).toMatch(/He never drinks alone/u);
      t.s.actors[GUARD].place = "greek-harbor";
      for (let i = 0; i < 4 && t.s.items[WINE].holder === GUARD; i++)
        t.act("wait");
      expect(t.s.log.some((e) => e.text === "The Gate Guard drinks the Wine with Myrto the Shipmaster.")).toBe(true);
      expect(t.s.items[WINE].holder).not.toBe(GUARD);
      expect(homeOf(GUARD, t.s)).toBe("greek-gate");
      t.s.actors[GUARD].place = "greek-gate";
      t.move("gate");
      t.act("wait");
      expect(out(t)).toBe(false);
    }));
});

describe("the Wine in someone else's hand", () => {
  it("draws the guard from the gate to the harbor, where one cup for three meets his want", () =>
    living(() => {
      const t = traveler(greekStart());
      t.take("wine-skin").move("gate");
      t.act("move", { target: "greek-courtyard" });
      expect(t.s.actors[GUARD].place).toBe("greek-courtyard");
      t.act("accompany", { target: GUARD, destination: "greek-road-thebes" });
      t.act("move", { target: "greek-harbor" });
      expect([t.s.actors[GUARD].place, t.s.items[WINE].holder]).toEqual(["greek-harbor", "vale"]);
      t.act("eat", { item: WINE, target: null });
      expect(t.s.log.some((e) => e.verb === "want_met" && e.actorId === GUARD)).toBe(true);
      expect(t.s.log.some((e) => /Myrto the Shipmaster share it/u.test(e.text ?? ""))).toBe(true);
      for (let i = 0; i < 12 && t.s.actors[GUARD].place !== "greek-gate"; i++) t.act("wait");
      expect(t.s.actors[GUARD].place).toBe("greek-gate");
    }));
});

describe("Creon's Writ for Ismene", () => {
  const withToken = () => {
    const t = traveler(greekStart());
    t.move("well").take("water-jar");
    t.move("courtyard").give("water-jar", "baker");
    return t.act("ask", { item: TOKEN });
  };

  it("keeps the token with Dione, in another room from Ismene", () => {
    const t = traveler(greekStart());
    expect(t.s.items[TOKEN].holder).toBe("greek-baker");
    expect(t.s.actors["greek-ismene"].place).toBe("greek-sanctuary");
    expect(t.s.actors["greek-ismene"].want).toMatchObject({ target: TOKEN });
  });

  it("gives no writ for Ismene without her token in her hand", () => {
    const t = traveler(greekStart());
    t.s = askCreonWithIsmene(t.s);
    expect(t.s.items[WRIT].holder).toBe("greek-creon");
  });

  it("gives the writ when Ismene comes with her token, and the writ opens the gate", () => {
    const t = withToken().move("sanctuary").give("household-token", "ismene");
    t.walkWith("ismene", "palace");
    expect(t.s.actors["greek-ismene"].place).toBe("greek-palace");
    t.talk("creon");
    expect(t.s.log.some((e) => /I speak for our house/u.test(e.text ?? ""))).toBe(true);
    expect(t.s.items[WRIT].holder).toBe("vale");
    t.move("gate").give("creon-writ", "guard");
    living(() => {
      const held = () => gateHeld(t.s, "greek-gate", "greek-battlefield", "vale");
      for (let i = 0; i < 8 && held(); i++) t.act("wait");
      expect(t.s.actors[GUARD].place).not.toBe("greek-gate");
      expect(held()).toBeNull();
    });
  });
});

describe("an older save", () => {
  it("re-reads the guard's and Ismene's wants and makes Myrto his drinking friend", () => {
    const t = traveler(greekStart());
    const s = t.s;
    s.actors[GUARD].want = { kind: "item", target: "greek-bread", since: 0, refusals: 0, step: { verb: "eat" } };
    s.actors["greek-ismene"].want = { kind: "person", target: "greek-theseus", since: 0, refusals: 0 };
    s.items[TOKEN].holder = "greek-ismene";
    s.actors["greek-shipmaster"].trust[GUARD] = 0;
    settleThebanWine(s);
    expect(s.actors[GUARD].want).toMatchObject({ kind: "item", target: WINE });
    expect(s.actors["greek-ismene"].want).toMatchObject({ kind: "person", target: "greek-creon" });
    expect(s.actors["greek-shipmaster"].trust[GUARD]).toBe(2);
  });
});
