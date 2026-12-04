import test from "node:test";
import assert from "node:assert/strict";
import { readConfig } from "../src/config.mjs";
import { emptyState } from "../src/channel.mjs";
import { createRoom, createStats } from "../src/room.mjs";
import { packArt, sceneLines } from "../src/orchestrator.mjs";
import { follow } from "../src/threads.mjs";

const NOW = 1000000;
const line = (seq, place, name, text) => ({ seq, place, placeName: `The ${place}`, id: name.toLowerCase(), name, text, at: NOW, avatar: `/faces/${name}.webp` });

function fixture(pages, extra = {}) {
  const room = createRoom("g1", "c1");
  room.world = "https://cosyworld.example/?world=abc";
  const fixed = { room, sent: [], opened: [], asked: [], saves: 0, logs: [], state: emptyState() };
  fixed.deps = {
    config: readConfig({ ORCHESTRATOR_URL: "https://cosyworld.example" }),
    state: fixed.state,
    stats: createStats(),
    now: () => NOW,
    sleep: async () => {},
    save: () => (fixed.saves += 1),
    log: (text) => fixed.logs.push(text),
    scenes: async (guild, after) => (fixed.asked.push([guild, after]), pages.shift() ?? null),
    open: async (_room, options) => (fixed.opened.push(options), { id: `t${fixed.opened.length}` }),
    send: async (_room, payload) => fixed.sent.push(payload),
    ...extra,
  };
  return fixed;
}

test("the first look only marks the place in the story, then each place gets one thread", async () => {
  const pages = [
    { cursor: 7, lines: [] },
    { cursor: 9, lines: [line(8, "pond", "Pip", "The water is still."), line(8, "pond", "Vale", "Then we wait."), line(9, "attic", "Pip", "Dust.")] },
    { cursor: 10, lines: [line(10, "pond", "Vale", "Back again.")] },
  ];
  const fixed = fixture(pages);
  for (let tick = 0; tick < 4; tick += 1) await follow(fixed.room, fixed.deps);
  assert.deepEqual(fixed.asked, [["g1", null], ["g1", 7], ["g1", 9], ["g1", 10]]);
  assert.deepEqual(fixed.opened, [
    { name: "The pond", type: 11, autoArchiveDuration: 10080 },
    { name: "The attic", type: 11, autoArchiveDuration: 10080 },
  ]);
  assert.deepEqual(fixed.sent.map((sent) => [sent.threadId, sent.username, sent.content]), [
    ["t1", "Pip", "The water is still."],
    ["t1", "Vale", "Then we wait."],
    ["t2", "Pip", "Dust."],
    ["t1", "Vale", "Back again."],
  ]);
  assert.deepEqual(fixed.sent[0].allowedMentions, { parse: [] });
  assert.equal(fixed.sent[0].avatarURL, "https://cosyworld.example/faces/Pip.webp");
  assert.deepEqual(fixed.state.guilds.g1.threads, { pond: "t1", attic: "t2" });
  assert.deepEqual([fixed.state.guilds.g1.scenes, fixed.deps.stats.actions.scene], [10, 4]);
});

test("a deleted thread is opened again once, old lines are passed over, and a refusal loses only its line", async () => {
  const gone = Object.assign(new Error("gone"), { code: 10003 });
  let fails = 1;
  const send = async (_room, payload) => {
    if (fails-- > 0) throw gone;
    fixed.sent.push(payload);
  };
  const stale = { ...line(3, "pond", "Pip", "Long ago."), at: NOW - 3600001 };
  const fixed = fixture([{ cursor: 4, lines: [stale, line(4, "pond", "Pip", "Now.")] }], { send });
  fixed.state.guilds.g1 = { scenes: 2, threads: { pond: "old" } };
  await follow(fixed.room, fixed.deps);
  assert.deepEqual(fixed.sent.map((sent) => [sent.threadId, sent.content]), [["t1", "Now."]]);
  assert.equal(fixed.state.guilds.g1.threads.pond, "t1");
  const refused = fixture([{ cursor: 5, lines: [line(5, "pond", "Pip", "Hello?")] }], { open: async () => Promise.reject(Object.assign(new Error("no"), { code: 50013 })) });
  refused.state.guilds.g1 = { scenes: 4 };
  await follow(refused.room, refused.deps);
  assert.deepEqual(refused.sent, []);
  assert.equal(refused.state.guilds.g1.scenes, 5);
  assert.deepEqual(refused.logs, ["thread failed code=50013 guild=g1 channel=c1"]);
});

