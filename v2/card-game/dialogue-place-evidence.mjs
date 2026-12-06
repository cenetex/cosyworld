import { PLACE_MEMORY_LIMIT } from "./memory.mjs";
import { nameOf, profiles } from "./rules.mjs";

export function dialoguePlaceEvidence(world, speaker, place, talking) {
  const stored = world.placeMemory?.[place] || [];
  const deeds = new Map();
  const encounters = new Map(world.log.filter((e) =>
    !e.generated && e.locationId === place && e.kind === "action" && e.verb === "talk",
  ).map((e) => [e.seq, e]));
  for (const record of stored) {
    if (record.seq === talking || !record.witnesses.includes(speaker)) continue;
    if (record.verb === "talk") {
      const event = encounters.get(record.seq);
      if (profiles[event?.actorId]?.kind === "avatar" && profiles[event.targetId]?.kind === "avatar")
        deeds.set(record.seq, `${nameOf(event.actorId)} talks with ${nameOf(event.targetId)}.`);
    } else deeds.set(record.seq, record.text.replace(/^World: /u, ""));
  }
  if (stored.length === PLACE_MEMORY_LIMIT) {
    // A full room can evict a new pickup or drop immediately. A retained witness
    // record in a shared world marks the speaker's current life after a seat reset.
    const since = world.sharedVersion ? Math.min(...Object.values(world.placeMemory)
      .flatMap((room) => room.filter((r) => r.witnesses.includes(speaker)).map((r) => r.seq))) : 0;
    const retained = new Set(stored.map((record) => record.seq));
    for (const e of world.log) {
      if (e.seq <= since || retained.has(e.seq) || e.generated || e.consequence ||
        e.kind !== "action" || !["take", "drop"].includes(e.verb) || e.locationId !== place) continue;
      if (e.actorId === speaker || e.cast?.includes(speaker)) deeds.set(e.seq, e.text);
    }
  }
  const lines = [];
  let length = 0;
  for (const [, text] of [...deeds].sort(([a], [b]) => b - a)) {
    if (!text || text.length > 400 || /[\u0000-\u001f\u007f]/u.test(text)) continue;
    if (length + text.length + lines.length > 1200) break;
    lines.push(text);
    length += text.length;
    if (lines.length === 8) break;
  }
  return lines.reverse();
}
