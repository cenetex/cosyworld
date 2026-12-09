import { memoryOf } from "../v2/card-game/memory.mjs";
import { academyHomes } from "../v2/card-game/world/academy-layout.mjs";
import "./helpers/no-dwell.mjs";
import { atticOpening, selectLamp } from "./fixtures/card-attic-opening.mjs";
import { endStandoff } from "./helpers/standoff.mjs";
import { rest } from "./fixtures/card-rest.mjs";
import { questing } from "./helpers/first-quest.mjs";
import { describe, it, expect, vi, afterEach } from "vitest";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
import {
  createWorld as baseCreateWorld,
  addLog,
  legalActions,
  play,
  encodeSave,
  decodeSave,
} from "../v2/card-game/world.mjs";
// Play here starts past the pond, where the first quest begins.
const createWorld = (...args) => questing(baseCreateWorld(...args));
import {
  narrativeContext,
  turnOutcome,
  applyGeneratedText,
  createNarrator,
  requestNarrative,
  silentSpeakers,
  silentLines,
  SILENT_TEXT,
  SPEECH_OCCASIONS,
  voicesNobody,
} from "../v2/card-game/narrative.mjs";
import { dialogueCast } from "../v2/card-game/scene-cast.mjs";
import { profiles } from "../v2/card-game/memory.mjs";
import { sceneScript, currentScene } from "../v2/card-game/scene.mjs";
import { act, reload } from "./helpers/play.mjs";

const response = (context) => ({
  revision: context.revision,
  model: "fixture-model",
  entries: context.entities.map(({ id }) => ({
    id,
    text: `${profiles[id].name} remembers the warm lamp.`,
  })),
});
// The scene with every candidate speaker, to test how words are placed
// when the cast does speak (most plays are silent).
const castContext = (world, action = null) => ({
  ...narrativeContext(world, action),
  speakers: dialogueCast(world, action).speakers,
});
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const wantPlace = (target) => ({ kind: "place", target, since: 0, refusals: 0 });
// Vale, Pip and the keeper at the station. Each named resident wants to be
// at the pond, so it leaves on the next play; the others stay put.
function leavingStation(...leavers) {
  const world = createWorld();
  for (const id of ["wittgenstein", "baudrillard"])
    Object.assign(world.actors[id], { place: "attic", want: null });
  for (const id of ["moth", "keeper"]) {
    world.actors[id].place = "station";
    world.actors[id].want = leavers.includes(id) ? wantPlace("pond") : null;
  }
  return world;
}

