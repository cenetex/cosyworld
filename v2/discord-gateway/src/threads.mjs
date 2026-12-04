import { guildState } from "./channel.mjs";
import { residentIdentity } from "./identity.mjs";
import { wait } from "./beats.mjs";
import { createRoom, RING } from "./room.mjs";
import { begin, hush } from "./turns.mjs";

const PUBLIC_THREAD = 11;
const WEEK_MINUTES = 10080;
const UNKNOWN_CHANNEL = 10003;
const NAME = 32;
const SCENE = "scene.webp";

function pictured(line, { config, picture }) {
  return config.DISCORD_PLACE_POST_MS ? (picture?.(line.place) ?? null) : null;
}

async function show(room, line, threadId, deps) {
  const image = pictured(line, deps);
  if (!image) return null;
  try {
    const drawn = (await deps.draw?.(line.place, deps.here ?? {})) ?? null;
    const sent = await deps.send(room, {
      ...(threadId ? { content: `<#${threadId}>` } : {}),
      username: residentIdentity({ name: line.placeName || line.place }, "").username,
      avatarURL: image,
      ...(drawn ? { files: [{ attachment: drawn, name: SCENE }] } : {}),
      embeds: [{ image: { url: drawn ? `attachment://${SCENE}` : image } }],
      allowedMentions: { parse: [] },
    });
    deps.stats.actions.place = (deps.stats.actions.place ?? 0) + 1;
    return sent ?? null;
  } catch (error) {
    deps.log(`place post failed code=${error?.code ?? "error"} guild=${room.guildId} channel=${room.channelId}`);
    return null;
  }
}

async function threadFor(room, line, entry, deps) {
  const { open, log, now = Date.now } = deps;
  const threads = entry.threads;
  if (threads[line.place]) return threads[line.place];
  try {
    const name = Array.from(line.placeName || line.place).slice(0, 100).join("");
    const post = await show(room, line, null, deps);
    const starter = typeof post?.id === "string" ? { startMessage: post.id } : { type: PUBLIC_THREAD };
    const thread = await open(room, { name, ...starter, autoArchiveDuration: WEEK_MINUTES });
    if (typeof thread?.id === "string") {
      threads[line.place] = thread.id;
      if (starter.startMessage) entry.places[line.place] = now();
    }
  } catch (error) {
    log(`thread failed code=${error?.code ?? "error"} guild=${room.guildId} channel=${room.channelId}`);
  }
  return threads[line.place] ?? null;
}

async function arrive(room, line, entry, deps) {
  const { config, now = Date.now } = deps;
  const threadId = entry.threads[line.place];
  const last = entry.places[line.place];
  const quiet = last === undefined || now() - last > config.DISCORD_PLACE_POST_MS;
  if (threadId && quiet && (await show(room, line, threadId, deps))) entry.places[line.place] = now();
}

async function say(room, line, entry, deps) {
  const threads = entry.threads;
  const { config, send, log } = deps;
  const identity = residentIdentity(line, config.ORCHESTRATOR_URL);
  for (const retry of [false, true]) {
    const threadId = await threadFor(room, line, entry, deps);
    if (!threadId) return false;
    try {
      await send(room, {
        content: line.text,
        threadId,
        username: identity.username,
        avatarURL: identity.avatarUrl ?? undefined,
        allowedMentions: { parse: [] },
      });
      return true;
    } catch (error) {
      if (error?.code === UNKNOWN_CHANNEL) delete threads[line.place];
      if (retry || error?.code !== UNKNOWN_CHANNEL) {
        log(`scene line failed code=${error?.code ?? "error"} guild=${room.guildId} channel=${room.channelId}`);
        return false;
      }
    }
  }
}

function heardAt(room, line, threadId, at) {
  room.places ??= {};
  if (room.places[line.place]?.channelId !== threadId) room.places[line.place] = { ...createRoom(room.guildId, threadId), faces: {} };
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
    entry.scenes = found.cursor;
    entry.threads ??= {};
    entry.places ??= {};
    save();
    deps = { ...deps, here: { standing: found.standing, lying: found.lying } };
    const spoken = new Set();
    for (const line of found.lines) {
      if (Number.isFinite(line.at) && now() - line.at > config.DISCORD_SCENE_FRESH_MS) continue;
      await arrive(room, line, entry, deps);
      if (!(await say(room, line, entry, deps))) continue;
      entry.places[line.place] = now();
      stats.actions.scene = (stats.actions.scene ?? 0) + 1;
      heardAt(room, line, entry.threads[line.place], now());
      spoken.add(line.place);
      await sleep(config.DISCORD_SCENE_GAP_MS);
    }
    for (const place of spoken) stir(room, place, found.standing, deps);
    if (found.lines.length) save();
  } finally {
    room.following = false;
  }
}
