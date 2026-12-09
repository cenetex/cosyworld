// A pack switches off and on mid-world (rules 98): its own content sleeps
// as it is, and everyone and everything from elsewhere in it is scattered.
import { describe, expect, it } from "vitest";
import {
  createWorld,
  encodeSave,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { entityActive, GROUPS, groupAwake } from "../v2/card-game/pack-registry.mjs";
import { packToggleBlock } from "../v2/card-game/pack-toggle.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { questsOf } from "../v2/card-game/want.mjs";
import { reload } from "./helpers/play.mjs";

const [SEA, HOPPY, COTTAGE, SHORE] = ["sea", "hoppy", "cottage", "shore"];
const off = (pack) => ({ kind: "pack", pack, enable: false });
const on = (pack) => ({ kind: "pack", pack, enable: true });
function world(edit = () => {}) {
  const s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
  Object.assign(s.actors.vale, { place: "greek-well" });
  s.actors.keeper.place = s.actors.moth.place = "greek-well";
  s.items.lamp.holder = "vale";
  s.items.oil.holder = s.items.bell.holder = "greek-well";
  edit(s);
  return reload(s);
}
const ok = (result) => {
  expect(result.error).toBeUndefined();
  return result.state;
};

describe("switching a pack off and on (rules 98)", () => {
  it("scatters others from its places, the same way every time", () => {
    const s = world();
    expect(s.disabledPacks).toBeUndefined();
    const after = ok(play(s, off(SEA)));
    expect(after.disabledPacks).toEqual([SEA]);
    expect(after.actors.vale.place).toBe("pond");
    expect(after.items.lamp.holder).toBe("vale");
    // Hoppy Cat is a pack of its own and stays awake with the Sea off.
    expect(entityActive(after, "hoppycat-signal-jetty")).toBe(true);
    expect(after.actors.keeper.place).toBe("pond");
    expect(play(world(), off(SEA)).state).toEqual(after);
  });

  it("keeps its own content dormant and returns it as it was", () => {
    const s = world((w) => (w.items["greek-water-jar"].holder = "vale"));
    const before = structuredClone(s.actors["greek-elder"]);
    const quiet = ok(play(s, off(SEA)));
    expect(entityActive(quiet, "greek-well")).toBe(false);
    expect(entityActive(quiet, "greek-elder")).toBe(false);
    // Carried, its thing is set down to sleep where its carrier stood.
    expect(quiet.items["greek-water-jar"].holder).toBe("greek-well");
    expect(entityActive(quiet, "greek-water-jar")).toBe(false);
    const back = ok(play(reload(quiet), on(SEA)));
    expect(back.actors["greek-elder"]).toEqual(before);
    expect(entityActive(back, "greek-water-jar")).toBe(true);
    expect(back.actors.vale.place).toBe("pond");
  });

  it("ends a fight there and keeps a want that names it", () => {
    const each = (v) => ({ keeper: v, "greek-elder": v });
    const w = ok(play(world(), legalActions(world())[0]));
    w.actors["greek-elder"].place = w.actors.keeper.place = "greek-well";
    Object.assign(w.peaceUntil, each(0));
    const [challenger, defender] = Object.keys(each());
    const fight = { challenger, defender, location: "greek-well", item: null };
    w.standoffs = [{ ...fight, answered: false, opened: w.turn }];
    for (const field of ["guarding", "struck", "steppedBack"])
      w.standoffs[0][field] = each(false);
    w.standoffs[0].resolve = each(4);
    const want = (target) => ({ kind: "item", target, refusals: 0, since: 0 });
    w.actors.moth.want = want("greek-water-jar");
    // Vale, who joined the fight on arriving, may not switch out of it.
    const busy = structuredClone(w);
    for (const field of ["guarding", "struck", "steppedBack", "resolve"])
      busy.standoffs[0][field].vale = field === "resolve" ? 4 : false;
    busy.peaceUntil.vale = 0;
    expect(play(reload(busy), off(SEA)).error).toMatch(/Not during a fight/);
    const after = ok(play(reload(w), off(SEA)));
    expect(after.standoffs).toEqual([]);
    expect(questsOf(after, "moth").map((q) => q.target)).toEqual([
      "greek-water-jar",
    ]);
    expect(after.actors.moth.gaveUp).toBeUndefined();
  });

  it("switches the shore off: the first pack on takes everyone in", () => {
    const s = world((w) => {
      w.actors.vale.place = w.items.cloth.holder = "attic";
      Object.assign(w.items.lamp, { holder: "attic", lit: true });
    });
    const moves = (w) => legalActions(w).map((a) => a.target);
    expect(moves(s)).toContain("forest-cottage");
    expect(moves(ok(play(s, off(COTTAGE))))).not.toContain("forest-cottage");
    const quiet = ok(play(s, off(SHORE)));
    expect(quiet.actors.vale.place).toBe("forest-cottage");
    for (const id of ["keeper", "lamp", "attic"])
      expect(entityActive(quiet, id)).toBe(false);
    expect(moves(quiet)).not.toContain("attic");
    // Then the Cottage: everyone goes to the Sea's start, then Hoppy Cat's.
    const sea = ok(play(reload(quiet), off(COTTAGE)));
    expect(sea.actors.vale.place).toBe("greek-harbor");
    const hoppy = ok(play(sea, off(SEA)));
    expect(hoppy.actors.vale.place).toBe("hoppycat-signal-jetty");
    expect(play(hoppy, off(HOPPY)).error).toMatch(/One world pack/);
  });

  it("breaks a signal in progress where no player is left (rules 99)", () => {
    const s = world((w) => {
      w.actors.vale.place = "pond";
      w.crossings["pond-clearing"].phase = 1;
    });
    const quiet = ok(play(s, off(SHORE)));
    expect(quiet.actors.vale.place).not.toBe("pond");
    expect(quiet.crossings["pond-clearing"]).toMatchObject({ phase: 0 });
    expect(validateWorld(quiet)).toBe(quiet);
  });

  it("waits for the first crossing to switch the shore off", () => {
    const opening = createWorld({ opening: true, seed: 3 });
    expect(play(opening, off(SHORE)).error).toMatch(/first crossing/);
    // Other packs switch during the opening, which stays uncrossed.
    const quiet = ok(play(ok(play(opening, off(SEA))), off(COTTAGE)));
    expect(quiet.opening).toEqual(opening.opening);
  });

  it("turns a rest step from its sanctuary and keeps its ship's crew", () => {
    const garden = "hoppycat-halfway-tea-garden";
    const s = world((w) => {
      w.actors.vale.sanctuary = garden;
      const rest = { kind: "place", target: garden, since: 0, refusals: 0 };
      w.actors.vale.want = { ...rest, step: { verb: "rest" } };
    });
    const after = ok(play(s, off(HOPPY)));
    expect(after.actors.vale.sanctuary).toBeUndefined();
    expect(after.actors.vale.want.step.verb).toBe("rest");
    expect(entityActive(after, after.actors.vale.want.target)).toBe(true);
    const crew = world((w) => {
      w.actors.vale.place = w.actors["greek-elder"].place = "greek-ship";
      Object.assign(w.transports["greek-ship"], {
        phase: "arrived",
        riders: ["greek-elder", "vale"],
      });
    });
    expect(ok(play(crew, off(SEA))).transports["greek-ship"].riders).toEqual([
      "greek-elder",
    ]);
  });

  it("keeps one pack on, and shared worlds as they are", () => {
    const s = world();
    expect(play(s, off("badger-forest")).error).toMatch(/Only a world pack/);
    // Another pack's ship at a dock that goes quiet puts in at home.
    const ship = world((w) => {
      w.actors.vale.place = "greek-ship";
      const at = { phase: "arrived", dock: "hoppycat-signal-jetty" };
      Object.assign(w.transports["greek-ship"], at, { riders: ["vale"] });
    });
    const home = ok(play(ship, off(HOPPY)));
    expect(home.transports["greek-ship"].dock).toBe("greek-harbor");
    expect(home.actors.vale.place).toBe("greek-harbor");
    let w = ok(play(s, off(SEA)));
    w = ok(play(ok(play(w, off(HOPPY))), on(HOPPY)));
    w = ok(play(ok(play(w, off(SHORE))), off(COTTAGE)));
    expect(play(w, off(HOPPY)).error).toMatch(/One world pack/);
    expect(play(w, off(SEA)).error).toMatch(/off already/);
    const { world: shared } = dispatchShared({
      op: "create",
      save: encodeSave(s),
    });
    const asked = dispatchShared({
      op: "play",
      world: shared,
      actor: "vale",
      action: off(SEA),
    });
    expect(asked.error).toMatch(/Shared worlds keep every/);
  });

  it("keeps the default world valid through random play, switches and reloads", () => {
    // The real pack scopes (Greek at its opening release), not "full".
    let rnd = 999;
    const next = () => (rnd = (rnd * 1103515245 + 12345) >>> 0) / 2 ** 32;
    const step = (s, n) => {
      for (let i = 0; i < n; i++) {
        const acts = legalActions(s).filter((a) => a.kind !== "drop");
        const r =
          acts.length && play(s, acts[Math.floor(next() * acts.length)]);
        if (r?.ok) s = r.state;
      }
      return s;
    };
    const plans = [[SEA], [HOPPY], [COTTAGE], [SHORE, COTTAGE], [SEA, SHORE]];
    let switched = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const base = step(createWorld({ seed }), 20);
      for (const plan of plans) {
        let s = base;
        for (const g of plan) {
          const r = play(s, off(g));
          if (r.ok) [s, switched] = [r.state, switched + 1];
        }
        s = reload(step(s, 10));
        for (const g of [...plan].reverse())
          if (s.disabledPacks?.includes(g)) s = play(s, on(g)).state;
        expect(validateWorld(reload(step(s, 3)))).toBeTruthy();
      }
    }
    expect(switched).toBeGreaterThan(8);
  }, 60_000);
});

describe("a pack play needs a boolean enable", () => {
  it("refuses a missing enable and leaves the list alone", () => {
    const after = ok(play(world(), off(SEA)));
    expect(play(after, { kind: "pack", pack: SEA }).error).toBeTruthy();
    expect(after.disabledPacks).toEqual([SEA]);
  });

  it("puts a group to sleep when any group on its way in is off", () => {
    const chains = Object.keys(GROUPS)
      .map((g) => [g, GROUPS[g].reachedBy, GROUPS[GROUPS[g].reachedBy]?.reachedBy])
      .filter(([, , root]) => root);
    expect(chains.length).toBeGreaterThan(0);
    for (const [g, via, root] of chains) {
      expect(groupAwake([], g)).toBe(true);
      expect(groupAwake([via], g)).toBe(false);
      expect(groupAwake([root], g)).toBe(false);
      const w = { ...world(), disabledPacks: [root] };
      expect(packToggleBlock(w, g, "vale")).toBe(`Reached by ${GROUPS[via].name}`);
    }
  });
});
