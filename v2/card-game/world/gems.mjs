// Levelable gems (1 core gem + 20 fragments -> Level XXI Mythic),
// intrinsic gem/treasure trade valuation, and shrine treasure exchange.
import { reservedWoodlandPrize } from "./wilderness-spread.mjs";
import { bringBack, gone, usedUp, useUp } from "../item-use.mjs";
import { LEVEL_CAP, levelTier } from "../level-tiers.mjs";
import { entityActive, itemCopies, packPlaces, packThings } from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { nameOf, theName } from "./catalog.mjs";
import { homeOf } from "./home.mjs";
import { rootHolder } from "./items.mjs";

const GEM_TIER_VALUES = [2, 3, 4, 6, 8, 12];

export const isCoreGem = (id) => Boolean(packThings[id]?.gem);

export function gemMaxLevel(id) {
  const gem = packThings[id]?.gem;
  return typeof gem === "object" && Number.isInteger(gem.maxLevel) ? gem.maxLevel : LEVEL_CAP;
}

export function fragmentTarget(id) {
  const thing = packThings[id];
  if (!thing) return null;
  if (thing.fragmentOf) return thing.fragmentOf;
  return thing.type ? (packThings[thing.type]?.fragmentOf ?? null) : null;
}

export const isGemFragment = (id) => Boolean(fragmentTarget(id));
export const isTreasure = (id) => Boolean(packThings[id]?.tags?.includes("treasure"));

export function liveItemLevel(s, id) {
  const saved = s?.items?.[id]?.level;
  if (Number.isInteger(saved) && saved >= 1) return saved;
  return packThings[id]?.startLevel ?? 1;
}

export function gemValueForLevel(level) {
  const rank = levelTier(level).rank;
  return GEM_TIER_VALUES[rank] ?? GEM_TIER_VALUES[0];
}

export function intrinsicItemValue(s, id) {
  const thing = packThings[id];
  if (!thing) return null;
  if (thing.gem) return gemValueForLevel(liveItemLevel(s, id));
  const canonical = thing.type ? packThings[thing.type] : thing;
  if (Number.isInteger(canonical?.treasureValue)) return canonical.treasureValue;
  if (isGemFragment(id)) return 2;
  return null;
}

// A traveler can find fragments of a gem only while its core gem has been
// found and is kept in their home or carried on them.
export function gemFoundBy(s, actor, gemId) {
  if (!actor || !isCoreGem(gemId) || !s?.items?.[gemId]) return false;
  if (usedUp(s, gemId) || gone(s, gemId)) return false;
  if (rootHolder(s, gemId) === actor) return true;
  const home = homeOf(actor, s);
  return Boolean(home) && rootHolder(s, gemId) === home;
}

export function heldInClearingLoot(s, itemId) {
  if (reservedWoodlandPrize(s, itemId)) return true;
  const finds = s?.wilderness?.finds;
  if (!finds || typeof finds !== "object") return false;
  return [1, 2, 3].some((d) => Array.isArray(finds[d]) && finds[d].includes(itemId));
}

export function availableFragmentCopy(s, gemId) {
  const candidates = Object.keys(packThings)
    .filter((id) => fragmentTarget(id) === gemId && !packThings[id].type)
    .sort();
  for (const base of candidates) {
    for (const copy of itemCopies(base)) {
      if (s.items?.[copy] && usedUp(s, copy) && !gone(s, copy) && !heldInClearingLoot(s, copy))
        return copy;
    }
  }
  return null;
}

export function fuseOffers(s, actor, offer, canReach) {
  const here = s.actors?.[actor]?.place;
  if (!here || s.standoffs?.some((c) => c.location === here)) return [];
  const out = [];
  for (const fragId of Object.keys(packThings).sort()) {
    const gemId = fragmentTarget(fragId);
    if (!gemId || !s.items[fragId] || !s.items[gemId]) continue;
    if (usedUp(s, fragId) || gone(s, fragId) || usedUp(s, gemId) || gone(s, gemId)) continue;
    if (!entityActive(s, fragId) || !entityActive(s, gemId)) continue;
    if (liveItemLevel(s, gemId) >= gemMaxLevel(gemId)) continue;
    if (!canReach(s, actor, fragId) || !canReach(s, actor, gemId)) continue;
    const action = offer(
      "fuse",
      actor,
      fragId,
      gemId,
      `${nameOf(actor)} fuses ${theName(fragId)} into ${theName(gemId)}.`,
      [fragId, gemId],
    );
    action.label = `Fuse into ${nameOf(gemId)}`;
    action.key = `fuse:${actor}:${fragId}:${gemId}`;
    out.push(action);
  }
  return out;
}

