// Compile the hub table, pack sources, and bridges into the shared runtime file.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { admitStore } from "./card-store-admission.mjs";
import { compilePackSituations } from "./card-pack-situations.mjs";
import { frontierPackContent } from "../card-game/world/elysium-frontier-content.mjs";
import {
  packProblems,
  packWarnings,
  observationProblems,
  packCompositionProblems,
} from "../card-game/pack-schema.mjs";
import { itemTagWarnings, tagListOk } from "../card-game/pack-items-schema.mjs";

const v2 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(v2, "card-game/packs.json");
const owns = (o, key) => Object.hasOwn(o || {}, key);
const read = (file) => JSON.parse(fs.readFileSync(path.join(v2, file), "utf8"));
const check = process.argv.includes("--check");

const generators = { frontier: frontierPackContent };
const table = read("worlds/card-table.json");
const problems = [];
problems.push(...observationProblems(table.hub?.observations, table.hub));
const sharedTags = read("content/hub/item-tags.json").tags;
if (!tagListOk(sharedTags, 24)) problems.push("content/hub/item-tags.json needs 1 to 24 distinct tag ids");
if (
  table.schemaVersion !== 1 ||
  !Array.isArray(table.packs) ||
  new Set(table.packs).size !== table.packs.length
)
  problems.push("card-table.json needs schemaVersion 1 and distinct packs");

const bridgeEntries = {};
const sources = (table.packs || []).map((id) => [
  id,
  compilePackSituations(
    read(`content/${id}/card-world.json`),
    path.join(v2, "content", id, "situations"),
  ),
  read(`worlds/${id}/card-bridge.json`),
]);
sources.push(...admitStore(v2, table, { check }));
const unknownGenerator = (id, name, source) => {
  problems.push(`${id}: bridge names unknown generator ${name}`);
  return source;
};
const packs = sources.map(([id, source, bridge]) => {
  if (source.id !== id) problems.push(`${id}: source id must match its folder`);
  if (bridge.schemaVersion !== 1 || bridge.pack !== id)
    problems.push(`${id}: bridge needs schemaVersion 1 and pack "${id}"`);
  const {
    schemaVersion: _s,
    pack: _p,
    id: bridgeId,
    description,
    entries,
    generate,
    ...joins
  } = bridge;
  bridgeEntries[id] = entries;
  const unknown = Object.keys(joins).filter(
    (key) => !["values", "crossings", "transports"].includes(key),
  );
  if (unknown.length)
    problems.push(`${id}: bridge has unknown fields ${unknown.join(", ")}`);
  return {
    ...(generate ? generators[generate]?.(source) ?? unknownGenerator(id, generate, source) : source),
    bridge: { id: bridgeId, description },
    ...joins,
  };
});

const seen = new Map();
problems.push(...packCompositionProblems(packs));
const observationIds = new Set((table.hub.observations || []).map((d) => d.id));
const mountedPlaces = packs.flatMap((p) => Object.keys(p.places));
const mountedItems = packs.flatMap((p) => Object.keys(p.items || {}));
const mountedAvatars = packs.flatMap((p) => Object.keys(p.avatars || {}));
for (const pack of packs) {
  for (const note of [
    ...packWarnings(pack, table.hub, mountedPlaces, mountedItems, mountedAvatars),
    ...itemTagWarnings(pack, sharedTags),
  ])
    console.warn(`warning: ${note}`);
  for (const d of pack.observations || []) {
    if (observationIds.has(d.id))
      problems.push(`duplicate observation ${d.id}`);
    observationIds.add(d.id);
  }
  problems.push(...packProblems(pack, table.hub, mountedPlaces, mountedItems, [], mountedAvatars));
  for (const id of [
    ...Object.keys(pack.places || {}),
    ...Object.keys(pack.avatars || {}),
    ...Object.keys(pack.fixtures || {}),
    ...Object.keys(pack.items || {}),
    ...(pack.crossings || []).map((c) => `crossing:${c.id}`),
    ...Object.keys(pack.transports || {}).map((id) => `transport:${id}`),
    ...(pack.crossings || []).map((c) => `route:${c.from}->${c.to}`),
  ]) {
    if (seen.has(id))
      problems.push(`${pack.id}: ${id} is also defined by ${seen.get(id)}`);
    seen.set(id, pack.id);
  }
  // Media must exist and match its extension, since the table serves it verbatim.
  const media = [
    ...Object.values(pack.places || {}).flatMap((p) => [
      p.backdrop,
      p.homeScene?.backdrop,
      p.art,
      ...(Array.isArray(p.backdrops)
        ? p.backdrops.flatMap((b) => [b?.backdrop, b?.homeBackdrop])
        : []),
    ]),
    ...Object.values(pack.places || {}).flatMap((p) =>
      (Array.isArray(p.music) ? p.music : []).map(
        (track) => `assets/music/${track?.file}`,
      ),
    ),
    ...Object.values(pack.items || {}).map((i) => i.art),
    ...(pack.crossings || []).flatMap((c) => [
      c.scenery?.overlay,
      c.scenery?.backdrop,
      c.scenery?.cardArt,
    ]),
    ...Object.values(pack.avatars || {}).flatMap((a) => [
      a.portrait,
      ...(Array.isArray(a.poses) ? a.poses : []).map((p) => p?.portrait),
      ...Object.values(a.variants || {}).map((v) => v.portrait),
    ]),
  ].filter(Boolean);
  for (const file of new Set(media)) {
    const full = path.join(v2, "card-game", file);
    const bytes = fs.existsSync(full) ? fs.readFileSync(full) : null;
    if (
      !bytes ||
      bytes.length < 24 ||
      !(file.endsWith(".png")
        ? bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
        : file.endsWith(".webp")
          ? bytes.toString("ascii", 0, 4) === "RIFF" &&
            bytes.toString("ascii", 8, 12) === "WEBP"
          : file.endsWith(".mp3")
            ? bytes.toString("ascii", 0, 3) === "ID3"
            : file.endsWith(".svg") && /<svg\s/.test(bytes.toString("utf8")))
    )
      problems.push(`${pack.id}: missing or invalid media ${file}`);
  }
}

