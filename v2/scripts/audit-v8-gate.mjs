import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { dispatchShared } from "../card-game/shared-world.mjs";
import { withPlanRanker } from "../card-game/world/ranker.mjs";
import { withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";
import { encodeSave } from "../card-game/world.mjs";
import { trackChoices } from "./audit-social-worlds.mjs";
import { policies } from "./v7-policies.mjs";
import { gatedPolicy } from "./v8-gate.mjs";
import { buildRules, rulesVersion } from "./build-card-shared-engine.mjs";

const digest = text => createHash("sha256").update(text).digest("hex");
const seat = {actor:"vale", claimed:["vale"], present:["vale"]};

// A marked disclosure gives the same public clue to every policy. The player
// asks for cloth when possible, then sails and explores unvisited rooms.
export function opening(seed, policy, turns = 104) {
  const trace = trackChoices("vale"), gates = {}, seen = new Set(), visits = {};
  const tally = ({reason}) => { gates[reason] = (gates[reason] || 0) + 1; };
  const config = policy === "gated" ? gatedPolicy(tally) : policies[policy];
  if (config === undefined) throw Error("Unknown policy");
  const hook = config && {...config, onSocialChoice:trace.record};
  let r = dispatchShared({op:"create", history:true, seed});
  if (!r.ok) throw Error(r.error);
  const start = r.world.turn, actions = [];
  function send(op, args = {}) {
    const next = dispatchShared({...seat, world:r.world, op, ...args});
    if (!next.ok) throw Error(`${seed} ${op} ${next.error}`);
    if (op === "view") r.actions = next.actions;
    else if (op !== "validate") r = next;
  }
  function hold(item) {
    send("hold", {choice:{item, revision:r.world.revision}});
    send("view");
  }
  hold(null);
  for (let i=0; i<turns; i++) {
    const here = r.world.actors.vale.place;
    visits[here] = (visits[here] || 0) + 1;
    const find = key => r.actions.find(a => a.key === key);
    let action = r.actions.find(a => a.kind === "talk" && !seen.has(a.target)) ||
      r.actions.filter(a => a.kind === "move" && !a.item)
        .sort((a,b) => (visits[a.target] || 0) - (visits[b.target] || 0))[0] ||
      r.actions.find(a => a.kind === "wait" && !a.sleep && !a.guards);
    if (i === 0) action = find("move:vale::pond");
    else if (i === 1) action = find("talk:vale::moth");
    else if (i === 2 && find("ask:vale:cloth:moth")) action = find("ask:vale:cloth:moth");
    else if (i <= 3 && here === "pond" && r.world.items.lamp.holder === "vale") {
      hold("lamp");
      action = find("drop:vale:lamp:pond");
    } else if (i <= 10 && here === "pond") action = find("move:vale::greek-ship") || action;
    else if (i <= 10 && here === "greek-ship")
      action = find("move:vale::greek-harbor") || find("course:vale::greek-harbor") || find("wait:vale::");
    if (!action) throw Error(`Missing action at ${seed}/${i}`);
    actions.push(action.key);
    if (action.kind === "talk") seen.add(action.target);
    withOutcomeTelemetry(trace.observe, () => withPlanRanker(hook, () => send("play", {action})));
    if (r.world.turn !== start+i+1) throw Error("Incomplete turn");
    if (i === 1) {
      const {speaker, listener, factId, eventSeq} = r.world.knowledge.pending.find(
        p => p.speaker === "moth" && p.listener === "vale" && p.factId === "quest:keeper:pond");
      send("speech", {lines:[{actorId:speaker, text:r.world.knowledge.facts[factId].text,
        disclosed:{speaker, listener, factId, eventSeq}}]});
      send("view");
    }
  }
  send("validate");
  const {refusals, reversals, proposed, executed, changes} = trace.summary();
  const goals = Object.entries(r.world.actors).filter(([id,a]) => id !== "vale" && a.metTurn > start).length;
  return {seed, policy, turns, goals, refusals, reversals, proposed, executed, changes, gates,
    caller:r.world.actors.keeper.completedQuest?.by ?? null, harbor:!!visits["greek-harbor"],
    player:digest(JSON.stringify(actions)), save:digest(encodeSave(r.world))};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const start = Number(process.argv[2] ?? 32000), count = Number(process.argv[3] ?? 16);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(count) || count < 1) throw Error("Invalid range");
  const rules = rulesVersion(await buildRules()), rows = [];
  for (let i=0; i<count; i++) {
    for (const policy of ["rules","neural","gated"]) rows.push(opening(start+i, policy));
  }
  console.log(JSON.stringify({rules, rows}));
}
