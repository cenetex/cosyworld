import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { newest } from "../../v2/scripts/rules-pins.mjs";

const read = (path) =>
  readFileSync(
    new URL(
      `../../v2/orchestrator-rust/src/card_shared/${path}`,
      import.meta.url,
    ),
    "utf8",
  );

export function currentSharedEngine(transform = (source) => source) {
  return sharedEngine(newest(read("rules.json")), transform);
}
export const PACK_ITEM_FIELD_SINCE = { refuels: 251, combatProfile: 286, office: 310, returnsTo: 321, scattersAboard: 333, wielders: 343 };
const HEIRLOOM_SINCE = { heirloom: 333, heirloomKin: 343 };
const GUARD_FIELDS_SINCE = 251;
const HOLDER_ANYWHERE_SINCE = 257;
const ANCHORED_SINCE = 263;
const ROAMING_SINCE = 267;
const BEATEN_SINCE = 265;
const RECOVER_LIST_SINCE = 266;
const FORMS_SINCE = 272;
const PROPHECY_SINCE = 274;
const DOOM_CARD_SINCE = 280;
const TOKEN_RETURNED_SINCE = 289;
const BECOMES_SINCE = 298;
const LAST_WALK_SINCE = 300;
const MUTE_MOVEMENT_SINCE = 308;
const PROPHECY_PERCENT_SINCE = 309;
const ACTOR_LISTS_SINCE = 316;
const RIVALS_SINCE = 317;
const BOX_OPENED_SINCE = 326;
const PLACE_CRAFTING_SINCE = 326;
const SOLAR_TEMPLE_SINCE = 324;
const ITEM_MAKERS_SINCE = 329;
export const FORM_CURSES_SINCE = 339;
export const WEAVERS_SINCE = 340;
const HEIRLOOMS_SINCE = 333;
const GUARD_SHIELDS_SINCE = 351;
const PRIME_FRONTIER_SINCE = 353;
const BOW_SINCE = 348;
const LAYS_ON_SINCE = 365;
const UNIFIED_HELEN_OLIVES_SINCE = 377;
const WILDERNESS_SINCE = 408;
const PRESS_MAKERS = {
  "greek-wine-press": "greek-story-aristophanes-acharnians-first",
  "greek-olive-press": "greek-story-aristophanes-acharnians-first",
  "greek-colonus": "greek-colonus-keeper",
};
const listed = (node) => Array.isArray(node?.actors) ||
  (node && typeof node === "object" && Object.values(node).some(listed));