// Each pack entry references an existing crossing between released places.
// The rules read these links from the compiled hub's packEntries.
const hub = table.hub || {};
const sides = {
  hub: { places: Object.fromEntries((hub.places || []).map((id) => [id, {}])) },
};
for (const pack of packs) sides[pack.id] = pack;
const released = (side, place) =>
  owns(side?.places, place) &&
  (!side.release || side.release.places.includes(place));
const crossing = (e) =>
  packs.some((p) =>
    (p.crossings || []).some(
      (c) =>
        c.id === e.via &&
        !c.retired &&
        [c.from, c.to].sort().join() === [e.at, e.arrive].sort().join(),
    ),
  );
for (const pack of packs) {
  const list = bridgeEntries[pack.id];
  if (
    !Array.isArray(list) ||
    !list.length ||
    !list.every(
      (e) =>
        Object.keys(e).join() === "joins,at,arrive,via" &&
        e.joins !== pack.id &&
        released(sides[e.joins], e.at) &&
        released(pack, e.arrive) &&
        crossing(e),
    )
  )
    problems.push(
      `${pack.id}: entries must name released places and a live crossing`,
    );
}
const groups = Object.values(hub.switchable || {});
function validParents(group, path = []) {
  if (!group || path.includes(group)) return false;
  const parents = [].concat(group.reachedBy ?? []);
  return (group.reachedBy === undefined || parents.length > 0) &&
    parents.every(id => typeof id === "string" && validParents(hub.switchable[id], [...path, group]));
}
if (
  !released(sides.hub, hub.start) ||
  !groups.length ||
  !groups.every(
    (g) =>
      typeof g?.name === "string" &&
      validParents(g) &&
      g.packs?.length &&
      g.packs.every((id) => sides[id]),
  ) ||
  new Set(groups.flatMap((g) => g.packs)).size !==
    groups.flatMap((g) => g.packs).length
)
  problems.push("the hub needs a start and switchable groups of known packs");

if (problems.length) {
  console.error(`Card world packs are invalid:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
const compiled = `${JSON.stringify(
  {
    schemaVersion: 1,
    hub: { ...table.hub, packEntries: bridgeEntries },
    packs,
  },
  null,
  2,
)}\n`;
if (check) {
  // Compare data rather than bytes, so reformatting the file is not staleness.
  let current = null;
  try {
    current = JSON.stringify(JSON.parse(fs.readFileSync(output, "utf8")));
  } catch {
    current = null;
  }
  if (current !== JSON.stringify(JSON.parse(compiled))) {
    console.error(
      "v2/card-game/packs.json is stale. Run node v2/scripts/build-card-worldpacks.mjs.",
    );
    process.exit(1);
  }
  console.log(
    `Card world packs are current: ${packs.map((p) => p.id).join(", ")}.`,
  );
} else {
  fs.writeFileSync(output, compiled);
  console.log(
    `Wrote v2/card-game/packs.json: ${packs.map((p) => p.id).join(", ")}.`,
  );
}
