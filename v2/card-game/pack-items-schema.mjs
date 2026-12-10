// Pack checks for things that are used up and come back (rules 95). Beyond
// field shapes, this proves the loops cannot strand a world: a thing that is
// used up and still needed elsewhere renews, a spending lane has a free way
// back, and a repeating give is fed only by things that renew.
import { lootTableItems } from "./pack-loot-schema.mjs";
const ITEM_EVENTS = ["dawn", "dusk", "rest"];
const CUSTODY = ["holding", "item_near", "item_at", "item_present"];
const record = (v) => v && typeof v === "object" && !Array.isArray(v);
const owns = (o, key) =>
  record(o) && typeof key === "string" && Object.hasOwn(o, key);
const idOk = (v) => typeof v === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(v);

export const ITEM_IDENTITY_FIELDS = ["name", "art", "tags", "startLevel"];

export function itemPlacementEffect(items, places, avatars, player, choice, effect, mountedItems = []) {
  const fromGround = effect.kind === "fetch_item";
  const local = owns(items, effect.item);
  if ((!local && !mountedItems.includes(effect.item)) || Object.keys(effect).length !== 3) return false;
  if (fromGround)
    return local && choice.on === "talk" && choice.humanOnly === true &&
      owns(places, effect.from) && effect.from !== choice.at &&
      items[effect.item].lifecycle !== "fixed" &&
      choice.requires?.some((r) =>
        r.kind === "item_at" && r.item === effect.item && r.place === effect.from,
      );
  const localPlace = effect.place === choice.at;
  const giveRecipient = local && choice.on === "give" && choice.humanOnly === true &&
    effect.holder === choice.subject && owns(avatars, effect.holder) &&
    items[effect.item].lifecycle !== "fixed";
  return (localPlace || giveRecipient) && choice.requires?.some((r) =>
    r.kind === "holding" && r.item === effect.item &&
    (r.role === "actor" || r.actor === player),
  );
}
const STOCK_FIELDS = [
  "type",
  "holder",
  "home",
  "startsUsed",
  "locked",
  "absentReturn",
  "requires",
  "reservedUntil",
];

// Stock shares its description and presentation with one local canonical item.
// A stock card keeps its own custody, activation, and renewal rules.
export function itemTypeProblem(items, id, { thin = false } = {}) {
  const item = items[id],
    type = item?.type;
  if (type === undefined) return null;
  const canonical = owns(items, type) && items[type];
  if (
    !idOk(type) ||
    type === id ||
    !record(canonical) ||
    canonical.type !== undefined
  )
    return `item ${id} type must name a different local item without a type`;
  const fields = [...STOCK_FIELDS, ...ITEM_IDENTITY_FIELDS];
  if (!Object.keys(item).every((key) => fields.includes(key)))
    return `item ${id} type permits only stock and inherited identity fields`;
  for (const field of ITEM_IDENTITY_FIELDS) {
    if (thin && !Object.hasOwn(item, field)) continue;
    const value = item[field],
      expected = canonical[field];
    if (field === "name" && typeof value === "string" && value.trim() && value.length <= 80) continue;
    if (
      value === expected ||
      (field === "tags" &&
        Array.isArray(value) &&
        Array.isArray(expected) &&
        value.length === expected.length &&
        value.every((tag, i) => tag === expected[i]))
    )
      continue;
    return `item ${id} ${field} must match its type ${type}`;
  }
  return null;
}

// Every thing a condition list names by custody, nested ones too.
export function custodyItems(conditions = []) {
  const out = [];
  for (const c of Array.isArray(conditions) ? conditions : []) {
    if (CUSTODY.includes(c?.kind)) out.push(c.item);
    if (c?.kind === "any") out.push(...custodyItems(c.conditions));
    if (c?.kind === "not") out.push(...custodyItems([c.condition]));
  }
  return out;
}

