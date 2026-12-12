import { actors, advance, scenario } from "./social-forks.mjs";
import { questCases } from "./social-quests.mjs";
import { travelCases } from "./social-travel.mjs";
import { actorBrainKey } from "../card-game/world/ranker.mjs";
import { curriculumFeatures } from "../card-game/world/social-prior.mjs";
import { withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";

export const neutral = {socialTravel:true, socialPrior: () => 0};

export function curriculum(split) {
  const [start, count] = {
    train: [18000, 24], selection: [18100, 6], holdout: [18200, 12],
  }[split];
  const residents = split === "train" ? actors : ["greek-antigone","greek-eteocles","greek-rhapsode","moth"];
  const requests = Array.from({length:count}, (_, i) => {
    const seed = start + i;
    const setup = scenario(seed, residents[i % residents.length], (i + Math.floor(i/4)) % 4,
      i % 3 !== 1, i % 5 < 2);
    const {s, actor, target} = setup;
    s.actors[actor].trust[target] = split === "holdout" ? 1 + i % 2 : split === "selection" ? 3 : Math.floor(i / 6) % 2 * 3;
    return {...setup, seed, family:"request", id:"request-" + seed, horizon:4,
      progress: w => Number(w.items[setup.item].holder === setup.actor)};
  });
  return [...requests, ...questCases(split), ...travelCases(split)];
}

export function trajectory(fixture, hook, continuation = hook) {
  const {s, horizon, progress} = fixture;
  let w = s, previous = progress(s), reward = 0;
  if (previous !== 0) throw Error("Goal already started " + fixture.id);
  for (let i = 0; i < horizon; i++) {
    w = advance(w, i ? continuation : hook);
    const current = progress(w);
    if (!(current >= 0 && current <= 1)) throw Error("Invalid progress " + fixture.id);
    reward += (20 * (current - previous) - 1) * .88 ** i;
    if (current === 1) return {w, reward, reached:i+1};
    previous = current;
  }
  return {w, reward, reached:0};
}

function probeDecision(fixture) {
  const {s, actor, target, destination, item, id} = fixture;
  const inputs = new Map();
  let choices;
  const probe = {
    socialTravel:true, filter: (_, who) => who === actor,
    socialPrior(input) { inputs.set(input.action.key, curriculumFeatures(input)); return 0; },
    selectSocialAction(d) {
      if (d.goal.target !== target || (destination ? d.goal.destination !== destination : d.goal.item !== item))
        throw Error("Wrong goal in " + id);
      choices = d.choices;
    },
  };
  advance(s, probe);
  if (!(choices?.length >= 2)) throw Error("Missing alternatives in " + id);
  return {choices, inputs, probe};
}

export function decisionSignature(fixture) {
  const {choices, inputs} = probeDecision(fixture);
  return JSON.stringify([actorBrainKey(fixture.s, fixture.actor),
    choices.map(({action}) => inputs.get(action.key).join(",")).sort()]);
}

export function curriculumFork(fixture) {
  const {s, actor, destination, id} = fixture;
  const {choices, inputs, probe} = probeDecision(fixture);
  return choices.map(({action, score, local}) => {
    let event;
    const hook = {...probe, selectSocialAction: () => action.key};
    const {w, reward, reached} = withOutcomeTelemetry(e => {
      if (!event && e.actor === actor) event = e;
    }, () => trajectory(fixture, hook, destination ? {...neutral, filter:probe.filter} : null));
    const trial = w.memories[actor].learning?.find(t => t.version === 2 && t.turn === event?.turn);
    if (!trial || event?.turn !== s.turn + 1 || trial.action.kind !== action.kind ||
        ["kind","target","item","receive"].some(k => event[k] !== action[k]) ||
        (action.destination && trial?.action.destination !== action.destination))
      throw Error("Unexecuted alternative " + id + " " + action.key);
    const social = 2 * (trial.after.trust - trial.before.trust + trial.before.strain - trial.after.strain)
      - 4 * Math.max(0, trial.before.held - trial.after.held);
    return {role:actorBrainKey(s,actor), x:inputs.get(action.key), reward:reward + social,
      accepted:event.accepted, reached, score, local};
  });
}
