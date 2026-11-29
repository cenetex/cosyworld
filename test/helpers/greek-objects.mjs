import {
  conditionsMet,
  packDefinition,
} from "../../v2/card-game/pack-registry.mjs";
import { legalActions, play } from "../../v2/card-game/world.mjs";

const PACK = "greek-drama";
const pack = () => packDefinition(PACK);

export const playObject = (id) =>
  id.startsWith("greek-story-") && id.endsWith("-object");

export function objectStart(id) {
  const { places, items, avatars } = pack();
  if (places[id]) return id;
  return items[id] ? objectStart(items[id].holder) : avatars[id].place;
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

const carry = (world, item, actor) =>
  world.items[item].holder === actor
    ? world
    : playObject(item)
      ? handOver(world, item, actor)
      : fetch(world, item, actor);

function settleChoice(world, choice, actor) {
  const back = world.actors[actor].place;
  let next = stand(world, choice.at, actor);
  for (const condition of choice.requires || [])
    next = meet(next, condition, actor);
  const given = choice.requires?.find((c) => c.kind === "holding")?.item;
  const wanted = (a) =>
    choice.on === "give"
      ? a.kind === "give" && a.target === choice.subject && a.item === given
      : choice.on === "talk"
        ? a.kind === "talk" && a.target === choice.subject
        : a.kind === "choose" && a.choiceId === choice.id;
  const settled = () => next.packs[PACK].receipts[choice.id];
  for (let tries = 0; tries < 3 && !settled(); tries++)
    next = played(next, wanted, actor);
  if (!settled()) throw new Error(`${choice.id} did not settle.`);
  return stand(next, back, actor);
}

export function handOver(world, item, actor = "vale") {
  let next = world;
  for (const condition of pack().items[item].requires || [])
    next = meet(next, condition, actor);
  next.items[item].holder = actor;
  return next;
}

export function earnHelenAccounts(t) {
  t.move("argos-sanctuary", "corinth").take("hearth-charcoal");
  t.move("argos-sanctuary").drop("hearth-charcoal");
  return t.act("ask", { item: "greek-helen-accounts" });
}

export const errandSkipped = (world, kind, item, actor = "vale") =>
  kind === "take" &&
  playObject(item ?? "") &&
  Boolean(world.items[item]) &&
  world.items[item].holder !== actor &&
  !legalActions(world, actor).some((a) => a.kind === "take" && a.item === item);