const restoreWarBoughs = (content, pack) => {
  for (const war of pack.wars || []) {
    const bough = `${war.id}-bough`;
    if (pack.items?.[bough]) continue;
    const [a] = war.factions.map((id) => pack.factions[id]);
    const truce = pack.items[war.item];
    pack.items[bough] = {
      name: war.bough ?? truce.name,
      holder: a.leader,
      art: truce.art,
      type: war.item,
      ...(truce.startLevel !== undefined && { startLevel: truce.startLevel }),
    };
    pack.release?.items.push(bough);
    const offer = pack.choices?.find((c) => c.id === `${war.id}-offer`);
    if (offer) {
      offer.requires = [
        { kind: "at_war", factions: war.factions },
        { kind: "holding", item: bough, actor: a.leader },
      ];
      offer.effects = [{ kind: "give_item", item: bough }];
    }
    const peace = pack.choices?.find((c) => c.id === `${war.id}-peace`);
    if (peace) {
      for (const part of [...(peace.requires || []), ...(peace.effects || [])])
        if (part.item === war.item) part.item = bough;
    }
    delete content.files["v2/card-game/merged-items.json"]?.[bough];
  }
};
const stripCrossPackHelen = (pack) => {
  if (pack.id === "solar-temple" && pack.avatars?.["solar-flit"]) {
    delete pack.avatars["solar-flit"].poses;
  }
  if (pack.id !== "greek-drama") return;
  for (const a of Object.values(pack.avatars || {}))
    if (a.poses) {
      a.poses = a.poses.filter((pose) => !(pose.requires || []).some((r) => r.key === "greek-helen-response"));
      for (const pose of a.poses)
        if (Array.isArray(pose.lays) && pose.lays.some((l) => l?.on === "solar-flit"))
          delete pose.lays;
    }
  const dropped = new Set(
    (pack.choices || [])
      .filter((c) => c.subject === "solar-flit" || c.id.startsWith("greek-helen-egypt-") || c.id.startsWith("greek-helen-troy-"))
      .map((c) => c.id),
  );
  if (dropped.size) {
    pack.choices = pack.choices.filter((c) => !dropped.has(c.id));
    if (pack.release?.choices)
      pack.release.choices = pack.release.choices.filter((id) => !dropped.has(id));
    for (const w of pack.works || [])
      if (Array.isArray(w.hookChoiceIds))
        w.hookChoiceIds = w.hookChoiceIds.filter((id) => !dropped.has(id));
  }
};
const WAR_BOUGH_NAME_SINCE = 322;
const unnameBoughs = (pack) => {
  for (const war of pack.wars || []) {
    if (war.bough === undefined) continue;
    delete war.bough;
    pack.items[`${war.id}-bough`].name = pack.items[war.item].name;
  }
};
const unbecome = (pack) => {
  const avatars = Object.values(pack.avatars || {});
  for (const id of avatars.flatMap((a) => (a.poses || []).map((pose) => pose.becomes)).filter(Boolean))
    pack.avatars[id].appearsWhen = [{ kind: "flag", key: `${id}-formed`, value: true }];
  for (const a of avatars.filter((a) => a.poses)) {
    a.poses = a.poses.filter((pose) => !pose.becomes);
    for (const pose of a.poses) delete pose.next;
  }
};
const formed = (node) => ["level", "fate", "bury"].includes(node?.kind) ||
  (node && typeof node === "object" && Object.values(node).some(formed));
