import { Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import { readConfig } from "./config.mjs";
import { commandDefinitions, dispatch } from "./commands.mjs";
import { setupGuild, trackInstalls, whoRoom } from "./installs.mjs";
import { ensureWebhook, guildState, loadState, saveState, sender } from "./channel.mjs";
import { castDue, castOf, createRoom, createStats, record, seed, summary, trim } from "./room.mjs";
import { startHealth } from "./health.mjs";
import { wait } from "./beats.mjs";
import { syncInstalls, channelLines, conversationNotes, coordinate, ensureWorld, fetchCast, packArt, sceneLines } from "./orchestrator.mjs";
import { sceneDrawer, sceneOf } from "./scene.mjs";
import { heard, hush } from "./turns.mjs";
import { follow } from "./threads.mjs";
import { avatarUrl } from "./identity.mjs";

const config = readConfig(process.env);

if (!config.DISCORD_TOKEN) {
  console.error("DISCORD_TOKEN is required");
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});
const state = loadState(config.DISCORD_STATE_FILE);
const rooms = new Map();
const webhooks = new Map();
const channels = new Map();
let cast = [];
let art = { places: {}, faces: {}, items: {}, stages: {}, stage: null };
const drawScene = sceneDrawer(fetch);
const stats = createStats();
const startedAt = Date.now();
let lastTickAt = null;

function log(line) {
  console.log(line);
}

function save() {
  try {
    saveState(config.DISCORD_STATE_FILE, state);
  } catch (error) {
    log(`state save failed: ${error?.code ?? "error"}`);
  }
}

async function refreshCast() {
  const next = await fetchCast(fetch, config.ORCHESTRATOR_URL, config.COSYWORLD_BOT_TOKEN, config.DISCORD_PACK);
  if (next) cast = next;
  else log("cast unavailable");
  const shown = await packArt(fetch, config.ORCHESTRATOR_URL);
  if (shown) art = shown;
  else log("place pictures unavailable");
}

const worldFor = trackInstalls(client, {
  Events,
  send: (application, guilds) => syncInstalls(fetch, config.ORCHESTRATOR_URL, config.COSYWORLD_BOT_TOKEN, application, guilds),
  lookup: guild => ensureWorld(fetch, config.ORCHESTRATOR_URL, config.COSYWORLD_BOT_TOKEN, guild),
  log,
});

async function castFor(room) {
  room.castAt = Date.now();
  const next = await fetchCast(fetch, config.ORCHESTRATOR_URL, config.COSYWORLD_BOT_TOKEN, config.DISCORD_PACK, room.guildId);
  if (next) room.cast = next;
  else log(`cast unavailable in guild ${room.guildId}`);
}

async function findWorld(room, again = false) {
  room.soughtAt = Date.now();
  const world = await worldFor(room.guildId);
  if (!world) return;
  const first = !room.world;
  room.world = world;
  if (first || again) await castFor(room);
}

function forget(guildId) {
  for (const [channelId, room] of rooms) {
    if (room.guildId !== guildId) continue;
    hush(room);
    rooms.delete(channelId);
    webhooks.delete(channelId);
    channels.delete(channelId);
  }
}

async function watch(guild) {
  forget(guild.id);
  const { found, world } = await setupGuild(guild, { state, config, botUserId: client.user.id, log }, worldFor);
  save();
  if (!found || !client.guilds.cache.has(guild.id)) return;
  const room = createRoom(guild.id, found.channel.id);
  room.webhookId = found.webhook.id;
  room.world = world;
  room.soughtAt = Date.now();
  if (world) await castFor(room);
  try {
    const recent = await found.channel.messages.fetch({ limit: 100 });
    seed(room, recent.values(), castOf(room, cast));
  } catch (error) {
    log(`history unavailable in guild ${guild.id}: ${error?.code ?? "error"}`);
  }
  webhooks.set(found.channel.id, found.webhook);
  channels.set(found.channel.id, found.channel);
  rooms.set(found.channel.id, room);
}

const repairs = new Map();

function repairWebhook(room) {
  if (repairs.has(room.guildId)) return repairs.get(room.guildId);
  const job = (async () => {
    const channel = channels.get(room.channelId);
    if (channel) {
      const hook = await ensureWebhook(channel, { botUserId: client.user.id, log, guildId: room.guildId });
      if (hook) {
        webhooks.set(room.channelId, hook);
        room.webhookId = hook.id;
        return;
      }
    }
    const guild = client.guilds.cache.get(room.guildId);
    if (guild) await watch(guild);
  })().finally(() => repairs.delete(room.guildId));
  repairs.set(room.guildId, job);
  return job;
}

const send = sender(
  (room) => webhooks.get(room.channelId),
  repairWebhook,
  { log },
);

function jot(body) {
  return conversationNotes(fetch, config.ORCHESTRATOR_URL, config.COSYWORLD_BOT_TOKEN, body);
}

function ask(body, signal) {
  return coordinate(fetch, config.ORCHESTRATOR_URL, config.COSYWORLD_BOT_TOKEN, body, signal);
}

