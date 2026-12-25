import { memoryOf } from "../v2/card-game/memory.mjs";
import { describe, it, expect, vi } from "vitest";
vi.mock("../v2/card-game/forest.json", async (importOriginal) => {
  const real = (await importOriginal()).default;
  const { sanctuary, ...station } = real.places.station;
  return { default: { ...real, places: { ...real.places, station } } };
});

import {
  createWorld,
  exits,
  legalActions,
  play,
  standoffFor,
  encodeSave,
  decodeSave,
  validateWorld,
  plan,
  fightersOf,
  matchingActions,
  strikeDamage,
  wantAPI,
  homeOf as worldHome,
} from "../v2/card-game/world.mjs";
import { avatarPlays, cardPlay } from "../v2/card-game/cards.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { levelOf, newWant, travels } from "../v2/card-game/want.mjs";
import forest from "../v2/card-game/forest.json" with { type: "json" };
import { homeOf } from "../v2/card-game/world/home.mjs";
import { settleStandoffs } from "../v2/card-game/world/standoffs.mjs";
import { homeOf as residentHome } from "../v2/card-game/resident-home.mjs";
import { humanAvatar, humanAvatarIds, humanAvatars } from "../v2/card-game/human-cast.mjs";
import {
  entityActive,
  packDefinitions,
  anchored,
} from "../v2/card-game/pack-registry.mjs";

const act = (s, kind, target, item) => {
  const action = legalActions(s).find(
    (a) =>
      a.kind === kind &&
      (!target || a.target === target) &&
      (!item || a.item === item),
  );
  expect(action, `${kind} ${target || ""}`).toBeTruthy();
  const result = play(s, action);
  expect(result.ok).toBe(true);
  return result.state;
};
const meeting = () => {
  const s = createWorld();
  s.actors.moth.place = "station";
  s.actors.keeper.place = "pond";
  Object.assign(s.actors.wittgenstein, { place: "pond", want: null, metTurn: 0 });
  s.actors.baudrillard.want = null;
  s.items.lamp.holder = "moth";
  s.items.bell.holder = "keeper";
  // Neither resident is after anything, so only the standoff moves them.
  s.actors.moth.want = s.actors.keeper.want = null;
  s.actors.moth.metTurn = s.actors.keeper.metTurn = 0;
  return s;
};