const unform = (pack) => {
  for (const p of Object.values(pack.places || {}))
    if (p.backdrops) {
      p.backdrops = p.backdrops.filter((b) => !formed(b.requires));
      if (!p.backdrops.length) delete p.backdrops;
    }
  for (const [id, a] of Object.entries(pack.avatars || {})) {
    if (formed(a.appearsWhen)) a.appearsWhen = [{ kind: "flag", key: `${id}-formed`, value: true }];
    if (a.poses) {
      a.poses = a.poses.filter((pose) => pose.at !== undefined && !formed(pose.requires));
      if (!a.poses.length) delete a.poses;
    }
  }
  if (!pack.choices) return;
  for (const c of pack.choices) {
    if (c.requires?.some((r) => r.kind !== "fate")) c.requires = c.requires.filter((r) => !formed(r));
    const kept = c.effects.filter((e) => e.kind !== "bury");
    if (kept.length && !formed({ ...c, effects: kept })) c.effects = kept;
  }
  const gone = new Set(pack.choices.filter(formed).map((c) => c.id));
  pack.choices = pack.choices.filter((c) => !gone.has(c.id));
  if (pack.release?.choices)
    pack.release.choices = pack.release.choices.filter((id) => !gone.has(id));
};
const unformItems = (pack) => {
  const gone = Object.keys(pack.items || {}).filter((id) => formed(pack.items[id].requires));
  for (const id of gone) delete pack.items[id];
  if (pack.release?.items) pack.release.items = pack.release.items.filter((id) => !gone.includes(id));
};
const unbeaten = (node) => {
  if (!node || typeof node !== "object") return;
  if (node.kind === "beaten") {
    const { actor } = node;
    for (const key of Object.keys(node)) delete node[key];
    Object.assign(node, { kind: "flag", key: `${actor}-beaten`, value: true });
  }
  for (const value of Object.values(node)) unbeaten(value);
};
const unopened = (node) => {
  if (!node || typeof node !== "object") return;
  if (node.kind === "any") {
    const conditions = node.conditions.filter((c) => c.kind !== "box_opened");
    if (conditions.length === 1) {
      for (const key of Object.keys(node)) delete node[key];
      Object.assign(node, conditions[0]);
    } else node.conditions = conditions;
  }
  for (const value of Object.values(node)) unopened(value);
};
const unanchor = (people) => {
  for (const a of Object.values(people || {})) {
    if (a.anchored === undefined) continue;
    const { anchored, ...rest } = a;
    for (const key of Object.keys(a)) delete a[key];
    Object.assign(a, rest, { travels: false });
    if (!["portrait_ready", "token_returned"].includes(anchored.until?.[0]?.kind) && anchored.until)
      a.stayUntil = anchored.until;
  }
};
function withoutGuardShields(pack) {
  const removed = new Set();
  for (const faction of Object.values(pack.factions || {})) {
    if (!faction.shield) continue;
    removed.add(faction.shield);
    delete pack.items[faction.shield];
    delete faction.shield;
    delete faction.shieldHome;
    const guard = pack.avatars[faction.guard];
    guard.requires = guard.requires.filter((condition) => condition.kind !== "guard_ready");
    if (!guard.requires.length) delete guard.requires;
    delete guard.sealed;
  }
  const generic = "greek-shieldless-guard";
  if (!pack.avatars?.[generic]) return;
  delete pack.avatars[generic];
  for (const avatar of Object.values(pack.avatars)) if (avatar.bonds) delete avatar.bonds[generic];
  if (pack.release) {
    pack.release.avatars = pack.release.avatars.filter((id) => id !== generic);
    pack.release.items = pack.release.items.filter((id) => !removed.has(id));
  }
}
function separateRopes(content, packs) {
  const greek = packs.find((pack) => pack.id === "greek-drama");
  const island = packs.find((pack) => pack.id === "willows");
  const old = "greek-story-aristophanes-peace-object", rope = "willows-rope", bank = "willows-bank";
  if (!island?.items[rope]?.locked?.tool || !greek) return;
  island.revision = 10;
  greek.revision = Math.min(greek.revision, 98);
  Object.assign(island.items[rope], { holder: "willows-swede", name: "Tent Rope" });
  delete island.items[rope].tags;
  delete island.items[rope].locked;
  const paddle = island.items["willows-paddle"];
  delete paddle.home;
  delete paddle.startsUsed;
  delete paddle.locked;
  paddle.sealed = {};
  paddle.requires = [{ kind: "any", conditions: [
    { kind: "item_at", item: rope, place: bank },
    { kind: "not", condition: { kind: "item_at", item: "willows-paddle", place: bank } },
  ] }];
  greek.items[old] = { name: "Hauling Rope", holder: "greek-piraeus-pilot",
    art: "assets/greek-drama/repertoire-greek-story-aristophanes-peace-object.webp",
    seed: "The object Trygaeus asks you to bring to the dispute." };
  greek.release.items.push(old);
  greek.avatars["greek-piraeus-pilot"].values[old] = 5;
  for (const choice of greek.choices.filter((c) => c.workId === "aristophanes-peace")) {
    for (const part of [...choice.requires, ...choice.effects]) {
      if (part.item !== rope) continue;
      part.item = old;
      if (part.kind === "retire_item") part.forGood = true;
    }
  }
  delete content.files["v2/card-game/merged-items.json"]?.[old];
}

let historicalElysium;
function restoreHistoricalElysium(packs) {
  const index = packs.findIndex((pack) => pack.id === "elysium" && pack.revision > 7);
  if (index < 0) return;
  historicalElysium ??= JSON.parse(execFileSync("git", [
    "show", "5d7bc9868059f62456f7c09a21fd697a735816bf:v2/card-game/packs.json",
  ], { encoding: "utf8", maxBuffer: 64 << 20 })).packs.find((pack) => pack.id === "elysium");
  packs[index] = structuredClone(historicalElysium);
}

