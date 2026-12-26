import { describe, expect, it, vi } from "vitest";

// An invented post, thing and friend: the rule holds for anyone.
vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const { companyPacks } = await import("./helpers/company-world.mjs");
  const [home, away] = structuredClone(companyPacks);
  const holds = { kind: "holding", item: "co-cup", actor: "co-oak" };
  home.items["co-cup"] = {
    name: "Test Cup", text: "A full cup.", holder: "co-c", persona: "A cup.",
    art: "assets/co-home/k.png", tags: ["drink"], home: "co-loft",
  };
  home.avatars["co-oak"].wants = [
    { id: "hold", want: { kind: "item", target: "co-cup" }, when: [{ kind: "not", condition: holds }] },
    { id: "share", want: { kind: "item", target: "co-cup", step: { verb: "eat", at: "co-c", with: "co-cy" } }, when: [holds] },
  ];
  return { default: { ...real.default, packs: [...real.default.packs, home, away] } };
});

const { createWorld, decodeSave, encodeSave, legalActions, play } = await import("../v2/card-game/world.mjs");
const { DRAWN_TURNS } = await import("../v2/card-game/resident-home.mjs");
const { sceneOf } = await import("../v2/card-game/world/desire.mjs");
const { drawnTo, followersOf, staysFor } = await import("../v2/card-game/world/drawn.mjs");
const { wantOf } = await import("../v2/card-game/want.mjs");

const POST = "co-oak", FRIEND = "co-cy", CUP = "co-cup";

function world({ at = "co-a", cup = "vale", hand = CUP } = {}) {
  const s = createWorld({ seed: 5 });
  s.turn = s.revision = 60;
  s.actors.vale.place = at;
  for (const id of ["co-ann", "co-bo", FRIEND, "co-dee", POST]) {
    Object.assign(s.actors[id], { want: null, content: true });
    s.actors[id].trust.vale = 0;
    delete s.actors[id].sleeping;
  }
  for (const id of ["co-ann", "co-bo", FRIEND, POST]) s.packs["co-home"].met[id] = 0;
  s.packs["co-away"].met["co-dee"] = 0;
  for (const id of ["moth", "keeper"])
    Object.assign(s.actors[id], { place: "attic", want: null, content: true, sleeping: { since: 60, place: "attic", until: 107 } });
  delete s.actors[POST].content;
  s.actors[POST].want = { kind: "item", target: CUP, since: 60, refusals: 0 };
  s.items[CUP].holder = cup;
  s.actors.vale.heldItem = hand;
  return s;
}
function step(s, kind, fields = {}) {
  const action = legalActions(s).find((a) => a.kind === kind && (kind !== "wait" || !a.sleep) &&
    Object.entries(fields).every(([key, value]) => a[key] === value));
  expect(action, `${kind} ${JSON.stringify(fields)}`).toBeTruthy();
  const result = play(s, action, s.revision);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}
const invited = (s) => legalActions(s).some((a) => a.kind === "accompany" && a.target === POST);