function custodyNeeds(pack) {
  const choices = Array.isArray(pack.choices) ? pack.choices : [];
  return [
    ...choices.map((c) => ({ by: c.id, items: custodyItems(c.requires) })),
    ...(pack.routes || []).map((r) => ({
      by: `${r.from}>${r.to}`,
      items: custodyItems(r.requires),
    })),
    ...Object.values(pack.transports || {}).flatMap((t) =>
      (t.lanes || []).map((l) => ({
        by: `${l.from}>${l.to}`,
        items: custodyItems(l.opensWith),
      })),
    ),
    ...Object.entries(pack.avatars || {}).map(([id, a]) => ({
      by: id,
      items: custodyItems(a.anchored?.until ?? a.anchored?.while),
    })),
  ];
}
export function forGoodWarnings(pack) {
  const needs = custodyNeeds(pack);
  return (Array.isArray(pack.choices) ? pack.choices : []).flatMap((c) =>
    (c.effects || [])
      .filter((e) => e.kind === "retire_item" && e.forGood)
      .flatMap((e) =>
        needs
          .filter((n) => n.by !== c.id && n.items.includes(e.item))
          .map(
            (n) =>
              `${pack.id}: choice ${c.id} uses up ${e.item} for good, which closes ${n.by}`,
          ),
      ),
  );
}

export const tagListOk = (tags, max) =>
  Array.isArray(tags) && tags.length >= 1 && tags.length <= max &&
  new Set(tags).size === tags.length && tags.every(idOk);

export function itemTagWarnings(pack, sharedTags = []) {
  const own = Array.isArray(pack?.itemTags) ? pack.itemTags : [];
  const known = new Set([...sharedTags, ...own]);
  return [
    ...own.filter((tag) => sharedTags.includes(tag)).map(
      (tag) => `${pack.id}: itemTags declares ${tag}, which is already a shared tag`,
    ),
    ...Object.entries(pack?.items ?? {}).flatMap(([id, item]) =>
      (Array.isArray(item?.tags) ? item.tags : []).filter((tag) => !known.has(tag)).map(
        (tag) => `${pack.id}: item ${id} tag ${tag} is not a shared tag or one of the pack's itemTags`,
      ),
    ),
    ...Object.entries(pack?.avatars ?? {}).flatMap(([id, avatar]) =>
      (Array.isArray(avatar?.tastes?.tags) ? avatar.tastes.tags : []).filter((tag) => !known.has(tag)).map(
        (tag) => `${pack.id}: avatar ${id} tastes tag ${tag} is not a shared tag or one of the pack's itemTags`,
      ),
    ),
  ];
}

export function mountedItemCycleProblems(packs) {
  const items = Object.assign({}, ...packs.map((p) => p?.items));
  const problems = [];
  for (const pack of packs) {
    for (const [id, thing] of Object.entries(pack?.items ?? {})) {
      const inputs = thing.locked?.consumes;
      if (!(thing.locked?.tool || (items[thing.locked?.by] && !owns(pack.items, thing.locked.by))) ||
        !Array.isArray(inputs)) continue;
      for (const input of inputs)
        if (!owns(pack.items, input) && !items[input]?.home)
          problems.push(`${pack.id}: item ${id} needs a renewable mounted supply ${input} with a home`);
    }
    for (const choice of pack?.choices ?? []) {
      for (const effect of choice?.effects ?? []) {
        const item = items[effect.item];
        if (!item || owns(pack.items, effect.item)) continue;
        if (effect.kind === "retire_item" && !item.home && !item.locked?.tool && !items[item.locked?.by])
          problems.push(`${pack.id}: choice ${choice.id} can only use a renewable mounted item`);
        if (effect.kind === "place_item" && item.lifecycle === "fixed")
          problems.push(`${pack.id}: choice ${choice.id} cannot move a fixed mounted item`);
      }
    }
  }
  return problems;
}

