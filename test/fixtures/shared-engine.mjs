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
const GUARD_FIELDS_SINCE = 250;
function contentFor(version) {
  const content = JSON.parse(read("content.json"));
  if (version < GUARD_FIELDS_SINCE)
    for (const pack of content.files["v2/card-game/packs.json"].packs)
      for (const faction of Object.values(pack.factions || {}))
        for (const key of ["guard", "posts", "want", "forbids"]) delete faction[key];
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
