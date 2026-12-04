import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createRoomMusic } from "../v2/card-game/music.mjs";
import { createQuestMusic } from "../v2/card-game/quest-music.mjs";
import {
  BATTLE_BEAT_SECONDS,
  CUE_TRACKS,
  HUSH,
  RATIRADIO_PERFORMANCE,
  battleMusicDue,
  createMusicCues,
  locationMusicCue,
} from "../v2/card-game/music-cues.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());
const advance = (ms) => vi.advanceTimersByTimeAsync(ms);
const now = () => Date.now() / 1000;

async function table(options = {}) {
  const levels = new Map();
  const element = () => {
    const audio = Object.assign(new EventTarget(), { paused: true, load() {} });
    audio.play = async () => void (audio.paused = false);
    audio.pause = () => (audio.paused = true);
    return Object.assign(audio, { currentTime: 0 });
  };
  const makeContext = () => {
    let ramp = [0, 0, 0, 0];
    const gain = {
      cancelScheduledValues() {},
      setValueAtTime: (v, t) => (ramp = [v, v, t, t]),
      linearRampToValueAtTime: (v, t) => (ramp = [ramp[0], v, ramp[2], t]),
    };
    const value = () => {
      const [from, to, start, end] = ramp;
      const p = end > start ? Math.min(1, (now() - start) / (end - start)) : 1;
      return from + (to - from) * p;
    };
    const node = { connect() {} };
    const context = { state: "running", createGain: () => ({ gain, ...node }) };
    context.createMediaElementSource = (audio) =>
      levels.set(audio, value) && node;
    return Object.defineProperty(context, "currentTime", { get: now });
  };
  const tracks = { ...CUE_TRACKS, ratiradio: RATIRADIO_PERFORMANCE };
  const players = Object.fromEntries(
    Object.keys(tracks).map((id) => [id, element()]),
  );
  const { battle, funeral, "battle-loss": loss } = players;
  const room = element();
  const queue = Object.values(players);
  const cues = createMusicCues({
    ...options,
    tracks,
    makeAudio: () => queue.shift(),
    makeContext,
    now,
  });
  const music = createRoomMusic({ audio: room, cues, makeContext, now });
  music.setStarted(true);
  music.setRoom("pond");
  music.unlock();
  await advance(1000);
  room.currentTime = 42;
  const level = (audio) => levels.get(audio)?.() ?? 0;
  return {
    music,
    room,
    battle,
    funeral,
    loss,
    radio: players.ratiradio,
    cues,
    level,
    players,
  };
}

it("plays queued Oak rewards through music controls, travel and battle priority", async () => {
  const rewards = createQuestMusic({ storage: null });
  const world = { eventSeq: 0, log: [] };
  rewards.watch(world, "vale", "oak-quest");
  let sync = () => {};
  const { music, players, room, cues } = await table({
    completed(name) {
      rewards.completed(name);
      sync();
    },
  });
  let battle = false;
  sync = () => {
    rewards.watch(world, "vale", "oak-quest");
    music.cue(battle ? "battle" : rewards.current, "oak-quest");
  };
  const complete = () => {
    world.log.push({ seq: ++world.eventSeq, verb: "want_met", ownerId: "oak", actorId: "vale" });
    sync();
  };
  music.setEnabled(false);
  complete();
  const dreams = players["oak-dreams"], bois = players["oak-bois"];
  await advance(3000);
  expect(dreams.paused).toBe(true);
  music.setEnabled(true);
  await advance(3000);
  expect([dreams.paused, dreams.loop, cues.current]).toEqual([false, false, "oak-dreams"]);
  dreams.currentTime = 25;
  music.setRoom("station");
  sync();
  for (const method of ["setHidden", "setQuiet"]) {
    music[method](true);
    await advance(2100);
    expect(dreams.paused).toBe(true);
    music[method](false);
    await advance(500);
    expect([dreams.paused, dreams.currentTime]).toEqual([false, 25]);
  }
  complete();
  expect(cues.current).toBe("oak-dreams");
  battle = true;
  sync();
  await advance(2500);
  expect([cues.current, dreams.paused]).toEqual(["battle", true]);
  battle = false;
  sync();
  await advance(2500);
  dreams.pause();
  dreams.dispatchEvent(new Event("ended"));
  await advance(2500);
  expect([cues.current, bois.paused]).toEqual(["oak-bois", false]);
  bois.pause();
  bois.dispatchEvent(new Event("ended"));
  await advance(2500);
  expect([cues.current, room.paused, rewards.current]).toEqual([null, false, null]);
});

