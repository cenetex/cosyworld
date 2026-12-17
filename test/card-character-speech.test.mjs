import { describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { createHash, webcrypto } from "node:crypto";
import {
  characterVoices,
  createCharacterSpeech,
  createVoiceClips,
  createVoiceHistory,
  voiceLineIdentity,
} from "../v2/card-game/character-speech.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import cast from "../v2/card-game/voices.json" with { type: "json" };

const tick = async () => {
  for (let i = 0; i < 12; i++)
    await new Promise((resolve) => setImmediate(resolve));
};
const audio = () =>
  new Blob([new Uint8Array([255, 251, 144, 0, 1, 2])], { type: "audio/mpeg" });
const immediateCrypto = {
  subtle: {
    digest: async (_algorithm, bytes) =>
      createHash("sha256").update(bytes).digest(),
  },
};
function cacheStore() {
  const saved = new Map();
  const cache = {
    match: async (key) => saved.get(key)?.clone(),
    put: async (key, value) => saved.set(key, value.clone()),
    keys: async () => [...saved.keys()],
    delete: async (key) => saved.delete(key),
  };
  return { saved, open: async () => cache };
}
function fixture(options = {}) {
  const sources = [],
    events = [];
  const context = {
    state: "suspended",
    destination: {},
    resume: vi.fn(async () => {
      context.state = "running";
    }),
    suspend: vi.fn(async () => {
      context.state = "suspended";
    }),
    decodeAudioData: vi.fn(async () => ({ duration: 5 })),
    createBufferSource: () => {
      const source = {
        start: vi.fn(),
        stop: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      sources.push(source);
      return source;
    },
  };
  const client = { available: () => true };
  const load = vi.fn(async () => audio());
  const speech = createCharacterSpeech({
    client,
    load,
    makeContext: () => context,
    changed: (state) => events.push(state),
    ...options,
  });
  return { speech, context, sources, events, load, client };
}

describe("the card character voices", () => {
  it("keeps prepared speech through a waiting screen and shares it with playback", async () => {
    let finish;
    const client = {
      available: () => true,
      clip: vi.fn(
        () =>
          new Promise((resolve) => {
            finish = () => resolve(audio());
          }),
      ),
    };
    const load = createVoiceClips({
      client,
      storage: cacheStore(),
      crypto: immediateCrypto,
    });
    const f = fixture();
    const speech = createCharacterSpeech({
      client,
      load,
      makeContext: () => f.context,
    });
    speech.prefetch("vale", "The lamp is warm.");
    await vi.waitFor(() => expect(client.clip).toHaveBeenCalledTimes(1));
    speech.clear({ keepPrefetch: true });
    expect(client.clip.mock.calls[0][2].aborted).toBe(false);
    speech.show("current", "vale", "The lamp is warm.");
    speech.unlock();
    await tick();
    expect(client.clip).toHaveBeenCalledTimes(1);
    finish();
    await vi.waitFor(() =>
      expect(f.sources[0]?.start).toHaveBeenCalledTimes(1),
    );
    speech.clear();
  });
  it("shares a prepared clip with playback and cancels it after its last listener leaves", async () => {
    let finish;
    const client = {
      available: () => true,
      voiceIdentity: "local",
      clip: vi.fn(
        (speaker, text, signal) =>
          new Promise((resolve, reject) => {
            finish = () => resolve(audio());
            signal.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            });
          }),
      ),
    };
    const load = createVoiceClips({
      client,
      storage: cacheStore(),
      crypto: immediateCrypto,
    });
    const preparation = new AbortController(),
      playback = new AbortController();
    const first = load("vale", "The lamp is warm.", preparation.signal);
    await vi.waitFor(() => expect(client.clip).toHaveBeenCalledTimes(1));
    const second = load("vale", "The lamp is warm.", playback.signal);
    await tick();
    expect(client.clip).toHaveBeenCalledTimes(1);
    preparation.abort();
    await expect(first).rejects.toBeDefined();
    expect(client.clip.mock.calls[0][2].aborted).toBe(false);
    finish();
    await expect(second).resolves.toBeInstanceOf(Blob);
  });
  it("ships every audition reference with its transcript", async () => {
    expect(Object.keys(characterVoices).slice(0, 6)).toEqual([
      "vale",
      "mara",
      "moth",
      "keeper",
      "badger",
      "greek-baker",
    ]);
    expect(Object.keys(characterVoices)).toEqual(Object.keys(cast.voices));
    const hashes = Object.values(characterVoices).map(
      (voice) => voice.reference_sha256,
    );
    expect(new Set(hashes).size).toBe(hashes.length);
    for (const voice of Object.values(characterVoices)) {
      expect(
        publicAssets.find((asset) => asset.file === voice.file)?.contentType,
      ).toBe("audio/mpeg");
      expect(
        (
          await readFile(
            new URL(`../v2/card-game/${voice.file}`, import.meta.url),
          )
        ).length,
      ).toBeGreaterThan(10000);
      expect(voice.transcript.length).toBeGreaterThan(50);
      expect(
        createHash("sha256")
          .update(
            await readFile(
              new URL(`../v2/card-game/${voice.file}`, import.meta.url),
            ),
          )
          .digest("hex"),
      ).toBe(voice.reference_sha256);
    }
  });
  it("reuses clips across reloads and keeps the spoken words out of cache keys", async () => {
    const storage = cacheStore();
    let available = true;
    const client = {
      available: () => available,
      clip: vi.fn(async () => audio()),
    };
    const options = { client, storage, crypto: webcrypto };
    const signal = new AbortController().signal;
    const load = createVoiceClips(options);
    for (const speaker of Object.keys(characterVoices).slice(0, 6))
      await load(speaker, "A fair trade.", signal);
    expect(client.clip).toHaveBeenCalledTimes(6);
    expect(client.clip.mock.calls[0].slice(0, 2)).toEqual([
      "vale",
      "A fair trade.",
    ]);
    available = false;
    await createVoiceClips(options)("vale", "A fair trade.", signal);
    expect(client.clip).toHaveBeenCalledTimes(6);
    expect([...storage.saved.keys()].join()).not.toContain("fair trade");
  });
  it("bounds the persistent cache and evicts damaged clips for a fresh retry", async () => {
    const storage = cacheStore();
    const client = { available: () => true, clip: vi.fn(async () => audio()) };
    const load = createVoiceClips({ client, storage, crypto: webcrypto });
    const signal = new AbortController().signal;
    for (let i = 0; i < 35; i++) await load("vale", `Line ${i}`, signal);
    expect(storage.saved.size).toBe(32);
    await load.remove("vale", "Line 34");
    await load("vale", "Line 34", signal);
    expect(client.clip).toHaveBeenCalledTimes(36);
    await expect(load("unknown", "Line", signal)).rejects.toThrow(
      "current character",
    );
    client.clip.mockResolvedValueOnce(new Blob(["bad"], { type: "text/html" }));
    await expect(load("vale", "Bad data", signal)).rejects.toThrow(
      "another try",
    );
  });
  it("waits for a gesture, plays the line once, pauses, and settles at audio end", async () => {
    const f = fixture();
    f.speech.show("first", "vale", "Hello.");
    await tick();
    expect(f.load).not.toHaveBeenCalled();
    f.speech.unlock();
    await tick();
    expect(f.speech.busy).toBe(true);
    expect(f.sources[0].start).toHaveBeenCalledOnce();
    f.speech.show("first", "vale", "Hello.");
    expect(f.load).toHaveBeenCalledOnce();
    f.speech.pause(true);
    expect(f.context.state).toBe("suspended");
    f.speech.pause(false);
    await tick();
    expect(f.context.state).toBe("running");
    expect(f.sources).toHaveLength(1);
    f.sources[0].onended();
    expect(f.speech.busy).toBe(false);
    expect(f.events.at(-1).state).toBe("ready");
  });
  it("does not automatically replay a heard beat after clear, review, mute or reconnect", async () => {
    const f = fixture();
    f.speech.unlock();
    f.speech.show("first", "vale", "Hello.");
    await tick();
    f.sources[0].onended();
    f.speech.clear();
    f.speech.show("first", "vale", "Hello.");
    f.speech.setEnabled(false);
    f.speech.setEnabled(true);
    f.speech.connectionChanged();
    f.speech.unlock();
    await tick();
    expect(f.sources).toHaveLength(1);
    f.speech.retry(); // An explicit request can still replay the same line.
    await tick();
    expect(f.sources).toHaveLength(2);
    f.sources[1].onended();
    f.speech.show("second", "vale", "Hello.");
    await tick();
    expect(f.sources).toHaveLength(3);
  });
  it("remembers playback across reloads and separates runs and shared avatars", async () => {
    const saved = new Map();
    const storage = {
      getItem: (key) => saved.get(key),
      setItem: (key, value) => saved.set(key, value),
    };
    let scope = "local:save:run-one";
    const options = () => ({
      history: createVoiceHistory(storage),
      scope: () => scope,
    });
    const first = fixture(options());
    first.speech.unlock();
    first.speech.show("line", "vale", "Hello.");
    await tick();
    const reload = fixture(options());
    reload.speech.unlock();
    reload.speech.show("line", "vale", "Hello.");
    await tick();
    expect(reload.sources).toHaveLength(0);
    for (scope of [
      "local:save:run-two",
      "shared:world:mara",
      "shared:world:ash",
    ]) {
      reload.speech.show("line", "vale", "Hello.");
      await tick();
      reload.sources.at(-1).onended();
    }
    expect(reload.sources).toHaveLength(3);
  });
  it("does not consume unheard muted or interrupted loads and tolerates blocked storage", async () => {
    const history = createVoiceHistory({
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("full");
      },
    });
    const f = fixture({ history });
    f.speech.setEnabled(false);
    f.speech.show("muted", "vale", "Hello.");
    f.speech.unlock();
    f.speech.setEnabled(true);
    f.speech.unlock();
    await tick();
    expect(f.sources).toHaveLength(1);
    f.speech.clear();
    f.speech.show("muted", "vale", "Hello.");
    await tick();
    expect(f.sources).toHaveLength(1);
    f.sources[0].onended();
    let release;
    f.load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    f.speech.show("waiting", "vale", "Wait.");
    await tick();
    f.speech.clear();
    release(audio());
    await tick();
    f.speech.show("waiting", "vale", "Wait.");
    await tick();
    expect(f.sources).toHaveLength(2);
  });
  it("shares content-free history between open tabs without losing earlier writes", () => {
    const saved = new Map();
    const storage = {
      getItem: (key) => saved.get(key),
      setItem: (key, value) => saved.set(key, value),
    };
    const a = createVoiceHistory(storage),
      b = createVoiceHistory(storage);
    const line = { seq: 1, actorId: "vale", text: "Private dialogue words." };
    const first = voiceLineIdentity(line);
    const second = voiceLineIdentity({ ...line, seq: 2 });
    expect(a.has("run", first)).toBe(false);
    expect(b.has("run", first)).toBe(false);
    a.add("run", first);
    expect(b.has("run", first)).toBe(true);
    b.add("run", second);
    expect(a.has("run", second)).toBe(true);
    const reload = createVoiceHistory(storage);
    expect(reload.has("run", first)).toBe(true);
    expect(reload.has("run", second)).toBe(true);
    expect([...saved.values()].join()).not.toContain(line.text);
    expect(first).not.toBe(second);
  });
  it("retains tab history when existing storage is readable but writes fail", () => {
    const history = createVoiceHistory({
      getItem: () => JSON.stringify(["first"]),
      setItem() {
        throw new Error("full");
      },
    });
    history.add("run", "second");
    expect(history.has("run", "first")).toBe(true);
    expect(history.has("run", "second")).toBe(true);
  });
  it("suppresses a line heard in another tab during loading but permits explicit retry", async () => {
    const saved = new Map();
    const storage = {
      getItem: (key) => saved.get(key),
      setItem: (key, value) => saved.set(key, value),
    };
    const a = fixture({ history: createVoiceHistory(storage) });
    const b = fixture({ history: createVoiceHistory(storage) });
    let release;
    b.load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    b.speech.unlock();
    b.speech.show("first", "vale", "Hello.");
    await tick();
    a.speech.unlock();
    a.speech.show("first", "vale", "Hello.");
    await tick();
    release(audio());
    await tick();
    expect(a.sources).toHaveLength(1);
    expect(b.sources).toHaveLength(0);
    expect(b.speech.busy).toBe(false);
    expect(b.events.at(-1).state).toBe("ready");
    b.speech.retry();
    await tick();
    expect(b.sources).toHaveLength(1);
  });
  it("keeps bounded history when stored data is damaged or too old", () => {
    const saved = new Map();
    const storage = {
      getItem: (key) => saved.get(key),
      setItem: (key, value) => saved.set(key, value),
    };
    saved.set("cosyworld.voice-heard:run", "not JSON");
    const history = createVoiceHistory(storage);
    for (let i = 0; i < 2049; i++) history.add("run", `line:${i}`);
    const reload = createVoiceHistory(storage);
    expect(reload.has("run", "line:0")).toBe(false);
    expect(reload.has("run", "line:1")).toBe(true);
    expect(reload.has("run", "line:2048")).toBe(true);
    expect(reload.has("other", "line:2048")).toBe(false);
  });
  it("retries interrupted loading on unmute and reconnect without consuming it", async () => {
    for (const interrupt of ["mute", "disconnect"]) {
      const f = fixture();
      let release;
      f.load.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      );
      f.speech.unlock();
      f.speech.show("line", "vale", "Hello.");
      await tick();
      if (interrupt === "mute") f.speech.setEnabled(false);
      else f.speech.connectionChanged();
      release(audio());
      if (interrupt === "mute") f.speech.setEnabled(true);
      await tick();
      expect(f.sources).toHaveLength(1);
      f.speech.connectionChanged();
      await tick();
      expect(f.sources).toHaveLength(1);
    }
  });
  it("queues lines in order and never stops one for a new line or a click", async () => {
    const f = fixture();
    let release;
    f.load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    f.speech.unlock();
    f.speech.show("old", "vale", "Old line.");
    await tick();
    f.speech.show("new", "mara", "New line.");
    f.speech.clear();
    await tick();
    release(audio());
    await tick();
    expect(f.sources).toHaveLength(1);
    expect(f.load.mock.calls.map((call) => call[1])).toEqual([
      "Old line.",
      "New line.",
    ]);
    f.speech.show("third", "keeper", "Third line.");
    await tick();
    expect(f.sources).toHaveLength(1);
    expect(f.sources[0].stop).not.toHaveBeenCalled();
    f.sources[0].onended();
    await tick();
    expect(f.sources).toHaveLength(2);
    f.sources[1].onended();
    await tick();
    expect(f.sources).toHaveLength(3);
    expect(f.sources.some((source) => source.stop.mock.calls.length)).toBe(
      false,
    );
  });
  it("drops the oldest waiting lines past the cap and stale lines", async () => {
    let time = 0;
    const f = fixture({ now: () => time });
    const spoken = () =>
      f.load.mock.calls
        .filter((call) => !call[2].aborted)
        .map((call) => call[1]);
    f.speech.unlock();
    f.speech.show("playing", "vale", "First.");
    await tick();
    for (const key of ["a", "b", "c", "d", "e"])
      f.speech.show(key, "mara", `Line ${key}.`);
    for (let i = 0; i < 4; i++) {
      f.sources[i].onended();
      await tick();
    }
    expect(f.sources).toHaveLength(4);
    expect(spoken()).toEqual(["First.", "Line c.", "Line d.", "Line e."]);
    f.speech.show("hold", "keeper", "Hold.");
    f.speech.show("long", "vale", "x".repeat(300));
    f.speech.show("longer", "mara", "y".repeat(300));
    await tick();
    expect(spoken()).not.toContain("x".repeat(300));
    expect(spoken()).toContain("y".repeat(300));
    for (const _ of [1, 2]) {
      f.sources.at(-1).onended();
      await tick();
    }
    f.speech.pause(true);
    f.speech.show("late", "mara", "Late.");
    time += 61_000;
    f.speech.show("held", "vale", "Held.");
    f.speech.pause(false);
    f.sources.at(-1).onended();
    await tick();
    expect(spoken()).toContain("Held.");
    expect(spoken()).not.toContain("Late.");
  });
  it("stops speech and empties the queue at once when muted", async () => {
    const f = fixture();
    f.speech.unlock();
    f.speech.show("old", "vale", "Old line.");
    await tick();
    f.speech.show("new", "mara", "New line.");
    await tick();
    f.speech.setEnabled(false);
    expect(f.sources[0].stop).toHaveBeenCalledOnce();
    expect(f.speech.busy).toBe(false);
    expect(f.events.at(-1).state).toBe("off");
    f.speech.show("muted", "keeper", "Quiet.");
    await tick();
    expect(f.sources).toHaveLength(1);
    expect(f.load).toHaveBeenCalledTimes(2);
  });
  it("clears a failed decode from cache and supports retry and unsupported speakers", async () => {
    const f = fixture();
    f.load.remove = vi.fn();
    const reference = { play: "saved-play", line: 1 };
    f.context.decodeAudioData.mockRejectedValueOnce(new Error("Broken audio"));
    f.speech.unlock();
    f.speech.show("retry", "moth", "Please.", reference);
    await tick();
    expect(f.events.at(-1).state).toBe("error");
    expect(f.speech.busy).toBe(false);
    expect(f.load.mock.calls[0][3]).toEqual(reference);
    expect(f.load.remove).toHaveBeenCalledWith("moth", "Please.", reference);
    f.speech.retry();
    await tick();
    expect(f.events.at(-1).state).toBe("playing");
    f.speech.show("other", "echo", "bong");
    expect(f.speech.busy).toBe(false);
    expect(f.sources[0].stop).not.toHaveBeenCalled();
  });
  it("reports null level when idle or without analyser, and live RMS when playing", async () => {
    const idle = fixture();
    expect(idle.speech.level()).toBeNull();
    idle.speech.unlock();
    idle.speech.show("no-analyser", "vale", "Quiet.");
    await tick();
    expect(idle.speech.level()).toBeNull();

    const f = fixture();
    f.context.createAnalyser = () => ({
      fftSize: 256,
      smoothingTimeConstant: 0,
      connect: vi.fn(),
      getFloatTimeDomainData(out) {
        for (let i = 0; i < out.length; i++) out[i] = 0.25 * Math.sin(i * 0.4);
      },
    });
    f.speech.unlock();
    f.speech.show("voiced", "vale", "Listen closely.");
    await tick();
    const active = f.speech.level();
    expect(active).toBeGreaterThan(0.2);
    expect(active).toBeLessThanOrEqual(1);
    f.sources[0].onended();
    expect(f.speech.level()).toBeNull();
  });
});
