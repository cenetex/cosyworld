import { expect, it, vi } from "vitest";
import { createSfx, seeded } from "../v2/card-game/sfx.mjs";
import { journeyTracker, playJourney } from "../v2/card-game/journey-sfx.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";

function step(turn, from, to, fields = {}) {
  return {
    turn, eventSeq: turn, actors: { vale: { place: to } },
    log: [{ seq: turn, turn, verb: "move", kind: "action", actorId: "vale", fromLocationId: from, locationId: to, ...fields }],
  };
}

it("hears the Charybdis cast off and dock only during the actual crossing", () => {
  const track = journeyTracker();
  let s = createWorld();
  s.crossings["pond-greek-harbor"].discovered = true;
  s.actors.vale.place = "greek-harbor";
  expect(track(s, "vale")).toBeNull();
  const advance = (kind, target) => {
    const move = legalActions(s).find(a => a.kind === kind && (!target || a.target === target) && !a.item && !a.sleep);
    s = play(s, move).state;
    const cue = track(s, "vale");
    expect(track(s, "vale")).toBeNull();
    return cue;
  };
  expect(advance("move", "greek-ship")).toBe("gangway");
  expect(advance("course", "pond")).toBe("cast-off");
  expect(journeyTracker()(s, "vale")).toBeNull();
  expect(advance("wait")).toBe("dock");
  expect(advance("move", "pond")).toBe("gangway");
});

it("hears the surface underfoot, never a narration, refused invitation or unrelated move", () => {
  const track = journeyTracker();
  const hear = (...args) => track(step(...args), "vale");
  expect(hear(0, null, "attic")).toBeNull();
  expect(hear(1, "attic", "pond")).toBe("mirror");
  expect(hear(2, "pond", "station", { verb: "accompany", accepted: true })).toBe("wood");
  expect(hear(3, "station", "pond")).toBe("trail");
  expect(hear(4, "pond", "greek-scylla", { generated: true })).toBeNull();
  expect(hear(5, "greek-scylla", "greek-lemnos")).toBe("gangway");
  expect(hear(6, "greek-lemnos", "greek-road-thebes", { actorId: "moth" })).toBeNull();
  expect(hear(7, "greek-road-thebes", "greek-courtyard")).toBe("stone");
  expect(hear(8, "greek-courtyard", "greek-courtyard", { verb: "accompany", accepted: false })).toBeNull();
  expect(hear(10, "greek-courtyard", "greek-road-thebes")).toBeNull();
  expect(track(step(11, "greek-road-thebes", "greek-courtyard"), "vale", "other")).toBeNull();
});

function output() {
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const sources = [], gains = [];
  const source = () => {
    const node = { connect() {}, start: vi.fn(), stop: vi.fn(), frequency: param() };
    sources.push(node);
    return node;
  };
  const ctx = {
    currentTime: 1, state: "running", sampleRate: 8000, destination: {},
    createOscillator: source, createBufferSource: source,
    createBuffer: vi.fn((_, length) => ({ getChannelData: () => new Float32Array(length) })),
    createBiquadFilter: () => ({ connect() {}, frequency: param(), Q: param() }),
    createGain() {
      const node = { gain: param(), connect() {}, disconnect: vi.fn() };
      gains.push(node);
      return node;
    },
  };
  return { ctx, gains, sources };
}

it("gates travel on gesture, music and visibility, silences in-flight voices and reuses noise", () => {
  const { ctx, sources, gains } = output();
  const makeContext = vi.fn(() => ctx);
  const sfx = createSfx({ makeContext });
  const hear = turn => sfx.journey(turn % 2 ? step(turn, "pond", "station") : step(turn, "station", "pond"), "vale");
  expect(hear(0)).toBe(false);
  expect(hear(1)).toBe(false);
  expect(makeContext).not.toHaveBeenCalled();
  sfx.unlock();
  sfx.setEnabled(false);
  expect(hear(2)).toBe(false);
  sfx.setEnabled(true);
  expect(hear(2)).toBe(false);
  expect(hear(3)).toBe(true);
  expect(sources).toHaveLength(6);
  for (const source of sources) {
    expect(source.start).toHaveBeenCalledOnce();
    expect(source.stop).toHaveBeenCalledOnce();
  }
  const gain = gains[0].gain.value;
  sfx.setVolume(.15);
  expect(gains[0].gain.value).toBeCloseTo(gain / 2);
  sfx.setHidden(true);
  expect(gains[0].disconnect).toHaveBeenCalledOnce();
  expect(hear(4)).toBe(false);
  sfx.setHidden(false);
  expect(hear(4)).toBe(false);
  expect(hear(5)).toBe(true);
  sfx.setVolume(0);
  expect(hear(6)).toBe(false);
  sfx.setVolume(.3);
  ctx.state = "suspended";
  expect(hear(7)).toBe(false);
  ctx.state = "running";
  expect(hear(7)).toBe(false);
  expect(ctx.createBuffer).toHaveBeenCalledOnce();
});

it.each(["cast-off", "dock", "gangway", "mirror", "stone", "trail"])("bounds the %s cue to a short one-shot", cue => {
  const { ctx, sources } = output();
  playJourney(ctx, ctx.destination, cue, seeded(17));
  expect(sources.length).toBeGreaterThan(0);
  expect(sources.length).toBeLessThanOrEqual(7);
  for (const source of sources) {
    const start = source.start.mock.calls[0][0], end = source.stop.mock.calls[0][0];
    expect(start).toBeGreaterThanOrEqual(ctx.currentTime);
    expect(end).toBeGreaterThan(start);
    expect(end).toBeLessThan(ctx.currentTime + 1);
  }
});
