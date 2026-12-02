import { guildState } from "./channel.mjs";
import { residentIdentity } from "./identity.mjs";
import { wait } from "./beats.mjs";

const PUBLIC_THREAD = 11;
const WEEK_MINUTES = 10080;
const UNKNOWN_CHANNEL = 10003;

async function threadFor(room, line, threads, { open, log }) {
  if (threads[line.place]) return threads[line.place];
  try {
    const name = Array.from(line.placeName || line.place).slice(0, 100).join("");
    const thread = await open(room, { name, type: PUBLIC_THREAD, autoArchiveDuration: WEEK_MINUTES });
    if (typeof thread?.id === "string") threads[line.place] = thread.id;
  } catch (error) {
    log(`thread failed code=${error?.code ?? "error"} guild=${room.guildId} channel=${room.channelId}`);
  }
  return threads[line.place] ?? null;
}

async function say(room, line, threads, deps) {
  const { config, send, log } = deps;
  const identity = residentIdentity(line, config.ORCHESTRATOR_URL);
  for (const retry of [false, true]) {
    const threadId = await threadFor(room, line, threads, deps);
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
  return false;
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
    save();
    for (const line of found.lines) {
      if (Number.isFinite(line.at) && now() - line.at > config.DISCORD_SCENE_FRESH_MS) continue;
      if (!(await say(room, line, entry.threads, deps))) continue;
      stats.actions.scene = (stats.actions.scene ?? 0) + 1;
      await sleep(config.DISCORD_SCENE_GAP_MS);
    }
    if (found.lines.length) save();
  } finally {
    room.following = false;
  }
}
