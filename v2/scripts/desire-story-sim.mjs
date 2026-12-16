#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createWorld, currentActor, itemPlace, nameOf, places, plan, play, rootHolder, things } from "../card-game/world.mjs";
import { packOf } from "../card-game/pack-registry.mjs";
import { levelTier } from "../card-game/level-tiers.mjs";
import { actorEffectiveLevel, itemDesireOf, itemLevelOf, placeDesireOf, placeLevelOf } from "../card-game/world/ecosystem.mjs";
import { actorRoleKey, createDesireRankerHook, desireBundleChecksum, deserializeDesireWeights, itemRoleKey, placeRoleKey, withDesireRanker } from "../card-game/world/desire-ranker.mjs";

const itemIds = Object.keys(things), placeIds = Object.keys(places);
const mapObj = (keys, fn) => Object.fromEntries(keys.map((k) => [k, fn(k)]));
const packIdOf = (id) => packOf(id)?.id ?? places[id]?.packId ?? things[id]?.packId ?? "core";
const roleOf = (k) => (k?.includes(":") ? k.split(":")[1] : k);
const defaultWeights = fileURLToPath(new URL("../card-game/world/desire-ranker-weights.json", import.meta.url));
const countRoles = (ids, fn) => ids.reduce((c, id) => { const r = roleOf(fn(id)); if (Object.hasOwn(c, r)) c[r]++; return c; }, { natural: 0, crowned: 0, crownless: 0 });

