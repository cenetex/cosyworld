import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  exits,
  plan,
  strikeDamage,
} from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { toldWant } from "../v2/card-game/talk-quest.mjs";
import { watchDestination } from "../v2/card-game/world/watch.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { chooseHeldItem } from "../v2/card-game/held-item.mjs";
import { portrait } from "../v2/card-game/scene.mjs";
import { combatPortrait } from "../v2/card-game/combat-portraits.mjs";
import { spearGuards } from "../v2/card-game/cast-combat-art.mjs";
import { playLabel } from "../v2/card-game/cards.mjs";
import { act, legal, lifeFor } from "./helpers/play.mjs";

const spear = "greek-guards-spear",
  wine = "greek-wine-skin",
  royal = "greek-guard";
const guards = Object.entries(packPeople).filter(
  ([, a]) => a.watchItem === spear,
);
function visit(id) {
  const s = createWorld({ seed: 13 });
  s.crossings["pond-greek-harbor"].discovered = true;
  s.actors.vale.place = s.actors[id].place;
  s.items[wine].holder = "vale";
  return s;
}
const wait = (s) => act(s, (a) => a.kind === "wait" && !a.sleep && !a.guards);
describe("the guard's watch", () => {
  it("wants wine only for the spear bearer, including after upgrading an old save", () => {
    const s = visit(royal);
    const wants = (world, bearer) => {
      for (const [id] of guards) {
        expect(world.actors[id].want?.target, id).toBe(id === bearer ? wine : spear);
      }
    };
    wants(s, royal);
    const other = "greek-attic-guard";
    s.packs["greek-drama"].revision = 92;
    s.items[spear].holder = other;
    s.actors[other].want = null;
    wants(decodeSave(JSON.stringify(s)), other);
  });

  it("asks for the spear in Talk after the Gate Guard loses it", () => {
    lifeFor(false);
    const s = visit(royal);
    s.items[spear].holder = "greek-attic-guard";
    s.packs["greek-drama"].revision = 92;
    const next = act(decodeSave(JSON.stringify(s)), { kind: "talk", target: royal });
    expect(next.actors[royal].want?.target).toBe(spear);
    expect(toldWant(next, "vale", royal)).toBe(true);
    expect(next.log.some((entry) => /Bring me Wine/u.test(entry.text ?? ""))).toBe(false);
  });

  it.each(guards)(
    "lets %s leave, share the wine and resume duty",
    (id, guard) => {
      lifeFor(true);
      let s = visit(id);
      const post = homeOf(id, s),
        friend = guard.homeWhen.withActor,
        bearer = s.items[spear].holder;
      s = act(s, { kind: "give", item: wine, target: id });
      expect(s.actors[id].want?.target).toBe(bearer === id ? wine : spear);
      let met = false,
        left = false;
      for (let i = 0; i < 180; i++) {
        met ||= s.actors[id].place === s.actors[friend].place;
        left ||= s.actors[id].place !== post;
        if (s.items[wine].holder !== id && s.actors[id].place === post) break;
        s = wait(s);
      }
      expect([left, met, s.items[wine].holder === id, s.actors[id].place]).toEqual([
        true,
        true,
        false,
        post,
      ]);
      expect(s.items[spear].holder).toBe(bearer);
      expect(s.actors[id].want?.target).toBe(bearer === id ? wine : spear);
    },
    30000,
  );

  it("lets a former bearer take Wine while still wanting the spear", () => {
    const id = "greek-attic-guard",
      otherWine = wine;
    const s = visit(id);
    s.items[spear].holder = "vale";
    s.items[spear].watchClaim = id;
    s.actors[id].want = { kind: "item", target: spear, since: 0, refusals: 0 };
    s.items[otherWine].holder = "vale";
    s.usedUp = s.usedUp.filter((other) => other !== otherWine);
    const next = act(s, { kind: "give", target: id, item: otherWine });
    expect(next.items[otherWine].holder).toBe(id);
    expect(next.actors[id].want?.target).toBe(spear);
    expect(next.items[spear].watchClaim).toBe(id);
  });

  it("transfers the watch by wine trade and ends a pursuit when another guard takes custody", () => {
    lifeFor(true);
    let s = act(visit(royal), { kind: "trade", item: wine, receive: spear });
    expect(s.items[spear]).toMatchObject({ holder: "vale", watchClaim: royal });
    expect(s.actors[royal].want?.target).toBe(spear);
    for (let i = 0; i < 55 && s.items[wine].holder === royal; i++) s = wait(s);
    expect(s.actors[royal].want?.target).toBe(spear);
    expect(decodeSave(encodeSave(s)).items[spear]).toEqual(s.items[spear]);
    const other = "greek-attic-guard";
    s.actors.vale.place = s.actors[other].place;
    s = act(s, { kind: "give", item: spear, target: other });
    expect(s.items[spear].holder).toBe(other);
    expect(s.actors[other].want?.target).toBe(wine);
    expect(s.items[spear].watchClaim).toBeUndefined();
    expect(s.actors[royal].want?.target).toBe(spear);
    expect(watchDestination(s, royal)).toBeNull();
  });

  it("lets an armed guard pass the spear to an eligible colleague on the way to drink", () => {
    lifeFor(true);
    const other = "greek-theban-guard";
    let s = visit(other);
    s.items[spear].holder = other;
    s = act(s, { kind: "give", item: wine, target: other });
    for (let i = 0; i < 50 && s.items[spear].holder === other; i++) s = wait(s);
    expect(["greek-spartan-guard", royal]).toContain(s.items[spear].holder);
    expect(s.items[spear].history.at(-1)).toContain("Theban Guard gives");
  });

  it("drops the spear on defeat, ends the claim, and allows a different guard to recover it", () => {
    lifeFor(false);
    let s = visit(royal);
    s = act(s, { kind: "threaten", target: royal });
    s.standoffs[0].resolve[royal] = 1;
    s = act(s, { kind: "attack", target: royal });
    expect(s.items[spear]).toMatchObject({
      holder: "greek-gate",
      yieldedBy: royal,
    });
    expect(s.items[spear].watchClaim).toBeUndefined();
    expect(homeOf(royal, s)).toBe("greek-gate");
    s.actors[royal].place = "greek-gate";
    s.peaceUntil[royal] = s.turn;
    expect(plan(s, royal).action).not.toMatchObject({ kind: "take", item: spear });
    const other = "greek-theban-guard";
    s.actors[other].place = "greek-gate";
    expect(plan(s, other).action).toMatchObject({ kind: "take", item: spear });
    expect(exits(s, "greek-gate", "vale")).not.toContain("greek-battlefield");
  });

  it("uses the active hand and the covering fighter's brace for both sides", () => {
    lifeFor(false);
    let s = visit(royal);
    s.actors.moth.place = s.actors.vale.place;
    s.items[spear].holder = "vale";
    s.items["greek-shovel"].holder = royal;
    s = act(s, { kind: "threaten", target: royal });
    s.standoffs[0].covering.moth = royal;
    s.standoffs[0].guarding.moth = true;
    s.items[spear].holder = "vale";
    const target = { kind: "attack", target: royal };
    for (const held of [null, wine, spear]) {
      chooseHeldItem(s, "vale", held);
      expect(playLabel(legal(s, target))).toBe(
        held === spear ? "Pierce" : "Strike",
      );
      const hit = act(s, target).log.find(
        (e) =>
          e.seq > s.eventSeq && e.verb === "attack" && e.actorId === "vale",
      );
      const roll = strikeDamage(
        { ...s, revision: s.revision + 1 },
        "vale",
        "moth",
      );
      expect(hit).toMatchObject({
        targetId: "moth",
        coveredId: royal,
        guarded: held !== spear,
        damage: held === spear ? roll + 1 : Math.max(1, roll - 1),
      });
    }
    s.items[spear].holder = royal;
    chooseHeldItem(s, royal, spear);
    s.standoffs[0].guarding.vale = true;
    delete s.standoffs[0].covering.moth;
    const back = act(s, target).log.find(
      (e) => e.seq > s.eventSeq && e.verb === "attack" && e.actorId === royal,
    );
    expect(back).toMatchObject({ weapon: "spear", guarded: false });
  });

  it("ends a defeated former bearer's pursuit while another actor keeps the spear", () => {
    lifeFor(false);
    let s = visit(royal);
    s.items[spear] = { holder: "vale", history: [], watchClaim: royal };
    s.actors[royal].want = {
      kind: "item",
      target: spear,
      since: 0,
      refusals: 0,
    };
    s = act(s, { kind: "threaten", target: royal });
    s.standoffs[0].resolve[royal] = 1;
    s = act(s, { kind: "attack", target: royal });
    expect(s.items[spear].holder).toBe("vale");
    expect(s.items[spear].watchClaim).toBeUndefined();
    expect(s.actors[royal].want?.target).toBe(spear);
    expect(watchDestination(s, royal)).toBeNull();
    expect(homeOf(royal, s)).toBe("greek-gate");
  });

  it("upgrades a full-handed guard once and preserves later custody on reload", () => {
    const s = visit(royal);
    s.packs["greek-drama"].revision = 65;
    delete s.items[spear];
    delete s.memories[spear];
    delete s.actors[royal].heldItem;
    for (const id of [wine, "greek-shovel", "greek-water-jar"])
      s.items[id].holder = royal;
    const loaded = decodeSave(JSON.stringify(s));
    expect(loaded.items[spear].holder).toBe(loaded.actors[royal].place);
    loaded.items[spear].holder = "greek-attic-guard";
    expect(decodeSave(encodeSave(loaded)).items[spear].holder).toBe(
      "greek-attic-guard",
    );
  });

  it("replays the same wine-for-spear exchange at the shared table", () => {
    const created = dispatchShared({
      op: "create",
      save: encodeSave(visit(royal)),
      seed: 13,
    });
    const action = legal(created.world, {
      kind: "trade",
      item: wine,
      receive: spear,
    });
    const request = {
      op: "play",
      world: created.world,
      actor: "vale",
      claimed: ["vale"],
      present: ["vale"],
      action: action.key,
    };
    const once = dispatchShared(request),
      twice = dispatchShared(request);
    expect(once.ok).toBe(true);
    expect(once.events).toEqual(twice.events);
    expect(once.world.items[spear]).toMatchObject({
      holder: "vale",
      watchClaim: royal,
    });
    expect(once.world.items[spear]).toEqual(twice.world.items[spear]);
  });

  it("shows each guard's own three combat paintings only in the spear wardrobe", () => {
    const s = visit(royal);
    for (const [id, g] of guards) {
      const { stem } = spearGuards.find((entry) => entry.actor === id);
      s.items[spear].holder = id;
      const base = portrait(id, "left", s);
      expect(base).toContain("-spear.webp");
      for (const pose of ["attack", "guard", "hit"]) {
        expect(combatPortrait(id, pose, base, "left")).toBe(
          `./assets/combat/${stem}-${pose}.webp`,
        );
        expect(
          combatPortrait(id, pose, g.portrait, "left") || "",
        ).not.toContain("-spear-");
      }
    }
  });

  it.each(spearGuards)(
    "selects $actor's spear actions from the active hand during a fight",
    ({ actor, stem, reference }) => {
      lifeFor(false);
      let s = visit(actor);
      s.items[spear].holder = actor;
      chooseHeldItem(s, actor, spear);
      s = act(s, { kind: "threaten", target: actor });
      const armed = portrait(actor, "left", s);
      expect(armed).toBe(`./${reference}`);
      for (const pose of ["attack", "guard", "hit"])
        expect(combatPortrait(actor, pose, armed, "left")).toBe(
          `./assets/combat/${stem}-${pose}.webp`,
        );

      s.items[wine].holder = actor;
      for (const held of [null, wine]) {
        chooseHeldItem(s, actor, held);
        const plain = portrait(actor, "left", s);
        expect(s.items[spear].holder).toBe(actor);
        expect(plain).toBe(`./${packPeople[actor].portrait}`);
        for (const pose of ["attack", "guard", "hit"])
          expect(
            combatPortrait(actor, pose, plain, "left") || "",
          ).not.toContain("-spear-");
      }
    },
  );
});
