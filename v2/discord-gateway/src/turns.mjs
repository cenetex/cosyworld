import { addressedResident, assess } from "./attention.mjs";
import { guildState, today } from "./channel.mjs";
import { repeatsLine, wait } from "./beats.mjs";
import { payload, refresh } from "./coordinator.mjs";
import { ownLines, post, requestBody, trim, typist } from "./room.mjs";

const SERVER_REPLIES_PER_MESSAGE = 6;

function bump(table, key) {
  table[key] = (table[key] ?? 0) + 1;
}

function run(messages) {
  let count = 0;
  for (let index = messages.length - 1; index >= 0 && messages[index].resident && !messages[index].scene; index -= 1) {
    if (!messages[index].beat) count += 1;
  }
  return count;
}

function enough(room, config) {
  if (run(room.messages) >= config.DISCORD_MAX_RESIDENT_RUN) return true;
  return run(requestBody(room, config, null).messages) >= SERVER_REPLIES_PER_MESSAGE;
}

function speakers(messages) {
  const spoke = new Set();
  for (let index = messages.length - 1; index >= 0 && messages[index].resident; index -= 1) spoke.add(messages[index].resident);
  return spoke;
}

function where(room) {
  return `guild=${room.guildId} channel=${room.channelId}`;
}

export async function next(room, { config, cast, coordinate, stats, log }, signal) {
  const last = room.messages.at(-1);
  const fallback = last && !last.resident ? addressedResident(last, cast, room.messages) : null;
  const halt = new AbortController();
  const stop = () => halt.abort();
  signal?.addEventListener("abort", stop);
  let result = null;
  try {
    result = await Promise.race([
      coordinate(payload(room, config, cast), halt.signal),
      wait(config.DISCORD_COORDINATE_INLINE_MS * 2, halt.signal).then(() => null),
    ]);
  } catch {}
  signal?.removeEventListener("abort", stop);
  halt.abort();
  if (signal?.aborted) return null;
  const answer = result?.answers?.next;
  if (!answer || typeof answer.choice !== "string") {
    bump(stats.coordinator, "misses");
    log(`next miss reason=${result?.reason ?? "timeout"} action=${fallback ? "fallback" : "silent"} ${where(room)}`);
    return fallback;
  }
  bump(stats.coordinator, "updates");
  const odds = answer.probabilities ?? {};
  const chance = (id) => Number(odds[id] ?? (id === answer.choice ? answer.confidence : 0) ?? 0);
  const people = Number.isFinite(answer.people) ? answer.people : null;
  const ranked = cast.map((r) => r.id).filter((id) => chance(id) > 0).sort((a, b) => chance(b) - chance(a));
  const top = ranked[0] ?? null;
  const p = top ? chance(top) : 0;
  const none = "none" in odds || answer.choice === "none" ? chance("none") : Math.max(0, 1 - (people ?? 0) - ranked.reduce((sum, id) => sum + chance(id), 0));
  const spoke = speakers(room.messages);
  const bar = Math.max(people === null ? 0 : config.DISCORD_SPEAK_FLOOR, none - config.DISCORD_NONE_MARGIN);
  const fresh = ranked.find((id) => !spoke.has(id) && chance(id) >= bar && chance(id) >= p * config.DISCORD_FRESH_SHARE);
  const who = top && p >= bar ? (fresh ?? top) : null;
  const shown = Object.entries(odds).map(([id, q]) => `${id}:${Number(q).toFixed(2)}`).join(",") || "none";
  const apart = people === null ? "" : `people=${people.toFixed(2)} `;
  log(`next choice=${top ?? answer.choice} p=${p.toFixed(2)} none=${none.toFixed(2)} ${apart}probs=${shown} action=${who ? "speak" : "silent"}${who && who !== top ? ` turn=${who}` : ""} ${where(room)}`);
  return who;
}

