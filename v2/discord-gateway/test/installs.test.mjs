import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setImmediate as settle } from "node:timers/promises";
import { dispatch } from "../src/commands.mjs";
import { emptyState, guildState } from "../src/channel.mjs";
import { setupGuild, trackInstalls, whoRoom } from "../src/installs.mjs";
import { ensureWorld, syncInstalls } from "../src/orchestrator.mjs";

const Events = {
  ClientReady: "clientReady",
  GuildAvailable: "guildAvailable",
  GuildCreate: "guildCreate",
  GuildDelete: "guildDelete",
  GuildUnavailable: "guildUnavailable",
  GuildUpdate: "guildUpdate",
  ShardResume: "shardResume",
};
const application = "110000000000000001";
const guilds = [{ id: "120000000000000001", name: "Forest 🌲" }];

test("the gateway submits a full authenticated install snapshot", async () => {
  const calls = [];
  const send = async (url, options) => {
    calls.push({ url, ...options });
    return Response.json({ ok: true });
  };
  assert.equal(await syncInstalls(send, "https://game", "secret", application, guilds), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://game/discord/installs");
  assert.equal(calls[0].method, "POST");
  assert.deepEqual(calls[0].headers, { authorization: "Bearer secret", "content-type": "application/json" });
  assert.deepEqual(JSON.parse(calls[0].body), { application, guilds });
  assert.ok(calls[0].signal instanceof AbortSignal);
});

test("transport failures and incomplete acknowledgments leave sync pending", async () => {
  for (const send of [
    async () => Response.json({ ok: true }, { status: 503 }),
    async () => Response.json({ ok: false }),
    async () => new Response("invalid"),
    async () => { throw new Error("offline"); },
  ]) assert.equal(await syncInstalls(send, "https://game", "secret", application, guilds), false);
});

function fixture({ send = async () => true, lookup = async () => null } = {}) {
  const client = new EventEmitter();
  const guild = { ...guilds[0], members: { me: null }, channels: { cache: new Map() } };
  const cache = new Map([[guild.id, guild]]);
  client.guilds = { cache };
  client.application = { id: application };
  client.isReady = () => true;
  let tick;
  const calls = [];
  const worldFor = trackInstalls(client, {
    Events,
    log: () => {},
    send(app, list) {
      assert.equal(app, application);
      calls.push(list);
      return send();
    },
    lookup,
    repeat(fn, ms) {
      assert.equal(ms, 600000);
      assert.equal(tick, undefined);
      tick = fn;
    },
  });
  return { client, cache, calls, guild, worldFor, tick: () => tick() };
}

test("ready, join, rename and real removal send complete lists without channel or member data", async () => {
  const { client, cache, calls, guild } = fixture();
  client.emit(Events.ClientReady);
  await settle();
  const second = { id: "120000000000000002", name: "The Oak" };
  cache.set(second.id, second);
  client.emit(Events.GuildCreate, second);
  await settle();
  const renamed = { ...second, name: "Under the Oak" };
  cache.set(second.id, renamed);
  client.emit(Events.GuildUpdate, second, renamed);
  await settle();
  client.emit(Events.GuildUpdate, renamed, { ...renamed, icon: "different" });
  await settle();
  cache.delete(guild.id);
  client.emit(Events.GuildDelete, guild);
  await settle();
  cache.delete(second.id);
  client.emit(Events.GuildDelete, renamed);
  await settle();
  assert.deepEqual(calls, [guilds, [...guilds, second], [...guilds, renamed], [renamed], []]);
});

test("an outage preserves named installs and a partial cache never replaces the list", async () => {
  const { client, guild, calls, cache, tick } = fixture();
  client.emit(Events.ClientReady);
  await settle();
  guild.available = false;
  client.emit(Events.GuildUnavailable, guild);
  await tick();
  assert.deepEqual(calls, [guilds, guilds]);
  cache.set("2", { id: "2", available: false });
  await tick();
  client.isReady = () => false;
  cache.clear();
  await tick();
  assert.equal(calls.length, 2);
  client.isReady = () => true;
  cache.set(guild.id, guild);
  const second = { id: "2", name: "Back" };
  cache.set(second.id, second);
  client.emit(Events.GuildAvailable, second);
  await settle();
  assert.deepEqual(calls.at(-1), [...guilds, second]);
});

test("while a sync is pending, repeated changes coalesce into one fresh snapshot", async () => {
  let release;
  const first = new Promise(resolve => { release = resolve; });
  const { client, guild, calls, tick } = fixture({ send: () => first });
  client.emit(Events.ClientReady);
  await settle();
  for (const name of ["A", "B", "C"]) {
    const old = { ...guild };
    guild.name = name;
    client.emit(Events.GuildUpdate, old, guild);
  }
  assert.deepEqual(calls, [guilds]);
  release(false);
  await settle();
  assert.deepEqual(calls, [guilds, [{ id: guild.id, name: "C" }]]);
  await tick();
  assert.equal(calls.length, 3);
});

test("setup creates a world even when disabled or missing permissions, and /who gets its link on demand", async () => {
  const id = "b".repeat(48);
  const link = `https://game/?world=${id}`;
  const requests = [];
  const fetch = async (url, options) => {
    requests.push([url, JSON.parse(options.body)]);
    return Response.json({ id });
  };
  const { guild, worldFor } = fixture({ lookup: id => ensureWorld(fetch, "https://game", "secret", id) });
  const options = { state: emptyState(), config: { DISCORD_CHANNEL_NAME: "forest" }, botUserId: "bot", log: () => {} };
  for (const off of [true, false]) {
    guildState(options.state, guild.id).off = off;
    assert.deepEqual(await setupGuild(guild, options, worldFor), { world: link, found: null });
  }
  guild.channels.cache.set("channel", {
    type: 0, name: "forest", id: "channel",
    fetchWebhooks: async () => { throw new Error("forbidden"); },
  });
  assert.deepEqual(await setupGuild(guild, options, worldFor), { world: link, found: null });
  const room = await whoRoom(guild.id, undefined, worldFor, async r => { r.cast = []; }, async () => {});
  assert.equal(room.channelId, null);
  assert.ok(dispatch("who", { cast: () => room.cast, world: room.world, pack: "forest" }).content.endsWith(link));
  assert.deepEqual(requests, Array(4).fill(["https://game/discord/world", { guild: guild.id }]));
  assert.equal(await worldFor("not-installed"), null);
});

test("retry failed world setup without overlapping requests or retrying removed guilds", async () => {
  let attempts = 0;
  const { client, cache, guild, worldFor, tick } = fixture({ lookup: async () => {
    attempts++;
    return null;
  } });
  client.emit(Events.ClientReady);
  await Promise.all([worldFor(guild.id), worldFor(guild.id)]);
  assert.equal(attempts, 1);
  await tick();
  assert.equal(attempts, 2);
  cache.delete(guild.id);
  client.emit(Events.GuildDelete, guild);
  await tick();
  assert.equal(attempts, 2);
});

test("a new server waits for the coalesced snapshot containing it before setup or /who", async () => {
  const reports = [], lookedUp = [];
  const { client, cache, calls, worldFor } = fixture({
    send: () => new Promise(resolve => reports.push(resolve)),
    lookup: async id => { lookedUp.push(id); return "link"; },
  });
  client.emit(Events.ClientReady);
  await settle();
  const guild = { id: "2", name: "Birch" };
  cache.set(guild.id, guild);
  client.emit(Events.GuildCreate, guild);
  const state = emptyState();
  guildState(state, guild.id).off = true;
  const setup = setupGuild(guild, { state, log: () => {} }, worldFor);
  const who = worldFor(guild.id);
  await settle();
  assert.deepEqual(lookedUp, []);
  reports[0](true);
  await settle();
  assert.deepEqual(calls, [guilds, [...guilds, guild]]);
  assert.deepEqual(lookedUp, []);
  reports[1](true);
  assert.equal((await setup).world, "link");
  assert.equal(await who, "link");
  assert.deepEqual(lookedUp, ["2"]);
});

test("a failed initial snapshot postpones world creation until a successful retry", async () => {
  let ok = false, attempts = 0;
  const { client, guild, worldFor, tick } = fixture({
    send: async () => ok,
    lookup: async () => { attempts++; return "link"; },
  });
  client.emit(Events.ClientReady);
  assert.equal(await worldFor(guild.id), null);
  assert.equal(attempts, 0);
  ok = true;
  await tick();
  assert.equal(attempts, 1);
});
