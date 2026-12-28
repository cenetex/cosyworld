import {
  itemCopies,
  packPeople,
  entityActive,
} from "../pack-registry.mjs";
import { stagedChoices, stagedWants } from "../want-talk.mjs";
import { sameQuest, setWant, shieldlessWant, stagedNext } from "../want.mjs";
import { shieldRecord, shieldlessGuardId, unclaimedShields } from "../guard-shields.mjs";
import { hops } from "../resident-home.mjs";
import { itemPlace } from "./items.mjs";
import { controlledByHuman } from "../human-cast.mjs";

const held = (person, conditions) => (conditions || [])
  .filter((c) => c.kind === "holding" && c.actor === person).map((c) => c.item);
export const homeLures = (person) => held(person, packPeople[person]?.homeWhen?.requires);
export const sendsOf = (person) => [...homeLures(person), ...held(person, (packPeople[person]?.wants || [])
  .filter((w) => w.want?.step).flatMap((w) => w.when || []))];
export const keptByOffice = (s, owner, id) =>
  packPeople[owner]?.watchItem === id && s.items[id]?.holder === owner;
export const officePrice = (owner, give) =>
  homeLures(owner).some((lure) => itemCopies(lure).includes(give));

export function changeWatchHolder(s, id, holder, yielded) {
  const item = s.items[id];
  if (yielded && packPeople[item.holder]?.watchItem === id) {
    item.yieldedBy = item.holder;
    delete item.watchClaim;
    return;
  }
  delete item.yieldedBy;
  if (packPeople[holder]?.watchItem === id) delete item.watchClaim;
  else if (packPeople[item.holder]?.watchItem === id)
    item.watchClaim = item.holder;
}

export function finishWatchDefeat(s, actor) {
  const item = s.items[packPeople[actor]?.watchItem];
  if (item?.watchClaim === actor) delete item.watchClaim;
}

export function watchDestination(s, actor) {
  const id = packPeople[actor]?.watchItem;
  if (!id || s.items[id]?.watchClaim !== actor || !entityActive(s, id))
    return null;
  const place = itemPlace(s, id);
  return entityActive(s, place) ? place : null;
}

export function watchDelivery(s, actor) {
  return packPeople[actor]?.watchItem && stagedWants(s, actor).find(({ open, want }) =>
    open && want.step?.verb === "give" &&
    itemCopies(want.target).some((id) => s.items[id]?.holder === actor) &&
    entityActive(s, want.step.to),
  )?.want;
}

export function watchDrink(s, actor) {
  return packPeople[actor]?.watchItem && stagedWants(s, actor).find(({ open, want }) =>
    open && want.step?.verb === "eat",
  )?.want;
}

export function watchExchange(s, actor, actions, willing, conflict) {
  if (actor === shieldlessGuardId) {
    const claim = unclaimedShields(s);
    const lift = claim.length && actions.find((a) =>
      a.kind === "take" && claim.some((f) => f.shield === a.item),
    );
    if (lift) return lift;
  }
  const id = packPeople[actor]?.watchItem;
  if (!id) return null;
  const delivery = watchDelivery(s, actor);
  if (delivery) return actions.find((a) => a.kind === "give" &&
    a.target === delivery.step.to && itemCopies(delivery.target).includes(a.item) && willing(s, a));
  const handoff = packPeople[actor].wants?.find(({ want }) => want.step?.verb === "give");
  const pickup = handoff && actions.find((a) =>
    a.kind === "take" && itemCopies(handoff.want.target).includes(a.item),
  );
  if (pickup) return pickup;
  const item = s.items[id];
  if (item?.holder === actor && watchDrink(s, actor)) {
    return actions.find(
      (a) =>
        a.kind === "give" &&
        a.item === id &&
        packPeople[a.target]?.watchItem === id &&
        !s.actors[a.target].sleeping &&
        s.peaceUntil[a.target] <= s.turn &&
        !conflict(s, a.target) &&
        willing(s, a),
    );
  }
  if (item?.holder !== s.actors[actor].place || item.yieldedBy === actor)
    return null;
  return actions.find((a) => a.kind === "take" && a.item === id);
}