describe("entity memories and model text", () => {
  it("keeps the final Bell recipient and its later movement in the speech request", () => {
    const world = createWorld();
    world.actors.vale.place = "pond";
    world.items.lamp.holder = "vale";
    world.items.lamp.lit = true;
    world.actors.keeper.place = "pond";
    world.items.bell.holder = "vale";
    // The keeper heads home to the station; Vale's bell rides along.
    world.actors.keeper.want = wantPlace("station");
    const next = act(world, { kind: "give", item: "bell", target: "keeper" });
    const outcome = narrativeContext(next).outcome;
    expect(outcome.card).toMatchObject({
      kind: "give",
      item: "bell",
      target: "keeper",
    });
    expect(outcome.items.find((item) => item.id === "bell")).toEqual({
      id: "bell",
      holder: "keeper",
      location: "station",
    });
    // The keeper carries the bell home.
    expect(
      outcome.avatars.find((actor) => actor.id === "keeper"),
    ).toMatchObject({
      holding: ["oil", "bell"],
      travel: { from: "pond", to: "station", companions: [] },
    });
  });

  it("sends the final lamp state after refueling, holding and running dry", () => {
    let world = createWorld();
    world.actors.vale.place = "pond";
    world.items.lamp.holder = "vale";
    world.items.oil.holder = "pond";
    world.items.cloth.holder = "vale";
    Object.assign(world.items.lamp, { fuel: 0, fuelRooms: 0, lit: false });
    const lamp = (state) =>
      Object.fromEntries(
        narrativeContext(state).outcome.observations.map(({ id, value }) => [
          id,
          value,
        ]),
      );
    world = act(world, { kind: "take", item: "oil" });
    expect(world.items.lamp.fuel).toBe(12);
    expect(lamp(world)).toMatchObject({
      "lamp-flame": false,
    });
    world = selectLamp(world, "lamp");
    expect(lamp(world)).toMatchObject({
      "lamp-flame": true,
    });
    world = endStandoff(world);
    Object.assign(world.items.lamp, { fuel: 4, fuelRooms: 1 });
    world = act(world, { kind: "move", target: "station" });
    expect(lamp(world)).toMatchObject({
      "lamp-flame": false,
    });
    expect(narrativeContext(world).outcome.card.kind).toBe("move");
    expect(world.items.lamp.fuelRooms).toBe(0);
  });

  it("reports an extinguished lamp when its last room of oil is spent on arrival", () => {
    const world = createWorld();
    world.items.lamp.holder = "vale";
    world.actors.vale.heldItem = "lamp";
    Object.assign(world.items.lamp, { fuel: 4, fuelRooms: 1, lit: true });
    const next = act(world, { kind: "move", target: "pond" });
    const context = narrativeContext(next);
    expect(context.outcome.card.kind).toBe("move");
    expect(context.outcome.observations).toContainEqual({
      id: "lamp-flame",
      value: false,
    });
    expect(next.items.lamp).toMatchObject({ fuelRooms: 0, fuelPlace: "pond" });
  });

  it("records an event in its witnesses, item and place, including departures", () => {
    let world = act(createWorld(), { kind: "take", item: "lamp" });
    for (const id of ["vale", "lamp", "station"])
      expect(
        memoryOf(world, id).some((e) =>
          e.text.includes("Vale takes the Lamp"),
        ),
      ).toBe(true);
    expect(
      memoryOf(world, "keeper").some((e) =>
        e.text.includes("Vale takes the Lamp"),
      ),
    ).toBe(false);
    world = act(world, { kind: "move", target: "pond" });
    for (const id of ["vale", "lamp", "station", "pond", "moth"])
      expect(
        memoryOf(world, id).some((e) =>
          e.text.includes("Vale goes to Black pond"),
        ),
      ).toBe(true);
  });

  it("sends current desires and per-entity memories and keeps generated text through reload", () => {
    const start = createWorld();
    start.actors.baudrillard.want = null;
    const world = act(start, { kind: "take", item: "lamp" });
    const context = narrativeContext(world, { item: "lamp" });
    // Taking the lamp is silent except that it met Vale's want.
    expect(context.occasion).toBe("want_met");
    expect(context.speakers).toEqual(["vale"]);
    expect(context.focus).toBeNull();
    expect(context.action).toBe("Vale takes the Lamp.");
    // Taking the lamp met Vale's want; the card carries that outcome.
    expect(context.outcome.card.wantMet).toEqual({ kind: "item", target: "lamp" });
    // Another person's want reaches the scene only through Talk.
    expect(context.entities.find((e) => e.id === "moth").desire).toEqual({
      items: [],
      location: null,
      avatars: [],
    });
    expect(
      context.entities
        .find((e) => e.id === "lamp")
        .memories.some((e) => e.text.includes("Vale has the Lamp at last.")),
    ).toBe(true);
    // Met, the want is paid and a player holds none until it takes another.
    const vale = context.entities.find((e) => e.id === "vale");
    expect(world.actors.vale.want).toBeNull();
    expect(vale.desire).toEqual({ items: [], location: null, avatars: [] });
    expect(context.entities.every((e) => e.facts.length <= 16)).toBe(true);
    context.scenery = true;
    const next = applyGeneratedText(world, context, response(context));
    expect(next.actors).toEqual(world.actors);
    expect(next.items).toEqual(world.items);
    expect(next.revision).toBe(world.revision);
    for (const id of ["station", "lamp", "vale", "moth"])
      expect(next.memories[id].text).toContain("remembers");
    for (const id of ["station", "vale"])
      expect(next.log.some((e) => e.entityId === id && e.generated)).toBe(true);
    expect(currentScene(next).line.generated).toBe(true);
    expect(sceneScript(next).memories).toEqual(next.memories);
    expect(reload(next)).toEqual(next);
  });

  it("gives Vale a line alone and starts a direct exchange with the chosen avatar", () => {
    expect(narrativeContext(createWorld()).speakers).toEqual(["vale"]);
    let world = act(createWorld(), { kind: "take", item: "lamp" });
    world.actors.keeper.want = { kind: "item", target: "lamp", since: world.turn, refusals: 0 };
    world = act(world, { kind: "talk", target: "keeper" });
    const context = narrativeContext(world, { target: "keeper" });
    expect(context.speakers).toEqual(["vale", "keeper"]);
    expect(context.action).toBe("Vale has a conversation with The keeper.");
    const next = applyGeneratedText(world, context, response(context));
    expect(next.log.slice(-2).map((entry) => entry.actorId)).toEqual([
      "vale",
      "keeper",
    ]);
    expect(currentScene(next).previous.actorId).toBe("vale");
    expect(currentScene(next).line.actorId).toBe("keeper");
  });

  it("tells a noise-averse speaker when a handled bell stayed silent", () => {
    let s = act(createWorld(), { kind: "take", item: "lamp" });
    s = act(s, { kind: "take", item: "bell" });
    const trade = legalActions(s).find(
      (a) => a.kind === "trade" && a.item === "bell" && a.receive === "oil",
    );
    s = play(s, trade).state;
    const quiet = "The Bell made no sound this turn";
    const facts = (context, id) =>
      context.entities.find((e) => e.id === id).facts.join(" ");
    let context = narrativeContext(s, trade);
    expect(facts(context, "keeper")).toContain(quiet);
    expect(facts(context, "vale")).not.toContain(quiet);

    // A real ring keeps its noise, and so does its ringing afterwards.
    let rung = act(createWorld(), { kind: "take", item: "lamp" });
    rung = act(rung, { kind: "take", item: "bell" });
    rung = act(rung, { kind: "ring", item: "bell" });
    context = narrativeContext(rung);
    expect(facts(context, "keeper")).not.toContain(quiet);
    rung = act(rung, "wait");
    expect(rung.items.bell.ringing).toBeGreaterThan(0);
    expect(facts(narrativeContext(rung), "keeper")).not.toContain(quiet);
  });

  it("gives each trader their own exchange before their current wants", () => {
    let s = act(createWorld(), { kind: "take", item: "lamp" });
    s = act(s, { kind: "take", item: "bell" });
    const trade = legalActions(s).find(
      (a) => a.kind === "trade" && a.item === "bell" && a.receive === "oil",
    );
    s = play(s, trade).state;
    const context = narrativeContext(s, trade);
    const vale = context.entities.find((e) => e.id === "vale");
    const keeper = context.entities.find((e) => e.id === "keeper");
    expect(vale.facts[0]).toContain(
      "you gave Bell to The keeper and received Oil flask",
    );
    expect(keeper.facts[0]).toContain(
      "you gave Oil flask to Vale and received Bell",
    );
    expect(keeper.facts[0]).toContain("The item you gained was Bell");
    expect(context.outcome.card).toMatchObject({
      kind: "trade",
      item: "bell",
      receive: "oil",
      target: "keeper",
    });
    expect(
      context.entities.every(
        (e) => e.facts.length <= 16 && e.facts.every((f) => f.length <= 240),
      ),
    ).toBe(true);
  });

  it("starts the earliest saves fresh and keeps item histories on reload", () => {
    const world = act(createWorld(), { kind: "take", item: "lamp" });
    const old = structuredClone(world);
    old.schema = 3;
    delete old.memories;
    expect(() => decodeSave(JSON.stringify(old))).toThrow(/fresh start/);
    const restored = reload(world);
    expect(restored.actors).toEqual(world.actors);
    expect(restored.items).toEqual(world.items);
    expect(memoryOf(restored, "lamp").some((e) => e.text.includes("Vale takes"))).toBe(true);
    const bad = restored.placeMemory.station.find((r) => r.text.includes("Vale takes"));
    bad.turn = 999;
    expect(memoryOf(decodeSave(JSON.stringify(restored)), "lamp")
      .some((e) => e.text.includes("Vale takes"))).toBe(false);
  });

  it("leaves one bad line silent, publishes the rest and discards replies for older turns", () => {
    const world = act(act(createWorld(), { kind: "take", item: "lamp" }), { kind: "talk", target: "keeper" }),
      context = narrativeContext(world);
    const spoke = (next, id) =>
      next.log.some((e) => e.generated && e.turn === world.turn && e.entityId === id);
    const [first, second] = context.speakers;
    for (const spoil of [
      (entry) => (entry.text = " "),
      (entry) => (entry.text = "x".repeat(401)),
      (entry) => (entry.id = second),
    ]) {
      const bad = response(context);
      spoil(bad.entries.find((entry) => entry.id === first));
      const next = applyGeneratedText(world, context, bad);
      expect(spoke(next, first)).toBe(false);
      expect(spoke(next, second)).toBe(true);
      expect(silentSpeakers(context, next)).toEqual([first]);
    }
    const later = act(world, "wait");
    expect(applyGeneratedText(later, context, response(context))).toBeNull();
  });

  it("keeps omitted cards unchanged and publishes only supplied speakers", () => {
    const world = act(act(createWorld(), { kind: "take", item: "lamp" }), { kind: "talk", target: "keeper" });
    const context = narrativeContext(world);
    const reply = response(context);
    const silent = context.speakers.at(-1);
    expect(context.speakers.length).toBeGreaterThan(1);
    reply.omitted = [silent];
    reply.entries = reply.entries.filter((entry) => entry.id !== silent);
    const next = applyGeneratedText(world, context, reply);
    expect(next.memories[silent].text).toEqual(world.memories[silent].text);
    expect(
      next.log
        .slice(world.log.length)
        .some((e) => e.generated && e.entityId === silent),
    ).toBe(false);
    // The quiet speaker is shown as "…" without saving or a memory change.
    const quiet = silentSpeakers(context, next);
    expect(quiet).toEqual(
      profiles[silent].kind === "avatar" ? [silent] : [],
    );
    const shown = silentLines(next, quiet);
    expect(shown.every((line) => line.silent && line.text === SILENT_TEXT)).toBe(
      true,
    );
    expect(shown.every((line) => line.seq > next.eventSeq)).toBe(true);
    expect(next.log.some((entry) => entry.silent)).toBe(false);
    const all = applyGeneratedText(world, context, response(context));
    expect(silentSpeakers(context, all)).toEqual([]);
    const empty = { ...response(context), entries: [] };
    expect(() => applyGeneratedText(world, context, empty)).toThrow();
  });

  it("coalesces fast plays and keeps reset worlds clear of late replies", async () => {
    let world = act(createWorld(), "wait");
    const requests = [],
      started = vi.fn(),
      apply = vi.fn((next) => {
        world = next;
      });
    const narrator = createNarrator({
      getWorld: () => world,
      apply,
      status: vi.fn(),
      started,
      request: (context) =>
        new Promise((resolve) => {
          expect(started).toHaveBeenLastCalledWith(context);
          requests.push({ context, resolve });
        }),
    });
    narrator.changed();
    world = act(world, { kind: "move", target: "pond" });
    narrator.changed();
    world = act(world, "wait");
    narrator.changed();
    expect(requests).toHaveLength(1);
    expect(started).toHaveBeenCalledTimes(1);
    requests[0].resolve(response(requests[0].context));
    await flush();
    expect(apply).not.toHaveBeenCalled();
    expect(requests).toHaveLength(2);
    expect(started).toHaveBeenCalledTimes(2);
    expect(requests[1].context.turn).toBe(3);
    narrator.invalidate();
    world = createWorld();
    requests[1].resolve(response(requests[1].context));
    await flush();
    expect(apply).not.toHaveBeenCalled();
    expect(world.turn).toBe(0);
  });

  it("asks once and leaves a provider failure silent", async () => {
    vi.useFakeTimers();
    let world = act(createWorld(), "wait");
    const before = encodeSave(world);
    const status = vi.fn(),
      request = vi
        .fn()
        .mockRejectedValueOnce(new Error("offline"))
        .mockImplementationOnce(async (context) => response(context));
    const narrator = createNarrator({
      getWorld: () => world,
      apply: (next) => {
        world = next;
      },
      status,
      request,
    });
    narrator.changed();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(request).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenLastCalledWith("failed", expect.any(Error));
    expect(encodeSave(world)).toBe(before);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("accepts a reply within the server's 22-second deadline", async () => {
    vi.useFakeTimers();
    let world = act(createWorld(), "wait");
    const status = vi.fn();
    const request = vi.fn(
      (context) =>
        new Promise((resolve) =>
          setTimeout(() => resolve(response(context)), 22_000),
        ),
    );
    const narrator = createNarrator({
      getWorld: () => world,
      apply: (next) => {
        world = next;
      },
      status,
      request,
    });
    narrator.changed();
    await vi.advanceTimersByTimeAsync(22_000);
    expect(request).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenLastCalledWith("ready");
    expect(world.memories.vale.turn).toBe(world.turn);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("releases the hand when a request is rejected by its input or access rules", async () => {
    vi.useFakeTimers();
    const status = vi.fn();
    const request = vi
      .fn()
      .mockRejectedValue(
        Object.assign(new Error("rejected"), { retryable: false }),
      );
    const narrator = createNarrator({
      getWorld: createWorld,
      apply: vi.fn(),
      status,
      request,
    });
    narrator.changed();
    await vi.advanceTimersByTimeAsync(0);
    expect(status).toHaveBeenLastCalledWith(
      "failed",
      expect.objectContaining({ message: "rejected" }),
    );
    expect(request).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports a 429 with its Retry-After", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("{}", { status: 429, headers: { "retry-after": "10" } }),
      ),
    );
    await expect(requestNarrative({ speakers: [] })).rejects.toMatchObject({
      retryAfter: 10_000,
    });
    vi.unstubAllGlobals();
  });

  it("recovers a screened Talk from the same committed scene", async () => {
    const firstWait = act(createWorld(), "wait");
    const firstScene = narrativeContext(firstWait);
    const earlier = applyGeneratedText(firstWait, firstScene, response(firstScene));
    let world = act(earlier, { kind: "talk", target: "keeper" });
    const before = structuredClone(world);
    const status = vi.fn();
    const requests = [];
    vi.stubGlobal("fetch", vi.fn(async (path, { body }) => {
      expect(path).toBe("/card-game/text");
      const context = JSON.parse(body);
      requests.push(context);
      if (requests.length === 1) {
        return new Response(JSON.stringify({ code: "scene_context_rejected" }), { status: 400 });
      }
      return new Response(JSON.stringify(response(context)));
    }));
    const narrator = createNarrator({
      getWorld: () => world,
      apply: (next) => (world = next),
      status,
    });
    narrator.changed();
    await flush();
    expect(requests).toHaveLength(2);
    const [original, retry] = requests;
    expect(original.outcome.card).toMatchObject({ kind: "talk", target: "keeper" });
    expect(original.conversation.length).toBeGreaterThan(0);
    expect(retry).toEqual({
      ...original,
      action: null,
      events: [],
      conversation: [],
      disclosures: [],
      entities: original.entities.map(({ id, desire }) => ({
        id, desire, facts: [], memories: [], previous: null,
      })),
    });
    expect(status).toHaveBeenLastCalledWith("ready");
    expect(world.turn).toBe(before.turn);
    expect(world.revision).toBe(before.revision);
    expect(world.log).toEqual(expect.arrayContaining(before.log));
    expect(world.log).toContainEqual(expect.objectContaining({
      kind: "dialogue", actorId: "keeper", turn: world.turn,
    }));
  });

  it.each([
    [401, { code: "scene_context_rejected" }, 1],
    [400, { error: "Invalid request." }, 1],
    [400, { code: "scene_context_rejected" }, 2],
  ])("limits recovery for a status %i response with %j", async (httpStatus, body, attempts) => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status: httpStatus }));
    vi.stubGlobal("fetch", fetch);
    const world = act(createWorld(), "wait");
    const status = vi.fn();
    const narrator = createNarrator({
      getWorld: () => world,
      apply: vi.fn(),
      status,
    });
    narrator.changed();
    await flush();
    expect(fetch).toHaveBeenCalledTimes(attempts);
    expect(status).toHaveBeenLastCalledWith("failed", expect.any(Error));
  });

  it("retries a busy 429 after its Retry-After and speaks", async () => {
    vi.useFakeTimers();
    let world = act(createWorld(), "wait");
    const status = vi.fn();
    const busy = Object.assign(new Error("busy"), {
      retryable: false,
      retryAfter: 1_000,
    });
    const request = vi
      .fn()
      .mockRejectedValueOnce(busy)
      .mockRejectedValueOnce(busy)
      .mockImplementation(async (context) => response(context));
    const narrator = createNarrator({
      getWorld: () => world,
      apply: (next) => {
        world = next;
      },
      status,
      request,
      random: () => 0.5,
    });
    narrator.changed();
    await vi.advanceTimersByTimeAsync(1_199);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_200);
    expect(request).toHaveBeenCalledTimes(3);
    expect(status).toHaveBeenLastCalledWith("ready");
    expect(status).not.toHaveBeenCalledWith("failed", expect.anything());
    expect(world.memories.vale.turn).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up on a busy 429 within the dialogue grace and shows silence", async () => {
    vi.useFakeTimers();
    let world = act(createWorld(), "wait");
    const before = structuredClone(world);
    const status = vi.fn();
    const apply = vi.fn();
    const busy = Object.assign(new Error("busy"), {
      retryable: false,
      retryAfter: 1_000,
    });
    const request = vi.fn().mockRejectedValue(busy);
    const narrator = createNarrator({
      getWorld: () => world,
      apply,
      status,
      request,
      random: () => 0.99,
    });
    narrator.changed();
    // Two bounded retries, each after its Retry-After plus jitter.
    await vi.advanceTimersByTimeAsync(5_000);
    expect(request).toHaveBeenCalledTimes(3);
    expect(status).toHaveBeenLastCalledWith("failed", busy);
    expect(status).not.toHaveBeenCalledWith("retry", expect.anything());
    expect(apply).not.toHaveBeenCalled();
    expect(world).toEqual(before);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(request).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never retries a long 429 and holds the next request for its Retry-After", async () => {
    vi.useFakeTimers();
    let world = createWorld();
    const status = vi.fn();
    const busy = Object.assign(new Error("busy"), {
      retryable: false,
      retryAfter: 10_000,
    });
    const request = vi
      .fn()
      .mockRejectedValueOnce(busy)
      .mockImplementation(async (context) => response(context));
    const narrator = createNarrator({
      getWorld: () => world,
      apply: (next) => {
        world = next;
      },
      status,
      request,
    });
    narrator.changed();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(request).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenLastCalledWith("failed", busy);
    // The next play's words wait out the Retry-After.
    world = act(world, "wait");
    narrator.changed();
    await vi.advanceTimersByTimeAsync(4_000);
    expect(request).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenLastCalledWith("pending");
    await vi.advanceTimersByTimeAsync(1_001);
    expect(request).toHaveBeenCalledTimes(2);
    expect(status).toHaveBeenLastCalledWith("ready");
  });

  it("keeps one request in flight for an unchanged scene", async () => {
    vi.useFakeTimers();
    const request = vi.fn(() => new Promise(() => {}));
    const narrator = createNarrator({
      getWorld: createWorld,
      apply: vi.fn(),
      status: vi.fn(),
      request,
    });
    narrator.changed();
    narrator.changed();
    narrator.changed();
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(1);
    narrator.invalidate();
  });

  it("releases a stalled transport within thirty seconds and accepts the next scene", async () => {
    vi.useFakeTimers();
    let world = createWorld();
    const status = vi.fn(),
      apply = vi.fn((next) => {
        world = next;
      });
    const requests = [];
    const narrator = createNarrator({
      getWorld: () => world,
      apply,
      status,
      request: (context, signal, progress) =>
        new Promise((resolve) =>
          requests.push({ context, signal, progress, resolve }),
        ),
    });
    narrator.changed();
    await vi.advanceTimersByTimeAsync(15_750);
    expect(requests).toHaveLength(1);
    expect(requests[0].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(14_250);
    expect(status).toHaveBeenLastCalledWith(
      "failed",
      expect.objectContaining({ message: "Story request timed out." }),
    );
    expect(apply).not.toHaveBeenCalled();
    expect(requests).toHaveLength(1);
    for (const request of requests) {
      expect(request.signal.aborted).toBe(true);
      request.progress([{ id: "vale", text: "Old words" }]);
      request.resolve(response(request.context));
    }
    await vi.advanceTimersByTimeAsync(0);
    expect(apply).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    world = act(world, "wait");
    narrator.changed();
    requests[1].resolve(response(requests[1].context));
    await vi.advanceTimersByTimeAsync(0);
    expect(status).toHaveBeenLastCalledWith("ready");
    expect(world.memories.vale.turn).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("marks a reply the scene outgrew as a mismatch", async () => {
    vi.useFakeTimers();
    const world = act(createWorld(), { kind: "take", item: "lamp" });
    const status = vi.fn();
    const request = vi.fn(async (context) => ({
      revision: context.revision + 1,
      model: "card-voices-v1",
      entries: [],
      omitted: [],
    }));
    const narrator = createNarrator({
      getWorld: () => world,
      apply: vi.fn(),
      status,
      request,
    });
    narrator.changed({ kind: "take", item: "lamp" });
    await vi.advanceTimersByTimeAsync(750);
    const [value, error] = status.mock.calls.at(-1);
    expect(value).toBe("failed");
    expect(error.code).toBe("mismatch");
  });

  it("ends failed dialogue as silence without a world turn or another request", async () => {
    vi.useFakeTimers();
    let world = act(createWorld(), { kind: "take", item: "lamp" });
    const before = structuredClone(world);
    const status = vi.fn();
    const apply = vi.fn();
    const request = vi.fn().mockRejectedValue(new Error("offline"));
    const narrator = createNarrator({
      getWorld: () => world,
      apply,
      status,
      request,
    });
    narrator.changed({ kind: "take", item: "lamp" });
    await vi.advanceTimersByTimeAsync(750);
    expect(request).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenLastCalledWith("failed", expect.any(Error));
    expect(status).not.toHaveBeenCalledWith("retry", expect.anything());
    expect(apply).not.toHaveBeenCalled();
    expect(world).toEqual(before);
    expect(narrator.retry).toBeUndefined();
    expect(narrator.resume).toBeUndefined();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(request).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("asks for a replaced saved world after a failed request", async () => {
    vi.useFakeTimers();
    let world = act(createWorld(), "wait");
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockImplementationOnce(async (context) => response(context));
    const apply = vi.fn((next) => {
      world = next;
    });
    const narrator = createNarrator({
      getWorld: () => world,
      apply,
      status: vi.fn(),
      request,
    });
    narrator.changed();
    await vi.advanceTimersByTimeAsync(0);
    narrator.invalidate();
    world = createWorld();
    narrator.changed();
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(2);
    expect(world.turn).toBe(0);
    expect(world.memories.vale.turn).toBe(0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(request).toHaveBeenCalledTimes(2);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("witnessed departures and conversation continuity", () => {
  it("speaks on Talk and Ask and on rules occasions, and keeps other plays silent", () => {
    const held = createWorld();
    held.actors.moth.place = held.actors.keeper.place = "station";
    for (const item of ["lamp", "cloth"]) held.items[item].holder = "vale";
    Object.assign(held.items.lamp, { fuel: 4, fuelRooms: 1 });
    const lit = selectLamp(held, "lamp");
    const ground = structuredClone(held);
    ground.items.lamp.holder = "station";
    const oil = structuredClone(held);
    oil.items.cloth.holder = "moth";
    oil.items.oil.holder = "vale";
    const clock = structuredClone(ground);
    clock.actors.vale.place = "clearing";
    const seen = new Set();
    for (const world of [held, lit, ground, oil, clock, createWorld()]) {
      for (const action of legalActions(world)) {
        const result = play(world, action);
        expect(result.ok).toBe(true);
        const context = narrativeContext(result.state, action);
        // The player's avatar still leads any exchange it is part of.
        expect(dialogueCast(result.state, action).speakers[0]).toBe("vale");
        if (action.kind === "talk" && context.occasion === "talk") {
          expect(context.speakers[0]).toBe("vale");
        } else if (context.occasion)
          expect(SPEECH_OCCASIONS, action.kind).toContain(context.occasion);
        else expect(voicesNobody(context), action.kind).toBe(true);
        expect(context.focus).toBeNull();
        seen.add(action.kind);
      }
    }
    for (const kind of [
      "wait",
      "take",
      "drop",
      "ring",
      "talk",
      "move",
    ])
      expect(seen.has(kind), kind).toBe(true);
    expect(seen.has("light")).toBe(false);
    expect(seen.has("snuff")).toBe(false);
  });
  it("lets Vale speak on waking from a long rest in the attic", () => {
    // A lit lamp would wake her within a short rest; this one is out.
    const start = selectLamp(atticOpening());
    const waited = act(start, "wait");
    // Sleep is the Wait offered after a Wait.
    const world = play(
      waited,
      legalActions(waited).find((a) => a.sleep),
    ).state;
    const context = narrativeContext(world);
    expect(context.occasion).toBe("long_rest");
    expect(context.speakers).toEqual(["vale"]);
    const next = applyGeneratedText(world, context, response(context));
    expect(
      next.log
        .filter((e) => e.generated && e.kind === "dialogue")
        .map((e) => e.actorId),
    ).toEqual(["vale"]);
  });

  it("places a departed avatar's words at the destination, not the origin", () => {
    const start = leavingStation("moth");
    start.actors.keeper.place = "attic";
    let world = act(start, "wait");
    expect(world.actors.moth.place).toBe("pond");
    // A resident's own departure is silent: no goodbye is asked for.
    expect(narrativeContext(world).speakers).not.toContain("moth");
    expect(
      narrativeContext(world)
        .entities.find((e) => e.id === "moth")
        .facts.join(" "),
    ).not.toContain("Say goodbye");
    const context = castContext(world);
    expect(context.speakers).toEqual(["vale", "moth"]);
    expect(
      context.events.some((text) => text.includes("Pip goes to Black pond")),
    ).toBe(true);
    const pip = context.entities.find((e) => e.id === "moth");
    expect(pip.facts.join(" ")).toContain("Location now: Black pond");
    const next = applyGeneratedText(world, context, response(context));
    const lines = next.log.filter(
      (e) => e.turn === next.turn && e.generated && e.kind === "dialogue",
    );
    expect(lines.map((e) => e.actorId)).toEqual(["vale", "moth"]);
    // The departure action stays at the origin; the later words do not.
    const words = lines.at(-1);
    expect(words).toMatchObject({
      actorId: "moth",
      arrivalFrom: "station",
      locationId: "pond",
    });
    expect(words.departureTo).toBeUndefined();
    expect(words.cast).toContain("moth");
    expect(words.cast).not.toContain("vale");
    expect(lines[0]).toMatchObject({ actorId: "vale", locationId: "station" });
    expect(lines[0].cast).not.toContain("moth");
    // Vale at the origin never sees the line; someone at the pond does.
    const here = (w) =>
      w.log
        .filter(
          (e) =>
            e.generated &&
            e.kind === "dialogue" &&
            e.turn === w.turn &&
            e.locationId === w.actors.vale.place,
        )
        .map((e) => e.actorId);
    expect(here(next)).toEqual(["vale"]);
    const atPond = structuredClone(next);
    atPond.actors.vale.place = "pond";
    expect(here(atPond)).toEqual(["moth"]);
    expect(next.memories.moth.text).toBe(words.text);
    const later = act(next, "wait");
    expect(dialogueCast(later).speakers).not.toContain("moth");
  });
  it("keeps same-route solo arrivals separate from an accepted accompany play", () => {
    const world = createWorld();
    world.turn = world.revision = 1;
    for (const id of ["vale", "keeper"]) {
      world.actors[id].place = "pond";
      addLog(
        world,
        profiles[id].name,
        `${profiles[id].name} goes to Black pond.`,
        {
          kind: "action",
          actorId: id,
          verb: "move",
          targetId: "pond",
          fromLocationId: "station",
          locationId: "pond",
        },
      );
    }
    const solo = narrativeContext(world);
    for (const id of ["vale", "keeper"])
      expect(solo.outcome.avatars.find((a) => a.id === id).travel).toEqual({
        from: "station",
        to: "pond",
        companions: [],
      });
    world.log = world.log.filter((e) => e.turn !== 1);
    addLog(
      world,
      "Vale",
      "Vale and The keeper travel together to Black pond.",
      {
        kind: "action",
        actorId: "vale",
        verb: "accompany",
        targetId: "keeper",
        accepted: true,
        destinationId: "pond",
        fromLocationId: "station",
        locationId: "pond",
      },
    );
    const shared = narrativeContext(world);
    expect(
      shared.outcome.avatars.find((a) => a.id === "vale").travel.companions,
    ).toEqual(["keeper"]);
    expect(
      shared.outcome.avatars.find((a) => a.id === "keeper").travel.companions,
    ).toEqual(["vale"]);
  });

  it("keeps arrivals quiet, places their words when they speak and orders the next exchange", () => {
    const start = createWorld();
    start.actors.moth.want = wantPlace("station");
    start.actors.keeper.want = wantPlace("station");
    let world = act(start, "wait");
    expect(narrativeContext(world).speakers).not.toContain("moth");
    expect(narrativeContext(world).speakers).not.toContain("keeper");
    let context = castContext(world);
    expect(context.speakers).toEqual(["vale", "moth", "keeper"]);
    world = applyGeneratedText(world, context, response(context));
    expect(
      world.log
        .filter((e) => e.arrivalFrom)
        .map((e) => [e.actorId, e.arrivalFrom]),
    ).toEqual([
      ["moth", "pond"],
      ["keeper", "pond"],
    ]);
    world.actors.keeper.want = { kind: "item", target: "lamp", since: world.turn, refusals: 0 };
    world = act(world, { kind: "talk", target: "keeper" });
    context = narrativeContext(world);
    expect(context.conversation.map((e) => e.actorId)).toEqual([
      "vale",
      "moth",
      "keeper",
    ]);
    expect(context.occasion).toBe("talk");
    expect(context.speakers).toEqual(["vale", "keeper"]);
    expect(
      context.entities.every(
        (e) =>
          e.facts.length <= 16 && e.facts.every((fact) => fact.length <= 240),
      ),
    ).toBe(true);
  });
  it("lets Vale lead Stay and keeps the chosen partner before departures", () => {
    const world = act(leavingStation("keeper"), "wait");
    expect(world.actors.moth.place).toBe("station");
    expect(world.actors.keeper.place).toBe("pond");
    expect(dialogueCast(world).speakers).toEqual(["vale", "keeper"]);
    expect(dialogueCast(world, { target: "moth" }).speakers).toEqual([
      "vale",
      "moth",
      "keeper",
    ]);
    // The departure itself asks nobody to speak.
    expect(narrativeContext(world).speakers).not.toContain("keeper");
  });
  it("handles two departures and removes each speaker from later casts", () => {
    const world = act(leavingStation("moth", "keeper"), "wait");
    const context = castContext(world);
    expect(context.speakers).toEqual(["vale", "moth", "keeper"]);
    // A partner who left after another avatar speaks after that departure,
    // so it never mentions someone gone who is still on screen.
    expect(dialogueCast(world, { target: "keeper" }).speakers).toEqual([
      "vale",
      "moth",
      "keeper",
    ]);
    const next = applyGeneratedText(world, context, response(context));
    const departed = next.log.filter((e) => e.generated && e.arrivalFrom);
    expect(departed.map((e) => [e.actorId, e.locationId])).toEqual([
      ["moth", "pond"],
      ["keeper", "pond"],
    ]);
    for (const line of departed)
      expect(line.cast).toEqual(expect.arrayContaining(["moth", "keeper"]));
    expect(
      next.log.filter(
        (e) => e.generated && e.turn === next.turn && e.locationId === "station",
      ).every((e) => !e.cast.includes("moth") && !e.cast.includes("keeper")),
    ).toBe(true);
  });
  it("includes a retreating opponent's answer with the witnessed result", () => {
    let world = createWorld();
    world.actors.moth.place = "station";
    world.items.lamp.holder = "moth";
    // Vale outranks Pip, so Pip braces rather than answering with words,
    // which would end the standoff.
    world.actors.vale.xp = 3;
    world = act(world, { kind: "threaten", target: "moth" });
    world.standoffs[0].resolve.moth = 1;
    world = act(world, { kind: "attack", target: "moth" });
    // A strike is silent; its caption carries the retreat.
    expect(voicesNobody(narrativeContext(world))).toBe(true);
    const context = castContext(world);
    expect(context.speakers[0]).toBe("vale");
    expect(context.speakers).toContain("moth");
    expect(context.action).toContain("retreats");
    const next = applyGeneratedText(world, context, response(context));
    expect(
      next.log.findLast((e) => e.generated && e.actorId === "moth"),
    ).toMatchObject({ arrivalFrom: "station", locationId: "pond" });
  });
  it("validates saved movement captions and preserves old generated lines", () => {
    const world = createWorld(),
      context = narrativeContext(world);
    const next = applyGeneratedText(world, context, response(context));
    expect(reload(next)).toEqual(next);
    for (const patch of [
      { departureTo: "wrong" },
      { departureTo: "station" },
      { departureTo: "pond", arrivalFrom: "attic" },
    ]) {
      const bad = structuredClone(next);
      Object.assign(bad.log.at(-1), patch);
      expect(() => decodeSave(JSON.stringify(bad))).toThrow();
    }
  });
});

describe("speech grounding in resolved card plays", () => {
  const avatar = (outcome, id) => outcome.avatars.find((a) => a.id === id);
  const choose = (world, predicate) => {
    const action = legalActions(world).find(predicate);
    expect(action).toBeTruthy();
    const result = play(world, action);
    expect(result.ok).toBe(true);
    return result.state;
  };
  // Pip wants to be at the pond, so a trip there is on Pip's way.
  const together = () => {
    const world = createWorld();
    world.actors.moth.place = "station";
    world.actors.moth.want = wantPlace("pond");
    world.items.lamp.holder = "vale";
    return world;
  };

  it("keeps a solo departure separate from a wish and an earlier spoken promise", () => {
    let world = leavingStation();
    world.actors.keeper.place = "attic";
    world = act(world, "wait");
    const context = narrativeContext(world),
      generated = response(context);
    generated.entries.find((e) => e.id === "moth").text =
      "I will go with you to the pond, Vale.";
    world = applyGeneratedText(
      world,
      { ...context, speakers: ["vale", "moth"] },
      generated,
    );
    world.actors.moth.want = wantPlace("pond");
    world = act(world, "wait");
    const next = narrativeContext(world),
      outcome = next.outcome;
    expect(
      next.conversation.some((line) => line.text.includes("go with you")),
    ).toBe(true);
    expect(outcome.card.kind).toBe("wait");
    expect(avatar(outcome, "vale")).toMatchObject({
      location: "station",
      travel: null,
    });
    expect(avatar(outcome, "moth")).toMatchObject({
      location: "pond",
      travel: { from: "station", to: "pond", companions: [] },
    });
    // Pip's want stays unsaid: nobody talked with Pip this turn.
    expect(next.entities.find((e) => e.id === "moth").desire.location).toBe(
      null,
    );
    expect(
      next.entities.find((e) => e.id === "moth").facts.join(" "),
    ).toContain("Location now: Black pond. Company now: alone.");
  });

  it("records both travellers only when the accompany request was accepted", () => {
    const world = choose(
      together(),
      (a) =>
        a.kind === "accompany" &&
        a.target === "moth" &&
        a.destination === "pond",
    );
    const outcome = turnOutcome(world);
    expect(outcome.card).toMatchObject({
      kind: "accompany",
      target: "moth",
      destination: "pond",
      accepted: true,
    });
    expect(avatar(outcome, "vale").travel).toEqual({
      from: "station",
      to: "pond",
      companions: ["moth"],
    });
    expect(avatar(outcome, "moth").travel).toEqual({
      from: "station",
      to: "pond",
      companions: ["vale"],
    });
    const later = turnOutcome(act(world, "wait"));
    expect(later.card.kind).toBe("wait");
    expect(avatar(later, "vale").travel).toBeNull();
  });

  it("keeps a declined destination separate from both avatars' actual location", () => {
    const start = together();
    start.actors.vale.place = start.actors.moth.place = "pond";
    start.items.lamp.lit = true;
    const world = choose(
      start,
      (a) =>
        a.kind === "accompany" &&
        a.target === "moth" &&
        a.destination === "attic",
    );
    const outcome = turnOutcome(world);
    expect(outcome.card).toMatchObject({
      kind: "accompany",
      destination: "attic",
      accepted: false,
    });
    for (const id of ["vale", "moth"])
      expect(avatar(outcome, id)).toMatchObject({
        location: "pond",
        travel: null,
      });
  });

  it("keeps independent trips on the same route separate", () => {
    const start = together();
    start.actors.vale.place = start.actors.moth.place = "attic";
    start.items.lamp.holder = "station";
    const outcome = turnOutcome(act(start, { kind: "move", target: "pond" }));
    for (const id of ["vale", "moth"])
      expect(avatar(outcome, id).travel).toEqual({
        from: "attic",
        to: "pond",
        companions: [],
      });
    expect(outcome.card.kind).toBe("move");
  });

  it("uses final item ownership after a request and the cast's actions", () => {
    let world = act(createWorld(), { kind: "take", item: "lamp" });
    world = act(world, { kind: "ask", item: "cloth", target: "moth" });
    const outcome = turnOutcome(world);
    expect(outcome.card).toMatchObject({
      kind: "ask",
      item: "cloth",
      target: "moth",
    });
    for (const item of outcome.items) {
      expect(item.holder).toBe(world.items[item.id].holder);
    }
    for (const actor of outcome.avatars) {
      expect(actor.holding).toEqual(
        Object.keys(world.items).filter(
          (id) => world.items[id].holder === actor.id,
        ),
      );
    }
  });

  it("gives an opening state and includes actors outside the dialogue scene", () => {
    const world = createWorld();
    world.items["elysium-wayfinder"].holder = "behind-station";
    const outcome = turnOutcome(world);
    expect(outcome.card.kind).toBe("arrive");
    expect(outcome.avatars).toHaveLength(5);
    for (const [id, home] of Object.entries(academyHomes))
      expect(avatar(outcome, id)).toMatchObject({
        location: home,
        travel: null,
      });
    expect(outcome.items.map((item) => item.id).sort()).toEqual([
      "bell",
      "cloth",
      "lamp",
      "oil",
    ]);
    expect(avatar(outcome, "moth")).toMatchObject({
      location: "pond",
      travel: null,
    });
    expect(avatar(outcome, "keeper")).toMatchObject({
      location: "pond",
      travel: null,
    });
  });
});

describe("saved character inner lives", () => {
  it("saves separate model attribution, dreams and evolving personas and recalls them after reload", () => {
    const world = rest(act(createWorld(), { kind: "take", item: "lamp" }), { dream: true });
    const context = narrativeContext(world);
    const card = world.actors.vale.glimpse.id;
    expect(world.memories.vale.innerLife.dreams).toEqual([{ turn: world.turn, card, text: null }]);
    expect(context.entities.find((e) => e.id === "vale").inner_life.dreams).toEqual([]);
    const generated = response(context);
    const vale = generated.entries.find((entry) => entry.id === "vale");
    vale.model = "vale-specific-model";
    vale.reflection = {
      thought: "Someone trusted me with their light.",
      persona: "I remain curious and proud, but gifts make me more patient.",
      dream: "A lamp became a tiny sun above the shore.",
    };
    const next = applyGeneratedText(world, context, generated);
    const restored = reload(next);
    expect(restored.memories.vale.model).toBe("vale-specific-model");
    expect(restored.memories.vale.innerLife.persona).toContain(
      "gifts make me more patient",
    );
    expect(restored.memories.vale.innerLife.dreams).toEqual([
      { turn: world.turn, card, text: vale.reflection.dream },
    ]);
    expect(restored.memories.keeper.innerLife).toBeUndefined();
    const recalled = narrativeContext(restored).entities.find(
      (e) => e.id === "vale",
    );
    expect(recalled.inner_life).toEqual({
      ...restored.memories.vale.innerLife,
      dreams: [{ turn: world.turn, text: vale.reflection.dream }],
    });
    expect(
      memoryOf(restored, "vale").some((event) =>
        event.text.includes("tiny sun"),
      ),
    ).toBe(false);
    expect(restored.log.some((entry) => entry.text.includes("tiny sun"))).toBe(
      false,
    );
  });

  it("rejects early repeated growth, invalid private text and reflections on scenery", () => {
    // Only the avatar who waited reflects; a first thought comes without a dream.
    const busy = act(createWorld(), { kind: "take", item: "lamp" });
    const busyContext = narrativeContext(busy);
    const early = response(busyContext);
    early.entries.find((e) => e.id === "vale").reflection = {
      thought: "I felt welcome.",
      persona: "I am learning to share.",
    };
    const kept = (before, scene, reply, id = "vale") =>
      expect(applyGeneratedText(before, scene, reply).memories[id].innerLife).toEqual(
        before.memories[id].innerLife,
      );
    kept(busy, busyContext, early);
    const first = rest(busy);
    const firstContext = narrativeContext(first);
    const dreamy = response(firstContext);
    dreamy.entries.find((e) => e.id === "vale").reflection = {
      ...early.entries.find((e) => e.id === "vale").reflection,
      dream: "A lamp floated above the pond.",
    };
    kept(first, firstContext, dreamy);
    let world = rest(busy, { dream: true });
    let context = narrativeContext(world);
    let generated = response(context);
    const reflection = {
      thought: "I felt welcome.",
      persona: "I am learning to share.",
      dream: "A lamp floated above the pond.",
    };
    const place = generated.entries.find((e) => profiles[e.id].kind !== "avatar");
    place.reflection = reflection;
    kept(world, context, generated, place.id);
    generated = response(context);
    generated.entries.find((e) => e.id === "vale").reflection = reflection;
    world = applyGeneratedText(world, context, generated);
    const corrupt = structuredClone(world);
    corrupt.memories.vale.innerLife.dreams[0].turn = world.turn + 1;
    expect(() => decodeSave(JSON.stringify(corrupt))).toThrow();
  });
});
