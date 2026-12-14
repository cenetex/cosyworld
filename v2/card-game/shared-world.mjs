import { levelOf } from "./want.mjs";
import { worldLevel } from "./world/world-points.mjs";
import { aetherShade } from "./world/aether.mjs";
import { isArcanum } from "./world/arcana-record.mjs";
import { settleLamp } from "./lamp-state.mjs";
import {
  checkpointCurrent,
  checkpointed,
  upgradeLoaded,
} from "./loaded-world.mjs";
import { privateView } from "./learning.mjs";
import { settleHeldItems } from "./held-item.mjs";
import { expressionKind, validExpression } from "./expression.mjs";
import { settleFateCards } from "./world/fate-cards.mjs";
import { DOOM_WANTS } from "./world/prophecy.mjs";
import { voiced } from "./world/forms.mjs";
import { earnedTierArt } from "./earned-tier-art.mjs";
// This shared adapter receives authenticated claims and presence from the host.
import {
  createWorld,
  holdChoice,
  decodeSave,
  validateWorld,
  installPacks,
  settleStationExits,
  legalActions,
  matchingActions,
  play,
  exits,
  addLog,
  nameOf,
  places,
  people,
  carried,
  seedRun,
  fillSeatWants,
  applyTalkDisclosure,
} from "./world.mjs";
import { validateFirstLoaf } from "./world/validate.mjs";
import {
  humanAvatars,
  humanAvatar,
  humanAvatarIds,
  roomHumanCount,
  seatActors,
  residentAvatar,
} from "./human-cast.mjs";
import { profiles } from "./memory.mjs";
import { enableMotives } from "./motives.mjs";
import {
  applyLaterReflections,
  applySharedReflections,
} from "./reflections.mjs";
import { resetAvatar, settleHomeItems } from "./avatar-reset.mjs";
import { arrive, hideAvatar } from "./hidden-avatar.mjs";
import { homecoming } from "./homecoming.mjs";
import { beginHistory } from "./world/history.mjs";
import { settleStrandedWayfinder } from "./world/elysium-travel.mjs";
import { dialogueCast } from "./scene-cast.mjs";
import { speechOccasions } from "./speech-occasions.mjs";
import { elysiumTalk, resetImportedElysiumEncounters } from "./elysium-models.mjs";
import { hasPlanRankerOverride, withPlanRanker } from "./world/ranker.mjs";
import { createGatedV8Hook } from "./world/social-v8.mjs";
import v5SocialWeights from "./world/social-prior-weights.json" with { type: "json" };
import v8SocialWeights from "./world/social-v8-weights.json" with { type: "json" };

let cachedLiveSocialHook = null;
function liveSocialHook() {
  return (cachedLiveSocialHook ??= createGatedV8Hook(
    v8SocialWeights.neural,
    v5SocialWeights.neural,
  ));
}

