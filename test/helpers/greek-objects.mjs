import {
  applyMeetingChoices,
  conditionsMet,
  packDefinition,
  packPeople, packPlaces, packThings,
} from "../../v2/card-game/pack-registry.mjs";
import { legalActions, play } from "../../v2/card-game/world.mjs";
import { endWar, warOf } from "./greek-wars.mjs";

const PACK = "greek-drama";
const pack = () => packDefinition(PACK);

export const playObject = (id) =>
  id.startsWith("greek-story-") && id.endsWith("-object");

export function objectStart(id) {
  if (packPlaces[id]) return id;
  return packThings[id] ? objectStart(packThings[id].holder) : packPeople[id].place;
}

function stand(world, place, actor) {
  world.actors[actor].place = place;
  if (!world.actors[actor].visited.includes(place))
    world.actors[actor].visited.push(place);
  return world;
}

function firstThatWorks(world, attempts) {
  let failure = new Error("Nothing settles this condition.");
  for (const attempt of attempts)
    try {
      return attempt(structuredClone(world));
    } catch (error) {
      failure = error;
    }
  throw failure;
}

function meet(world, condition, actor) {
  if (conditionsMet(world, PACK, [condition], actor)) return world;
  if (condition.kind === "any")
    return firstThatWorks(
      world,
      condition.conditions.map((c) => (w) => meet(w, c, actor)),
    );
  if (condition.kind === "holding" && condition.role === "actor")
    return carry(world, condition.item, actor);
  if (condition.kind === "at_peace")
    return endWar(world, warOf(condition.factions), actor);
  if (condition.kind === "talked") {
    const back = world.actors[actor].place;
    const near = stand(world, world.actors[condition.person].place, actor);
    return stand(
      played(
        near,
        (a) => a.kind === "talk" && a.target === condition.person,
        actor,
      ),
      back,
      actor,
    );
  }
  if (condition.kind !== "choice" && condition.kind !== "flag") return world;
  const effect = condition.kind === "choice" ? "choose" : "set_flag";
  return firstThatWorks(
    world,
    pack()
      .choices.filter((choice) =>
        choice.effects.some(
          (e) =>
            e.kind === effect &&
            e.key === condition.key &&
            e.value === condition.value,
        ),
      )
      .map((choice) => (w) => settleChoice(w, choice, actor)),
  );
}

function played(world, wanted, actor) {
  const action = legalActions(world, actor).find(wanted);
  if (!action) throw new Error("The play is not offered.");
  const result = play(world, action, world.revision, actor);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

function fetch(world, item, actor) {
  if (world.usedUp.includes(item))
    world = firstThatWorks(
      world,
      pack()
        .choices.filter(
          (choice) =>
            choice.on === "wait" &&
            choice.effects.some((e) => e.kind === "drop_item" && e.item === item),
        )
        .map((choice) => (w) => settleChoice(w, choice, actor)),
    );
  const back = world.actors[actor].place;
  let holder = world.items[item].holder;
  while (world.items[holder]) holder = world.items[holder].holder;
  const next = played(
    stand(world, world.actors[holder]?.place ?? holder, actor),
    (a) => ["take", "ask"].includes(a.kind) && a.item === item,
    actor,
  );
  if (next.items[item].holder !== actor)
    throw new Error(`${item} was not handed over.`);
  return stand(next, back, actor);
}

const seeking = new Set();
const ready = (world, id, actor) =>
  conditionsMet(world, PACK, pack().items[id].requires || [], actor);

function carry(world, item, actor) {
  const ids = [
    item,
    ...Object.keys(pack().items).filter((id) => pack().items[id].type === item),
  ];
  if (ids.some((id) => world.items[id]?.holder === actor)) return world;
  if (seeking.has(item)) throw new Error(`${item} is already being sought.`);
  const order = [
    ...ids.filter((id) => !playObject(id) && ready(world, id, actor)),
    ...ids.filter((id) => playObject(id) || !ready(world, id, actor)),
  ];
  seeking.add(item);
  try {
    return firstThatWorks(
      world,
      order.map((id) => (w) => {
        if (playObject(id)) return handOver(w, id, actor);
        let next = w;
        for (const condition of pack().items[id].requires || [])
          next = meet(next, condition, actor);
        return fetch(next, id, actor);
      }),
    );
  } finally {
    seeking.delete(item);
  }
}

function settleChoice(world, choice, actor) {
  const back = world.actors[actor].place;
  let next = stand(world, choice.at, actor);
  for (const condition of choice.requires || [])
    next = meet(next, condition, actor);
  const given = choice.requires?.find((c) => c.kind === "holding")?.item;
  const wanted = (a) =>
    choice.on === "give"
      ? a.kind === "give" &&
        a.target === choice.subject &&
        (a.item === given || pack().items[a.item]?.type === given)
      : choice.on === "talk"
        ? a.kind === "talk" && a.target === choice.subject
        : choice.on === "wait" && a.kind === "wait" && !a.sleep && !a.guards;
  const settled = () => next.packs[PACK].receipts[choice.id];
  if (choice.on === "meet") applyMeetingChoices(next, actor, []);
  for (let tries = 0; tries < 3 && !settled(); tries++)
    next = played(next, wanted, actor);
  if (!settled()) throw new Error(`${choice.id} did not settle.`);
  return stand(next, back, actor);
}

export function handOver(world, item, actor = "vale") {
  let next = world;
  for (const condition of packThings[item].requires || [])
    next = meet(next, condition, actor);
  next.usedUp = next.usedUp.filter((id) => id !== item);
  next.items[item].holder = actor;
  return next;
}

export function hearHelenSongs(t) {
  return t
    .move("argos-sanctuary")
    .talk("story-aeschylus-suppliant-women-second");
}

export const errandSkipped = (world, kind, item, actor = "vale") =>
  kind === "take" &&
  playObject(item ?? "") &&
  Boolean(world.items[item]) &&
  world.items[item].holder !== actor &&
  !legalActions(world, actor).some((a) => a.kind === "take" && a.item === item);
