import { packDefinitions } from "../pack-registry.mjs";
import { newPackRecord } from "../pack-rules.mjs";

export function extendPackRecords(s) {
  for (const pack of packDefinitions) {
    const saved = s.packs?.[pack.id];
    if (!pack.choices || !saved || saved.choices) continue;
    s.packs[pack.id] = { ...newPackRecord(pack), ...saved };
  }
}