test("nothing is followed without a world, when turned off, or while a look is under way", async () => {
  const off = fixture([{ cursor: 1, lines: [] }]);
  off.deps.config = { ...off.deps.config, DISCORD_SCENE_THREADS: 0 };
  await follow(off.room, off.deps);
  const lost = fixture([{ cursor: 1, lines: [] }]);
  lost.room.world = null;
  await follow(lost.room, lost.deps);
  const busy = fixture([{ cursor: 1, lines: [] }, { cursor: 2, lines: [] }]);
  await Promise.all([follow(busy.room, busy.deps), follow(busy.room, busy.deps)]);
  assert.deepEqual([off.asked.length, lost.asked.length, busy.asked.length], [0, 0, 1]);
});

test("scene lines are read with the bot token and anything unreadable is nothing", async () => {
  const calls = [];
  const reply = (status, body) => async (url, options) => (calls.push([url, options.headers.authorization]), { status, json: async () => body });
  const good = { seq: 2, place: "pond", id: "moth", name: "Pip", text: "Hi." };
  const found = await sceneLines(reply(200, { cursor: 2, lines: [good, { place: "pond", name: "Pip", text: "" }, null] }), "https://x", "tok", "123", 1);
  assert.deepEqual(found, { cursor: 2, lines: [good], standing: null, lying: null });
  assert.deepEqual(calls[0], ["https://x/discord/scenes?guild=123&after=1", "Bearer tok"]);
  await sceneLines(reply(200, { cursor: 0, lines: [] }), "https://x", "tok", "123");
  assert.equal(calls[1][0], "https://x/discord/scenes?guild=123");
  assert.equal(await sceneLines(reply(409, {}), "https://x", "tok", "123", 1), null);
  assert.equal(await sceneLines(reply(200, { lines: [] }), "https://x", "tok", "123", 1), null);
});

test("in a lull, those still standing in a place go on talking in its thread until Jev says nobody", async () => {
  const delays = [];
  const timers = { setTimeout: (fn, ms) => (delays.push(ms), fn(), 1), clearTimeout: () => {} };
  const asks = [];
  const picks = ["vale", "pip", "pip"].map((id) => ({ answers: { next: { choice: id, confidence: 0.9, probabilities: { [id]: 0.9 } } } }));
  const voiced = [];
  const page = { cursor: 3, standing: { pip: "pond", vale: "pond", oak: "attic" }, lines: [line(3, "pond", "Pip", "Still water."), line(3, "pond", "Vale", "x".repeat(500)), line(3, "pond", "Oak", "I am leaving.")].map((said) => ({ ...said, at: Date.now() })) };
  const fixed = fixture([{ cursor: 2, lines: [] }, page], {
    timers,
    now: Date.now,
    coordinate: async (body) => (asks.push(body), picks.shift()),
    lines: async (body) => (voiced.push(body), { lines: [{ id: body.addressed ?? body.continuing, text: `Chatter ${voiced.length}.` }] }),
    send: async (_room, payload) => (fixed.sent.push(payload), { id: `s${fixed.sent.length}`, createdTimestamp: NOW }),
  });
  await follow(fixed.room, fixed.deps);
  await follow(fixed.room, fixed.deps);
  await fixed.room.places.pond.turning;
  assert.deepEqual(delays, [20000]);
  assert.deepEqual(fixed.sent.slice(3).map((sent) => [sent.threadId, sent.username, sent.content]), [["t1", "Vale", "Chatter 1."], ["t1", "Pip", "Chatter 2."]]);
  assert.deepEqual(asks[0].residents, ["vale", "pip"]);
  assert.equal(asks[0].guild, "g1");
  assert.deepEqual(asks[0].state.history.map((entry) => entry.text.length), [12, 400, 13]);
  assert.equal(voiced[1].messages.length, 4);
  assert.deepEqual([asks.length, fixed.deps.stats.skips["resident-run"], fixed.state.guilds.g1.replies], [2, 1, 2]);
});