function poll() {
  lastTickAt = Date.now();
  const scenes = (guild, after) => sceneLines(fetch, config.ORCHESTRATOR_URL, config.COSYWORLD_BOT_TOKEN, guild, after);
  const open = (room, options) => channels.get(room.channelId)?.threads.create(options);
  for (const room of rooms.values()) {
    for (const kept of [room, ...Object.values(room.places ?? {})]) trim(kept, lastTickAt);
    const portraitOf = (id) => avatarUrl(config.ORCHESTRATOR_URL, (castOf(room, cast) ?? []).find((one) => one.id === id)?.portrait);
    const draw = (place, here) => drawScene(sceneOf(art, place, here, portraitOf));
    follow(room, { ...turnDeps(room), scenes, open, draw, picture: (place) => art.places[place] ?? null }).catch(() => log(`scenes failed in guild ${room.guildId}`));
  }
}

function turnDeps(room) {
  return {
    config,
    cast: castOf(room, cast),
    state,
    lines: (body, signal) => channelLines(fetch, config.ORCHESTRATOR_URL, config.COSYWORLD_BOT_TOKEN, body, signal),
    send,
    typing: (room) => channels.get(room.channelId)?.sendTyping(),
    save,
    log,
    stats,
    sleep: wait,
    coordinate: ask,
    notes: jot,
  };
}

client.once(Events.ClientReady, async () => {
  try {
    await client.application.commands.set(commandDefinitions());
  } catch (error) {
    log(`command registration failed: ${error?.code ?? "error"}`);
  }
  await refreshCast();
  for (const guild of client.guilds.cache.values()) {
    await watch(guild).catch(() => log(`watch failed in guild ${guild.id}`));
  }
  setInterval(poll, Math.max(1000, config.DISCORD_POLL_MS));
  setInterval(() => log(summary(stats)), 600000);
  setInterval(() => {
    void refreshCast();
    for (const room of rooms.values()) void findWorld(room, true);
  }, Math.max(60000, config.DISCORD_CAST_REFRESH_MS));
  log("Lonely Forest gateway ready");
});

client.on(Events.GuildCreate, async (guild) => {
  guildState(state, guild.id).off = false;
  await watch(guild).catch(() => log(`watch failed in guild ${guild.id}`));
});

client.on(Events.GuildDelete, (guild) => {
  forget(guild.id);
  delete state.guilds[guild.id];
  save();
});

client.on(Events.ChannelDelete, (channel) => {
  const room = rooms.get(channel.id);
  if (!room) return;
  hush(room);
  rooms.delete(channel.id);
  webhooks.delete(channel.id);
  channels.delete(channel.id);
  const entry = guildState(state, room.guildId);
  entry.off = true;
  entry.channelId = null;
  save();
  log(`channel removed in guild ${room.guildId}`);
});

client.on(Events.MessageCreate, (message) => {
  const room = rooms.get(message.channelId);
  if (!room) return;
  if (!room.world && Date.now() - (room.soughtAt ?? 0) > 60000) void findWorld(room);
  if (castDue(room, Date.now())) void castFor(room);
  trim(room);
  const entry = record(room, message, room.webhookId, castOf(room, cast), stats);
  heard(room, entry, turnDeps(room));
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  let room = [...rooms.values()].find((known) => known.guildId === interaction.guildId);
  let deferred = false;
  if (interaction.commandName === "who" && client.guilds.cache.has(interaction.guildId) && (!room?.world || castDue(room, Date.now()))) {
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      deferred = true;
    } catch (error) {
      log(`defer failed: ${error?.code ?? "error"}`);
      return;
    }
    room = await whoRoom(interaction.guildId, room, worldFor, castFor);
  }
  const result = dispatch(interaction.commandName, {
    cast: () => castOf(room, cast),
    pack: config.DISCORD_PACK,
    assetBase: config.ORCHESTRATOR_URL,
    world: room?.world,
  });
  try {
    if (deferred) {
      await interaction.editReply({
        content: result.content,
        allowedMentions: { parse: [] },
      });
    } else {
      await interaction.reply({
        content: result.content,
        flags: result.ephemeral ? MessageFlags.Ephemeral : undefined,
        allowedMentions: { parse: [] },
      });
    }
  } catch (error) {
    log(`reply failed: ${error?.code ?? "error"}`);
  }
});

client.on(Events.Error, (error) => {
  log(`discord client error: ${error?.code ?? error?.message ?? "error"}`);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => {
    log(summary(stats));
    for (const room of rooms.values()) hush(room);
    save();
    client.destroy();
    process.exit(0);
  });
}

startHealth(8080, () => ({
  ready: client.isReady(),
  rooms: rooms.size,
  cast: cast.length,
  lastTickAt,
  startedAt,
}));

client.login(config.DISCORD_TOKEN).catch((error) => {
  log(`discord login failed: ${error?.code ?? error?.message ?? "error"}`);
  process.exit(1);
});
