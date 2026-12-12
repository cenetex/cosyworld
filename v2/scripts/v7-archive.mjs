import v5 from "../card-game/world/social-prior-weights.json" with {type:"json"};
import v6 from "../card-game/world/social-curriculum-weights.json" with {type:"json"};
import { makeSocialPrior } from "../card-game/world/social-prior.mjs";

export const archives = {rules:null, v5:makeSocialPrior(v5.neural), v6:makeSocialPrior(v6.neural)};
export const versions = {v5:v5.neural.checksum, v6:v6.neural.checksum, rules:v6.neural.meta.rules};
export const eligible = {socialTravel:true, executableOnly:true};
