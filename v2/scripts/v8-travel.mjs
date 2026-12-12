import { pathToFileURL } from "node:url";
import { needsEscort } from "../card-game/resident-home.mjs";
import { withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";
import { advance } from "./social-forks.mjs";
import { travelCases } from "./social-travel.mjs";
import { policies } from "./v7-policies.mjs";

export function travelPairs(split) {
  const original = travelCases(split);
  const trusted = original.filter(f => needsEscort(f.target)).map(f => {
    const s = structuredClone(f.s);
    s.actors[f.target].trust[f.actor] = 2;
    return { ...f, id: f.id + "-trusted", s };
  });
  return { original, trusted };
}

export function travelFeatures({ world, actor, goal }) {
  const escort = Number(needsEscort(goal.target));
  const contact = Number(world.actors[actor].talked.includes(goal.target));
  const previous = world.log.findLast(e => !e.generated && e.verb === "accompany" &&
    e.actorId === actor && e.targetId === goal.target && e.destinationId === goal.destination);
  const refused = Number(previous?.accepted === false);
  return [1, escort, contact, refused, escort * contact, contact * refused];
}

function step(f, s, prior = policies.neural.socialPrior, force) {
  let decision, event;
  const hook = {
    ...policies.neural, filter: (_, id) => id === f.actor,
    socialPrior: input => input.goal.kind === "accompany" ? prior(input) : policies.neural.socialPrior(input),
    selectSocialAction: d => d.goal.kind === "accompany" ? force?.key : undefined,
    onSocialChoice(d) {
      if (d.goal.kind !== "accompany") return;
      if (decision || d.goal.target !== f.target || d.goal.destination !== f.destination)
        throw Error("Unexpected travel choice " + f.id);
      decision = { features: travelFeatures(d), actions: d.choices.map(c => c.action), action: d.action };
    },
  };
  const world = withOutcomeTelemetry(e => {
    if (e.actor === f.actor) event ??= e;
  }, () => advance(s, hook));
  if (force && decision?.action.key !== force.key) throw Error("Unavailable branch " + force.key);
  if (decision) {
    const a = decision.action;
    const trial = world.memories[f.actor].learning?.find(t => t.version === 2 && t.turn === world.turn);
    if (!trial || event?.turn !== world.turn || ["kind", "target", "item", "receive"].some(k => event[k] !== a[k]) ||
        trial.goal.destination !== f.destination || (a.destination && trial.action.destination !== a.destination))
      throw Error("Unexecuted travel choice " + f.id + " " + a.key);
  }
  const refusal = Number(event?.kind === "accompany" && event.target === f.target && event.accepted === false);
  return { world, decision, refusal, arrived: f.progress(world) };
}

export function travelBranches(f) {
  const groups = [];
  function branch(s, stage) {
    const { decision } = step(f, s);
    if (!decision || decision.actions.length < 2) return;
    const rows = decision.actions.map(action => {
      const first = step(f, s, undefined, action);
      const last = first.arrived ? first : step(f, first.world);
      const turns = first.arrived ? 1 : 2;
      const refusals = first.refusal + (first.arrived ? 0 : last.refusal);
      const lost = s.items[action.item]?.holder === f.actor && first.world.items[action.item]?.holder !== f.actor;
      const value = 3 * last.arrived - 0.5 * turns - refusals - Number(lost);
      return { kind: action.kind, turns, refusals, arrived: last.arrived, value, first };
    });
    groups.push({ id: f.id, stage, features: decision.features,
      rows: rows.map(({ first, ...row }) => row) });
    for (const { kind, first } of rows) {
      if (first.arrived) continue;
      if (kind === "talk" && (stage === "opening" || stage === "refusal"))
        branch(first.world, stage === "opening" ? "talk" : "recovery");
      if (first.refusal && stage === "opening") branch(first.world, "refusal");
    }
  }
  branch(f.s, "opening");
  return groups;
}

