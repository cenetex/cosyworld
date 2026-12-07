#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PACKS_PATH = "v2/card-game/packs.json";
const LEGACY_PATH = "v2/card-game/legacy-saves.mjs";

function collectPackSurface(pack) {
  const receipts = new Set();
  const flags = new Set();
  const choices = new Map();
  for (const choice of pack.choices || []) {
    if (choice?.id) receipts.add(choice.id);
    for (const effect of choice?.effects || []) {
      if (effect?.kind === "set_flag" && effect.key) flags.add(effect.key);
      if (effect?.kind === "choose" && effect.key) {
        if (!choices.has(effect.key)) choices.set(effect.key, new Set());
        choices.get(effect.key).add(String(effect.value));
      }
    }
  }
  const places = new Map();
  for (const [id, place] of Object.entries(pack.places || {})) {
    places.set(id, {
      retired: place?.retired === true,
      hasFoldTarget:
        (Array.isArray(place?.road) && place.road.length === 2) ||
        (Array.isArray(place?.exits) && place.exits.length >= 1),
    });
  }
  return {
    id: pack.id,
    revision: Number(pack.revision ?? 0),
    receipts,
    flags,
    choices,
    places,
  };
}

function mentionsId(source, id) {
  return source.includes(`"${id}"`) || source.includes(`'${id}'`);
}

function hasGenericChoiceReconciler(source) {
  return /Object\.keys\(state\.choices\)/.test(source);
}

function hasGenericFlagReconciler(source) {
  return (
    /e\.kind === "set_flag"\)\s*\.map\(\(e\) => e\.key\)/.test(source) &&
    /for \(const key of Object\.keys\(state\.flags\)\)\s*if \(!written\.has\(key\)\) delete state\.flags\[key\]/.test(
      source,
    )
  );
}

function setsFlagOutsideChoices(pack, key) {
  const walk = (node, inChoices) => {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some((n) => walk(n, inChoices));
    if (!inChoices && node.kind === "set_flag" && node.key === key) return true;
    return Object.entries(node).some(([k, v]) => walk(v, false));
  };
  return Object.entries(pack).some(
    ([k, v]) => k !== "choices" && walk(v, false),
  );
}

export function checkPackSaveSafety(baseDoc, headDoc, legacySource = "") {
  const errors = [];
  const headById = new Map((headDoc?.packs || []).map((p) => [p.id, p]));
  const genericChoiceClean = hasGenericChoiceReconciler(legacySource);
  const genericFlagClean = hasGenericFlagReconciler(legacySource);

  for (const rawBase of baseDoc?.packs || []) {
    const rawHead = headById.get(rawBase.id);
    if (!rawHead) {
      errors.push(
        `pack '${rawBase.id}' was removed with no save reconciler path`,
      );
      continue;
    }
    const base = collectPackSurface(rawBase);
    const head = collectPackSurface(rawHead);
    const bumped = head.revision > base.revision;

    for (const id of base.receipts) {
      if (!head.receipts.has(id) && !bumped) {
        errors.push(
          `pack '${base.id}' removed receipt '${id}' without bumping revision (still ${head.revision})`,
        );
      }
    }

    for (const flag of base.flags) {
      if (!head.flags.has(flag)) {
        if (!bumped) {
          errors.push(
            `pack '${base.id}' removed flag '${flag}' without bumping revision (still ${head.revision})`,
          );
        } else if (setsFlagOutsideChoices(rawHead, flag)) {
          errors.push(
            `pack '${base.id}' removed flag '${flag}' from choices but still sets it elsewhere; the reconciler in ${LEGACY_PATH} would delete it`,
          );
        } else if (!genericFlagClean && !mentionsId(legacySource, flag)) {
          errors.push(
            `pack '${base.id}' removed flag '${flag}' with no reconciler path in ${LEGACY_PATH}`,
          );
        }
      }
    }

    for (const [key, baseValues] of base.choices) {
      const headValues = head.choices.get(key);
      if (!headValues) {
        if (!bumped) {
          errors.push(
            `pack '${base.id}' removed choice '${key}' without bumping revision (still ${head.revision})`,
          );
        } else if (!genericChoiceClean && !mentionsId(legacySource, key)) {
          errors.push(
            `pack '${base.id}' removed choice '${key}' with no reconciler path in ${LEGACY_PATH}`,
          );
        }
        continue;
      }
      for (const value of baseValues) {
        if (!headValues.has(value)) {
          if (!bumped) {
            errors.push(
              `pack '${base.id}' removed choice value '${key}=${value}' without bumping revision (still ${head.revision})`,
            );
          } else if (!genericChoiceClean && !mentionsId(legacySource, key)) {
            errors.push(
              `pack '${base.id}' removed choice value '${key}=${value}' with no reconciler path in ${LEGACY_PATH}`,
            );
          }
        }
      }
    }

    for (const [placeId, oldPlace] of base.places) {
      const newPlace = head.places.get(placeId);
      if (!newPlace) {
        if (!bumped) {
          errors.push(
            `pack '${base.id}' removed place '${placeId}' without bumping revision (still ${head.revision})`,
          );
        } else if (!mentionsId(legacySource, placeId)) {
          errors.push(
            `pack '${base.id}' removed place '${placeId}' with no reconciler path (keep it with retired: true or migrate it in ${LEGACY_PATH})`,
          );
        }
        continue;
      }
      if (!oldPlace.retired && newPlace.retired) {
        if (!bumped) {
          errors.push(
            `pack '${base.id}' retired place '${placeId}' without bumping revision (still ${head.revision})`,
          );
        }
        if (!newPlace.hasFoldTarget) {
          errors.push(
            `pack '${base.id}' retired place '${placeId}' with no fold target (road or exits) for canonicalPlace`,
          );
        }
      }
    }
  }

  return errors;
}

function option(args, name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}

function gitShow(ref, filePath) {
  return execFileSync("git", ["show", `${ref}:${filePath}`], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

function resolveBase(base, head) {
  try {
    return execFileSync("git", ["merge-base", base, head || "HEAD"], {
      encoding: "utf8",
    }).trim();
  } catch {
    return base;
  }
}

function main(args) {
  const base = option(args, "--base", "origin/main");
  const head = option(args, "--head", null);
  const compareBase = resolveBase(base, head);
  let baseText;
  try {
    baseText = gitShow(compareBase, PACKS_PATH);
  } catch (error) {
    console.error(`[save-safety] could not read ${compareBase}:${PACKS_PATH}: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  const headText = head ? gitShow(head, PACKS_PATH) : readFileSync(PACKS_PATH, "utf8");
  if (baseText === headText) {
    console.log("[save-safety] ok: packs.json unchanged");
    return;
  }
  const legacySource = head ? gitShow(head, LEGACY_PATH) : readFileSync(LEGACY_PATH, "utf8");
  const errors = checkPackSaveSafety(
    JSON.parse(baseText),
    JSON.parse(headText),
    legacySource,
  );
  if (!errors.length) {
    console.log("[save-safety] ok: all pack removals have revision bumps and reconciler paths");
    return;
  }
  for (const err of errors) console.error(`[save-safety] ${err}`);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
