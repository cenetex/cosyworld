import { describe, expect, it } from "vitest";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { GROUPS } from "../v2/card-game/pack-registry.mjs";
import { groupOn } from "../v2/card-game/pack-toggle.mjs";
import { busyDusk } from "./helpers/long-play.mjs";
import { currentSharedEngine } from "./fixtures/shared-engine.mjs";

const after = currentSharedEngine();
const before = after;
const CHECKPOINTED = ["join", "reset", "hold", "play", "presence", "view"];
const step = (n) => (Math.imul(n, 1664525) + 1013904223) >>> 0;

function host(world) {
  const seats = { world, claimed: new Set(), present: new Set() };
  const request = (op, actor, extra = {}) => ({
    op,
    world: seats.world,
    actor,
    claimed: humanAvatarIds.filter((id) => seats.claimed.has(id)),
    present: humanAvatarIds.filter((id) => seats.present.has(id)),
    ...extra,
  });
  let sent = 0;
  const send = (op, actor, extra) => {
    const old = request(op, actor, extra);
    const marked = { ...old, trusted: CHECKPOINTED.includes(op) };
    const text = before.cardShared(JSON.stringify(old));
    expect(after.cardShared(JSON.stringify(marked)), `${op} ${actor}`).toBe(
      text,
    );
    if (sent++ % 4 === 0)
      expect(after.cardShared(JSON.stringify(old)), `${op} unmarked`).toBe(
        text,
      );
    const answer = JSON.parse(text);
    if (answer.ok && answer.world && op !== "view") seats.world = answer.world;
    return answer;
  };
  return { seats, send };
}

async function walk(world, seed, steps) {
  const { seats, send } = host(world);
  const reached = {};
  let rng = seed;
  for (let i = 0; i < steps; i++) {
    await new Promise((resume) => setImmediate(resume));
    rng = step(rng);
    const actor = humanAvatarIds[rng % 3];
    const roll = (rng >>> 8) % 20;
    let kind = "play";
    if (!seats.claimed.has(actor)) {
      send("join", actor);
      seats.claimed.add(actor);
      kind = "join";
    } else if (!seats.present.has(actor) || roll === 0) {
      if (seats.present.has(actor)) seats.present.delete(actor);
      else seats.present.add(actor);
      send("presence", actor);
      kind = "presence";
    } else if (roll === 1 && i > steps / 2) {
      send("reset", actor);
      seats.claimed.delete(actor);
      seats.present.delete(actor);
      send("presence", actor);
      kind = "reset";
    } else if (roll === 2) {
      const held = Object.entries(seats.world.items)
        .filter(([, item]) => item.holder === actor)
        .map(([id]) => id);
      const item = [null, ...held][(rng >>> 12) % (held.length + 1)];
      send("hold", actor, {
        choice: { item, revision: seats.world.revision },
      });
      kind = "hold";
    } else if (roll === 3) {
      const groups = Object.keys(GROUPS);
      const pack = groups[(rng >>> 12) % groups.length];
      send("play", actor, {
        action: { kind: "pack", pack, enable: !groupOn(seats.world, pack) },
      });
      kind = "pack";
    } else {
      const { actions } = send("view", actor);
      const action = actions[(rng >>> 12) % actions.length];
      const stale = roll === 4 ? { revision: seats.world.revision - 1 } : {};
      send("play", actor, { action: action.key, ...stale });
      kind = roll === 4 ? "stale" : action.kind;
    }
    reached[kind] = (reached[kind] || 0) + 1;
  }
  return reached;
}

describe("a checkpointed world loads the same with or without the trusted fast path", () => {
  const total = {};
  for (const seed of [3, 11, 29]) {
    it(`walks seed ${seed} to identical answers`, async () => {
      const created = JSON.parse(
        before.cardShared(JSON.stringify({ op: "create", seed })),
      );
      const reached = await walk(created.world, seed, 45);
      for (const [kind, n] of Object.entries(reached))
        total[kind] = (total[kind] || 0) + n;
    }, 60000);
  }
  it("walked every kind of seat change and play", () => {
    for (const kind of [
      "join",
      "presence",
      "reset",
      "hold",
      "pack",
      "stale",
      "move",
      "take",
      "drop",
    ])
      expect(total[kind], kind).toBeGreaterThan(0);
  });
  it("plays an imported busy world to identical answers", async () => {
    const created = JSON.parse(
      before.cardShared(
        JSON.stringify({ op: "create", save: busyDusk(), seed: 5 }),
      ),
    );
    expect(created.ok).toBe(true);
    await walk(created.world, 5, 14);
  }, 60000);
});

describe("an unmarked or imported world still takes the full load", () => {
  const world = JSON.parse(
    before.cardShared(JSON.stringify({ op: "create", seed: 7 })),
  ).world;
  const broken = { ...world, turn: -1 };
  const ask = (request) =>
    JSON.parse(after.cardShared(JSON.stringify(request)));
  const seats = { actor: "vale", claimed: ["vale"], present: ["vale"] };
  it("refuses a broken world the host did not mark", () => {
    for (const op of ["validate", "view", "presence"])
      expect(ask({ op, world: broken, ...seats }).ok, op).toBe(false);
  });
  it("refuses it as an upgrade or an import even when marked", () => {
    expect(
      ask({ op: "upgrade", world: broken, trusted: true, ...seats }).ok,
    ).toBe(false);
    expect(ask({ op: "create", save: broken, trusted: true, seed: 7 }).ok).toBe(
      false,
    );
  });
  it("loads a marked checkpoint without validating it again", () => {
    expect(
      ask({ op: "validate", world: broken, trusted: true, ...seats }).ok,
    ).toBe(true);
    expect(ask({ op: "validate", world, trusted: true, ...seats })).toEqual(
      ask({ op: "validate", world, ...seats }),
    );
  });
  it("falls back to upgradeLoaded when a marked checkpoint has an older pack revision", () => {
    const stalePack = structuredClone(world);
    stalePack.packs["greek-drama"].revision -= 1;
    const upgraded = ask({
      op: "validate",
      world: stalePack,
      trusted: true,
      ...seats,
    });
    expect(upgraded.ok).toBe(true);
    expect(upgraded.world.packs["greek-drama"].revision).toBe(
      world.packs["greek-drama"].revision,
    );
  });
});
