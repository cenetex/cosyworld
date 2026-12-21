import stories from "./arc-stories.json" with { type: "json" };
import { STARTER, currentActor, earnedTrust, carried, heldItem, nameOf, theName, standoffFor, humanAvatar, levelOf, arcanaCards, recordOf, tarotLevels, unlockedOf, homeOf } from "./rules.mjs";
import { MINOR_ARCANA, MINOR_RANKS, MINOR_SUITS, minorCard, minorChart, minorProgress, copiesForLevel, accomplishments, foolInscription, memoryMinor, receiptMinor } from "./rules.mjs";
import { journeyNotes } from "./journey-notes.mjs";
import { avatarImage } from "./scarves.mjs";
import { playerGraveArt, playerShadeArt } from "./player-fate-art.mjs";
import { cardLevel, levelTier, romanLevel } from "./rarity.mjs";
import { arcanumArt } from "./glimpse-card.mjs";
import { TAROT_BACK, TAROT_LOCKED_BACK, isLockedBox } from "./locked-box.mjs";
import { levelCards, minorTitle, suitHeading, playerQuestCards, questCaption, questDetail, questHeading, revealedMinor, tarotBack } from "./quest-card.mjs";
import { MAX_RESOLVE } from "./combat-beats.mjs";
import { imageUrl } from "./images.mjs";
import { coveredText } from "./speech-knowledge.mjs";
import { availableCards } from "./cards.mjs";
import { notBehindOwners, tableQuests } from "./quest-hand.mjs";
import { questCardView, questSceneView, questScreen } from "./quest-screen.mjs";

const reading = minor => minor ? { minor: { title: minor.title, suit: minor.suit } } : {};