function validateTransition(world) {
  settleStrandedWayfinder(world);
  settleHeldItems(world);
  settleLamp(world);
  settleStationExits(world);
  validateWorld(world);
}
function ids(value, fallback = []) {
  const result = value === undefined ? fallback : value;
  if (
    !Array.isArray(result) ||
    result.length > 8 ||
    new Set(result).size !== result.length ||
    result.some((id) => !humanAvatar(id))
  )
    throw new Error("Choose valid human avatars.");
  return [...result];
}
function contextual(world, request) {
  const actor = request.actor || "vale";
  if (!humanAvatar(actor)) throw new Error("Choose a human avatar.");
  const claimed = ids(request.claimed, world.controlledActors || ["vale"]);
  const present = ids(request.present, world.presentActors || claimed);
  if (present.some((id) => !claimed.includes(id)))
    throw new Error("A present avatar needs a claim.");
  world.playerActorId = actor;
  return seatActors(world, claimed, present);
}
function stored(world) {
  // These fields describe the current request, not the saved simulation.
  delete world.playerActorId;
  delete world.controlledActors;
  delete world.presentActors;
  delete world.heldActors;
  return world;
}
// The saved world with this request's actor, claims and presence.
export function load(request) {
  if (!request.world || typeof request.world !== "object")
    throw new Error("Load a saved world first.");
  if (checkpointed(request)) {
    const world = loadCheckpoint(request);
    validateFirstLoaf(world);
    return world;
  }
  const world = contextual(structuredClone(request.world), request);
  return decodeSave(world);
}
function loadCheckpoint(request) {
  const world = contextual(request.world, request);
  if (checkpointCurrent(world)) return world;
  try {
    return upgradeLoaded(world, installPacks);
  } catch (error) {
    if (error instanceof TypeError) return validateWorld(null);
    throw error;
  }
}
function response(world, extra = {}) {
  settleHeldItems(world);
  return { ok: true, world: stored(world), ...extra };
}
// An avatar's level travels with it between worlds (#1846): the host passes
// the level and experience it had where it was last seated. Its cosmetic
// upgrades travel too, and never go (#1873); they may come without a level.
function carryProgress(actor, progress) {
  if (progress == null) return;
  const { level, xp, upgrades, doom } = progress;
  if (doom !== undefined) {
    if (!Number.isInteger(doom) || doom < 0 || doom > 5)
      throw new Error("Choose the avatar's fate.");
    if (!actor.doom || doom < (actor.doom.tier ?? 6))
      actor.doom = { by: "fates", turn: actor.doom?.turn ?? 0, tier: doom, remaining: DOOM_WANTS };
    if (xp === undefined && level === undefined && upgrades === undefined) return;
  }
  if (upgrades !== undefined) {
    if (
      !Array.isArray(upgrades) ||
      upgrades.length > 40 ||
      upgrades.some(
        (u) => typeof u !== "string" || !/^[a-z][a-z0-9-]{0,39}$/.test(u),
      )
    )
      throw new Error("Choose the avatar's upgrades.");
    actor.upgrades = [
      ...new Set([...(actor.upgrades || []), ...upgrades]),
    ].sort();
    if (xp === undefined && level === undefined) return;
  }
  const count = (n) => Number.isInteger(n) && n >= 0 && n <= 1_000_000;
  if (!count(xp) || !(level === undefined || (count(level) && level >= 1)))
    throw new Error("Choose the avatar's level.");
  actor.xp = xp;
  if (level === undefined) delete actor.level;
  else actor.level = level;
  // The least experience that level takes, so the rules' caps still hold.
  actor.carried = Math.max(xp, level ? (level * (level - 1)) / 2 : 0);
}
function enableShared(world) {
  world.sharedVersion = 1;
  return world;
}
function view(world, actor) {
  return {
    actor,
    room: world.actors[actor].place,
    actions: legalActions(world, actor),
    exits: exits(world, world.actors[actor].place, actor),
    profiles,
  };
}
function importClientSave(save) {
  const raw =
    typeof save === "string" ? JSON.parse(save) : structuredClone(save);
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Choose a saved world.");
  // Rebuild heard words from the screened import log. Only the host can
  // vouch for retained shared dialogue, migration evidence and account presence.
  for (const key of [
    "loafHint",
    "placeDialogue",
    "offstageSchedule",
    "sharedMigration",
    "playerActorId",
    "controlledActors",
    "presentActors",
    "heldActors",
    "claimed",
    "present",
  ])
    delete raw[key];
  // Upgrades are per passkey, and a local save is its own passkey (#1873).
  for (const actor of Object.values(raw.actors || {})) delete actor?.upgrades;
  const world = decodeSave(raw);
  resetImportedElysiumEncounters(world, people);
  for (const actor of Object.values(world.actors || {}))
    if (actor?.upgrades) {
      actor.upgrades = actor.upgrades.filter((id) => !isArcanum(id));
      if (!actor.upgrades.length) delete actor.upgrades;
    }
  return world;
}
export function dispatchShared(request) {
  if (!request || typeof request !== "object")
    throw new Error("Choose a world operation.");
  if (request.op === "create") {
    const world =
      request.save == null
        ? enableMotives(createWorld({ opening: true }))
        : importClientSave(request.save);
    // The host derives one seed from the world ID; an imported run keeps its own.
    seedRun(world, request.seed);
    if (request.save == null && request.history === true) {
      beginHistory(world);
      settleFateCards(world);
    }
    if (!world.sharedVersion) settleHomeItems(world);
    enableShared(world);
    // The host's pick from its passkey's locked avatars (#1936).
    if (request.save == null) hideAvatar(world, request);
    // A world opened for an unlocked avatar: its belonging is out there.
    if (request.save == null && request.homecoming != null) {
      if (request.homecoming === request.hidden)
        throw new Error("Choose whose world this is.");
      homecoming(world, request.homecoming);
    }
    delete world.playerActorId;
    delete world.controlledActors;
    delete world.presentActors;
    delete world.heldActors;
    contextual(world, {
      ...request,
      actor: request.actor || "vale",
      claimed: ["vale"],
      present: ["vale"],
    });
    // Imported or upgraded resident avatars take wants at their next play.
    if (request.save == null) fillSeatWants(world);
    if (request.save == null && request.homecoming != null)
      world.actors[request.homecoming].want = null;
    validateTransition(world);
    return response(world, {
      ...view(world, request.actor || "vale"),
      initialLevel: worldLevel(world).level,
    });
  }
  if (request.op === "migrate") return migrate(request);
  const world = load(request);
  const actor = request.actor || "vale";
  if (request.op === "upgrade") {
    // Loading already moved the save onto the current rules: quest records
    // are dropped and each avatar holds one want.
    if (request.from === "full-card-world/2")
      settleHomeItems(world, world.heldActors);
    seedRun(world, request.seed);
    world.revision += 1;
    validateTransition(world);
    return response(world);
  }
  if (request.op === "level") return { ok: true, level: worldLevel(world).level };
  if (request.op === "validate") return response(world);
  // Only journaled host presence transitions call this operation, never a view.
  if (request.op === "presence") {
    validateTransition(world);
    return response(world);
  }
  if (request.op === "join") {
    if (!world.controlledActors.includes(actor))
      world.controlledActors.push(actor);
    if (!world.heldActors.includes(actor)) world.heldActors.push(actor);
    arrive(world, actor);
    if (request.progress != null) {
      const before = structuredClone(world);
      carryProgress(world.actors[actor], request.progress);
      settleFateCards(world, before);
    }
    enableShared(world);
    validateTransition(world);
    return response(world, view(world, actor));
  }
  // The host checks that the world's owner asked; the avatar starts over.
  if (request.op === "reset") {
    resetAvatar(world, actor);
    validateTransition(world);
    return response(world);
  }
  if (request.op === "hold") {
    if (
      !world.controlledActors.includes(actor) ||
      !world.presentActors.includes(actor)
    )
      throw new Error("Enter this world with your avatar first.");
    holdChoice(world, actor, request.choice);
    validateTransition(world);
    return response(world);
  }
  if (request.op === "view") {
    const seen = view(world, actor);
    settleHeldItems(world);
    return { ok: true, world: privateView(world, actor), ...seen };
  }
  if (request.op === "play") {
    if (
      !world.controlledActors.includes(actor) ||
      !world.presentActors.includes(actor)
    )
      return {
        ok: false,
        world: stored(world),
        error: "Enter this world with your avatar first.",
      };
    const candidates = request.selectedIds
      ? matchingActions(world, request.selectedIds, actor)
      : [];
    const action =
      typeof request.action === "string"
        ? { key: request.action }
        : request.action || (candidates.length === 1 ? candidates[0] : null);
    const before = world.eventSeq;
    const previousLevel = levelOf(world, actor);
    const runPlay = () =>
      play(
        world,
        action,
        request.revision ?? world.revision,
        actor,
        request.elysiumPortraits,
      );
    const result = hasPlanRankerOverride()
      ? runPlay()
      : withPlanRanker(liveSocialHook(), runPlay);
    if (!result.ok)
      return { ok: false, world: stored(world), error: result.error };
    // The voices this play named, fixed now: an enter or expire before its
    // speech must not change who may answer (a defeat's host, for one).
    result.state.speechVoices = {
      ...result.state.speechVoices,
      [actor]: speechOccasions(result.state, dialogueCast(result.state))
        .speakers,
    };
    return response(result.state, {
      scores: {
        before: previousLevel,
        player: levelOf(result.state, actor),
        world: worldLevel(result.state).level,
      },
      earnedTierArt: earnedTierArt(world, result.state),
      events: result.state.log.filter((entry) => entry.seq > before),
      ...view(result.state, actor),
    });
  }
  if (request.op === "speech") {
    if (
      !Array.isArray(request.lines) ||
      request.lines.length < 1 ||
      request.lines.length > 4
    )
      throw new Error("An exchange needs one to four lines.");
    const here = world.actors[actor].place;
    const room = request.room || here;
    const shade = aetherShade(world, actor);
    if (!places[room]) throw new Error("Choose a real room.");
    const voices = [
      ...(world.speechVoices?.[actor] ??
        speechOccasions(world, dialogueCast(world)).speakers),
      room,
    ];
    const voice = (l) => l?.actorId ?? l?.entityId;
    if (
      request.lines.some((l) => !voices.includes(voice(l))) ||
      new Set(request.lines.map(voice)).size !== request.lines.length
    )
      throw new Error("Each voice the play named speaks once.");
    if (
      (request.entries || []).some(
        (e) => !request.lines.some((l) => (l.actorId || l.entityId) === e.id),
      )
    )
      throw new Error("Keep each reflection with its saved speaker.");
    applySharedReflections(world, request.entries || []);
    const cast = shade && room === here ? dialogueCast(world).present : null;
    const lines = [];
    for (const line of request.lines) {
      const scenic = line.actorId == null && line.entityId === room;
      const speaker = scenic
        ? null
        : line.actorId ||
          (people[line.entityId] ? line.entityId : null) ||
          Object.keys(people).find((id) => people[id].name === line.speaker) ||
          (people[line.speaker] ? line.speaker : null);
      if (
        (!scenic &&
          (!speaker ||
            (speaker === shade ? here : world.actors[speaker].place) !== room ||
            // Every avatar in a shared world is present or a resident.
            (humanAvatar(speaker) &&
              !world.presentActors.includes(speaker) &&
              !residentAvatar(world, speaker)))) ||
        typeof line.text !== "string" ||
        !line.text.trim() ||
        line.text.length > 600 ||
        /[\u0000-\u001f\u007f]/u.test(line.text) ||
        !validExpression(voiced(world, speaker, profiles[speaker]), line.text)
      )
        throw new Error(
          "Each line needs a present speaker or the room, and clear text.",
        );
      const typed = Object.hasOwn(line, "elysiumName");
      if (typed && line.elysiumName !== null && !elysiumTalk(world, actor, speaker, room, world.turn))
        throw new Error("An Elysium name needs its committed Talk.");
      addLog(world, scenic ? nameOf(room) : nameOf(speaker), line.text.trim(), {
        generated: true,
        kind: scenic ? "narration" : expressionKind(voiced(world, speaker, profiles[speaker])),
        actorId: speaker,
        entityId: scenic ? room : speaker,
        locationId: room,
        ...(cast && { cast }),
        ...(typed && { elysiumName: line.elysiumName }),
      });
      const spoken = world.log.at(-1);
      if (speaker) applyTalkDisclosure(world, line.disclosed, spoken);
      lines.push(spoken);
    }
    world.revision += 1;
    validateTransition(world);
    return response(world, { lines });
  }
  // Reflections journaled after their speech (#2016). They touch only the
  // avatar's private memory, never a rules outcome.
  if (request.op === "reflect") {
    applyLaterReflections(world, request);
    world.revision += 1;
    validateTransition(world);
    return response(world);
  }
  throw new Error("Choose a supported world operation.");
}
function migrate(request) {
  const legacy = request.legacy;
  if (
    !legacy ||
    legacy.version !== 1 ||
    !["claimed", "present", "places", "holders", "uses"].every(
      (key) => Array.isArray(legacy[key]) && legacy[key].length === 8,
    )
  )
    throw new Error("This older shared world has an invalid save.");
  const world = enableShared(
    enableMotives(seedRun(createWorld(), request.seed)),
  );
  const rooms = ["pond", ...humanAvatars.map((a) => a.home.id)];
  for (const [index, avatar] of humanAvatars.entries()) {
    const p = legacy.places[index],
      holder = legacy.holders[index];
    if (
      !Number.isInteger(p) ||
      p < 0 ||
      p >= rooms.length ||
      !Number.isInteger(holder) ||
      holder < -1 ||
      holder > 16
    )
      throw new Error("This older shared world has an invalid location.");
    world.actors[avatar.id].place = rooms[p];
    if (holder >= 0)
      world.items[avatar.item.id].holder =
        holder < 8 ? humanAvatars[holder].id : rooms[holder - 8];
  }
  // The old counter measured different rules. Keep it as migration evidence;
  // the full world's clock and quest receipts start on their normal rules.
  world.sharedMigration = {
    version: 1,
    legacyTurn: legacy.turn || 0,
    uses: [...legacy.uses],
  };
  world.sharedMigration.inventoryAllowances = Object.fromEntries(
    humanAvatarIds
      .map((id) => [id, carried(world, id).length])
      .filter(([, count]) => count > 3),
  );
  world.items.lamp.lit = legacy.uses[0] % 2 === 1;
  if (world.items.lamp.lit)
    world.items.lamp.fuel = Math.max(1, world.items.lamp.fuel);
  const claimed = humanAvatarIds.filter((id, i) => legacy.claimed[i]);
  const present = humanAvatarIds.filter(
    (id, i) => legacy.present[i] && legacy.claimed[i],
  );
  contextual(world, { ...request, claimed, present });
  const legacyScenes = migrateScenes(world, request.legacyScenes || [], rooms);
  validateTransition(world);
  return response(world, { legacyScenes });
}

