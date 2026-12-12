import { Events } from "discord.js";
import { ensureChannel } from "./channel.mjs";
import { createRoom } from "./room.mjs";
import { wait } from "./beats.mjs";

export function trackInstalls(client, { send, lookup, log, repeat = setInterval }) {
  const retry = new Set();
  const pending = new Map();
  let running = null, dirty = false, installed = new Set();

  function sync() {
    dirty = true;
    running ??= Promise.resolve().then(flush);
    return running;
  }

  async function flush() {
    try {
      while (dirty) {
        dirty = false;
        if (!client.isReady() || !client.application?.id) return;
        const snapshot = [...client.guilds.cache.values()];
        const guilds = snapshot.map(({ id, name }) => ({ id, name }));
        if (guilds.some(g => !g.id || !g.name?.trim())) return;
        if (await send(client.application.id, guilds)) installed = new Set(snapshot);
        else log("install sync failed");
      }
    } finally {
      running = null;
    }
  }

  async function registeredWorld(id, guild) {
    if (!installed.has(guild) && !running) sync();
    while (running) await running;
    if (client.guilds.cache.get(id) !== guild || !installed.has(guild)) return null;
    return lookup(id);
  }

  function worldFor(id) {
    const guild = client.guilds.cache.get(id);
    if (!guild) return Promise.resolve(null);
    if (pending.has(guild)) return pending.get(guild);
    const request = registeredWorld(id, guild).then(world => {
      if (client.guilds.cache.get(id) !== guild) return null;
      if (world) retry.delete(id);
      else {
        retry.add(id);
        log(`world unavailable in guild ${id}`);
      }
      return world;
    }).finally(() => pending.delete(guild));
    pending.set(guild, request);
    return request;
  }

  client.on(Events.ClientReady, sync);
  client.on(Events.GuildCreate, sync);
  client.on(Events.GuildAvailable, sync);
  client.on(Events.ShardResume, sync);
  client.on(Events.GuildUpdate, (before, after) => {
    if (before.name !== after.name) void sync();
  });
  client.on(Events.GuildDelete, guild => {
    retry.delete(guild.id);
    void sync();
  });
  client.once(Events.ClientReady, () => repeat(async () => {
    if (!client.isReady()) return;
    void sync();
    for (const id of [...retry]) await worldFor(id);
  }, 600000));
  return worldFor;
}

export async function setupGuild(guild, options, worldFor) {
  const [world, found] = await Promise.all([worldFor(guild.id), ensureChannel(guild, options)]);
  return { world, found };
}

export async function whoRoom(id, room, worldFor, castFor, sleep = wait) {
  room ??= createRoom(id, null);
  room.world ??= await worldFor(id);
  if (room.world) await Promise.race([castFor(room), sleep(2000)]);
  return room;
}