test("a place thread asks for a line the way the server accepts it: no long resident id among the active names, no control characters", async () => {
  const timers = { setTimeout: (fn) => (fn(), 1), clearTimeout: () => {} };
  const long = "greek-story-euripides-hippolytus-second";
  const said = (id, name, text) => ({ ...line(3, "attic", name, text), id, at: Date.now() });
  const page = { cursor: 3, standing: { vale: "attic", [long]: "attic" }, lines: [said(long, "Second", "The house\nis quiet."), said("vale", "Vale", "It listens.")] };
  const voiced = [];
  const fixed = fixture([{ cursor: 2, lines: [] }, page], {
    timers,
    now: Date.now,
    coordinate: async () => ({ answers: { next: voiced.length ? { choice: "none", confidence: 0.9, probabilities: { none: 0.9 } } : { choice: "vale", confidence: 0.94, probabilities: { vale: 0.94 } } } }),
    lines: async (body) => (voiced.push(body), { lines: [{ id: "vale", text: "And it keeps what it hears." }] }),
    send: async (_room, payload) => (fixed.sent.push(payload), { id: `s${fixed.sent.length}`, createdTimestamp: NOW }),
  });
  await follow(fixed.room, fixed.deps);
  await follow(fixed.room, fixed.deps);
  await fixed.room.places.attic.turning;
  assert.equal(voiced.length, 1);
  assert.deepEqual(voiced[0].channel.active, ["vale"]);
  assert.deepEqual(voiced[0].channel.residents.map((resident) => resident.id), [long, "vale"]);
  assert.deepEqual(voiced[0].messages, [{ resident: long, text: "The house is quiet." }, { resident: "vale", text: "It listens." }]);
  assert.equal(voiced[0].continuing, "vale");
  assert.equal(fixed.sent.at(-1).content, "And it keeps what it hears.");
});

const POND = "https://cosyworld.example/card-game/assets/pond.webp";
const spoken = (seq, place, text) => ({ seq, place, placeName: `The ${place}`, id: place, name: `The ${place}`, text, at: NOW, location: true });

test("a place's picture posts only with the place's own line, in one post inside its thread under the place's name", async () => {
  const pages = [
    { cursor: 1, lines: [line(1, "pond", "Pip", "One."), line(1, "pond", "Vale", "Two.")] },
    { cursor: 2, lines: [spoken(2, "pond", "Reeds bend."), line(2, "pond", "Pip", "Three.")] },
    { cursor: 3, lines: [] },
    { cursor: 4, lines: [line(4, "attic", "Pip", "Dust.")] },
  ];
  const fixed = fixture(pages, { picture: (place) => (place === "pond" ? POND : null) });
  fixed.state.guilds.g1 = { scenes: 0 };
  for (let tick = 0; tick < 4; tick += 1) await follow(fixed.room, fixed.deps);
  assert.deepEqual(fixed.opened, [
    { name: "The pond", type: 11, autoArchiveDuration: 10080 },
    { name: "The attic", type: 11, autoArchiveDuration: 10080 },
  ]);
  assert.ok(fixed.sent.every((sent) => sent.threadId), "nothing posts in the room");
  assert.deepEqual(fixed.sent.map((sent) => [sent.threadId, sent.username, sent.content, sent.embeds ? "picture" : "text"]), [
    ["t1", "Pip", "One.", "text"],
    ["t1", "Vale", "Two.", "text"],
    ["t1", "The pond", "Reeds bend.", "picture"],
    ["t1", "Pip", "Three.", "text"],
    ["t2", "Pip", "Dust.", "text"],
  ]);
  assert.deepEqual(fixed.sent[2], { content: "Reeds bend.", threadId: "t1", username: "The pond", avatarURL: POND, embeds: [{ image: { url: POND } }], allowedMentions: { parse: [] } });
  assert.equal(fixed.deps.stats.actions.place, 1);
  assert.equal(fixed.room.places.pond.messages.some((message) => message.resident === "pond"), false);
});

test("a place line still posts when the picture is refused or turned off, and only that line is lost when the post is refused", async () => {
  const known = fixture([{ cursor: 5, lines: [spoken(5, "pond", "Still water.")] }], { picture: () => POND });
  known.state.guilds.g1 = { scenes: 4, threads: { pond: "old" } };
  await follow(known.room, known.deps);
  assert.deepEqual(known.sent.map((sent) => [sent.threadId, sent.username, sent.content]), [["old", "The pond", "Still water."]]);
  assert.deepEqual(known.opened, []);
  const refused = fixture([{ cursor: 5, lines: [spoken(5, "pond", "Still water."), line(5, "pond", "Pip", "Hello.")] }], {
    picture: () => POND,
    send: async (_room, payload) => (payload.embeds ? Promise.reject(Object.assign(new Error("no"), { code: 50013 })) : refused.sent.push(payload)),
  });
  refused.state.guilds.g1 = { scenes: 4 };
  await follow(refused.room, refused.deps);
  assert.deepEqual(refused.sent.map((sent) => [sent.threadId, sent.content]), [["t1", "Hello."]]);
  assert.deepEqual(refused.logs, ["scene line failed code=50013 guild=g1 channel=c1"]);
  const off = fixture([{ cursor: 5, lines: [spoken(5, "pond", "Still water.")] }], { picture: () => POND });
  off.deps.config = { ...off.deps.config, DISCORD_PLACE_POST_MS: 0 };
  off.state.guilds.g1 = { scenes: 4 };
  await follow(off.room, off.deps);
  assert.deepEqual(off.sent, [{ content: "Still water.", threadId: "t1", username: "The pond", allowedMentions: { parse: [] } }]);
});

