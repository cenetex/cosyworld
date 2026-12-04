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
export const PACK_ITEM_FIELD_SINCE = { refuels: 251 };
const GUARD_FIELDS_SINCE = 251;
const HOLDER_ANYWHERE_SINCE = 257;
export function contentFor(version, content = JSON.parse(read("content.json"))) {
  const packs = content.files["v2/card-game/packs.json"];
  for (const pack of packs.packs) {
    for (const item of Object.values(pack.items || {})) {
      for (const [field, since] of Object.entries(PACK_ITEM_FIELD_SINCE))
        if (version < since) delete item[field];
      if (version < HOLDER_ANYWHERE_SINCE && !Object.hasOwn(pack.places, item.holder) &&
          !Object.hasOwn(pack.avatars || {}, item.holder) && !packs.hub.places.includes(item.holder))
        item.holder = pack.entry;
    }
    if (version < GUARD_FIELDS_SINCE)
      for (const faction of Object.values(pack.factions || {}))
        for (const key of ["guard", "posts", "want", "forbids"]) delete faction[key];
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
