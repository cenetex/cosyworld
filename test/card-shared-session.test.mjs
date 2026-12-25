import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorld, encodeSave } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { accountSessionStorage } from "../v2/card-game/account-reset-storage.mjs";
import { matchesRefusal } from "../v2/card-game/shared-table.mjs";
import { profiles } from "../v2/card-game/rules.mjs";
import { connectSharedWorld } from "../v2/card-game/shared.mjs";

// The Rust snapshot keeps the rules label in World.version and the game revision inside world.
const created = dispatchShared({
  op: "create",
  save: encodeSave(createWorld()),
});
const claimed = ["vale"];
const present = ["vale"];
const before = dispatchShared({
  op: "view",
  world: created.world,
  actor: "vale",
  claimed,
  present,
});
const played = dispatchShared({
  op: "play",
  world: created.world,
  actor: "vale",
  claimed,
  present,
  action: before.actions.find((action) => action.kind === "wait"),
});
const after = dispatchShared({
  op: "view",
  world: played.world,
  actor: "vale",
  claimed,
  present,
});
function snapshot(which, now = 1000) {
  return {
    ...structuredClone(which === 1 ? before : after),
    version: "full-card-world/9",
    claimed: [1, 0, 0, 0, 0, 0, 0, 0],
    present: [1, 0, 0, 0, 0, 0, 0, 0],
    now,
    queue: [],
    history: [],
  };
}

async function session(entrance = snapshot(1)) {
  vi.stubGlobal("document", {
    getElementById: () => ({}),
  });
  vi.stubGlobal("window", { addEventListener: vi.fn() });
  vi.spyOn(globalThis, "setInterval").mockReturnValue(1);
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const respond = (value) => ({ ok: true, json: async () => value });
  fetch.mockResolvedValueOnce(respond({ authenticated: true, user_id: "shared-fixture", account_revision: 0 }));
  fetch.mockResolvedValueOnce(respond(snapshot(1)));
  fetch.mockResolvedValueOnce(respond(entrance));
  const connection = await connectSharedWorld("saved-world");
  return { connection, fetch, respond };
}

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["the seat expires before entry", { actor: null, mode: "worlds", now: 1001 }],
  ["the linked room is missing", { error: "Open a shared world from its invitation." }],
])("keeps the world link in the menu if %s", async (_, entrance) => {
  const replace = vi.fn(), setItem = vi.spyOn(accountSessionStorage, "setItem");
  vi.stubGlobal("location", { replace });
  vi.stubGlobal("localStorage", { getItem: () => null });
  void session(entrance);
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  expect(setItem).toHaveBeenCalledWith("cosyworld.menu", "worlds:saved-world");
  setItem.mockRestore();
});

it("sends only narrator cards when collecting a revealed tarot reward", async () => {
  const { connection, fetch, respond } = await session();
  fetch.mockResolvedValueOnce(respond(snapshot(2)));
  const action = {
    kind: "accept", actor: "vale", tarot: 0, label: "Collect",
    key: "accept:vale:::tarot:0:arcanum-0",
  };
  const cards = ["vale", "lamp", "pond", "greek-antigone"];
  const revealed = [...cards, "tarot:vale:arcanum-0", "tarot-art:arcanum-0", "arcanum-0"];
  await connection.play(action, "collect-reward", revealed);
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({
    op: "play", key: "collect-reward", action, revealed: cards,
  });
  expect(revealed).toHaveLength(7);
});

describe("shared snapshot ordering", () => {
  it("keeps an accepted play when an older poll arrives in the same millisecond", async () => {
    const { connection, fetch, respond } = await session();
    const listener = vi.fn();
    connection.subscribe(listener, vi.fn());
    let finishPoll;
    fetch.mockImplementationOnce(
      () => new Promise((resolve) => (finishPoll = resolve)),
    );
    const poll = connection.sync();
    fetch.mockResolvedValueOnce(respond(snapshot(2)));
    await connection.command({ op: "play", key: "accepted-play", action: {} });
    finishPoll(respond(snapshot(1)));
    await poll;
    expect(after.world.revision).toBeGreaterThan(before.world.revision);
    expect(connection.state.world).toEqual(after.world);
    expect(listener.mock.calls.map(([value]) => value.world.revision)).toEqual([
      after.world.revision,
    ]);
  });

  it("accepts queue and presence updates at the same world version", async () => {
    const { connection, fetch, respond } = await session();
    const next = {
      ...snapshot(1, 1001),
      queue: [{ id: "play", status: "working" }],
    };
    fetch.mockResolvedValueOnce(respond(next));
    await connection.sync();
    expect(connection.state).toEqual(next);
  });

  it("keeps the latest reply when an earlier server time arrives later", async () => {
    const { connection, fetch, respond } = await session();
    fetch.mockResolvedValueOnce(respond(snapshot(2, 1002)));
    await connection.command({ op: "enter" });
    fetch.mockResolvedValueOnce(respond(snapshot(2, 1001)));
    await connection.sync();
    expect(connection.state.now).toBe(1002);
  });
});

