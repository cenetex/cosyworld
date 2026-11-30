import { packDefinitions } from "../pack-registry.mjs";

export function settleAgreedJourneys(s) {
  for (const pack of packDefinitions)
    for (const [id, { journey }] of Object.entries(pack.avatars || {})) {
      const receipts = s.packs?.[pack.id]?.receipts;
      if (!journey || !receipts || !Object.hasOwn(receipts, journey.after)) continue;
      s.journeyProgress ??= {};
      s.journeyProgress[id] ??= {
        agreement: journey.after,
        step: Math.max(0, journey.path.indexOf(s.actors?.[id]?.place)),
      };
    }
}
