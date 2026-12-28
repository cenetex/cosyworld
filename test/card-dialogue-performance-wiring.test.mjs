import { expect, it, vi } from "vitest";

const element = () => ({
  dataset: {}, style: { setProperty() {} }, children: [], addEventListener() {},
  querySelector: () => null, querySelectorAll: () => [], toggleAttribute() {}, hasAttribute: () => false,
  setAttribute() {}, matches: () => false, classList: { toggle() {}, contains: () => false }, getContext: () => null,
});
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.document ??= {
  addEventListener() {}, getElementById: element, querySelector: () => null, body: { dataset: {} }, createElement: element,
};
globalThis.window ??= { addEventListener() {} };
globalThis.addEventListener ??= () => {};
globalThis.ResizeObserver ??= class { observe() {} };
globalThis.location ??= { search: "" };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

const { createWorld } = await import("../v2/card-game/world.mjs");
const { currentActor } = await import("../v2/card-game/rules.mjs");
const { createPerformanceSync, createStageView, fallbackDerivePerformance, frameShot } =
  await import("../v2/card-game/stage-view.mjs");
const { createBeatTracker, frontBeatOf } = await import("../v2/card-game/dialogue-stack.mjs");

function roomOfThree() {
  const world = createWorld();
  const viewer = currentActor(world);
  const [a, b] = Object.keys(world.actors).filter((id) => id !== viewer);
  world.actors[a].place = world.actors[viewer].place;
  world.actors[b].place = world.actors[viewer].place;
  return { world, viewer, a, b };
}

it("frames a selection of two cards and drops closed ones", () => {
  const { world, viewer, a, b } = roomOfThree();
  const open = () => false;
  const shot = frameShot(world, viewer, [a, b], true, open);
  expect(shot.kind).toBe("pair");
  expect([shot.subject, shot.partner]).toContain(b);
  expect(frameShot(world, viewer, [a, b], false, (id) => id === b).subject).toBe(a);
  expect(frameShot(world, viewer, b, false, open)).toEqual(frameShot(world, viewer, [b], false, open));
  expect(frameShot(world, viewer, [a, b], false, () => true)).toBeNull();
  expect(frameShot(world, viewer, [], false, open)).toBeNull();
  expect(frameShot(world, viewer, null, false, open)).toBeNull();
  const lone = frameShot(world, viewer, [b], true, (id) => id === viewer);
  expect(lone).toEqual({ kind: "face", subject: b });
});

it("lets the stage view frame a selection and carry the live performance", () => {
  const { world, a, b } = roomOfThree();
  const stage = element();
  const state = { busy: true, beat: null, revealing: false, voice: false };
  const view = createStageView({
    stage, backdrop: element(), figures: element(), floor: element(), cast: element(), travelVeil: element(),
    reducedMotion: matchMedia(), elysiumPortrait: {}, sleepView: {}, coveredCards: new Set(), stageReveals: new Set(),
    entrances: new Map(), exits: new Map(), getSelected: () => [a, b], cardIsCovered: () => false,
    cardIsClosed: (id) => id === a, getWorld: () => world, placeHere: () => world.actors[a].place,
    getPerformance: () => state,
  });
  expect(() => view.frameCard([a, b], true)).not.toThrow();
  expect(() => view.frameCard(b)).not.toThrow();
  expect(view.syncPerformance()).toMatchObject({ phase: "approach" });
  expect(stage.dataset.performancePhase).toBe("approach");
  view.setPerformance(null);
  expect(stage.dataset.performancePhase).toBe("idle");
});