export function characterSheet(world, { known = () => false, withheldTarot, caption = (text) => text } = {}) {
  const actor = currentActor(world), person = world.actors[actor];
  const minors = minorChart(world, actor);
  const level = levelOf(world, actor), record = recordOf(world, actor);
  const owned = new Set(unlockedOf(world, actor));
  const spread = new Map(record.spread.filter((slot, index) => index !== withheldTarot && !(slot.dream && (slot.face === "down" || slot.face === "locked"))).map((slot) => [slot.card, slot]));
  const ids = Object.keys(arcanaCards).sort((a, b) => arcanaCards[a].number - arcanaCards[b].number);
  const levels = tarotLevels(world, actor);
  const face = (id) => {
    const cardLevel = levels[id];
    return {
      id, name: nameOf(id), art: arcanumArt(id),
      ...(cardLevel > 0 ? { level: cardLevel, tier: levelTier(cardLevel) } : {}),
      ...(owned.size === ids.length ? {
        advancement: minorProgress(person.majorCounts?.[id] ?? copiesForLevel(cardLevel)),
      } : {}),
      ...(id === STARTER && person.arcana?.foolAt !== undefined
        ? { inscription: caption(foolInscription(actor, person.arcana.foolAt)) } : {}),
    };
  };
  const cards = [];
  const slots = ids.map((id) => {
    const slot = spread.get(id);
    const collected = owned.has(id) ? face(id) : null;
    if (collected) cards.push(collected);
    if (!slot) return collected ? { ...collected, state: "collected" } : { state: "unknown" };
    if (["down", "locked"].includes(slot.face))
      return { state: "locked", art: TAROT_LOCKED_BACK };
    if (!collected && !known(`tarot:${actor}:${id}`))
      return { state: "unlocked", art: TAROT_BACK };
    return { ...(collected ?? face(id)), state: slot.face === "reward" ? "reward" : "active" };
  });
  const resolve = standoffFor(world, actor)?.resolve[actor];
  const shade = playerShadeArt(world, actor), grave = playerGraveArt(world, actor);
  const label = (id, hidden) => id && known(id) ? caption(nameOf(id)) : hidden;
  const visible = (id) => known(id) && !isLockedBox(world, id);
  const readInstruction = text => coveredText(world, text, id => !visible(id));
  const tables = tableQuests(world, actor, availableCards(world).filter(known), { readInstruction })
    .filter(({ quest }) => quest && !quest.completed);
  const quests = [...levelCards(world, actor, readInstruction).filter((card) => card.index !== withheldTarot),
    ...notBehindOwners(playerQuestCards(world, actor), () => tables), ...tables.map(({ quest }) => quest)];
  function associations(place, source, item) {
    return {
      ...(source && visible(source) && { sourceId: source }),
      ...(place && known(place) && { placeId: place }),
      ...(item && world.items[item] && visible(item) && { itemId: item }),
    };
  }
  function receiptText({ kind, source, discovery, want, use }) {
    if (!source || !visible(source)) return "I completed a request.";
    if (discovery && visible(discovery))
      return `I visited ${nameOf(discovery)} and returned to ${nameOf(source)}.`;
    if (kind === "route") return `I returned to ${nameOf(source)}.`;
    const step = want?.step;
    if (use === "trade" && kind === "avatar") return `I traded with ${nameOf(source)}.`;
    if (step?.verb === "give" && step.to && visible(step.to) && world.items[want.target] && visible(want.target))
      return `I gave ${nameOf(step.to)} ${theName(want.target)}.`;
    if (kind === "avatar") return `I helped ${nameOf(source)}.`;
    if (kind === "place" && step?.verb === "lay" && step.items?.length === 1 && visible(step.items[0]))
      return `I brought ${theName(step.items[0])} to ${theName(source)}.`;
    if (kind === "item" && step?.verb === "bring" && step.at && visible(step.at))
      return `I carried ${theName(source)} to ${theName(step.at)}.`;
    if (world.items[source]) return `I carried ${theName(source)}.`;
    return `I completed a request at ${theName(source)}.`;
  }
  const postcards = accomplishments(world, actor).map(({ seq, turn, place, level, memory, receipt }) => {
    const story = stories?.[memory?.id];
    const requestItem = world.items[receipt?.source] ? receipt.source :
      receipt?.want?.step?.items?.length === 1 ? receipt.want.step.items[0] : receipt?.want?.target;
    const item = memory?.reprise ? story?.recall?.item : memory?.item ?? story?.item ?? requestItem;
    return {
      key: seq ? `${actor}:event:${seq}` : receipt.eventId,
      seq, turn, level, place: label(place, ""), text: caption(memory?.text ?? receiptText(receipt)),
      ...associations(place, memory?.source ?? receipt?.source, item),
      ...(story?.helps && { helps: story.helps.filter(visible) }),
      ...reading(memoryMinor(world, actor, memory) ?? receiptMinor(receipt)),
    };
  });
  const held = heldItem(world, actor);
  const relationships = [];
  for (const id of Object.keys(person.trust)) {
    const trust = earnedTrust(world, actor, id);
    if (trust && visible(id)) relationships.push({ id, name: caption(nameOf(id)), trust });
  }
  relationships.sort((a, b) => person.trust[b.id] - person.trust[a.id]);
  const scene = (quest) => questSceneView(world, quest, visible);
  const choiceCount = record.spread.filter((slot, index) => index !== withheldTarot && slot.choice).length;
  return {
    actor, name: nameOf(actor), title: humanAvatar(actor)?.title || "",
    portrait: grave || shade || avatarImage(world, actor), level, tier: levelTier(level),
    place: label(person.place, "Somewhere unfamiliar"),
    home: label(homeOf(actor, world), "Undiscovered"),
    condition: grave ? "Buried" : shade ? "Shade"
      : resolve !== undefined ? `Resolve ${resolve} of ${MAX_RESOLVE}`
      : person.sleeping || person.awake === false ? "Resting" : "Awake",
    visited: new Set((person.visited || []).filter(known)).size,
    items: carried(world, actor).map(id => {
      if (!visible(id)) return { name: "An unrevealed item" };
      const { lit, fuelRooms } = world.items[id];
      return { id, name: caption(nameOf(id)), level: cardLevel(world, id), held: id === held, lit, fuelRooms };
    }),
    relationships, journal: journeyNotes(world, actor, quests, visible, caption),
    total: slots.length,
    cards, slots, accomplishments: postcards, minors,
    minorLevels: Object.fromEntries(Object.keys(minors).map(id => [id, minorProgress(person.minorCounts?.[id] ?? 1)])),
    progress: withheldTarot === undefined && choiceCount > 1
      ? `Choose 1 of ${choiceCount} tarot cards — the others return to the deck`
      : withheldTarot === undefined && record.need.length
        ? `${record.done.filter((id) => record.need.includes(id)).length} of ${record.need.length} required cards collected`
        : "",
    quests: quests.map((quest) => ({
      key: quest.key,
      ...reading(revealedMinor(quest, visible)),
      ...(quest.phase ? { detail: caption(questDetail(quest, visible)) } : {}),
      picture: quest.layers || (quest.kind === "arcanum" && !known(quest.key) && !owned.has(quest.target))
        ? { kind: "arcanum", art: tarotBack(quest.face, quest.dream) }
        : questCardView(quest, scene, visible),
      heading: quest.offer ? label(quest.offer, "A request")
        : quest.choice ? questHeading(quest)
        : quest.turnable ? "Turn over a tarot card"
        : quest.face === "down" ? "Unlock a tarot card"
        : quest.face === "locked" ? "New tarot quest"
        : quest.face === "reward" ? "Ready to collect"
        : questHeading(quest) || "Quest",
      words: quest.face === "reward" && !known(quest.key) &&
        !owned.has(quest.target)
        ? ""
        : caption(questCaption(quest, !known(quest.target), null, known)),
    })),
  };
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const nextGrade = ({ level, progress, needed }) =>
  needed ? `${progress} / ${needed} to Level ${romanLevel(level + 1)}` : "Max level";

function levelMeter(info) {
  const meter = element("progress", "minor-meter");
  meter.max = info.needed || 1;
  meter.value = info.needed ? info.progress : 1;
  meter.setAttribute("aria-label", nextGrade(info));
  return [meter, element("span", "sheet-count", nextGrade(info))];
}

function minorCollection({ minors, minorLevels }, reading) {
  const section = element("section", "sheet-section sheet-minors");
  section.setAttribute("aria-label", "The Minor Arcana");
  const heading = element("div", "sheet-heading");
  heading.append(element("h3", "", "The Minor Arcana"),
    element("span", "sheet-count", `${Object.keys(minors).length} / ${MINOR_ARCANA.length}`));
  const table = element("table", "minor-chart");
  table.setAttribute("aria-label", "Discovered cards by suit and rank");
  const ranks = table.createTHead().insertRow();
  ranks.append(element("td"));
  for (const [index, rank] of MINOR_RANKS.entries()) {
    const label = element("th", "", index > 0 && index < 10 ? index + 1 : rank === "Knight" ? "Kn" : rank[0]);
    label.scope = "col";
    label.setAttribute("aria-label", rank);
    ranks.append(label);
  }
  const body = table.createTBody(), detail = element("div", "minor-reading");
  detail.setAttribute("aria-live", "polite");
  let latest, selected;
  for (const suit of MINOR_SUITS) {
    const row = body.insertRow(), label = element("th", "", suit);
    label.title = minorCard(suit, "Ace").reason;
    label.scope = "row";
    label.dataset.suit = suit.toLowerCase();
    row.append(label);
    for (const rank of MINOR_RANKS) {
      const cell = row.insertCell(), card = minorCard(suit, rank), turn = minors[card.id];
      if (turn === undefined) {
        cell.setAttribute("aria-label", "Undiscovered");
        continue;
      }
      const tile = element("button", "minor-title");
      const { level, tier, copies } = minorLevels[card.id];
      const grade = `Level ${romanLevel(level)} · ${tier.label}`;
      const next = nextGrade(minorLevels[card.id]);
      tile.type = "button";
      tile.dataset.suit = label.dataset.suit;
      tile.dataset.tier = tier.id;
      tile.style.setProperty("--tier-color", tier.color);
      tile.setAttribute("aria-label", card.title);
      tile.setAttribute("aria-description", `${grade}. ${next}.`);
      tile.append(element("span", "minor-level", String(level)));
      tile.setAttribute("aria-pressed", "false");
      tile.dataset.minor = card.id;
      tile.onclick = (event) => {
        selected?.setAttribute("aria-pressed", "false");
        selected = tile;
        tile.setAttribute("aria-pressed", "true");
        detail.style.setProperty("--tier-color", tier.color);
        detail.replaceChildren(minorTitle(card), element("span", "minor-grade", grade),
          ...levelMeter(minorLevels[card.id]), element("p", "", card.prompt),
          element("span", "sheet-count", `${card.reason} · ${card.beat} · First seen on turn ${turn}`),
          element("span", "sheet-count", `${copies} collected`));
        if (event) detail.scrollIntoView({ block: "nearest" });
      };
      cell.append(tile);
      if (card.id === reading) selected = tile;
      if (!latest || turn >= latest.turn) latest = { turn, tile };
    }
  }
  if (latest) (selected ?? latest.tile).onclick();
  else detail.append(element("p", "", "Your first card will appear here as you play."));
  section.append(heading, table, detail);
  return section;
}

function identity(sheet, landscape) {
  const hero = element("div", "sheet-identity");
  if (landscape) {
    const scene = element("img", "sheet-landscape");
    scene.src = landscape;
    scene.alt = "";
    hero.append(scene);
  }
  const portrait = element("img", "sheet-portrait");
  portrait.src = imageUrl(sheet.portrait, "card");
  portrait.alt = "";
  const identity = element("div");
  const level = element("p", "sheet-level", `Level ${sheet.level ? romanLevel(sheet.level) : "0"} · ${sheet.tier.label}`);
  level.style.color = sheet.tier.color;
  identity.append(level, element("h3", "sheet-name", sheet.name),
    element("p", "sheet-title", sheet.title), element("p", "sheet-note", sheet.place));
  hero.append(portrait, identity);
  const facts = element("dl", "sheet-facts");
  for (const [label, value] of [["Condition", sheet.condition], ["Places visited", sheet.visited], ["Home", sheet.home]]) {
    const fact = element("div");
    fact.append(element("dt", "", label), element("dd", "", String(value)));
    facts.append(fact);
  }
  hero.append(facts);
  return hero;
}

function profileSection(sheet, persona, dreams, questArt) {
  const profile = element("div", "sheet-profile");
  if (persona) profile.append(persona);
  for (const [heading, role, cards, empty] of [
    ["Relationships", "Relationships", sheet.relationships, "None yet."],
    ["Items", "Experience", sheet.items, "Empty hands."],
  ]) {
    const section = element("section", "sheet-section");
    section.setAttribute("aria-label", heading);
    section.append(suitHeading(element("h3", "", heading), role));
    const row = cards.length ? element("div") : element("p", "sheet-note", empty);
    if (cards.length) {
      row.dataset.profileCards = "";
      row.append(...cards.map(questArt.profileCard));
    }
    section.append(row);
    profile.append(section);
  }
  profile.append(dreams);
  return profile;
}

function tarotCollection(sheet, inspecting) {
  const tarot = element("section", "sheet-section");
  tarot.setAttribute("aria-label", "Tarot collection");
  const heading = element("div", "sheet-heading");
  heading.append(element("h3", "", "Tarot collection"),
    element("span", "sheet-count", `${sheet.cards.length} / ${sheet.total}`));
  tarot.append(heading);
  const deck = element("div", "sheet-deck");
  const detail = element("div", "sheet-reading");
  detail.setAttribute("aria-live", "polite");
  let active;
  function inspect(tile, card, words) {
    active?.setAttribute("aria-expanded", "false");
    detail.replaceChildren();
    active = tile === active ? null : tile;
    if (!active) return;
    active.setAttribute("aria-expanded", "true");
    const art = element("img");
    art.src = card.art;
    art.alt = card.name;
    const copy = element("div");
    copy.append(element("h4", "", card.name), element("p", "sheet-note", words));
    if (card.advancement) {
      copy.style.setProperty("--tier-color", card.tier.color);
      copy.append(...levelMeter(card.advancement));
    }
    if (card.inscription) copy.append(element("p", "", card.inscription));
    detail.append(art, copy);
  }
  const started = sheet.slots.some(card => card.state !== "unknown");
  for (const card of started ? sheet.slots : []) {
    const tile = element(card.id ? "button" : "div", "sheet-tarot");
    tile.dataset.tarotState = card.state;
    if (card.id) {
      tile.type = "button";
      tile.dataset.tarot = card.id;
      if (card.level) {
        tile.dataset.level = String(card.level);
        tile.dataset.levelRoman = romanLevel(card.level);
        tile.dataset.tier = card.tier.id;
        tile.style.setProperty("--tier-color", card.tier.color);
      }
      const rank = card.level ? ` · Level ${romanLevel(card.level)}` : "";
      const status = card.state === "reward" ? "Ready to collect" : card.state === "active" ? "In spread" :
        card.advancement ? `${card.advancement.copies} collected` : "Collected";
      const words = status + rank + (card.tier ? ` · ${card.tier.label}` : "");
      tile.setAttribute("aria-label", `View ${card.name}`);
      tile.setAttribute("aria-description", card.advancement ? `${words}. ${nextGrade(card.advancement)}.` : words);
      tile.setAttribute("aria-expanded", "false");
      tile.onclick = () => {
        inspect(tile, card, words);
        if (active) detail.scrollIntoView({ block: "nearest" });
      };
      if (inspecting === card.id) inspect(tile, card, words);
    } else if (card.art) {
      tile.setAttribute("role", "img");
      tile.setAttribute("aria-label", card.state === "locked" ? "Locked tarot card" : "Unlocked tarot card");
    } else {
      tile.setAttribute("aria-hidden", "true");
      tile.textContent = "?";
    }
    if (card.art) {
      const art = element("img");
      art.alt = "";
      art.loading = "lazy";
      art.src = imageUrl(card.art, "card");
      tile.append(art);
    }
    deck.append(tile);
  }
  if (started) tarot.append(deck, detail);
  return tarot;
}

function currentQuests(sheet, questArt) {
  const quests = element("section", "sheet-section");
  quests.setAttribute("aria-label", "Current quests");
  if (sheet.progress) quests.append(element("p", "sheet-note", sheet.progress));
  if (!sheet.quests.length) quests.append(element("p", "sheet-note", "No active quests."));
  if (sheet.quests.length) {
    const grid = element("ul", "sheet-quests");
    for (const quest of sheet.quests) {
      const card = element("li", "sheet-quest");
      const picture = questScreen(quest.picture, questArt);
      picture.setAttribute("aria-hidden", "true");
      card.append(picture);
      if (quest.minor) card.append(minorTitle(quest.minor));
      if (!quest.words || !["Request", "A request"].includes(quest.heading))
        card.append(element("h4", "", quest.heading));
      if (quest.words) card.append(element("p", "", quest.words));
      if (quest.detail) card.append(element("p", "sheet-note", quest.detail));
      grid.append(card);
    }
    quests.append(grid);
  }
  return quests;
}

function journal(sheet, previous) {
  const book = element("section", "sheet-section sheet-journal");
  book.setAttribute("aria-label", "Journey journal");
  book.append(element("h3", "", "Journey journal"));
  for (const [title, rows] of sheet.journal) {
    const chapter = element("details");
    chapter.dataset.chapter = title;
    chapter.open = !!previous?.querySelector(`[data-chapter="${title}"]`)?.open;
    const heading = element("summary", "", title);
    heading.append(element("span", "sheet-count", String(rows.length)));
    const list = element("dl");
    for (const [name, text] of rows) list.append(element("dt", "", name), element("dd", "", text));
    chapter.append(heading, list);
    book.append(chapter);
  }
  return book;
}

export function renderCharacterSheet(box, sheet, { questArt, landscape, persona, dreams, memories }) {
  const previous = box.firstElementChild?.dataset.actor === sheet.actor ? box.firstElementChild : null;
  const focused = previous?.contains(document.activeElement) ? document.activeElement : null;
  const reading = previous?.querySelector('[data-minor][aria-pressed="true"]')?.dataset.minor;
  const inspecting = previous?.querySelector('[data-tarot][aria-expanded="true"]')?.dataset.tarot;
  const scroll = previous ? box.scrollTop : 0;
  const root = element("section", "character-sheet");
  root.dataset.actor = sheet.actor;
  root.setAttribute("aria-label", `${sheet.name}'s character sheet`);
  const postcard = previous?.querySelector("[data-postcard]")?.dataset.postcard;
  const story = element("div", "sheet-story");
  story.append(currentQuests(sheet, questArt));
  if (sheet.journal?.length) story.append(journal(sheet, previous));
  story.append(memories(postcard));
  root.append(identity(sheet, landscape), profileSection(sheet, persona, dreams, questArt), story,
    tarotCollection(sheet, inspecting), minorCollection(sheet, reading));
  box.replaceChildren(root);
  box.scrollTop = scroll;
  if (focused) {
    const next = [...root.querySelectorAll("button, summary")].find(el =>
      focused.dataset.tarot ? el.dataset.tarot === focused.dataset.tarot :
      focused.dataset.minor ? el.dataset.minor === focused.dataset.minor :
      el.tagName === focused.tagName && el.textContent === focused.textContent);
    const target = next ?? (focused.closest(".postcard") && root.querySelector(".postcard"));
    target?.focus({ preventScroll: true });
  }
}