it("remembers a started broadcast per world and avatar across reloads", async () => {
  const receipts = new Map();
  const storage = {
    getItem: (key) => receipts.get(key),
    setItem: (key, value) => receipts.set(key, value),
  };
  const { music, radio, room, cues } = await table({ storage });
  music.setEnabled(false);
  music.cue("ratiradio", "world-a:vale");
  await advance(3000);
  expect(receipts.size).toBe(0);
  music.setEnabled(true);
  await advance(3000);
  expect(receipts.size).toBe(1);
  expect(radio.loop).toBe(false);
  radio.currentTime = 25;
  music.setRoom("station");
  music.cue(null, "world-a:vale");
  expect([radio.paused, radio.currentTime, cues.current]).toEqual([
    false,
    25,
    "ratiradio",
  ]);
  radio.pause();
  radio.dispatchEvent(new Event("ended"));
  await advance(2000);
  expect(room.paused).toBe(false);
  music.cue("ratiradio", "world-a:vale");
  expect(cues.current).toBe(null);
  const reloaded = await table({ storage });
  reloaded.music.cue("ratiradio", "world-a:vale");
  expect(reloaded.cues.current).toBe(null);
  reloaded.music.cue("ratiradio", "world-a:mara");
  await advance(3000);
  expect(reloaded.radio.paused).toBe(false);
  reloaded.music.cue("ratiradio", "world-b:vale");
  await advance(3000);
  expect(receipts.size).toBe(3);
});

it("rechecks another tab's receipt before a muted broadcast starts", async () => {
  const receipts = new Map();
  const storage = {
    getItem: (key) => receipts.get(key),
    setItem: (key, value) => receipts.set(key, value),
  };
  const first = await table({ storage });
  first.music.setEnabled(false);
  first.music.cue("ratiradio", "shared-world:vale");
  const second = await table({ storage });
  second.music.cue("ratiradio", "shared-world:vale");
  await advance(3000);
  first.music.setEnabled(true);
  await advance(3000);
  expect([first.radio.paused, first.cues.current]).toEqual([true, null]);
});

it("selects a location cue from data for the requested avatar", () => {
  const world = {
    actors: {
      visitor: { place: "small-studio" },
      host: { place: "green-room" },
    },
  };
  const tracks = { ambient: {}, "evening-set": { at: "small-studio" } };
  expect(locationMusicCue(world, "visitor", tracks)).toBe("evening-set");
  expect(locationMusicCue(world, "host", tracks)).toBe(null);
  expect(locationMusicCue(world, "missing", tracks)).toBe(null);
  expect(locationMusicCue(null, "visitor", tracks)).toBe(null);
  expect(
    locationMusicCue(
      { actors: { visitor: { place: RATIRADIO_PERFORMANCE.at } } },
      "visitor",
      { broadcast: RATIRADIO_PERFORMANCE },
    ),
  ).toBe("broadcast");
});

it("records no broadcast receipt after refused playback, then retries on a gesture", async () => {
  const receipts = new Map();
  const storage = {
    getItem: (key) => receipts.get(key),
    setItem: (key, value) => receipts.set(key, value),
  };
  const { music, radio } = await table({ storage });
  radio.play = async () => {
    throw new Error("autoplay blocked");
  };
  music.cue("ratiradio", "world-a:vale");
  await advance(3000);
  expect(receipts.size).toBe(0);
  radio.play = async () => void (radio.paused = false);
  music.unlock();
  await advance(3000);
  expect(receipts.size).toBe(1);
});

