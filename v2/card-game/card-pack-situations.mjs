import { ITEM_IDENTITY_FIELDS, itemTypeProblem } from "./rules.mjs";
import { expandWars } from "./rules.mjs";

const CATALOG = "00-encounters.json";
const isRecord = (value) =>
  value && typeof value === "object" && !Array.isArray(value);
const hasOnly = (value, keys) =>
  isRecord(value) && Object.keys(value).every((key) => keys.includes(key));
const isId = (value) =>
  typeof value === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(value);
const isText = (value) => typeof value === "string" && value.trim().length > 0;

function encounterChoices(catalog, file) {
  if (
    !hasOnly(catalog, ["insertBefore", "stemPrefix", "encounters"]) ||
    !isId(catalog.insertBefore) ||
    !/^[a-z][a-z0-9-]{0,40}-$/.test(catalog.stemPrefix ?? "") ||
    !isRecord(catalog.encounters) ||
    !Object.keys(catalog.encounters).length
  )
    throw new Error(
      `${file}: the encounter catalog needs insertBefore and encounters`,
    );
  return Object.entries(catalog.encounters).flatMap(([workId, scene]) => {
    const talk = scene?.on === "talk";
    const intro = scene?.intro;
    if (
      !isId(workId) ||
      !hasOnly(scene, ["stem", "at", "opening", "outcomes", "on", "recap", "item", "requires", "first", "second", "intro"]) ||
      (intro !== undefined &&
        (!hasOnly(intro, ["item", "on", "offer", "done", "credit"]) || !isId(intro.item) ||
          (intro.credit !== undefined && !isId(intro.credit)) ||
          !["drop", "give"].includes(intro.on) || !isText(intro.offer) || !isText(intro.done))) ||
      (scene.first !== undefined && !isId(scene.first)) ||
      (scene.second !== undefined && !isId(scene.second)) ||
      (scene.requires !== undefined && (!Array.isArray(scene.requires) || !scene.requires.length)) ||
      (scene.item !== undefined && (talk || !isId(scene.item))) ||
      (scene.recap !== undefined &&
        !(isRecord(scene.recap) &&
          Object.entries(scene.recap).every(
            ([id, line]) => isId(id) && isText(line),
          ))) ||
      (scene.on !== undefined && !talk) ||
      (scene.stem !== undefined && !isId(scene.stem)) ||
      !isId(scene.at) ||
      !isText(scene.opening) ||
      !Array.isArray(scene.outcomes) ||
      scene.outcomes.length !== 2 ||
      !scene.outcomes.every(
        (entry) =>
          hasOnly(entry, talk ? ["text"] : ["text", "spend"]) &&
          isText(entry.text) &&
          (entry.spend === undefined || entry.spend === true),
      ) ||
      scene.outcomes[0].text === scene.outcomes[1].text
    )
      throw new Error(`${file}: invalid encounter ${workId}`);

    const stem = `${catalog.stemPrefix}${scene.stem ?? workId}`;
    const at = scene.at;
    const item = scene.item ?? `${stem}-object`;
    const heard = { kind: "flag", key: `${stem}-heard`, value: true };
    const outcome = `${stem}-outcome`;
    const first = scene.first ?? `${stem}-first`;
    const hear = {
      id: `${stem}-hear`,
      subject: first,
      at,
      workId,
      text: scene.opening,
      on: "talk",
      requires: [],
      effects: [{ kind: "set_flag", key: heard.key, value: true }],
      recap: {
        answers: [`${stem}-first-answer`, `${stem}-second-answer`],
        ...(scene.recap && { lines: scene.recap }),
      },
    };
    const answers = ["first", "second"].map((answer, index) => {
      const { text, spend } = scene.outcomes[index];
      const commit = { kind: "choose", key: outcome, value: answer };
      const custody = spend
        ? { kind: "retire_item", item, ...(!scene.item && { forGood: true }) }
        : { kind: "place_item", item, place: at };
      return {
        id: `${stem}-${answer}-answer`,
        subject: answer === "first" ? first : answer === "second" && scene.second ? scene.second : `${stem}-${answer}`,
        at,
        workId,
        on: talk ? "talk" : "give",
        humanOnly: true,
        text,
        requires: [
          heard,
          ...(scene.requires ?? []),
          ...(talk ? [] : [{ kind: "holding", item, role: "actor" }]),
          { kind: "choice_unset", key: outcome },
        ],
        effects: talk ? [commit] : [commit, custody],
      };
    });
    if (!intro) return [hear, ...answers];
    const requested = { kind: "flag", key: `${stem}-request-heard`, value: true };
    const pending = { ...heard, value: false };
    const offer = {
      ...hear,
      id: `${stem}-offer`,
      text: intro.offer,
      humanOnly: true,
      requires: [{ kind: "any", conditions: [pending, {
        kind: "not", condition: { kind: "choice_unset", key: outcome },
      }] }],
      effects: [
        { kind: "set_flag", key: requested.key, value: true },
        { kind: "request_item", item: intro.item,
          ...(intro.on === "drop" && { finish: heard.key }) },
      ],
    };
    const done = {
      id: `${stem}-introduction`, subject: first, at, workId,
      on: intro.on, humanOnly: true, text: intro.done,
      ...(intro.on === "give" && { trade: true }),
      requires: [requested, pending, { kind: "holding", item: intro.item, role: "actor" }],
      effects: [
        ...hear.effects,
        ...(intro.on === "give" ? [{ kind: "place_item", item: intro.item, place: at }] : []),
      ],
    };
    const credit = intro.credit && {
      id: `${stem}-thank`, subject: first, at, workId,
      on: "talk", humanOnly: true, text: intro.done,
      requires: [pending, { kind: "receipt", choiceId: intro.credit }],
      effects: hear.effects,
    };
    // Keep the original opening receipt as proof of access in older saves.
    return [{ ...hear, archived: true }, ...(credit ? [credit] : []), offer, done, ...answers];
  });
}