test("place, face, item and stage art come from the public catalog and anything unreadable is nothing", async () => {
  const stage = { cast: { one: [[50, 1, 0]] }, floorSpots: { wide: [[6, 2]] } };
  const reply = (status, body, tables = stage) => async (url) => (url.endsWith("stage.json") ? { status: tables ? 200 : 404, json: async () => tables } : { status, json: async () => body });
  const catalog = {
    hub: { places: ["station"], avatars: ["vale"] },
    packs: [
      { places: { pond: { backdrop: "assets/pond.webp", stage: { mark: 40 } }, bad: { backdrop: "../secret" }, odd: { backdrop: "https://elsewhere/x.png" } }, avatars: { pip: { portrait: "assets/pip.webp" } }, items: { reed: { art: "assets/reed.png" }, odd: { art: "../x" } } },
      { places: ["x"] },
    ],
  };
  assert.deepEqual(await packArt(reply(200, catalog), "https://x"), {
    places: { pond: "https://x/card-game/assets/pond.webp" },
    faces: { pip: "https://x/card-game/assets/pip.webp" },
    items: { reed: "https://x/card-game/assets/reed.png" },
    stages: { pond: { mark: 40 } },
    stage,
  });
  assert.equal((await packArt(reply(200, catalog, null), "https://x")).stage, null);
  assert.equal((await packArt(reply(200, catalog, { cast: {} }), "https://x")).stage, null);
  assert.equal(await packArt(reply(200, { packs: [] }), "https://x"), null);
  assert.equal(await packArt(reply(503, {}), "https://x"), null);
});

test("a place line carries the drawn scene as its picture when one is drawn, and the plain backdrop when drawing fails", async () => {
  const drawn = Buffer.from("scene");
  const asked = [];
  const page = { cursor: 1, standing: { pip: "pond" }, lying: { reed: "pond" }, lines: [spoken(1, "pond", "Reeds bend.")] };
  const fixed = fixture([page], { picture: () => POND, draw: async (place, here) => (asked.push([place, here]), drawn) });
  fixed.state.guilds.g1 = { scenes: 0 };
  await follow(fixed.room, fixed.deps);
  assert.deepEqual(asked, [["pond", { standing: { pip: "pond" }, lying: { reed: "pond" } }]]);
  assert.equal(fixed.sent.length, 1);
  assert.deepEqual([fixed.sent[0].threadId, fixed.sent[0].username, fixed.sent[0].content, fixed.sent[0].avatarURL], ["t1", "The pond", "Reeds bend.", POND]);
  assert.deepEqual(fixed.sent[0].files, [{ attachment: drawn, name: "scene.webp" }]);
  assert.deepEqual(fixed.sent[0].embeds, [{ image: { url: "attachment://scene.webp" } }]);
  const broken = fixture([page], { picture: () => POND, draw: async () => Promise.reject(new Error("bad")) });
  broken.state.guilds.g1 = { scenes: 0 };
  await follow(broken.room, broken.deps);
  assert.equal(broken.sent[0].files, undefined);
  assert.deepEqual(broken.sent[0].embeds, [{ image: { url: POND } }]);
});

test("transient delivery errors hold the scene cursor so failed lines retry next tick", async () => {
  let failOnce = true;
  const send = async (_room, payload) => {
    if (payload.content === "Second." && failOnce) {
      failOnce = false;
      throw Object.assign(new Error("busy"), { status: 503 });
    }
    fixed.sent.push(payload);
  };
  const fixed = fixture(
    [
      { cursor: 12, lines: [line(11, "pond", "Pip", "First."), line(12, "pond", "Vale", "Second.")] },
      { cursor: 12, lines: [line(12, "pond", "Vale", "Second.")] },
    ],
    { send },
  );
  fixed.state.guilds.g1 = { scenes: 10 };
  await follow(fixed.room, fixed.deps);
  assert.equal(fixed.state.guilds.g1.scenes, 11);
  assert.deepEqual(fixed.sent.map((p) => p.content), ["First."]);
  await follow(fixed.room, fixed.deps);
  assert.equal(fixed.state.guilds.g1.scenes, 12);
  assert.deepEqual(fixed.sent.map((p) => p.content), ["First.", "Second."]);
});