function runSim(seed, turns, hook) {
  let s = createWorld({ seed, packScopes: { "greek-drama": "full" } });
  const actorIds = Object.keys(s.actors).filter((id) => id !== currentActor(s));
  const initActorLv = mapObj(actorIds, (id) => actorEffectiveLevel(s, id));
  const initItemLv = mapObj(itemIds, (id) => itemLevelOf(s, id)), prevItemLv = { ...initItemLv };
  const initPlaceLv = mapObj(placeIds, (id) => placeLevelOf(s, id)), prevPlaceLv = { ...initPlaceLv };
  const initItemPack = mapObj(itemIds, (id) => packIdOf(itemPlace(s, id) ?? id));
  const itemRoles = mapObj(itemIds, (id) => [roleOf(itemRoleKey(s, id))]);
  const placeRoles = mapObj(placeIds, (id) => [roleOf(placeRoleKey(s, id))]);
  const wantBeats = [], highlights = [];
  let lastSeq = s.eventSeq ?? 0, steps = 0;
  withDesireRanker(hook, () => {
    while (s.turn < turns && steps++ < turns * 2) {
      const actor = currentActor(s), act = plan(s, actor).action;
      if (!act) throw new Error("Missing action");
      const res = play(s, act, s.revision, actor);
      if (!res.ok) throw new Error(res.error);
      s = res.state;
      for (const e of s.log || []) if (e.seq > lastSeq && e.verb === "want_met") {
        wantBeats.push({ turn: s.turn, actor: e.actorId, role: roleOf(actorRoleKey(s, e.actorId)), kind: e.wantMet?.kind, target: e.wantMet?.target });
      }
      lastSeq = s.eventSeq ?? lastSeq;
      for (const id of itemIds) {
        const r = roleOf(itemRoleKey(s, id)), lv = itemLevelOf(s, id);
        if (itemRoles[id].at(-1) !== r) itemRoles[id].push(r);
        if (lv > prevItemLv[id]) { prevItemLv[id] = lv; highlights.push(`T${String(s.turn).padStart(3)} [item ] ${nameOf(id)} -> Lv${lv} (${r}, holder=${nameOf(rootHolder(s, id))})`); }
      }
      for (const id of placeIds) {
        const r = roleOf(placeRoleKey(s, id)), lv = placeLevelOf(s, id);
        if (placeRoles[id].at(-1) !== r) placeRoles[id].push(r);
        if (lv > prevPlaceLv[id]) { prevPlaceLv[id] = lv; highlights.push(`T${String(s.turn).padStart(3)} [place] ${nameOf(id)} -> Lv${lv} (${r})`); }
      }
    }
  });
  const crossPack = itemIds.filter((id) => itemPlace(s, id) && packIdOf(itemPlace(s, id)) !== initItemPack[id])
    .map((id) => ({ item: nameOf(id), from: initItemPack[id], to: packIdOf(itemPlace(s, id)), at: nameOf(itemPlace(s, id)), lv: itemLevelOf(s, id) }));
  const leveledItems = itemIds.filter((id) => itemLevelOf(s, id) > initItemLv[id])
    .map((id) => ({ name: nameOf(id), gain: itemLevelOf(s, id) - initItemLv[id], endLv: itemLevelOf(s, id), lv: `${initItemLv[id]}->${itemLevelOf(s, id)} (${levelTier(itemLevelOf(s, id)).label})`, roles: itemRoles[id].join("->"), switched: itemRoles[id].length > 1, holder: nameOf(rootHolder(s, id)), next: itemDesireOf(s, id)?.target ? nameOf(itemDesireOf(s, id).target) : null }))
    .sort((a, b) => Number(b.switched) - Number(a.switched) || b.gain - a.gain || b.endLv - a.endLv);
  const leveledPlaces = placeIds.filter((id) => placeLevelOf(s, id) > initPlaceLv[id])
    .map((id) => ({ name: nameOf(id), gain: placeLevelOf(s, id) - initPlaceLv[id], endLv: placeLevelOf(s, id), lv: `${initPlaceLv[id]}->${placeLevelOf(s, id)} (${levelTier(placeLevelOf(s, id)).label})`, roles: placeRoles[id].join("->"), next: placeDesireOf(s, id)?.target ? nameOf(placeDesireOf(s, id).target) : null }))
    .sort((a, b) => b.gain - a.gain || b.endLv - a.endLv);
  const summary = {
    avatarLevels: actorIds.reduce((n, id) => n + Math.max(0, actorEffectiveLevel(s, id) - initActorLv[id]), 0),
    itemLevels: itemIds.reduce((n, id) => n + Math.max(0, itemLevelOf(s, id) - initItemLv[id]), 0),
    placeLevels: placeIds.reduce((n, id) => n + Math.max(0, placeLevelOf(s, id) - initPlaceLv[id]), 0),
    wantsMet: wantBeats.length, treasures: s.ecosystem?.treasures?.length ?? 0,
    itemDoneUnique: new Set(Object.values(s.ecosystem?.itemDone || {}).flat()).size,
    placeDoneUnique: new Set(Object.values(s.ecosystem?.placeDone || {}).flat()).size,
    itemCrossPack: crossPack.length,
    itemRoles: countRoles(itemIds, (id) => itemRoleKey(s, id)),
    placeRoles: countRoles(placeIds, (id) => placeRoleKey(s, id)),
  };
  return { summary, crossPack, leveledItems, leveledPlaces, wantBeats, highlights };
}

const args = process.argv.slice(2), get = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const seed = Number(get("--seed", 3001)), turns = Number(get("--turns", 144));
const bundle = deserializeDesireWeights(JSON.parse(readFileSync(get("--weights", defaultWeights), "utf8")));
const base = runSim(seed, turns, null), neural = runSim(seed, turns, createDesireRankerHook(bundle));
const show = (title, rows) => { console.log(`\n=== ${title} ===`); rows.forEach((r) => console.log(r)); };
console.log(`=== Desire Ranker Story Sim (seed=${seed}, turns=${turns}, checksum=${desireBundleChecksum(bundle)}) ===`);
console.log("Baseline:", base.summary);
console.log("Neural:  ", neural.summary);
show("Top Leveled Items & Role Switches (Neural)", neural.leveledItems.slice(0, 10));
show("Top Leveled Locations & Dynamic Control (Neural)", neural.leveledPlaces.slice(0, 10));
show("Cross-Pack Item Journeys (Neural)", neural.crossPack.slice(0, 10));
show("Emergent Avatar Want Completions (Neural)", neural.wantBeats.slice(0, 12).map((w) => `T${String(w.turn).padStart(3)} ${nameOf(w.actor)} (${w.role}) met ${w.kind}:${nameOf(w.target)}`));
show("Key Narrative Highlights (Neural)", neural.highlights.slice(0, 18));
