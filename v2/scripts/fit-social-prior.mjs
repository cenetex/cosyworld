import { FACTION_BRAIN_IDS } from "../card-game/world/ranker.mjs";
import { SOCIAL_FORMAT, SOCIAL_FEATURES, SOCIAL_HIDDEN, predictSocial, socialChecksum } from "../card-game/world/social-prior.mjs";

export const draw = seed => () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 2**32);
const dot = (w, x) => w.reduce((sum, a, i) => sum + a * x[i], 0);
export const snap = n => Math.min(127, Math.max(-127, Math.round(n * 64)));
export function fit(groups, variant, features = SOCIAL_FEATURES, format = SOCIAL_FORMAT) {
  const rng = draw(509);
  const matrix = (n, m) => Array.from({length:n}, () => Array.from({length:m}, () => (rng() - .5) / 3));
  const hidden = () => matrix(variant === "linear" ? 0 : SOCIAL_HIDDEN, features.length);
  const shared = hidden();
  const roles = {};
  for (const id of FACTION_BRAIN_IDS) roles[id] = {
    hidden: variant === "separate" ? hidden() : shared,
    heads: matrix(2, shared.length ? shared.length + 1 : features.length),
  };
  for (let epoch = 0; epoch < 60; epoch++) for (const group of groups) {
    const {hidden, heads} = roles[group[0].role];
    const batch = group.map(row => {
      const x = row.x.map(v => v / 64);
      const h = hidden.length ? [...hidden.map(w => Math.min(1, Math.max(0, dot(w, x)))), 1] : x;
      const error = dot(heads[0], h) - row.reward / 24;
      const acceptance = typeof row.accepted === "boolean" ? dot(heads[1], h) - (row.accepted ? 1 : -1) : 0;
      return {x, h, error, acceptance};
    });
    const mean = batch.reduce((a, b) => a + b.error, 0) / batch.length;
    const rate = .025 / batch.length;
    for (const {x, h, error, acceptance} of batch) {
      const dv = 2 * error - mean, da = .25 * acceptance;
      hidden.forEach((w, j) => {
        if (h[j] <= 0 || h[j] >= 1) return;
        const grad = rate * (dv * heads[0][j] + da * heads[1][j]);
        for (let i = 0; i < w.length; i++) w[i] -= grad * x[i];
      });
      h.forEach((v,j) => { heads[0][j] -= rate * dv * v; heads[1][j] -= rate * da * v; });
    }
  }
  for (const net of Object.values(roles)) for (const key of ["hidden","heads"])
    net[key] = net[key].map(row => row.map(snap));
  for (const [role, net] of Object.entries(roles)) {
    const examples = groups.flat().filter(r => variant === "shared" || r.role === role);
    for (const row of net.hidden.length ? net.hidden : net.heads)
      row.forEach((_, i) => { if (!examples.some(r => r.x[i])) row[i] = 0; });
  }
  return { format, features, variant, roles };
}

export function evaluate(model, groups) {
  let regret = 0, squared = 0, brier = 0, labels = 0;
  for (const group of groups) {
    const scores = group.map(({x,role,reward,accepted,score,local}) => {
      const p = predictSocial(model, role, x);
      squared += (p.value - reward) ** 2;
      if (typeof accepted === "boolean") { labels++; brier += (p.acceptance / 64 - Number(accepted)) ** 2; }
      return score == null ? p.value : score + p.value / (6 * (1 + local));
    });
    regret += Math.max(...group.map(r => r.reward)) - group[scores.indexOf(Math.max(...scores))].reward;
  }
  return {variant:model.variant, regret:regret/groups.length, rmse:Math.sqrt(squared/groups.flat().length), brier:brier/labels};
}
export const seal = data => ({...data, checksum:socialChecksum(data)});
