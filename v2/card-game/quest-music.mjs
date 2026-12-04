import { accountStorage } from "./account-reset-storage.mjs";

export const OAK_QUEST_SONGS = [
  "oak-dreams",
  "oak-bois",
  "oak-dreams-2",
  "oak-bois-2",
];

// Loading a world establishes a baseline. Only new, committed completions sing.
export function createQuestMusic({ storage = accountStorage } = {}) {
  let scope,
    cursor = 0,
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