export function validWatchItem(s, id, item) {
  if (
    item.watchClaim !== undefined &&
    (packPeople[item.watchClaim]?.watchItem !== id ||
      packPeople[item.holder]?.watchItem === id)
  )
    return false;
  return (
    item.yieldedBy === undefined ||
    (packPeople[item.yieldedBy]?.watchItem === id &&
      !s.actors[item.holder] &&
      item.watchClaim === undefined)
  );
}

let guards;
function watchRoster() {
  return (guards ??= Object.entries(packPeople).filter(([, a]) => a.watchItem));
}

export function localWatchExchanges(s) {
  const roster = watchRoster();
  return roster
    .filter(([id, guard]) => {
      const a = s.actors[id],
        item = s.items[guard.watchItem];
      return (
        a &&
        item &&
        ((id === shieldlessGuardId &&
          unclaimedShields(s).some((f) => s.items[f.shield]?.holder === a.place)) ||
          (watchDelivery(s, id)?.step.to &&
            s.actors[watchDelivery(s, id).step.to]?.place === a.place) ||
          (item.holder === a.place && item.yieldedBy !== id) ||
          (item.holder === id &&
            watchDrink(s, id) &&
            roster.some(
              ([other]) => other !== id && s.actors[other]?.place === a.place,
            )))
      );
    })
    .map(([id]) => id)
    .sort();
}
export function settleWatchWants(s, hands) {
  for (const [id, guard] of watchRoster()) {
    const a = s.actors[id];
    if (!a || a.fate) continue;
    if (id === shieldlessGuardId) {
      const seek = shieldlessWant(s, id);
      if (seek) {
        if (!a.want || !sameQuest(a.want, seek)) setWant(a, seek);
        continue;
      }
      if (a.want?.kind === "item" && shieldRecord(a.want.target)) {
        setWant(a, stagedNext(s, id));
        continue;
      }
    }
    const stages = guard.wants ?? [];
    const targets = stages.flatMap((entry) => itemCopies(entry.want.target));
    const drink = stages.find((entry) => entry.want.step?.verb === "eat")?.want
      .target;
    if (stages.some(({ want }) => want.step?.verb === "give" &&
      itemCopies(want.target).some((key) => hands?.[key] === id && s.items[key]?.holder !== id)))
      a.homeward = true;
    if (
      drink &&
      itemCopies(drink).some(
        (key) => hands?.[key] === id && s.items[key]?.holder !== id,
      )
    )
      a.homeward = true;
    if (
      hands && a.want &&
      !targets.some(
        (key) =>
          hands[key] !==
          (s.actors[s.items[key]?.holder] ? s.items[key].holder : undefined),
      )
    )
      continue;
    if (hands && !entityActive(s, id)) continue;
    const eligible = stagedChoices(s, id);
    if (
      a.want &&
      eligible.some((entry) => entry.open && sameQuest(a.want, entry.want))
    )
      continue;
    const next = stagedNext(s, id);
    setWant(a, next);
  }
  settleHeldStages(s);
}

function settleHeldStages(s) {
  for (const id of Object.keys(s.actors)) {
    const person = packPeople[id], a = s.actors[id];
    if (!person?.wantsInOrder) continue;
    if (a.fate || a.doom || !entityActive(s, id) || controlledByHuman(s, id)) continue;
    const next = stagedNext(s, id);
    if (next) {
      if (!a.want || !sameQuest(a.want, next)) setWant(a, next);
    } else if (a.want && stagedChoices(s, id).some((entry) => !entry.open && sameQuest(a.want, entry.want)))
      setWant(a, null);
  }
}

export function walkingWatch(s, actor) {
  const guard = packPeople[actor],
    a = s.actors[actor];
  if (!guard?.watchItem) return false;
  if (actor === shieldlessGuardId && unclaimedShields(s).length) return true;
  if (a.homeward) return true;
  if (watchDelivery(s, actor)) return true;
  if (s.items[guard.watchItem]?.watchClaim === actor) return true;
  if (!guard.homeWhen || hops(guard.home, guard.homeWhen.place) <= 3)
    return false;
  return Boolean(watchDrink(s, actor));
}