describe("card standoffs", () => {
  it("opens a room battle with a threat; one tap names the verb by trust", () => {
    let s = meeting();
    s.actors.keeper.place = "station";
    expect(avatarPlays(s, "moth").map((a) => a.kind)).toEqual([]);
    expect(play(s, { key: "attack:vale::moth" }).ok).toBe(false);
    s = act(s, "threaten", "moth");
    // Everyone present is a combatant, the keeper too, with four resolve.
    const c = standoffFor(s, "keeper");
    expect(c).toBe(standoffFor(s, "vale"));
    expect(fightersOf(c)).toEqual(["vale", "moth", "keeper"]);
    expect(c.resolve).toEqual({ vale: 4, moth: 4, keeper: 4 });
    const verbs = (cards) =>
      matchingActions(s, cards).map((a) => [a.kind, a.target]);
    expect(verbs(["vale"])).toEqual([["guard", null]]);
    // The threat dropped trust to 0 both ways, so a tap on Pip strikes.
    expect([s.actors.vale.trust.moth, s.actors.moth.trust.vale]).toEqual([0, 0]);
    expect(verbs(["moth"])).toEqual([["attack", "moth"]]);
    // Vale met the keeper with trust 1, so a tap on the keeper guards it.
    expect(verbs(["keeper"])).toEqual([["intercept", "keeper"]]);
    expect(cardPlay(s, ["keeper"]).action.kind).toBe("intercept");
    expect(verbs(["station"])).toEqual([]);
    expect(cardPlay(s, ["station"]).action.kind).toBe("wait");
    expect(cardPlay(s, ["moth"]).action.kind).toBe("attack");
    // No Talk, no second threat, no leaving and no item plays, for anyone.
    for (const id of ["vale", "moth", "keeper"])
      for (const kind of ["talk", "threaten", "move", "take", "trade"])
        expect(legalActions(s, id).map((a) => a.kind)).not.toContain(kind);
    expect(cardPlay(s, ["lamp"]).action).toBeFalsy();
  });
  it("redirects a Strike to a Guard, whose own brace applies", () => {
    let s = meeting();
    s.actors.keeper.place = "station";
    s.turn = s.revision = 3;
    s = act(s, "threaten", "moth");
    const c = standoffFor(s, "vale");
    // The keeper guards Pip, braced; Pip's own brace stays untouched.
    Object.assign(c.covering, { keeper: "moth" });
    c.guarding.keeper = c.guarding.moth = true;
    const roll = strikeDamage(
      { ...s, revision: s.revision + 1 },
      "vale",
      "keeper",
    );
    s = act(s, "attack", "moth");
    const hit = s.log.find((e) => e.verb === "attack" && e.actorId === "vale");
    expect(hit).toMatchObject({
      targetId: "keeper",
      coveredId: "moth",
      guarded: true,
      damage: Math.max(1, roll - 1),
      resolveBefore: 4,
    });
    expect(hit.text).toContain("The keeper steps in front of Pip.");
    expect(standoffFor(s, "vale").resolve.moth).toBe(4);
    // The keeper strikes back at Vale, which ends its Guard.
    expect(s.log.findLast((e) => e.actorId === "keeper")).toMatchObject({
      verb: "attack",
      targetId: "vale",
    });
    expect(standoffFor(s, "vale").covering).toEqual({});
  });
  it("ends after a full round without a Strike, and a Strike starts it again", () => {
    let s = meeting();
    s.actors.keeper.place = "station";
    s = act(s, "threaten", "moth");
    // Pip and the keeper wait; nobody struck, but Vale has not played yet.
    expect(standoffFor(s, "vale").steppedBack).toEqual({
      vale: false,
      moth: true,
      keeper: true,
    });
    // Vale strikes the keeper only once it no longer trusts the keeper.
    expect(legalActions(s).some((a) => a.kind === "attack" && a.target === "keeper")).toBe(false);
    s.actors.vale.trust.keeper = 0;
    const struck = act(s, "attack", "keeper");
    expect(struck.standoffs).toHaveLength(1);
    // Brace, like Guard and Wait, does not keep it going.
    s = act(s, "guard");
    expect(s.standoffs).toEqual([]);
    expect(s.log.map((e) => e.text)).toContain(
      "Nobody strikes for a whole round. The battle ends.",
    );
    expect(s.peaceUntil.keeper).toBe(s.turn + 3);
    expect(legalActions(s).some((a) => a.kind === "move")).toBe(true);
  });
  it("draws arrivals in, and they must play before the round completes", () => {
    const start = meeting();
    start.items.bell.holder = "station";
    // The keeper comes from the pond for the bell while the battle opens.
    delete start.actors.keeper.metTurn;
    start.actors.keeper.want = newWant("item", "bell", 0);
    let s = act(start, "threaten", "moth");
    expect(standoffFor(s, "keeper").steppedBack.keeper).toBe(false);
    // Vale's Brace does not complete the round: the keeper must play first.
    s = act(s, "guard");
    expect(s.standoffs).toEqual([]);
    expect(s.log.find((e) => e.text.startsWith("Nobody strikes")).actorId).toBe(
      "keeper",
    );
  });
  // A three-way battle at the station, nothing in dispute.
  const melee = (patch = {}) => {
    const s = meeting();
    s.actors.keeper.place = "station";
    s.turn = s.revision = 3;
    const all = (v) => ({ vale: v, moth: v, keeper: v });
    s.standoffs = [
      {
        ...{ challenger: "vale", defender: "moth", location: "station" },
        ...{ item: null, opened: 1, answered: true, resolve: all(4) },
        ...{
          guarding: all(false),
          struck: all(false),
          steppedBack: all(false),
        },
        ...{ covering: {}, hitBy: {}, ...patch },
      },
    ];
    validateWorld(s);
    return s;
  };
  it("plans resident plays from the plays, not sides", () => {
    const kind = (s) => {
      const { action } = plan(s, "keeper");
      return [action.kind, action.target];
    };
    expect(kind(melee())).toEqual(["wait", null]);
    expect(kind(melee({ hitBy: { keeper: "vale" } }))).toEqual([
      "attack",
      "vale",
    ]);
    const low = melee({ hitBy: { keeper: "moth" } });
    low.standoffs[0].resolve.keeper = 1;
    expect(kind(low)).toEqual(["guard", null]);
    // It guards a friend who is being struck.
    const friend = melee({ hitBy: { moth: "vale" } });
    friend.actors.keeper.trust.moth = 2;
    expect(kind(friend)).toEqual(["wait", null]);
    friend.actors.keeper.trust.moth = 3;
    expect(kind(friend)).toEqual(["intercept", "moth"]);
  });
  it("lets a defeated combatant retreat while the others fight on", () => {
    let s = melee();
    s.standoffs[0].resolve.moth = 1;
    s = act(s, "attack", "moth");
    expect(s.actors.moth.place).toBe("pond");
    expect(s.peaceUntil.moth).toBe(s.turn + 3);
    const c = standoffFor(s, "vale");
    expect(fightersOf(c)).toEqual(["vale", "keeper"]);
    expect(c.steppedBack.vale).toBe(false);
    validateWorld(s);
  });
  it("keeps a beaten fighter out of the battle until their peace ends", () => {
    const s = melee();
    s.standoffs[0].resolve.moth = 1;
    const beaten = act(s, "attack", "moth");
    beaten.actors.moth.place = "station";
    const fighting = () => fightersOf(standoffFor(beaten, "vale"));
    const ends = beaten.peaceUntil.moth;
    for (; beaten.turn < ends; beaten.turn++) {
      settleStandoffs(beaten, () => {});
      expect(fighting()).toEqual(["vale", "keeper"]);
      expect(beaten.peaceUntil.moth).toBe(ends);
    }
    settleStandoffs(beaten, () => {});
    expect(fighting()).toEqual(["vale", "keeper", "moth"]);
  });
  it("ends a standoff when the demanded item is handed over", () => {
    const s = meeting();
    s.items.lamp.holder = "vale";
    s.items.cloth.holder = "moth";
    s.standoffs = [
      {
        challenger: "moth",
        defender: "vale",
        location: "station",
        item: "lamp",
        opened: s.turn,
        answered: true,
        resolve: { moth: 4, vale: 4 },
        guarding: { moth: false, vale: false },
        struck: { moth: false, vale: false },
        steppedBack: { moth: false, vale: false },
      },
    ];
    s.actors.vale.place = "station";
    const after = act(s, "give", "moth", "lamp");
    expect(after.items.lamp.holder).not.toBe("vale");
    expect(after.standoffs).toEqual([]);
  });
  it("answers each strike in kind until one side retreats", () => {
    let s = act(meeting(), "threaten", "moth");
    for (let i = 0; i < 8 && s.standoffs.length; i++) {
      const seq = s.eventSeq;
      s = act(s, "attack", "moth");
      const fresh = s.log.filter((e) => e.seq > seq);
      expect(fresh[0]).toMatchObject({ actorId: "vale", targetId: "moth" });
      // Pip strikes whoever struck it, or braces once its resolve is low.
      if (s.standoffs.length)
        expect(
          fresh.filter(
            (e) => e.actorId === "moth" && ["attack", "guard"].includes(e.verb),
          ),
        ).toHaveLength(1);
    }
    expect(s.standoffs).toEqual([]);
    const retreat = s.log.findLast((e) => e.verb === "retreat");
    expect(s.actors[retreat.actorId].place).toBe("pond");
    expect(s.peaceUntil.vale).toBe(s.turn + 3);
    expect(s.peaceUntil.moth).toBe(s.turn + 3);
  });
  it("allows a threat but never an attack in a sanctuary", () => {
    const s = meeting();
    s.actors.vale.place = s.actors.moth.place = "attic";
    s.items.lamp.holder = "moth";
    s.peaceUntil.vale = s.peaceUntil.moth = 0;
    const threat = legalActions(s).find(
      (a) => a.kind === "threaten" && a.target === "moth",
    );
    expect(threat).toBeTruthy();
    const after = play(s, threat).state;
    expect(standoffFor(after, "vale")).toBeTruthy();
    expect(legalActions(after).map((a) => a.kind)).toContain("guard");
    expect(legalActions(after).map((a) => a.kind)).not.toContain("attack");
    expect(legalActions(after, "moth").map((a) => a.kind)).not.toContain(
      "attack",
    );
    validateWorld(after);
  });
  it("settles an item demand by handing it over, the one item play left", () => {
    let s = meeting();
    s.items.lamp.holder = "vale";
    s.items.cloth.holder = "moth";
    s.actors.vale.place = "station";
    s.standoffs = [
      {
        challenger: "moth",
        defender: "vale",
        location: "station",
        item: "lamp",
        opened: s.turn,
        answered: true,
        resolve: { moth: 4, vale: 4 },
        guarding: { moth: false, vale: false },
        struck: { moth: false, vale: false },
        steppedBack: { moth: false, vale: false },
      },
    ];
    // While the room is locked, handing over the demanded item is the one
    // item play left, and it ends the standoff.
    expect(
      legalActions(s).filter((a) =>
        ["give", "trade", "drop", "ask"].includes(a.kind),
      ),
    ).toEqual([expect.objectContaining({ kind: "give", item: "lamp" })]);
    s = act(s, "give", "moth", "lamp");
    expect(s.items.lamp.holder).not.toBe("vale");
    expect(s.standoffs).toEqual([]);
    expect(s.log.some((e) => e.verb === "attack")).toBe(false);
  });
  it("ends a standoff once the resident challenger sets the item aside", () => {
    let s = createWorld();
    s.turn = s.revision = 1;
    s.actors.moth.place = "station";
    s.actors.keeper.place = "station";
    s.items.oil.holder = "keeper";
    s.actors.moth.want = newWant("person", "keeper", s.turn);
    s.standoffs = [
      {
        challenger: "moth",
        defender: "keeper",
        location: "station",
        item: "oil",
        opened: s.turn,
        answered: true,
        resolve: { moth: 4, keeper: 4 },
        guarding: { moth: false, keeper: false },
        struck: { moth: false, keeper: false },
        steppedBack: { moth: false, keeper: false },
      },
    ];
    validateWorld(s);
    s = act(s, "wait");
    expect(s.standoffs).toEqual([]);
    expect(s.items.oil.holder).toBe("keeper");
    // Pip has no use for the flask before any blow, so it lets it go.
    expect(s.log.map((e) => e.text)).toContain(
      "Pip lets the Oil flask go. The battle ends.",
    );
  });
  it("reopens travel once the battle ends and keeps items with their owner", () => {
    let s = act(meeting(), "threaten", "moth");
    expect(legalActions(s).some((a) => a.kind === "move")).toBe(false);
    s = act(s, "wait");
    expect(s.standoffs).toEqual([]);
    s = act(s, "move", "behind-station");
    expect(s.actors.vale.place).toBe("behind-station");
    expect(s.items.lamp.holder).toBe("moth");
  });
  it("has no bystanders: anyone present joins at the next play", () => {
    let s = meeting();
    s.actors.keeper.place = "station";
    s.items.lamp.holder = "keeper";
    s.standoffs = [
      {
        challenger: "moth",
        defender: "keeper",
        location: "station",
        item: "lamp",
        opened: s.turn,
        answered: true,
        resolve: { moth: 4, keeper: 4 },
        guarding: { moth: false, keeper: false },
        struck: { moth: true, keeper: true },
        steppedBack: { moth: false, keeper: false },
      },
    ];
    expect(legalActions(s).map((a) => a.kind)).toEqual(["wait"]);
    // Vale joins as it plays; its Wait completes the round with theirs.
    s = act(s, "wait");
    expect(s.standoffs).toEqual([]);
    expect(s.peaceUntil.vale).toBe(s.turn + 3);
  });
  it("preserves a standoff through saves, rejects stale plays and validates combat fields", () => {
    const s = act(meeting(), "threaten", "moth");
    const restored = decodeSave(encodeSave(s));
    expect(act(restored, "attack", "moth")).toEqual(act(s, "attack", "moth"));
    const attack = legalActions(s).find((a) => a.kind === "attack");
    expect(play(s, attack, s.revision - 1).ok).toBe(false);
    const departed = act(s, "wait");
    expect(play(departed, attack).ok).toBe(false);
    for (const patch of [
      { resolve: { vale: 99, moth: 4 } },
      { guarding: { vale: false, moth: "yes" } },
      { defender: "vale" },
      { opened: 99 },
      { location: "pond" },
      { item: "oil" },
    ]) {
      const broken = structuredClone(s);
      Object.assign(broken.standoffs[0], patch);
      expect(() => validateWorld(broken)).toThrow();
    }
    // Saves from before standoffs (schema 4) start fresh during alpha.
    const old = meeting();
    old.schema = 4;
    expect(() => decodeSave(JSON.stringify(old))).toThrow();
  });
  it("breaks a repeated cast impasse through a threat, combat and a released item", () => {
    let s = meeting();
    s.turn = s.revision = 8;
    for (const id of ["vale", "moth", "keeper"]) s.actors[id].place = "station";
    s.items.oil.holder = "keeper";
    s.actors.moth.want = { kind: "item", target: "oil", since: 8, refusals: 0 };
    expect(plan(s, "moth").action.kind).toBe("ask");
    let seenThreat = false,
      seenAttack = false,
      released = false;
    for (let i = 0; i < 12; i++) {
      s = act(s, "wait");
      seenThreat ||= s.log.some(
        (e) => e.verb === "threaten" && ["moth", "keeper"].includes(e.actorId),
      );
      seenAttack ||= s.log.some((e) => e.verb === "attack");
      released ||= s.log.some(
        (e) => e.verb === "attack" && e.text.includes("drops the"),
      );
      expect(() => validateWorld(s)).not.toThrow();
    }
    expect(seenThreat).toBe(true);
    expect(seenAttack).toBe(true);
    // Pip strikes; the keeper may outlast him.
    expect(released || s.log.some((e) => e.verb === "retreat")).toBe(true);
  });
  it("lets the winning avatar collect the released item as a card play", () => {
    let s = meeting();
    s.turn = s.revision = 3;
    s.actors.vale.arcana = {
      proved: [0, 1, 2, 3, 4, 5].map((n) => `arcanum-${n}`),
      did: [],
    };
    s = act(s, "threaten", "moth");
    // Strikes roll 1 to 3 a tier up, so the fight lasts two to four rounds.
    for (let i = 0; i < 4 && s.standoffs.length; i++)
      s = act(s, "attack", "moth");
    expect(s.items.lamp.holder).toBe("station");
    expect(s.items.cloth.holder).toBe("moth");
    expect(s.actors.moth.place).toBe("pond");
    expect(s.standoffs).toEqual([]);
    expect(levelOf(s, "vale")).toBe(6);
    s = act(s, "take", null, "lamp");
    expect(s.items.lamp.holder).toBe("vale");
  });
  it("carries the threat, guard and combat facts into each witness's model context", () => {
    const start = meeting();
    start.items.bell.holder = "station";
    // The keeper, rested, comes from the pond for the bell at the station.
    delete start.actors.keeper.metTurn;
    start.actors.keeper.want = {
      kind: "item",
      target: "bell",
      since: 0,
      refusals: 0,
    };
    const s = act(start, "threaten", "moth");
    const context = narrativeContext(s, { target: "moth" });
    // The threatened avatar reacts; the arriving Keeper stays quiet.
    expect(context.occasion).toBe("threatened");
    expect(context.speakers).toEqual(["moth"]);
    expect(
      context.entities.find((e) => e.id === "keeper").facts.join(" "),
    ).not.toContain("Just arrived from Black pond");
    for (const id of ["vale", "moth", "lamp", "station"])
      expect(
        memoryOf(s, id).some((e) => e.text.includes("threatens")),
      ).toBe(true);
    const moth = context.entities.find((e) => e.id === "moth");
    expect(moth.facts.join(" ")).toContain(
      "In a battle with Vale, The keeper over Lamp",
    );
    expect(
      context.entities.every(
        (e) => e.facts.length <= 16 && e.facts.every((f) => f.length <= 240),
      ),
    ).toBe(true);
  });
});