export function applyFuse(s, a) {
  const fragId = a.item;
  const gemId = a.target;
  const prev = liveItemLevel(s, gemId);
  const max = gemMaxLevel(gemId);
  const next = Math.min(max, prev + 1);
  useUp(s, fragId, packThings[fragId].holder);
  s.items[gemId].level = next;
  s.items[gemId].history = [
    ...(s.items[gemId].history || []),
    `Turn ${s.turn}: Fused to Level ${next}.`,
  ].slice(-12);
  const prevTier = levelTier(prev);
  const nextTier = levelTier(next);
  if (next === max) {
    return `${nameOf(a.actor)} fuses ${theName(fragId)} into ${theName(gemId)}. It blazes with ${nextTier.label} light — Level ${next}, whole at last!`;
  }
  if (nextTier.rank > prevTier.rank) {
    return `${nameOf(a.actor)} fuses ${theName(fragId)} into ${theName(gemId)}. It rises to Level ${next} (${nextTier.label})!`;
  }
  return `${nameOf(a.actor)} fuses ${theName(fragId)} into ${theName(gemId)} (Level ${next}/${max}).`;
}

export function shrineOffers(s, actor, offer) {
  const here = s.actors?.[actor]?.place;
  if (!here || !packPlaces[here]?.shrine) return [];
  if (s.standoffs?.some((c) => c.location === here)) return [];
  const out = [];
  for (const id of Object.keys(packThings).sort()) {
    if (
      !isTreasure(id) ||
      !s.items?.[id] ||
      usedUp(s, id) ||
      gone(s, id) ||
      rootHolder(s, id) !== actor ||
      !entityActive(s, id)
    )
      continue;
    const action = offer(
      "shrine",
      actor,
      id,
      here,
      `${nameOf(actor)} offers ${theName(id)} at ${nameOf(here)}.`,
      [id, here],
    );
    action.label = `Offer ${nameOf(id)} at shrine`;
    action.key = `shrine:${actor}:${id}:${here}`;
    out.push(action);
  }
  return out;
}

export function applyShrineExchange(s, a) {
  const actor = a.actor;
  const treasureId = a.item;
  const here = a.target;
  // Recycle the offered treasure back into the wilderness loot pool.
  useUp(s, treasureId, packThings[treasureId].holder);

  // Reward 1: a matching fragment for one of the traveler's unfinished found gems.
  const foundGems = Object.keys(packThings)
    .filter(
      (id) =>
        isCoreGem(id) &&
        gemFoundBy(s, actor, id) &&
        liveItemLevel(s, id) < gemMaxLevel(id) &&
        Boolean(availableFragmentCopy(s, id)),
    )
    .sort();
  if (foundGems.length) {
    const chosenGem =
      foundGems[runHash(s, `shrine:frag:${actor}:${treasureId}:${s.turn}`) % foundGems.length];
    const fragCopy = availableFragmentCopy(s, chosenGem);
    if (fragCopy) {
      bringBack(s, fragCopy, actor);
      s.items[fragCopy].history = [
        ...(s.items[fragCopy].history || []),
        `Turn ${s.turn}: Drawn from ${nameOf(here)}.`,
      ].slice(-12);
      return `${nameOf(actor)} offers ${theName(treasureId)} at ${nameOf(here)}. In answer, ${theName(fragCopy)} gleams into ${nameOf(actor)}'s hand.`;
    }
  }

  // Reward 2: if no unfinished gem is found yet, reveal an unfound core gem from this pack.
  const shrinePack = packPlaces[here]?.packId;
  const unfoundGems = Object.keys(packThings)
    .filter(
      (id) =>
        isCoreGem(id) &&
        (!shrinePack || packThings[id].packId === shrinePack) &&
        s.items?.[id] &&
        usedUp(s, id) &&
        !gone(s, id) &&
        !heldInClearingLoot(s, id),
    )
    .sort();
  if (unfoundGems.length) {
    const chosen =
      unfoundGems[runHash(s, `shrine:gem:${actor}:${treasureId}:${s.turn}`) % unfoundGems.length];
    bringBack(s, chosen, actor);
    s.items[chosen].history = [
      ...(s.items[chosen].history || []),
      `Turn ${s.turn}: Claimed at ${nameOf(here)}.`,
    ].slice(-12);
    return `${nameOf(actor)} offers ${theName(treasureId)} at ${nameOf(here)}. The shrine yields ${theName(chosen)}!`;
  }

  return `${nameOf(actor)} offers ${theName(treasureId)} at ${nameOf(here)}. The shrine receives it in quiet stillness.`;
}

export function validGems(s) {
  for (const [id, item] of Object.entries(s.items || {})) {
    if (item.level === undefined) continue;
    if (!isCoreGem(id)) return false;
    if (!Number.isInteger(item.level) || item.level < 1 || item.level > gemMaxLevel(id))
      return false;
  }
  return true;
}
