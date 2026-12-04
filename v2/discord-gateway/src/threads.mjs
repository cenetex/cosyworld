import { guildState } from "./channel.mjs";
import { residentIdentity } from "./identity.mjs";
import { wait } from "./beats.mjs";
import { createRoom, RING } from "./room.mjs";
import { begin, hush } from "./turns.mjs";

const PUBLIC_THREAD = 11;
const WEEK_MINUTES = 10080;
const UNKNOWN_CHANNEL = 10003;
const REFUSED = new Set([50001, 50013, 400, 403]);
const NAME = 32;
const SCENE = "scene.webp";

function pictured(line, { config, picture }) {
  return config.DISCORD_PLACE_POST_MS ? (picture?.(line.place) ?? null) : null;
}

async function scenery(line, deps) {
  const image = pictured(line, deps);
  if (!image) return {};
  const drawn = (await Promise.resolve(deps.draw?.(line.place, deps.here ?? {})).catch(() => null)) ?? null;
  deps.stats.actions.place = (deps.stats.actions.place ?? 0) + 1;
  return {
    avatarURL: image,
    ...(drawn ? { files: [{ attachment: drawn, name: SCENE }] } : {}),
    embeds: [{ image: { url: drawn ? `attachment://${SCENE}` : image } }],
  };
}

async function threadFor(room, line, entry, deps) {
  const { open, log } = deps;
  const threads = entry.threads;
  if (threads[line.place]) return { id: threads[line.place], refused: false };
  let refused = false;
  try {
    const name = Array.from(line.placeName || line.place).slice(0, 100).join("");
    const thread = await open(room, { name, type: PUBLIC_THREAD, autoArchiveDuration: WEEK_MINUTES });
    if (typeof thread?.id === "string") threads[line.place] = thread.id;
  } catch (error) {
    refused = REFUSED.has(error?.code) || REFUSED.has(error?.status);
    log(`thread failed code=${error?.code ?? "error"} guild=${room.guildId} channel=${room.channelId}`);
  }
  return { id: threads[line.place] ?? null, refused };
}

async function voice(line, deps) {
  if (!line.location) {
    const identity = residentIdentity(line, deps.config.ORCHESTRATOR_URL);
    return { username: identity.username, avatarURL: identity.avatarUrl ?? undefined };
  }
  const { username } = residentIdentity({ name: line.placeName || line.name }, "");
  return { username, ...(await scenery(line, deps)) };
}

async function say(room, line, entry, deps) {
  const threads = entry.threads;
  const { send, log } = deps;
  const who = await voice(line, deps);
  for (const retry of [false, true]) {
    const { id: threadId, refused } = await threadFor(room, line, entry, deps);
    if (!threadId) return refused ? "refused" : "failed";
    try {
      await send(room, { content: line.text, threadId, ...who, allowedMentions: { parse: [] } });
      return "sent";
    } catch (error) {
      if (error?.code === UNKNOWN_CHANNEL) delete threads[line.place];
      if (retry || error?.code !== UNKNOWN_CHANNEL) {
        log(`scene line failed code=${error?.code ?? "error"} guild=${room.guildId} channel=${room.channelId}`);
        return REFUSED.has(error?.code) || REFUSED.has(error?.status) ? "refused" : "failed";
      }
    }
  }
  return "failed";
}

function heardAt(room, line, threadId, at, timers) {
  room.places ??= {};
  if (room.places[line.place]?.channelId !== threadId) {
    if (room.places[line.place]) hush(room.places[line.place], timers);
    room.places[line.place] = { ...createRoom(room.guildId, threadId), faces: {} };
  }
  const spot = room.places[line.place];
  spot.world = room.world;
  spot.faces[line.id] = line;
  const text = Array.from(line.text.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim()).slice(0, 400).join("") || "…";
  spot.messages.push({ id: `scene:${line.seq}:${line.id}`, at, text, resident: line.id, scene: true });
  spot.messages.splice(0, spot.messages.length - RING);
  return spot;
}

function stir(room, place, standing, deps) {
  const { config, timers } = deps;
  const spot = room.places[place];
  hush(spot, timers);
  spot.heard += 1;
  const cast = Object.values(spot.faces).filter((face) => standing?.[face.id] === place);
  if (!config.DISCORD_PLACE_RUN || !cast.length) return;
  const tuned = { ...config, DISCORD_MAX_RESIDENT_RUN: config.DISCORD_PLACE_RUN, DISCORD_CONTEXT_MESSAGES: Math.min(5, config.DISCORD_CONTEXT_MESSAGES) };
  const send = (_spot, payload) => deps.send(room, { ...payload, threadId: spot.channelId });
  const lines = (body, signal) => deps.lines({ ...body, channel: { ...body.channel, active: body.channel.active.filter((name) => Array.from(name).length <= NAME) } }, signal);
  begin(spot, { ...deps, config: tuned, cast, send, lines, typing: null, notes: null }, timers, config.DISCORD_PLACE_QUIET_MS);
}

export async function follow(room, deps) {
  const { config, state, scenes, save, stats, sleep = wait, now = Date.now } = deps;
  if (!config.DISCORD_SCENE_THREADS || !room.world || room.following) return;
  room.following = true;
  try {
    const entry = guildState(state, room.guildId);
    const found = await scenes(room.guildId, entry.scenes ?? null);
    if (!found || (found.cursor === entry.scenes && !found.lines.length)) return;
    const prevScenes = entry.scenes;
    entry.threads ??= {};
    if (!found.lines.length) {
      entry.scenes = found.cursor;
      save();
      return;
    }
    deps = { ...deps, here: { standing: found.standing, lying: found.lying } };
    const spoken = new Set();
    let failed = false;
    let lastHandledSeq = null;
    for (const line of found.lines) {
      if (Number.isFinite(line.at) && now() - line.at > config.DISCORD_SCENE_FRESH_MS) {
        if (Number.isSafeInteger(line.seq)) lastHandledSeq = line.seq;
        continue;
      }
      const outcome = await say(room, line, entry, deps);
      if (outcome === "failed") {
        failed = true;
        break;
      }
      if (Number.isSafeInteger(line.seq)) lastHandledSeq = line.seq;
      if (outcome !== "sent") continue;
      stats.actions.scene = (stats.actions.scene ?? 0) + 1;
      if (!line.location) {
        heardAt(room, line, entry.threads[line.place], now(), deps.timers);
        spoken.add(line.place);
      }
      await sleep(config.DISCORD_SCENE_GAP_MS);
    }
    if (!failed) entry.scenes = found.cursor;
    else if (lastHandledSeq !== null) entry.scenes = lastHandledSeq;
    for (const place of spoken) stir(room, place, found.standing, deps);
    if (entry.scenes !== prevScenes || spoken.size) save();
  } finally {
    room.following = false;
  }
}