async function cycle(room, deps, halt) {
  const { config, cast, lines, typing, sleep = wait, stats, log, state, save } = deps;
  const heard = room.heard;
  try {
    trim(room);
    refresh(room, deps).catch(() => {});
    const retried = new Set();
    for (;;) {
      if (halt.signal.aborted || room.heard !== heard) return;
      trim(room);
      const guild = guildState(state, room.guildId);
      const day = today(Date.now());
      if (guild.day !== day) Object.assign(guild, { day, replies: 0 });
      if (guild.replies >= config.DISCORD_DAILY_REPLIES) return bump(stats.skips, "daily-cap");
      if (enough(room, config)) return bump(stats.skips, "resident-run");
      const id = await next(room, deps, halt.signal);
      const resident = cast.find((candidate) => candidate.id === id);
      if (halt.signal.aborted || room.heard !== heard) return;
      if (!resident) return bump(stats.actions, "silent");
      await sleep(Math.max(0, (room.lastResidentAt ?? 0) + config.DISCORD_LINE_GAP_MS - Date.now()), halt.signal);
      if (halt.signal.aborted || room.heard !== heard) return;
      room.speaking = halt;
      const stop = typist(room, typing, config.DISCORD_TYPING_MS);
      try {
        const returned = await lines(requestBody(room, config, id), halt.signal);
        const line = (returned?.lines ?? []).find((found) => found?.id === id && typeof found.text === "string" && found.text.trim());
        if (halt.signal.aborted) return;
        if (!line) {
          const reason = returned?.reason ?? "empty";
          bump(reason === "enough" ? stats.skips : stats.failures, reason);
          log(`lines ${reason === "enough" ? "skipped" : "failed"} reason=${reason} ${where(room)}`);
          return;
        }
        const text = line.text.trim();
        if (repeatsLine(ownLines(room, id), text)) {
          bump(stats.skips, "repeat");
          log(`skip repeat resident=${id} ${where(room)}`);
          if (retried.has(id)) return;
          retried.add(id);
          continue;
        }
        await post(room, resident, text, deps, halt.signal);
        if (halt.signal.aborted) return;
        room.lastResidentAt = Date.now();
        guild.replies += 1;
        stats.replies += 1;
        bump(stats.actions, "speak");
        save?.(state);
      } catch (error) {
        const code = String(error?.code ?? "error");
        bump(stats.failures, `send-${code}`);
        log(`turn failed code=${code} ${where(room)}`);
        return;
      } finally {
        stop();
        if (room.speaking === halt) room.speaking = null;
      }
    }
  } catch (error) {
    const code = String(error?.code ?? "error");
    bump(stats.failures, `cycle-${code}`);
    log(`cycle failed code=${code} ${where(room)}`);
  }
}

export function hush(room, timers = globalThis) {
  timers.clearTimeout(room.askTimer);
  room.turn?.abort();
  room.turn = null;
  room.again = null;
  for (const spot of Object.values(room.places ?? {})) hush(spot, timers);
}

export function heard(room, entry, deps, timers = globalThis) {
  if (!entry || entry.resident) return null;
  const pending = Boolean(room.turn);
  const risks = assess(entry.text).risks.filter((risk) => !(risk === "low-signal" && entry.images?.length));
  if (risks.length) bump(deps.stats.skips, risks[0]);
  if (pending && room.speaking === room.turn) {
    if (!risks.length) room.again = () => begin(room, deps, timers);
    return room.turn;
  }
  if (pending && room.asking === room.turn) bump(deps.stats.skips, "cancelled");
  hush(room, timers);
  if (risks.length && !pending) return null;
  return begin(room, deps, timers);
}

export function begin(room, deps, timers = globalThis, delay = deps.config.DISCORD_ADDRESSED_DEBOUNCE_MS) {
  const halt = new AbortController();
  room.turn = halt;
  room.askTimer = timers.setTimeout(() => {
    room.asking = halt;
    room.turning = cycle(room, deps, halt)
      .catch(() => {})
      .finally(() => {
        if (room.turn !== halt) return;
        const again = room.again;
        room.turn = null;
        room.again = null;
        again?.();
      });
  }, delay);
  return halt;
}
