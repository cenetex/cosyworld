import test from "node:test";
import assert from "node:assert/strict";
import { readConfig } from "../src/config.mjs";
import { emptyState } from "../src/channel.mjs";
import { createRoom, createStats } from "../src/room.mjs";
import { sceneLines } from "../src/orchestrator.mjs";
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
  assert.equal(fixed.state.guilds.g1.scenes, 10);
  assert.equal(fixed.deps.stats.actions.scene, 4);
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
  const good = { seq: 2, place: "pond", name: "Pip", text: "Hi." };
  const found = await sceneLines(reply(200, { cursor: 2, lines: [good, { place: "pond", name: "Pip", text: "" }, null] }), "https://x", "tok", "123", 1);
  assert.deepEqual(found, { cursor: 2, lines: [good] });
  assert.deepEqual(calls[0], ["https://x/discord/scenes?guild=123&after=1", "Bearer tok"]);
  await sceneLines(reply(200, { cursor: 0, lines: [] }), "https://x", "tok", "123");
  assert.equal(calls[1][0], "https://x/discord/scenes?guild=123");
  assert.equal(await sceneLines(reply(409, {}), "https://x", "tok", "123", 1), null);
  assert.equal(await sceneLines(reply(200, { lines: [] }), "https://x", "tok", "123", 1), null);
});