function validateSidecar(sidecar, file) {
  if (
    !hasOnly(sidecar, [
      "items",
      "choices",
      "places",
      "outcomeItems",
      "supplies",
    ])
  )
    throw new Error(
      `${file}: expected items, choices, places, outcomeItems or supplies`,
    );
  for (const field of ["items", "places", "outcomeItems", "supplies"])
    if (sidecar[field] !== undefined && !isRecord(sidecar[field]))
      throw new Error(`${file}: ${field} must be an object`);
  if (sidecar.choices !== undefined && !Array.isArray(sidecar.choices))
    throw new Error(`${file}: choices must be an array`);
}

function expandItemTypes(pack) {
  const typed = Object.entries(pack.items ?? {}).filter(
    ([, item]) => item?.type !== undefined,
  );
  if (!typed.length) return pack;
  const items = { ...pack.items };
  for (const [id, item] of typed) {
    const problem = itemTypeProblem(pack.items, id, { thin: true });
    if (problem) throw new Error(`${pack.id}: ${problem}`);
    const canonical = items[item.type];
    const stock = { ...item };
    for (const field of ITEM_IDENTITY_FIELDS)
      if (canonical[field] !== undefined && !(field === "name" && item.name)) stock[field] = canonical[field];
    items[id] = stock;
  }
  return { ...pack, items };
}

