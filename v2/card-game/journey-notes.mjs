import { entityActive, legalActions, nameOf, transports } from "./rules.mjs";
import { laneOfEdge, lanesFrom, laneBetween } from "./pack-transport.mjs";
import { laneFact } from "./world/lanes.mjs";
import { rememberedQuests } from "./quest-hand.mjs";
import { questCaption } from "./quest-card.mjs";
import { coveredTextReader } from "./speech-knowledge.mjs";

export function inlandInvitation(world, actor, turn) {
  const heard = world.packs?.["greek-drama"]?.receipts?.["greek-ajax-invitation"];
  return Number.isInteger(heard) && (turn === undefined || turn === heard) &&
    world.log.some(e => e.turn === heard && e.verb === "talk" && e.targetId === "greek-shipmaster" &&
      e.locationId === "greek-harbor" && (e.actorId === actor || e.witnesses?.includes(actor)));
}

function earlierRequests(world, actor, visible, quests, read) {
  const shown = new Set(quests.map(q => q.key));
  const known = world.knowledge?.known?.[actor] ?? {};
  const facts = Object.keys(known).filter(id => {
    const source = world.knowledge.facts[id]?.source;
    return source?.kind === "quest" && visible(source.actorId) && entityActive(world, source.actorId);
  }).sort((a,b) => known[a].learnedTurn - known[b].learnedTurn || known[a].eventSeq - known[b].eventSeq);
  return rememberedQuests(world, actor, facts)
    .filter(q => !shown.has(q.key) && !q.completed)
    .map(q => [read(nameOf(q.offer)), read(questCaption(q, !visible(q.target), null, visible))]);
}

function passages(world, actor, visible, read) {
  const here = world.actors[actor].place;
  const aboard = Object.values(transports).some(t => t.place === here);
  const ready = new Set(aboard ? legalActions(world, actor).filter(a => a.kind === "course").map(a => a.target) : []);
  const routes = [];
  const seen = new Set();
  for (const edge of world.routeKnowledge?.[actor] ?? []) {
    const lane = laneOfEdge(edge);
    if (!lane || !lane.every(id => visible(id) && entityActive(world, id))) continue;
    const [from,to] = lane;
    const ship = Object.entries(transports).find(([,t]) => lanesFrom(t, from).includes(to));
    if (!ship || seen.has(from + ">" + to)) continue;
    const [id, transport] = ship;
    const local = here === from || (transport.place === here && world.transports[id]?.dock === from);
    const both = !laneBetween(transport, from, to)?.oneWay && world.routeKnowledge[actor]
      .some(([a,b]) => a === edge[1] && b === edge[0]);
    if (both && !local && (here === to || (transport.place === here && world.transports[id]?.dock === to))) continue;
    if (both) seen.add(to + ">" + from);
    const title = read(nameOf(from)) + (both ? " ↔ " : " → ") + read(nameOf(to));
    const detail = local && transport.place === here && ready.has(to) ? "I can set course now." : read(laneFact(from, to).text);
    routes.push({ local, row: [title, detail] });
  }
  return routes.sort((a,b) => Number(b.local) - Number(a.local)).map(r => r.row);
}

export function journeyNotes(world, actor, quests, visible, caption) {
  let blur;
  const read = text => caption((blur ??= coveredTextReader(world, id => !visible(id)))(text));
  const earlier = earlierRequests(world, actor, visible, quests, read);
  const routes = passages(world, actor, visible, read);
  if (visible("greek-shipmaster") && inlandInvitation(world, actor)) {
    const destination = visible("greek-pagasae") ? " to Pagasae" : "";
    const road = visible("greek-road-thebes") ? " Take the road to the Theban Courtyard." : "";
    routes.unshift(["Myrto’s directions", "From the harbor, head inland" + destination + "." + road]);
  }
  const people = new Set();
  const meetings = [];
  for (let i = world.log.length - 1; i >= 0; i--) {
    const e = world.log[i];
    if (e.generated || e.actorId !== actor || e.verb !== "talk" || !e.targetId ||
        people.has(e.targetId) || !visible(e.targetId) || !world.actors[e.targetId]) continue;
    people.add(e.targetId);
    const at = e.locationId && visible(e.locationId) ? " at " + read(nameOf(e.locationId)) : "";
    meetings.push([read(nameOf(e.targetId)), `We last spoke${at} on turn ${e.turn}.`]);
  }
  return [
    ["Earlier requests", earlier], ["Passages", routes], ["Encounters", meetings],
  ].filter(([,rows]) => rows.length);
}
