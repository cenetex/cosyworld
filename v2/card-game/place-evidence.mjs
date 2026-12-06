import { PLACE_MEMORY_LIMIT, RECENT_PLACE_DEEDS, nameOf, profiles } from "./rules.mjs";

export function placeEvidence(world, speaker, place, { talking, journal = false, read = (text) => text } = {}) {
  const stored = world.placeMemory?.[place] || [];
  const deeds = new Map();
  for (const record of stored) {
    if (record.seq === talking || !record.witnesses.includes(speaker)) continue;
    if (journal && record.verb === "move") continue;
    const caption = record.text.replace(/^World: /u, "");
    if (record.verb === "talk") {
      const [actor, other] = record.mentions;
      if (profiles[actor]?.kind !== "avatar" || profiles[other]?.kind !== "avatar") continue;
      const encounter = `${nameOf(actor)} talks with ${nameOf(other)}.`;
      const scripted = journal && !caption.startsWith(`${nameOf(actor)} has a conversation with ${nameOf(other)}.`);
      deeds.set(record.seq, scripted ? [encounter, caption] : [encounter]);
    } else deeds.set(record.seq, [caption]);
  }
  if (stored.length === PLACE_MEMORY_LIMIT) {
    const earliestWitnessAfterReset = world.sharedVersion ? Math.min(...Object.values(world.placeMemory)
      .flatMap((room) => room.filter((r) => r.witnesses.includes(speaker)).map((r) => r.seq))) : 0;
    const retained = new Set(stored.map((record) => record.seq));
    for (const e of world.log) {
      if (e.seq <= earliestWitnessAfterReset || retained.has(e.seq) || e.generated || e.consequence ||
        e.kind !== "action" || !["take", "drop"].includes(e.verb) || e.locationId !== place) continue;
      if (e.actorId === speaker || e.cast?.includes(speaker)) deeds.set(e.seq, [e.text]);
    }
  }
  const lines = [];
  let length = 0;
  for (const [, deed] of [...deeds].sort(([a], [b]) => b - a)) {
    const entries = deed.map((line) => read(line));
    if (entries.some((text) => !text || text.length > (journal ? 650 : 400) || /[\u0000-\u001f\u007f]/u.test(text))) continue;
    const size = entries.join("\n").length + (lines.length ? 1 : 0);
    if (length + size > 1200 || lines.length + entries.length > RECENT_PLACE_DEEDS) break;
    lines.unshift(...entries);
    length += size;
    if (lines.length === RECENT_PLACE_DEEDS) break;
  }
  return lines;
}