/** Compile authored situations into the same native pack data as the base. */
export function compilePackSituations(source, sidecars) {
  if (!sidecars.size) return expandItemTypes(expandWars(source));
  let pack = structuredClone(source);
  const knownChoices = new Map(
    (pack.choices ?? []).map((choice) => [choice.id, choice]),
  );
  const placeBackdrops = new Map(),
    supplies = [],
    settlingTalks = [];
  const release = (kind, id) => {
    const ids = pack.release?.[kind];
    if (Array.isArray(ids) && !ids.includes(id)) ids.push(id);
  };
  const addItem = (id, item, file) => {
    if (!isId(id) || !isRecord(item))
      throw new Error(`${file}: invalid item ${id}`);
    pack.items ??= {};
    if (Object.hasOwn(pack.items, id))
      throw new Error(`${file}: duplicate item ${id}`);
    pack.items[id] = item;
    release("items", id);
  };
  const addChoice = (choice, file) => {
    if (!isRecord(choice) || !isId(choice.id))
      throw new Error(`${file}: invalid choice ${choice?.id}`);
    if (knownChoices.has(choice.id))
      throw new Error(`${file}: duplicate choice ${choice.id}`);
    knownChoices.set(choice.id, choice);
    release("choices", choice.id);
  };
  const addOutcomeItem = (choice, item, file) => {
    const effects = knownChoices.get(choice)?.effects;
    const changes = Array.isArray(effects)
      ? effects.filter((effect) => effect?.kind === "choose")
      : [];
    if (
      !isRecord(item) ||
      (item.requires !== undefined && !Array.isArray(item.requires)) ||
      changes.length !== 1 ||
      !isId(changes[0].key) ||
      !isId(changes[0].value)
    )
      throw new Error(
        `${file}: outcome item needs a choice with one outcome (${choice})`,
      );
    const { id, requires = [], ...native } = item;
    const [{ key, value }] = changes;
    addItem(
      id,
      { ...native, requires: [...requires, { kind: "choice", key, value }] },
      file,
    );
  };

  for (const file of [...sidecars.keys()].sort()) {
    const sidecar = sidecars.get(file);
    if (file.split(/[/\\]/u).at(-1) === CATALOG) {
      const choices = encounterChoices(sidecar, file);
      const at = pack.choices?.findIndex(
        ({ id }) => id === sidecar.insertBefore,
      );
      if (at === undefined || at < 0)
        throw new Error(`${file}: no choice named ${sidecar.insertBefore}`);
      for (const choice of choices) addChoice(choice, file);
      // A Talk that settles a scene comes after every other Talk of its speaker.
      const settles = (c) => c.on === "talk" && c.effects.some((e) => e.kind === "choose");
      pack.choices.splice(at, 0, ...choices.filter((c) => !settles(c)));
      settlingTalks.push(...choices.filter(settles));
      continue;
    }
    validateSidecar(sidecar, file);
    for (const [id, item] of Object.entries(sidecar.items ?? {}))
      addItem(id, item, file);
    for (const choice of sidecar.choices ?? []) {
      addChoice(choice, file);
      (pack.choices ??= []).push(choice);
    }
    for (const [id, place] of Object.entries(sidecar.places ?? {})) {
      if (
        !Object.hasOwn(pack.places ?? {}, id) ||
        !hasOnly(place, ["backdrops"]) ||
        (place.backdrops !== undefined && !Array.isArray(place.backdrops))
      )
        throw new Error(`${file}: invalid backdrop patch for ${id}`);
      if (!place.backdrops?.length) continue;
      placeBackdrops.set(id, [
        ...(placeBackdrops.get(id) ?? []),
        ...place.backdrops,
      ]);
      release("places", id);
    }
    for (const [choice, item] of Object.entries(sidecar.outcomeItems ?? {}))
      addOutcomeItem(choice, item, file);
    for (const [id, supply] of Object.entries(sidecar.supplies ?? {}))
      supplies.push({ id, supply, file });
  }
  // The renderer selects the first matching backdrop. Start with sidecar variants.
  for (const [id, variants] of placeBackdrops)
    pack.places[id].backdrops = [
      ...variants,
      ...(pack.places[id].backdrops ?? []),
    ];
  pack = expandItemTypes(expandWars(pack));
  pack.choices.push(...settlingTalks);
  for (const { id, supply, file } of supplies) {
    if (
      !hasOnly(supply, ["item", "at", "requires"]) ||
      !isId(supply.item) ||
      !isId(supply.at) ||
      !Array.isArray(supply.requires) ||
      !supply.requires.length ||
      !Object.hasOwn(pack.items ?? {}, supply.item) ||
      !Object.hasOwn(pack.places ?? {}, supply.at)
    )
      throw new Error(
        `${file}: supply ${id} needs a local item, place and conditions`,
      );
    const { item, at, requires } = supply;
    const name = pack.items[item]?.name,
      place = pack.places[at]?.name;
    if (!isText(name) || !isText(place))
      throw new Error(`${file}: supply ${id} needs a named item and place`);
    const choice = {
      id,
      at,
      subject: at,
      on: "wait",
      humanOnly: true,
      text: `${name} is set out at ${place}.`,
      requires,
      effects: [{ kind: "drop_item", item }],
    };
    addChoice(choice, file);
    (pack.choices ??= []).push(choice);
  }
  return pack;
}