export function itemCycleProblems(pack, mountedPlaces = [], hubPlaces = [], mountedItems = []) {
  const problems = [];
  const check = (ok, message) => {
    if (!ok) problems.push(`${pack.id}: ${message}`);
  };
  const items = record(pack.items) ? pack.items : {};
  const places = record(pack.places) ? pack.places : {};
  const known = new Set([...Object.keys(places), ...mountedPlaces, ...hubPlaces]);
  const choices = Array.isArray(pack.choices) ? pack.choices : [];
  const looted = lootTableItems(pack);
  const inLoot = (id) => looted.has(id) || (items[id]?.type && looted.has(items[id].type));
  const drops = (id) =>
    choices.filter((c) =>
      (c.effects || []).some((e) => e.kind === "drop_item" && e.item === id),
    );
  // A thing renews when it has a home (made there again, or sent straight
  // back there once used), or when a repeating give makes it from things
  // that renew.
  const renews = (id, seen = new Set()) => {
    const thing = items[id];
    if (!thing || seen.has(id)) return false;
    if (thing.home) return true;
    if (thing.locked?.tool || owns(items, thing.locked?.by) || mountedItems.includes(thing.locked?.by))
      return Array.isArray(thing.locked.consumes) && thing.locked.consumes.every((c) =>
        owns(items, c) ? renews(c, new Set([...seen, id])) : mountedItems.includes(c));
    return drops(id).some(
      (c) =>
        c.repeats &&
        c.effects
          .filter((e) => e.kind === "retire_item")
          .every((e) => renews(e.item, new Set([...seen, id]))),
    );
  };

  for (const [id, i] of Object.entries(items)) {
    const typeProblem = itemTypeProblem(items, id);
    if (typeProblem) problems.push(`${pack.id}: ${typeProblem}`);
    const scatter = i.scatterOutside;
    check(
      scatter === undefined || scatter === true ||
        (Array.isArray(scatter) && scatter.length > 0 && scatter.length <= 16 &&
          new Set(scatter).size === scatter.length &&
          scatter.every((place) => known.has(place) && !owns(places, place))),
      `item ${id} scatterOutside must be true or list distinct places outside its pack`,
    );
    check(
      i.returnsTo === undefined ||
        (Array.isArray(i.returnsTo) && i.returnsTo.length > 0 &&
          i.returnsTo.every((p) => owns(places, p)) &&
          new Set(i.returnsTo).size === i.returnsTo.length &&
          i.home !== undefined && i.locked === undefined),
      `item ${id} returnsTo needs distinct places of the pack and a raw thing with a home`,
    );
    // Rules 102: a food goes home once eaten; a crafted thing waits there
    // locked until its maker, a resident of the pack, consumes its set.
    check(
      !["food", "drink"].some((tag) => i.tags?.includes(tag)) ||
        owns(places, i.home),
      `item ${id} is food or drink, so it needs a home to go back to`,
    );
    check(
      i.refuels === undefined ||
        (i.refuels === "lamp" && i.type === undefined && owns(places, i.home)),
      `item ${id} refuels must name the lamp, and needs a home to go back to`,
    );
    const lock = i.locked, inHand = owns(pack.avatars, lock?.by) && i.home === undefined;
    if (lock !== undefined)
      check(
        record(lock) &&
          Object.keys(lock).every((k) => ["by", "consumes", "tool"].includes(k)) &&
          (lock.tool !== undefined
            ? owns(pack.avatars, lock.by) && !i.home && owns(places, i.holder) &&
              lock.tool !== id && (owns(items, lock.tool) || mountedItems.includes(lock.tool)) &&
              Array.isArray(lock.consumes) && !lock.consumes.includes(lock.tool)
            : owns(items, lock.by) && lock.by !== id && !items[lock.by].locked
            ? i.home === undefined && owns(places, i.holder)
            : mountedItems.includes(lock.by) && lock.by !== id
            ? i.home === undefined && owns(places, i.holder)
            : inHand ? owns(places, i.holder) : (owns(pack.avatars, lock.by) ||
                (owns(places, lock.by) && lock.by === i.home)) &&
              owns(places, i.home)) &&
          Array.isArray(lock.consumes) &&
          lock.consumes.length >= 1 &&
          lock.consumes.length <= 3 &&
          new Set(lock.consumes).size === lock.consumes.length &&
          lock.consumes.every((c) => c !== id && (owns(places, items[c]?.home) ||
            ((items[c]?.locked?.tool || mountedItems.includes(items[c]?.locked?.by)) && renews(c)) ||
            ((lock.tool || mountedItems.includes(lock.by)) && !owns(items, c) && mountedItems.includes(c)) ||
            (inHand && !lock.tool && owns(items, c)))),
        `item ${id} locked needs a maker or its home place, and homed things it consumes`,
      );
    if (
      i.home === undefined &&
      !i.startsUsed &&
      !i.locked &&
      i.absentReturn === undefined
    )
      continue;
    check(
      (i.home === undefined || owns(places, i.home)) &&
        (i.startsUsed === undefined || i.startsUsed === true) &&
        (i.absentReturn === undefined ||
          (i.absentReturn === true && i.home !== undefined)) &&
        // A thing may start in someone's hands and be homed elsewhere
        // (rules 102); one that rests used up rests in a place.
        (owns(places, i.holder) ||
          (owns(pack.avatars, i.holder) &&
            !i.startsUsed &&
            !i.locked)),
      `item ${id} home and startsUsed need a place of the pack to rest at`,
    );
    check(
      !i.startsUsed ||
        i.locked !== undefined ||
        drops(id).length > 0 ||
        inLoot(id),
      `item ${id} starts used up but nothing brings it into play`,
    );
  }

  for (const c of choices) {
    if (c.repeats === undefined) continue;
    const effects = Array.isArray(c.effects) ? c.effects : [];
    if (c.repeats === true && c.on === "talk" && effects.length === 1 && effects[0].kind === "fetch_item")
      continue;
    // Each traveler can earn the introduction once at each trust threshold.
    const [bond] = effects;
    if (c.repeats === true && c.on === "talk" && c.humanOnly && effects.length === 1 &&
        bond.kind === "trust" && c.requires?.some((r) => r.kind === "not" &&
          r.condition?.kind === "trusted" && r.condition.actor === c.subject &&
          r.condition.min === bond.level))
      continue;
    const made = effects.filter((e) => e.kind === "drop_item");
    const consumed = effects.filter((e) => e.kind === "retire_item");
    const servesSupply = effects.length === 1 && consumed.length === 1 &&
      !consumed[0].forGood && owns(items, consumed[0].item);
    const makesSupply = made.length === 1 && Boolean(items[made[0].item]?.home) &&
      effects.every((e) => ["retire_item", "drop_item", "set_flag"].includes(e.kind));
    check(
      c.repeats === true && c.on === "give" && (servesSupply || makesSupply),
      `choice ${c.id} repeats only as a give that uses or restores a supply, or a talk that fetches one thing or establishes personal trust`,
    );
    for (const e of consumed)
      check(
        renews(e.item),
        `choice ${c.id} repeats, so its ${e.item} must renew or the loop stops`,
      );
  }

  const needs = custodyNeeds(pack);
  for (const c of choices)
    for (const e of (c.effects || []).filter((e) => e.kind === "retire_item"))
      check(
        e.forGood ||
          renews(e.item) ||
          !items[e.item] ||
          !needs.some((n) => n.by !== c.id && n.items.includes(e.item)),
        `item ${e.item} is used up by ${c.id} but still needed, so it must renew`,
      );

  for (const [id, t] of Object.entries(pack.transports || {}))
    for (const lane of Array.isArray(t?.lanes) ? t.lanes : []) {
      if (lane.spends === undefined) continue;
      const cargo = custodyItems(lane.opensWith).filter((i) => items[i]);
      check(
        lane.spends === true &&
          lane.oneWay === true &&
          Array.isArray(lane.opensWith) &&
          t.lanes.some(
            (back) =>
              back.from === lane.to &&
              back.to === lane.from &&
              back.opensWith === undefined,
          ),
        `transport ${id} lane ${lane.from}>${lane.to} spends, so it is one-way with a free way back`,
      );
      for (const item of cargo)
        check(
          renews(item),
          `transport ${id} lane ${lane.from}>${lane.to} spends ${item}, which must renew`,
        );
    }

  const kits = pack.kits === undefined ? [] : pack.kits;
  check(Array.isArray(kits) && kits.length <= 4, "kits must be a short list");
  const kitIds = new Set(),
    kitItems = new Set();
  for (const kit of Array.isArray(kits) ? kits : []) {
    const ok =
      record(kit) &&
      Object.keys(kit).every((k) =>
        ["id", "items", "places", "on", "requires"].includes(k),
      ) &&
      idOk(kit.id) &&
      !kitIds.has(kit.id) &&
      ITEM_EVENTS.includes(kit.on) &&
      Array.isArray(kit.items) &&
      kit.items.length >= 1 &&
      kit.items.length <= 12 &&
      kit.items.every(
        (i) =>
          Boolean(items[i]?.home) && !kitItems.has(i) && !items[i].startsUsed,
      ) &&
      new Set(kit.items).size === kit.items.length &&
      Array.isArray(kit.places) &&
      kit.places.length >= 1 &&
      kit.places.length <= 16 &&
      new Set(kit.places).size === kit.places.length &&
      kit.places.every((p) => known.has(p));
    check(
      ok,
      `kit ${kit?.id} needs homed things of the pack, known places and an event`,
    );
    if (!ok) continue;
    kitIds.add(kit.id);
    for (const i of kit.items) kitItems.add(i);
  }
  return problems;
}