it("finishes a funeral performance across travel, then releases the room song", async () => {
  const { music, room, funeral, cues } = await table();
  music.cue("funeral", "world-a");
  await advance(5000);
  expect(funeral.loop).toBe(false);
  funeral.currentTime = 30;
  music.setRoom("station");
  music.cue(null, "world-a");
  await advance(3000);
  expect([funeral.paused, funeral.currentTime, room.paused]).toEqual([
    false,
    30,
    true,
  ]);
  for (const control of ["setEnabled", "setHidden", "setQuiet"]) {
    const paused = control === "setEnabled" ? false : true;
    music[control](paused);
    await advance(2100);
    expect(funeral.paused).toBe(true);
    music[control](!paused);
    await advance(500);
    expect([funeral.paused, funeral.currentTime]).toEqual([false, 30]);
  }
  funeral.pause();
  funeral.dispatchEvent(new Event("ended"));
  expect(cues.current).toBe(null);
  await advance(1000);
  expect(room.paused).toBe(false);
  expect(room.src).toContain("station-1");
});

it("plays a completed performance once per cue and respects battle and world changes", async () => {
  const { music, funeral, battle, cues } = await table();
  music.cue("funeral", "world-a");
  await advance(5000);
  funeral.pause();
  funeral.dispatchEvent(new Event("ended"));
  music.cue("funeral", "world-a");
  expect([funeral.paused, cues.current]).toEqual([true, null]);
  music.cue(null, "world-a");
  music.cue("funeral", "world-a");
  await advance(1000);
  music.cue("battle");
  await advance(2100);
  expect([funeral.paused, battle.paused, cues.current]).toEqual([
    true,
    false,
    "battle",
  ]);
  funeral.dispatchEvent(new Event("ended"));
  expect(cues.current).toBe("battle");
  music.cue("funeral", "world-a");
  await advance(1000);
  music.cue(null, "world-b");
  expect([funeral.paused, cues.current]).toEqual([true, null]);
});

it("releases an unstarted performance when the listener leaves", async () => {
  const { music, funeral, cues } = await table();
  music.setEnabled(false);
  music.cue("funeral", "world-a");
  music.cue(null, "world-a");
  music.setEnabled(true);
  await advance(5000);
  expect([funeral.paused, cues.current]).toEqual([true, null]);
});

it("crossfades from the room song into a looping battle song and back", async () => {
  const { music, room, battle, level } = await table();
  music.cue("battle");
  expect(battle.loop).toBe(true);
  expect(battle.src).toMatch(/battle-attic-lamp\.mp3/);
  await advance(500);
  expect(level(room)).toBeCloseTo(0.15);
  expect(level(battle)).toBeCloseTo(0.15);
  await advance(500);
  expect(room.paused).toBe(true);
  // A new round or strike keeps the song where it is.
  battle.currentTime = 20;
  battle.play = vi.fn(battle.play);
  music.cue("battle");
  await advance(1000);
  expect(battle.play).not.toHaveBeenCalled();
  expect(battle.currentTime).toBe(20);
  // The battle ends: out over 1.5 seconds as the room song resumes in place.
  music.cue(null);
  await advance(750);
  expect(level(battle)).toBeCloseTo(0.15);
  expect([room.paused, room.currentTime]).toEqual([false, 42]);
  await advance(750);
  expect(battle.paused).toBe(true);
  expect(level(room)).toBeCloseTo(0.3);
  music.cue("battle");
  expect([battle.paused, battle.currentTime]).toEqual([false, 0]);
});

it("times the loss screen's song: three beats of silence, a slow fade in", () => {
  const loss = CUE_TRACKS["battle-loss"];
  // Three beats of the battle song at about 95 a minute, after its fade out.
  expect(BATTLE_BEAT_SECONDS).toBeCloseTo(0.632, 3);
  expect(loss.wait).toBeCloseTo(CUE_TRACKS.battle.fadeOut + 1.895, 3);
  expect(loss.fadeIn).toBeGreaterThanOrEqual(4);
  expect(loss.fadeIn).toBeLessThanOrEqual(6);
});