describe("a post is a desire that can lose", () => {
  it("offers the Invite only while the wanted thing is in the asker's hand", () => {
    expect(invited(world())).toBe(true);
    expect(invited(world({ cup: "co-c", hand: null }))).toBe(false);
    expect(invited(world({ hand: null }))).toBe(false);
  });
  it("goes along with no trust, and does not walk home while the thing is in sight", () => {
    const s = step(world(), "accompany", { target: POST, destination: "co-b" });
    expect(s.actors[POST].place).toBe("co-b");
    expect(step(step(s, "wait"), "wait").actors[POST].place).toBe("co-b");
  });
  it("follows someone who leaves with it in hand, and stays when it is put away", () => {
    const s = step(world(), "move", { target: "co-b" });
    expect(s.actors[POST].place).toBe("co-b");
    expect(s.log.some((e) => /The Post follows\./u.test(e.text ?? ""))).toBe(true);
    expect(step(world({ hand: null }), "move", { target: "co-b" }).actors[POST].place).toBe("co-a");
  });
  it("goes back to its post once the thing is gone", () => {
    let s = step(world(), "move", { target: "co-b" });
    s.items[CUP].holder = "co-far";
    s.actors.vale.heldItem = null;
    for (let i = 0; i < 4 && s.actors[POST].place !== "co-a"; i++) s = step(s, "wait");
    expect([s.actors[POST].drawnAt, s.actors[POST].place]).toEqual([undefined, "co-a"]);
  });
  it("loses patience, and is drawn again only after the thing was out of sight", () => {
    const s = world();
    s.actors[POST].drawnAt = s.turn - DRAWN_TURNS;
    expect(drawnTo(s, POST)).toBeNull();
    expect(staysFor(s, POST, "vale")).toBe(true);
    delete s.actors[POST].drawnAt;
    expect(drawnTo(s, POST)).toBe("vale");
  });
  it("does not follow an enemy, a rival, a sleeper's dream or a way with no return", () => {
    expect(followersOf(world(), "vale", "co-b")).toEqual([POST]);
    const asleep = world();
    asleep.actors[POST].sleeping = { since: 60, place: "co-a", until: 80 };
    expect(followersOf(asleep, "vale", "co-b")).toEqual([]);
    const rival = world({ cup: "co-ann", hand: null });
    Object.assign(rival.actors["co-ann"], { heldItem: CUP, want: { kind: "item", target: CUP, since: 60, refusals: 0 } });
    delete rival.actors["co-ann"].content;
    expect(drawnTo(rival, POST)).toBeNull();
    const pit = world({ at: "co-c" });
    pit.actors[POST].place = "co-c";
    expect(followersOf(pit, "vale", "co-b")).toEqual([POST]);
    expect(followersOf(pit, "vale", "co-pit")).toEqual([]);
  });
  it("survives a save", () => {
    const s = step(world(), "move", { target: "co-b" });
    expect(s.actors[POST].drawnAt).toBeLessThanOrEqual(s.turn);
    expect(decodeSave(encodeSave(s)).actors[POST].drawnAt).toBe(s.actors[POST].drawnAt);
  });
});

describe("a desire is a scene met by any route", () => {
  const together = (cup = "vale") => {
    const s = world({ at: "co-c", cup, hand: cup === "vale" ? CUP : null });
    s.actors[POST].place = s.actors[FRIEND].place = "co-c";
    return s;
  };

  it("reads the whole scene before the thing is in hand", () => {
    const s = world();
    expect([wantOf(s, POST).step, sceneOf(s, POST).step]).toEqual([undefined, { verb: "eat", at: "co-c", with: FRIEND }]);
  });
  it.each([[null], [POST], [FRIEND]])("is met when the holder shares it with %s", (target) => {
    const s = step(together(), "eat", { item: CUP, target });
    expect(s.log.some((e) => e.verb === "want_met" && e.actorId === POST)).toBe(true);
  });
  it("is met when it is given and drunk with the friend", () => {
    let s = step(together(), "give", { item: CUP, target: POST });
    for (let i = 0; i < 12 && s.items[CUP].holder === POST; i++) s = step(s, "wait");
    expect(s.log.some((e) => e.verb === "eat" && e.actorId === POST && e.targetId === FRIEND)).toBe(true);
  });
  it("carries the given thing to the place it means to share it", () => {
    let s = world();
    s.actors[FRIEND].place = "co-c";
    s = step(s, "give", { item: CUP, target: POST });
    for (let i = 0; i < 30 && s.actors[POST].place !== "co-c"; i++) s = step(s, "wait");
    expect([s.actors[POST].place, s.items[CUP].holder]).toEqual(["co-c", POST]);
  });
  it("is not met without the friend or away from the place", () => {
    const alone = together(), away = world();
    alone.actors[FRIEND].place = "co-far";
    away.actors[FRIEND].place = "co-a";
    for (const s of [alone, away])
      expect(step(s, "eat", { item: CUP, target: null }).log.some((e) => e.verb === "want_met" && e.actorId === POST)).toBe(false);
  });
});