export function contentFor(version, content = JSON.parse(read("content.json"))) {
  const packs = content.files["v2/card-game/packs.json"];
  if (version < PRIME_FRONTIER_SINCE) restoreHistoricalElysium(packs.packs);
  if (version < 341) separateRopes(content, packs.packs);
  if (version < 412) {
    for (const pack of packs.packs) delete pack.cardBack;
  }
  if (version < WILDERNESS_SINCE) {
    packs.packs = packs.packs.filter((pack) => pack.id !== "wilderness");
    if (packs.hub?.switchable) delete packs.hub.switchable.wilderness;
    for (const pack of packs.packs) {
      delete pack.lootTables;
      for (const p of Object.values(pack.places || {})) delete p.shrine;
      for (const item of Object.values(pack.items || {}))
        for (const k of ["gem", "lootDepth", "intrinsicValue", "fragmentOf", "maxLevel", "shrineExchange"])
          delete item[k];
    }
    for (const w of content.files["v2/card-game/world-history.json"]?.worlds || []) {
      w.changes = (w.changes || []).filter((entry) => {
        const [path, value] = entry;
        if (path.some((seg) => typeof seg === "string" && seg.startsWith("wilderness"))) return false;
        if (path[2] === "rumours" && Array.isArray(value)) {
          entry[1] = value.filter((r) => !String(r?.subject || "").startsWith("wilderness"));
          return entry[1].length > 0;
        }
        return !JSON.stringify(entry).includes("wilderness");
      });
    }
  }
  if (version < SOLAR_TEMPLE_SINCE) {
    packs.packs = packs.packs.filter((pack) => pack.id !== "solar-temple");
    const knownActors = new Set([
      ...Object.keys(content.files["v2/card-game/forest.json"].people),
      ...content.files["v2/card-game/shared-cast.json"].avatars.map((a) => a.id),
      ...content.files["v2/card-game/shared-cast.json"].fates.map((a) => a.id),
      ...packs.packs.flatMap((pack) => Object.keys(pack.avatars || {})),
    ]);
    const history = JSON.parse(readFileSync(
      new URL("./card-world-history-rules-321.json", import.meta.url), "utf8",
    ));
    for (const w of history.worlds || []) {
      w.changes = (w.changes || []).filter(([path]) => path[0] !== "actors" || knownActors.has(path[1]));
    }
    content.files["v2/card-game/world-history.json"] = history;
  }
  if (version < 374) {
    for (const w of content.files["v2/card-game/world-history.json"]?.worlds || [])
      w.changes = (w.changes || []).filter(([path]) => !(path[0] === "actors" && path[2] === "arcana"));
  }
  if (version < BEATEN_SINCE) unbeaten(packs);
  if (version < BOX_OPENED_SINCE) unopened(packs);
  if (version < ANCHORED_SINCE) unanchor(content.files["v2/card-game/forest.json"].people);
  for (const pack of packs.packs) {
    if (version < UNIFIED_HELEN_OLIVES_SINCE) {
      stripCrossPackHelen(pack);
      restoreWarBoughs(content, pack);
    }
    if (version < GUARD_SHIELDS_SINCE) withoutGuardShields(pack);
    for (const item of Object.values(pack.items || {})) {
      if (version < WEAVERS_SINCE && item.locked?.tool) {
        if (item.name === "Linen") item.locked = { by: item.locked.tool, consumes: item.locked.consumes };
        else {
          delete item.locked;
          delete item.startsUsed;
        }
      }
      for (const [field, since] of Object.entries(PACK_ITEM_FIELD_SINCE))
        if (version < since) delete item[field];
      if (version < PLACE_CRAFTING_SINCE && PRESS_MAKERS[item.locked?.by])
        item.locked.by = PRESS_MAKERS[item.locked.by];
      if (version < ITEM_MAKERS_SINCE && item.locked?.by === "greek-loom")
        Object.assign(item, { home: "greek-trachis" }).locked.by = "greek-story-sophocles-women-of-trachis-first";
      if (version < BOW_SINCE && item.combatProfile === "bow") delete item.combatProfile;
      if (version < BOW_SINCE && pack.avatars?.[item.locked?.by] && item.home === undefined && !item.locked.tool) {
        delete item.locked;
        delete item.startsUsed;
      }
      if (version < RECOVER_LIST_SINCE && Array.isArray(item.recoverTo)) item.recoverTo = item.recoverTo[0];
      if (version < HOLDER_ANYWHERE_SINCE && !Object.hasOwn(pack.places, item.holder) &&
          !Object.hasOwn(pack.avatars || {}, item.holder) && !packs.hub.places.includes(item.holder))
        item.holder = pack.entry;
    }
    if (version < 290)
      for (const a of Object.values(pack.avatars || {}))
        if (a.watchItem) a.wants = a.wants.filter((stage) => stage.want.step?.verb !== "give");
    if (version < PACK_ITEM_FIELD_SINCE.combatProfile)
      for (const a of Object.values(pack.avatars || {})) {
        if (!a.watchItem) continue;
        delete a.watchItem;
        delete a.homeWhen?.withActor;
        if (a.passWhen?.some((c) => c.kind === "traveler_is")) delete a.passWhen;
        a.wants = a.wants.filter((stage) => !stage.when?.some((c) => c.kind === "watch_claim"));
        for (const stage of a.wants)
          if (stage.when) stage.when = stage.when.filter((c) => c.condition?.kind !== "watch_claim");
      }
    if (version < ANCHORED_SINCE) unanchor(pack.avatars);
    if (version < BECOMES_SINCE) unbecome(pack);
    if (version < LAYS_ON_SINCE)
      for (const a of Object.values(pack.avatars || {})) for (const pose of a.poses || []) delete pose.laysOn;
    if (version < 375)
      for (const a of Object.values(pack.avatars || {}))
        for (const pose of a.poses || []) if (Array.isArray(pose.lays)) delete pose.lays;
    if (version < LAST_WALK_SINCE)
      for (const a of Object.values(pack.avatars || {})) for (const pose of a.poses || []) delete pose.lastWalk;
    if (version < FORMS_SINCE) unform(pack);
    if (version < FORMS_SINCE) unformItems(pack);
    for (const a of Object.values(pack.avatars || {})) {
      if (version < TOKEN_RETURNED_SINCE && a.anchored?.until?.[0]?.kind === "token_returned")
        a.anchored.until = [{ kind: "portrait_ready" }];
      if (version < MUTE_MOVEMENT_SINCE)
        for (const pose of a.poses || []) if (pose.expression === "movement") delete pose.expression;
      if (version < PROPHECY_PERCENT_SINCE && a.prophesies)
        a.prophesies = a.prophesies.map((p) => Math.min(5, Math.max(1, Math.round(p / 10))));
      if (version < PROPHECY_SINCE) delete a.prophesies;
      if (version < DOOM_CARD_SINCE) delete a.doomCard;
      if (version < FORM_CURSES_SINCE)
        for (const pose of a.poses || []) {
          if (pose.curses?.includes("mad")) pose.mad = true;
          delete pose.curses;
        }
      if (version < HEIRLOOMS_SINCE) for (const key of ["heirloom", "exile"]) delete a[key];
      if (version < HEIRLOOM_SINCE.heirloomKin) {
        delete a.heirloomKin;
        if (!a.exile) delete a.heirloom;
      }
    }
    if (version < WAR_BOUGH_NAME_SINCE) unnameBoughs(pack);
    if (version < ROAMING_SINCE && pack.recital) pack.avatars[pack.recital.actor].roamingQuest = "latest-completion";
    if (version < ACTOR_LISTS_SINCE) {
      if (pack.routes) pack.routes = pack.routes.filter((r) => !listed(r));
      for (const c of pack.choices || [])
        if (c.requires) c.requires = c.requires.filter((r) => !(r.kind === "actor_at" && r.actors));
    }
    if (version < RIVALS_SINCE)
      for (const faction of Object.values(pack.factions || {})) delete faction.rivals;
    if (version < GUARD_FIELDS_SINCE)
      for (const faction of Object.values(pack.factions || {}))
        for (const key of ["guard", "posts", "want", "forbids"]) delete faction[key];
  }
  return content;
}
export function sharedEngine(version, transform = (source) => source) {
  const runtime = vm.createContext({
    structuredClone,
    cardContent: contentFor(version),
  });
  vm.runInContext(transform(read(`engine-v${version}.js`)), runtime);
  return runtime;
}