it("hands the battle song to silence, then the loss song, then the room", async () => {
  const { music, room, battle, loss, level } = await table();
  const wait = CUE_TRACKS["battle-loss"].wait * 1000;
  music.cue("battle");
  await advance(1000);
  music.cue("battle-loss");
  expect(loss.loop).toBe(true);
  await advance(750);
  expect(level(battle)).toBeCloseTo(0.15);
  await advance(750);
  // The battle song has gone; three beats of silence follow.
  expect([battle.paused, room.paused, loss.paused]).toEqual([true, true, true]);
  await advance(wait - 1500 - 10);
  expect(loss.paused).toBe(true);
  await advance(20);
  expect(loss.paused).toBe(false);
  expect(loss.currentTime).toBe(0);
  // In slowly over five seconds.
  await advance(2490);
  expect(level(loss)).toBeCloseTo(0.15);
  await advance(2500);
  expect(level(loss)).toBeCloseTo(0.3);
  // Leaving the loss screen: out fully over two seconds while the room
  // song still waits; then the room song returns in place.
  music.cue(HUSH);
  expect(music.cueSounding).toBe(true);
  await advance(1000);
  expect(level(loss)).toBeCloseTo(0.15);
  expect(room.paused).toBe(true);
  await advance(1000);
  expect([loss.paused, room.paused, music.cueSounding]).toEqual([
    true,
    true,
    false,
  ]);
  music.cue(null);
  await advance(1000);
  expect([room.paused, room.currentTime]).toEqual([false, 42]);
  expect(level(room)).toBeCloseTo(0.3);
});

it("leaves the loss song unplayed when its screen ends inside the silence", async () => {
  const { music, room, loss } = await table();
  music.cue("battle-loss");
  await advance(1000);
  music.cue(HUSH);
  expect(music.cueSounding).toBe(false);
  await advance(10000);
  expect([loss.paused, room.paused]).toEqual([true, true]);
});

it("follows the music switch, the volume and a hidden tab", async () => {
  const { music, room, battle, level } = await table();
  music.cue("battle");
  await advance(1000);
  music.setVolume(0.6);
  await advance(200);
  expect(level(battle)).toBeCloseTo(0.6);
  battle.currentTime = 12;
  music.setHidden(true);
  await advance(0);
  expect(battle.paused).toBe(true);
  music.setHidden(false);
  await advance(400);
  expect(battle.currentTime).toBe(12);
  expect(level(battle)).toBeCloseTo(0.6);
  music.setEnabled(false);
  await advance(1500);
  expect([battle.paused, room.paused]).toEqual([true, true]);
  music.setEnabled(true);
  await advance(1000);
  expect([battle.paused, battle.currentTime]).toEqual([false, 12]);
  // Before music starts (the attic opening), a cue stays silent.
  music.cue(null);
  await advance(1500);
  music.setStarted(false);
  music.cue("battle");
  await advance(2000);
  expect(battle.paused).toBe(true);
});

it("fades the room or battle song out under Settings and back in place", async () => {
  const { music, room, battle, level } = await table();
  music.setQuiet(true);
  await advance(500);
  expect(level(room)).toBeCloseTo(0.15);
  await advance(500);
  expect([room.paused, room.currentTime]).toEqual([true, 42]);
  music.setQuiet(false);
  await advance(400);
  expect([room.paused, room.currentTime]).toEqual([false, 42]);
  expect(level(room)).toBeCloseTo(0.3);
  music.cue("battle");
  await advance(1000);
  battle.currentTime = 12;
  music.setQuiet(true);
  await advance(750);
  expect(level(battle)).toBeCloseTo(0.15);
  await advance(750);
  expect([battle.paused, room.paused]).toEqual([true, true]);
  music.setQuiet(false);
  await advance(400);
  expect([battle.paused, battle.currentTime]).toEqual([false, 12]);
  expect(level(battle)).toBeCloseTo(0.3);
  expect(room.paused).toBe(true);
});

it("counts an open standoff the player fights in or stands beside", () => {
  let s = createWorld();
  s.actors.moth.place = "station";
  s.items.lamp.holder = "moth";
  s.actors.moth.want = null;
  expect(battleMusicDue(s, "vale")).toBe(false);
  s = play(
    s,
    legalActions(s).find((a) => a.kind === "threaten" && a.target === "moth"),
  ).state;
  expect(battleMusicDue(s, "vale")).toBe(true);
  // A human outside the fight in its locked room hears it; elsewhere, no.
  const place = s.standoffs[0].location;
  const watcher = (at) => ({
    ...s,
    actors: { ...s.actors, ann: { place: at } },
  });
  expect(battleMusicDue(watcher(place), "ann")).toBe(true);
  expect(battleMusicDue(watcher("attic"), "ann")).toBe(false);
  expect(battleMusicDue({ ...s, standoffs: [] }, "vale")).toBe(false);
});
