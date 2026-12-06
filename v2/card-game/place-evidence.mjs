import { PLACE_MEMORY_LIMIT, RECENT_PLACE_DEEDS } from "./memory.mjs";
import { nameOf, profiles } from "./rules.mjs";

export function placeEvidence(world, speaker, place, { talking, read = (text) => text } = {}) {
  const stored = world.placeMemory?.[place] || [];
  const deeds = new Map();
  for (const record of stored) {
    if (record.seq === talking || !record.witnesses.includes(speaker)) continue;
    if (record.verb === "talk") {
      const [actor, other] = record.mentions;
      if (profiles[actor]?.kind === "avatar" && profiles[other]?.kind === "avatar")
        deeds.set(record.seq, `${nameOf(actor)} talks with ${nameOf(other)}.`);
    } else deeds.set(record.seq, record.text.replace(/^World: /u, ""));
  }
  if (stored.length === PLACE_MEMORY_LIMIT) {
    const earliestWitnessAfterReset = world.sharedVersion ? Math.min(...Object.values(world.placeMemory)
      .flatMap((room) => room.filter((r) => r.witnesses.includes(speaker)).map((r) => r.seq))) : 0;
    const retained = new Set(stored.map((record) => record.seq));
    for (const e of world.log) {
      if (e.seq <= earliestWitnessAfterReset || retained.has(e.seq) || e.generated || e.consequence ||
        e.kind !== "action" || !["take", "drop"].includes(e.verb) || e.locationId !== place) continue;
      if (e.actorId === speaker || e.cast?.includes(speaker)) deeds.set(e.seq, e.text);
    }
  }
  const lines = [];
  let length = 0;
  for (const [, deed] of [...deeds].sort(([a], [b]) => b - a)) {
    const text = read(deed);
    if (!text || text.length > 400 || /[\u0000-\u001f\u007f]/u.test(text)) continue;
    if (length + text.length + lines.length > 1200) break;
    lines.push(text);
    length += text.length;
    if (lines.length === RECENT_PLACE_DEEDS) break;
  }
  return lines.reverse();
}