it("reports the front beat once per change, spoken or silent", () => {
  const seen = [];
  const tracker = createBeatTracker((beat) => seen.push(beat));
  const spoken = { key: "s:1", speakerId: "moth", silent: false, line: { text: "Hello.", actorId: "moth" } };
  const beat = frontBeatOf(spoken, "vale");
  expect(beat).toEqual({ speaker: "moth", listener: "vale", text: "Hello.", silent: false, key: "s:1" });
  expect(frontBeatOf({ ...spoken, speakerId: "vale", line: { text: "Hi.", targetId: "moth" } }, "vale").listener).toBe("moth");
  tracker.update(beat);
  tracker.update(frontBeatOf(spoken, "vale"));
  expect(seen).toHaveLength(1);
  const hush = { key: "s:2", speakerId: "moth", silent: false, line: { text: "…" } };
  tracker.update(frontBeatOf(hush, "vale"));
  expect(tracker.get()).toMatchObject({ key: "s:2", silent: true });
  expect(frontBeatOf({ ...hush, silent: true, line: { text: "Words" } }, "vale").silent).toBe(true);
  tracker.update(frontBeatOf(hush, "vale", false));
  expect(tracker.get()).toBeNull();
  expect(seen.map((entry) => entry?.key ?? null)).toEqual(["s:1", "s:2", null]);
});

it("moves a line from approach to speaking, a held beat, then idle", () => {
  let now = 0;
  const timers = [];
  const state = { busy: true, beat: null, revealing: false, voice: false };
  const apply = vi.fn();
  const sync = createPerformanceSync({
    read: () => state,
    apply,
    clock: () => now,
    later: (fn, ms) => timers.push({ fn, at: now + ms }),
  });
  expect(sync()).toMatchObject({ phase: "approach", typing: false });
  state.beat = { key: "s:1", speaker: "moth", listener: "vale", text: "Hello.", silent: false };
  state.revealing = true;
  expect(sync()).toMatchObject({ phase: "speaking", typing: true, speaker: "moth", listener: "vale" });
  now = 400;
  state.revealing = false;
  state.busy = false;
  expect(sync()).toMatchObject({ phase: "hold", typing: false, holdUntil: 1300 });
  expect(timers).toHaveLength(1);
  now = timers[0].at;
  expect(timers[0].fn()).toMatchObject({ phase: "idle", typing: false });
  state.beat = { key: "s:2", speaker: "moth", listener: "vale", text: "…", silent: true };
  expect(sync()).toMatchObject({ phase: "hold", typing: false, silent: true });
  sync();
  expect(apply.mock.calls.map(([perf]) => perf.phase)).toEqual(["approach", "speaking", "hold", "idle", "hold"]);
});

it("holds a cutscene line until the player asks for the next one", () => {
  let now = 0;
  const timers = [];
  const state = { busy: false, beat: { key: "s:1", speaker: "greek-antigone", listener: "vale", text: "Help me.", silent: false }, revealing: true };
  const sync = createPerformanceSync({
    read: () => state, apply: vi.fn(), clock: () => now,
    later: (fn, ms) => timers.push({ fn, at: now + ms }), scene: (s) => s.beat?.speaker === "greek-antigone",
  });
  expect(sync()).toMatchObject({ phase: "speaking" });
  now = 400;
  state.revealing = false;
  expect(sync()).toMatchObject({ phase: "hold", holdUntil: Infinity });
  expect(timers).toHaveLength(0);
  now = 60_000;
  expect(sync()).toMatchObject({ phase: "hold" });
  sync.release();
  expect(sync()).toMatchObject({ phase: "idle" });
  state.beat = { key: "s:2", speaker: "greek-antigone", listener: "vale", text: "Now.", silent: false };
  state.revealing = true;
  sync();
  state.revealing = false;
  expect(sync()).toMatchObject({ phase: "hold", holdUntil: Infinity });
  state.beat = { key: "w:3", speaker: null, text: "Vale waits.", silent: false };
  expect(sync()).toMatchObject({ holdUntil: 60_900 });
});

it("keeps a playing voice speaking after the letters finish", () => {
  const beat = { key: "s:1", speaker: "moth", listener: "vale", silent: false };
  expect(fallbackDerivePerformance({ beat, voice: true })).toMatchObject({ phase: "speaking", typing: false });
  expect(fallbackDerivePerformance({})).toMatchObject({ phase: "idle", speaker: null, listener: null });
});