describe("standoff endings", () => {
  // A player who keeps Striking or Bracing keeps a threat open by choice, so
  // the long run mixes fighting with standing down. Residents follow their
  // own plans, and every standoff still ends within a few rounds.
  const seeds = [1, 4];
  it.each(seeds)(
    "never leaves a standoff open in long runs (seed %i)",
    (seed) => {
      let rng = seed;
      const roll = (n) => (rng = (rng * 48271) % 2147483647) % n;
      let s = meeting();
      for (const id of ["moth", "keeper"]) s.actors[id].place = "station";
      s.items.oil.holder = "keeper";
      s.actors.moth.want = {
        kind: "item",
        target: "oil",
        since: 0,
        refusals: 0,
      };
      let longest = 0;
      for (let i = 0; i < 150; i++) {
        const acts = legalActions(s);
        const fight = acts.filter((a) => ["guard", "attack"].includes(a.kind));
        const threat = acts.filter((a) => a.kind === "threaten");
        const pool =
          fight.length && roll(2) === 0
            ? fight
            : threat.length && roll(3) === 0
              ? threat
              : acts;
        s = play(s, pool[roll(pool.length)]).state;
        for (const c of s.standoffs)
          longest = Math.max(longest, s.turn - c.opened);
      }
      expect(longest, `seed ${seed}`).toBeLessThanOrEqual(10);
    },
  );
  // A player who stands down at once still gets out: a resident either
  // stands down too or fights it to a finish.
  it.each(seeds)(
    "ends every standoff the player stands down from (seed %i)",
    (seed) => {
      let rng = seed;
      const roll = (n) => (rng = (rng * 48271) % 2147483647) % n;
      let s = meeting();
      for (const id of ["moth", "keeper"]) s.actors[id].place = "station";
      s.items.oil.holder = "keeper";
      s.actors.moth.want = {
        kind: "item",
        target: "oil",
        since: 0,
        refusals: 0,
      };
      let longest = 0;
      for (let i = 0; i < 150; i++) {
        const acts = legalActions(s);
        const calm = acts.filter((a) => ["talk", "wait"].includes(a.kind));
        const pool = standoffFor(s, "vale")
          ? calm
          : acts.filter((a) => a.kind === "threaten").length && roll(3) === 0
            ? acts.filter((a) => a.kind === "threaten")
            : acts;
        s = play(s, pool[roll(pool.length)]).state;
        for (const c of s.standoffs)
          longest = Math.max(longest, s.turn - c.opened);
      }
      expect(longest, `seed ${seed}`).toBeLessThanOrEqual(10);
    },
  );
});

