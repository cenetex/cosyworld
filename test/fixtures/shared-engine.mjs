import { readFileSync } from "node:fs";
import vm from "node:vm";
import { newest } from "../../v2/scripts/rules-pins.mjs";

const read = (path) =>
  readFileSync(
    new URL(
      `../../v2/orchestrator-rust/src/card_shared/${path}`,
      import.meta.url,
    ),
    "utf8",
  );

export function currentSharedEngine(transform = (source) => source) {
  return sharedEngine(newest(read("rules.json")), transform);
}
const PACK_SECTION_SINCE = { factions: 237 };
const ITEM_FIELD_SINCE = { refuels: 237 };
function contentFor(version) {
  const content = JSON.parse(read("content.json"));
  for (const pack of content.files["v2/card-game/packs.json"].packs) {
    for (const [section, since] of Object.entries(PACK_SECTION_SINCE))
      if (version < since) delete pack[section];
    for (const item of Object.values(pack.items ?? {}))
      for (const [field, since] of Object.entries(ITEM_FIELD_SINCE))
        if (version < since) delete item[field];
  }
  return content;
}
export function sharedEngine(version, transform = (source) => source) {
  const runtime = vm.createContext({
    structuredClone,
    cardContent: contentFor(version),
  });
  vm.runInContext(transform(read(`engine-v${version}.js`)), runtime);
  return runtime;
}
