import { bookQuestId } from "../claims.mjs";
import { things } from "../world/catalog.mjs";

const teaches = (book, id) =>
  Boolean(things[book]) && [bookQuestId(book), bookQuestId(book, true)].includes(id);

export function forgetUntaughtQuests(s) {
  const k = s?.knowledge;
  for (const [id, fact] of Object.entries(k?.facts || {})) {
    if (fact?.source?.kind !== "quest") continue;
    for (const known of Object.values(k.known || {}))
      if (known?.[id]?.kind === "read" && !teaches(known[id].book, id))
        delete known[id];
  }
}