// A standoff one hit from its end, as if earlier blows had already landed.
const lastBlow = (s, challenger, defender, item, loserResolve = 1) => {
  const here = s.actors[challenger].place;
  s.actors[defender].place = here;
  s.peaceUntil[challenger] = s.peaceUntil[defender] = 0;
  s.standoffs = [
    {
      challenger,
      defender,
      location: here,
      item,
      opened: Math.max(1, s.turn),
      answered: true,
      resolve: { [challenger]: 4, [defender]: loserResolve },
      guarding: { [challenger]: false, [defender]: false },
      struck: { [challenger]: true, [defender]: true },
      steppedBack: { [challenger]: false, [defender]: false },
    },
  ];
  s.turn = s.revision = Math.max(1, s.turn);
  return s;
};
// Vale must strike to keep the standoff open for Pip’s final blow.
const valeFalls = (s) => {
  s.actors.vale.place = s.actors.moth.place = "station";
  s.items.lamp.holder = "vale";
  lastBlow(s, "moth", "vale", "lamp");
  return act(s, "attack", "moth");
};

const withHome = (id, home, run) => {
  const authored = forest.people[id].home;
  forest.people[id].home = home;
  try {
    run();
  } finally {
    forest.people[id].home = authored;
  }
};
const keeperFalls = () => {
  const s = meeting();
  s.actors.keeper.place = "station";
  s.items.oil.holder = "keeper";
  s.defeats = { keeper: 2 };
  lastBlow(s, "vale", "keeper", "bell");
  return act(s, "attack", "keeper");
};