describe("resume the play already at the table", () => {
  const busy = () => ({
    ok: false,
    json: async () => ({ error: "Your play is already at the table." }),
  });
  it.each(["waiting", "retry", "working", "playing"])(
    "refreshes a stale session into its %s play without resubmitting",
    async (status) => {
      const { connection, fetch, respond } = await session();
      const current = {
        ...snapshot(2, 1002),
        queue: [{ id: "existing", actor: "vale", status }],
      };
      const listener = vi.fn();
      const report = vi.fn();
      connection.subscribe(listener, report);
      fetch.mockResolvedValueOnce(busy());
      fetch.mockResolvedValueOnce(respond(current));
      const start = fetch.mock.calls.length;
      const result = await connection.play({ kind: "wait" }, "new-attempt");
      expect(result.resumedPlay).toBe(true);
      expect(connection.state).toEqual(current);
      expect(listener).toHaveBeenCalledExactlyOnceWith(current, {
        clockOnly: false,
      });
      expect(report).not.toHaveBeenCalled();
      expect(
        fetch.mock.calls.slice(start).map(([, init]) => init.method),
      ).toEqual(["POST", "GET"]);
      expect(connection.state).not.toHaveProperty("resumedPlay");
    },
  );
  it("resumes the committed view if the existing play finishes during refresh", async () => {
    const { connection, fetch, respond } = await session();
    fetch.mockResolvedValueOnce(busy());
    fetch.mockResolvedValueOnce(respond(snapshot(2, 1002)));
    expect((await connection.play({}, "late-attempt")).resumedPlay).toBe(true);
    expect(connection.state.world).toEqual(after.world);
    expect(connection.state.queue).toEqual([]);
  });
  it("resumes on a structured duplicate code even when the English text changes", async () => {
    const { connection, fetch, respond } = await session();
    fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({
        error: "An earlier play is still in progress.",
        code: "duplicate",
      }),
    });
    fetch.mockResolvedValueOnce(respond(snapshot(2, 1002)));
    expect((await connection.play({}, "code-attempt")).resumedPlay).toBe(true);
    expect(connection.state.world).toEqual(after.world);
  });
  it("tags network pauses with the structured uncertain code", async () => {
    const { connection, fetch } = await session();
    fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(connection.play({}, "net-attempt")).rejects.toMatchObject({
      code: "uncertain",
      message: "The connection paused. Check the table, then try again.",
    });
  });
  it("does not call a fresh accepted play a resume", async () => {
    const { connection, fetch, respond } = await session();
    fetch.mockResolvedValueOnce(respond(snapshot(2, 1002)));
    expect(await connection.play({}, "first-play")).not.toHaveProperty(
      "resumedPlay",
    );
  });
  it("keeps authentication failures visible when refreshing", async () => {
    const { connection, fetch } = await session();
    fetch.mockResolvedValueOnce(busy());
    fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: "Sign in to play." }),
    });
    await expect(connection.play({}, "attempt")).rejects.toThrow(
      "Sign in to play.",
    );
    expect(connection.state.world).toEqual(before.world);
  });
  it("does not suppress unrelated refusals", async () => {
    const { connection, fetch } = await session();
    fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: "Choose an available play." }),
    });
    await expect(connection.play({}, "attempt")).rejects.toThrow(
      "Choose an available play.",
    );
  });
});

describe("an accepted play still in the queue", () => {
  const waiting = (now) => ({
    ...snapshot(1, now),
    queue: [{ id: "queued-play", actor: "vale", status: "waiting" }],
  });
  afterEach(() => vi.useRealTimers());
  it("is asked about again well before the next poll", async () => {
    const { connection, fetch, respond } = await session();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fetch.mockResolvedValueOnce(respond(waiting(1001)));
    await connection.play({}, "queued-play");
    fetch.mockResolvedValueOnce(respond(snapshot(2, 1002)));
    await vi.advanceTimersByTimeAsync(400);
    expect(connection.state.world).toEqual(after.world);
    const asked = fetch.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetch.mock.calls).toHaveLength(asked);
  });
  it("is asked about at most twice", async () => {
    const { connection, fetch, respond } = await session();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fetch.mockImplementation(async () => respond(waiting(1001)));
    await connection.play({}, "queued-play");
    const asked = fetch.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetch.mock.calls).toHaveLength(asked + 2);
  });
});

it("matches repeated refusals and cancellations by play even if the wording does not change", () => {
  const play = { key: "second", notice: "Same reason" };
  expect(matchesRefusal({ notice_play: "second", notice: play.notice }, play)).toBe(true);
  expect(matchesRefusal({ notice_play: "first", notice: "Other" }, play)).toBe(false);
  expect(matchesRefusal({ notice_play: "second", notice: null }, play)).toBe(true);
  expect(matchesRefusal({ notice: "Other" }, play)).toBe(true);
});

it("keeps the entire revealed catalog in compact and legacy shared plays", async () => {
  const cards = Object.keys(profiles);
  const { connection, fetch, respond } = await session({ ...snapshot(1), reveal_groups: true });
  const wait = before.actions.find((action) => action.kind === "wait");
  fetch.mockResolvedValueOnce(respond(snapshot(2)));
  await connection.play(wait, "all", cards);
  const compact = fetch.mock.calls.at(-1)[1].body;
  const flat = Object.entries(JSON.parse(compact).revealed)
    .flatMap(([prefix, suffixes]) => suffixes.map((suffix) => prefix + suffix));
  expect(flat.sort()).toEqual([...cards].sort());
  fetch.mockResolvedValueOnce(respond(snapshot(2)));
  await connection.play(wait, "again", cards);
  const legacy = fetch.mock.calls.at(-1)[1].body;
  expect(JSON.parse(legacy).revealed).toEqual(cards);
  expect(Buffer.byteLength(compact)).toBeLessThan(Buffer.byteLength(legacy));
  expect(Buffer.byteLength(legacy)).toBeLessThan(32 * 1024);
});
