import v5 from "../card-game/world/social-prior-weights.json" with {type:"json"};
import v6 from "../card-game/world/social-curriculum-weights.json" with {type:"json"};
import { makeSocialPrior } from "../card-game/world/social-prior.mjs";
import { isDeepStrictEqual } from "node:util";
import { buildRules, rulesVersion } from "./build-card-shared-engine.mjs";

export const archives = {rules:null, v5:makeSocialPrior(v5.neural), v6:makeSocialPrior(v6.neural)};
// Opponents are frozen. The engine executing the replay comes from this checkout.
export const versions = Object.freeze({
  v5:v5.neural.checksum, v6:v6.neural.checksum, rules:rulesVersion(await buildRules()),
});
export const eligible = {socialTravel:true, executableOnly:true};

export function assertVersions(source, label) {
  if (!isDeepStrictEqual(source,versions))
    throw Error(`${label} has stale rules or archive mismatch. Expected ${JSON.stringify(versions)}, got ${JSON.stringify(source)}`);
}

export function assertGroups(groups, split) {
  if (!Array.isArray(groups) || !groups.length) throw Error("Missing replay groups for " + split);
  for (const group of groups) {
    assertVersions(group.versions, `${split} replay ${group.id}`);
    if (group.split !== split) throw Error(`Wrong replay split for ${group.id}. Expected ${split}`);
  }
}