describe("repeated defeats", () => {
  it("retreats twice, then sends the loser home with empty hands", () => {
    let s = meeting();
    s.items.cloth.holder = "vale";
    s = valeFalls(s);
    let attack = s.log.findLast((e) => e.verb === "attack");
    expect(attack).toMatchObject({
      kind: "action",
      actorId: "moth",
      targetId: "vale",
      locationId: "station",
      damage: 2,
      guarded: false,
      resolveBefore: 1,
      resolveAfter: 0,
      outcome: "yield",
      lossCount: 1,
      droppedItemIds: ["lamp"],
    });
    expect(attack.text).toContain("Vale drops the Lamp.");
    let move = s.log.findLast((e) => e.verb === "retreat");
    expect(move).toMatchObject({
      kind: "narration",
      actorId: "vale",
      targetId: "moth",
      fromLocationId: "station",
      locationId: "pond",
      droppedItemIds: ["lamp"],
      lossCount: 1,
    });
    expect(s.arrival).toEqual({
      seq: move.seq,
      fromLocationId: "station",
      locationId: "pond",
    });
    expect(s.defeats).toEqual({ vale: 1 });
    expect(s.items.cloth.holder).toBe("vale");
    s = valeFalls(s);
    expect(s.defeats).toEqual({ vale: 2 });
    expect(s.actors.vale.place).toBe("pond");
    const discovered = structuredClone(s.crossings);
    const anchored = s.locations.attic.anchored;
    s.items.bell.holder = "vale";
    s = valeFalls(s);
    attack = s.log.findLast((e) => e.verb === "attack");
    expect(attack).toMatchObject({ outcome: "sent-home", lossCount: 3 });
    expect(attack.droppedItemIds.slice().sort()).toEqual([
      "bell",
      "cloth",
      "lamp",
    ]);
    move = s.log.findLast((e) => e.verb === "sent-home");
    expect(move).toMatchObject({
      kind: "narration",
      actorId: "vale",
      fromLocationId: "station",
      locationId: "attic",
      lossCount: 3,
    });
    expect(s.arrival).toMatchObject({ seq: move.seq, locationId: "attic" });
    expect(s.actors.vale.place).toBe("attic");
    for (const id of ["bell", "cloth", "lamp"])
      expect(s.items[id].holder).toBe("station");
    expect(s.defeats).toEqual({});
    // Being sent home crosses nothing and anchors nothing.
    expect(s.crossings).toEqual(discovered);
    expect(s.locations.attic.anchored).toBe(anchored);
    // The attic still has a way out with the lamp left behind.
    expect(exits(s, "attic", "vale")).toContain("pond");
    validateWorld(s);
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });
  it("clears the count on a win", () => {
    let s = valeFalls(meeting());
    expect(s.defeats).toEqual({ vale: 1 });
    s.actors.vale.place = "station";
    s.items.lamp.holder = "moth";
    lastBlow(s, "vale", "moth", "lamp");
    s = act(s, "attack", "moth");
    expect(s.log.findLast((e) => e.verb === "attack")).toMatchObject({
      actorId: "vale",
      outcome: "yield",
      lossCount: 1,
    });
    expect(s.defeats).toEqual({ moth: 1 });
  });
  it("reports hits and guarded hits before anyone yields", () => {
    let s = act(meeting(), "threaten", "moth");
    standoffFor(s, "vale").guarding.moth = true; // as if Pip had braced
    s = act(s, "attack", "moth");
    const [hit, back] = s.log.filter((e) => e.verb === "attack");
    expect(hit).toMatchObject({
      actorId: "vale",
      damage: 1,
      guarded: true,
      resolveBefore: 4,
      resolveAfter: 3,
      outcome: "guarded",
      lossCount: 0,
    });
    expect(back).toMatchObject({ actorId: "moth", guarded: false });
    expect(back.resolveBefore - back.resolveAfter).toBe(back.damage);
    expect(back.outcome).toBe("hit");
  });
  it("clears the count while the avatar rests at home", () => {
    let s = meeting();
    s.turn = s.revision = 5;
    s.defeats = { vale: 2 };
    s.actors.vale.place = "attic";
    s.actors.vale.want = null;
    s.actors.vale.metTurn = 5;
    validateWorld(s);
    s = act(s, "wait");
    expect(s.defeats).toEqual({});
  });
  it("falls back along the first exit when the loser has no home", () => {
    const home = forest.people.moth.home;
    forest.people.moth.home = undefined;
    try {
      let s = meeting();
      s.items.lamp.holder = "moth";
      s.items.bell.holder = "moth";
      s.defeats = { moth: 2 };
      lastBlow(s, "vale", "moth", "lamp");
      s = act(s, "attack", "moth");
      expect(s.log.findLast((e) => e.verb === "attack")).toMatchObject({
        outcome: "yield",
        lossCount: 3,
        droppedItemIds: ["lamp"],
      });
      expect(s.items.bell.holder).toBe("moth");
      expect(s.actors.moth.place).toBe("pond");
      expect(s.log.findLast((e) => e.verb === "retreat")).toMatchObject({
        actorId: "moth",
        locationId: "pond",
      });
      expect(s.defeats).toEqual({});
    } finally {
      forest.people.moth.home = home;
    }
  });
  it("reads one home for every avatar, the authored one", () => {
    expect(residentHome).toBe(homeOf);
    expect(worldHome).toBe(homeOf);
    const s = meeting();
    expect(Object.keys(s.actors).filter((id) => !homeOf(id, s) && s.actors[id].exile !== null)).toEqual([]);
    withHome("keeper", "pond", () => {
      expect(homeOf("keeper", s)).toBe("pond");
      expect(wantAPI(s).home("keeper")).toBe("pond");
    });
  });
  it("sends a resident to its authored home when an open path leads there", () => {
    withHome("keeper", "pond", () => {
      const s = keeperFalls();
      expect(s.log.findLast((e) => e.verb === "attack")).toMatchObject({
        outcome: "sent-home",
        lossCount: 3,
      });
      expect(s.actors.keeper.place).toBe("pond");
      expect(s.items.bell.holder).toBe("station");
      expect(s.items.oil.holder).toBe("station");
      expect(s.defeats).toEqual({});
    });
  });
  it("yields in place of going home when no open path leads there", () => {
    withHome("keeper", "attic", () => {
      const s = keeperFalls();
      expect(exits(s, "pond", "keeper")).not.toContain("attic");
      expect(s.log.findLast((e) => e.verb === "attack")).toMatchObject({
        outcome: "yield",
        lossCount: 3,
        droppedItemIds: ["bell"],
      });
      expect(s.log.some((e) => e.verb === "sent-home")).toBe(false);
      expect(s.actors.keeper.place).toBe("pond");
      expect(s.items.oil.holder).toBe("keeper");
      expect(s.defeats).toEqual({});
      validateWorld(s);
    });
  });
  it("rejects malformed defeat counts", () => {
    for (const defeats of [{ vale: 3 }, { vale: 0 }, { nobody: 1 }, []]) {
      const s = meeting();
      s.defeats = defeats;
      expect(() => validateWorld(s)).toThrow();
    }
  });
  it("leaves a home open to its avatar with empty hands, but not a visitor's own door", () => {
    const scopes = Object.fromEntries(
      packDefinitions.filter((p) => p.release).map((p) => [p.id, "full"]),
    );
    for (const shared of [false, true]) {
      const base = createWorld({ packScopes: scopes });
      if (shared) {
        base.sharedVersion = 1;
        base.controlledActors = [...humanAvatarIds];
        base.presentActors = [...humanAvatarIds];
      }
      const stranded = [];
      for (const id of Object.keys(base.actors)) {
        if (!entityActive(base, id) || !travels(id) || anchored(id)) continue;
        const s = structuredClone(base);
        const home = homeOf(id, s);
        s.actors[id].place = home;
        for (const item of Object.values(s.items))
          if (item.holder === id) item.holder = "station";
        if (!exits(s, home, id).length) stranded.push(`${id}@${home}`);
      }
      expect(stranded, shared ? "shared" : "local").toEqual(
        shared ? humanAvatars.slice(1).map((a) => `${a.id}@${a.home.id}`) : [],
      );
    }
  });
});
