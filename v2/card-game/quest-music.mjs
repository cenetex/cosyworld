import { accountStorage } from "./account-reset-storage.mjs";
import { tarotLevels } from "./rules.mjs";

export const OAK_QUEST_SONGS = [
  "oak-dreams",
  "oak-bois",
  "oak-dreams-2",
  "oak-bois-2",
];

export function createQuestMusic({ storage = accountStorage } = {}) {
  let scope,
    cursor = 0,
    collected = {},
    next = 0,
    pending = [];
  const key = () => `cosyworld.performance:${scope}:oak-next`;
  return {
    watch(world, actor, worldScope) {
      const log = world?.log || [];
      const latest = world?.eventSeq ?? log.at(-1)?.seq ?? 0;
      if (scope !== worldScope) {
        scope = worldScope;
        cursor = latest;
        collected = tarotLevels(world, actor);
        pending = [];
        next = 0;
        try {
          const saved = Number(storage?.getItem(key()));
          if (Number.isSafeInteger(saved) && saved >= 0)
            next = saved % OAK_QUEST_SONGS.length;
        } catch {}
        return;
      }
      if (latest <= cursor) return;
      for (const event of log) {
        if (
          event.seq > cursor &&
          event.verb === "want_met" &&
          event.ownerId === "oak" &&
          event.actorId === actor
        ) {
          pending.push(OAK_QUEST_SONGS[next]);
          next = (next + 1) % OAK_QUEST_SONGS.length;
          try {
            storage?.setItem(key(), String(next));
          } catch {}
        }
      }
      const cards = tarotLevels(world, actor);
      if (
        Object.entries(cards).some(([id, level]) => level > (collected[id] ?? 0)) &&
        !pending.includes("tarot-collection")
      )
        pending.push("tarot-collection");
      collected = cards;
      cursor = latest;
    },
    completed(name) {
      if (pending[0] === name) pending.shift();
    },
    get current() {
      return pending[0] ?? null;
    },
  };
}