function migrateScenes(world, scenes, rooms) {
  if (!Array.isArray(scenes) || scenes.length > 80)
    throw new Error("Choose up to eighty saved exchanges.");
  return scenes.map((scene) => {
    if (
      !scene ||
      typeof scene.play !== "string" ||
      !scene.play.length ||
      scene.play.length > 80 ||
      !Number.isInteger(scene.room) ||
      !rooms[scene.room] ||
      !Array.isArray(scene.lines) ||
      scene.lines.length > 2 ||
      ![scene.starts_at, scene.until_at].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) ||
      scene.until_at < scene.starts_at
    )
      throw new Error("A saved exchange needs its place, words and time.");
    const room = rooms[scene.room];
    const actor = Number.isInteger(scene.actor)
      ? humanAvatars[scene.actor]?.id
      : humanAvatar(scene.actor)?.id;
    const lines = scene.lines.map((line) => {
      if (
        typeof line.speaker !== "string" ||
        line.speaker.length > 40 ||
        typeof line.text !== "string" ||
        !line.text.length ||
        line.text.length > 600 ||
        /[\u0000-\u001f\u007f]/u.test(line.text)
      )
        throw new Error("A saved line needs a speaker and clear text.");
      const speaker =
        humanAvatars.find((a) => a.name === line.speaker)?.id ||
        (line.speaker === "actor" ? actor : null);
      addLog(world, line.speaker, line.text, {
        generated: true,
        kind: speaker ? "dialogue" : "narration",
        actorId: speaker || null,
        entityId: speaker || room,
        locationId: room,
        migration: {
          play: scene.play,
          turn: scene.turn ?? null,
          starts_at: scene.starts_at,
          until_at: scene.until_at,
        },
      });
      return world.log.at(-1);
    });
    return {
      play: scene.play,
      actor: actor || null,
      room,
      turn: scene.turn ?? null,
      lines,
      starts_at: scene.starts_at,
      until_at: scene.until_at,
      error: typeof scene.error === "string" ? scene.error.slice(0, 240) : null,
      migrated: true,
    };
  });
}
