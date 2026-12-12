// The pack opening (pack-opening.mjs). Arriving at a place with three or more
// cards not yet turned, they lie in the hand as ONE face-down stack. Tapping
// it raises the hand and the cards rise into the row, still face down, a
// Rare or better showing only a rim glow. With nothing chosen but the held
// item, the one button is the whole descriptor (New cards unlocked, Tap to
// reveal all), on arrival too; choosing a card puts it away. A chosen
// face-down card shows its own Reveal. Reveal all turns the rest commons
// first; a tap finishes the run; All cards revealed, Tap to continue settles
// them back into the hand. A
// locked box fans out for inspection and stays locked. Nothing is named before
// it is turned. At 390 and 1440 px, and with reduced motion.
//
//   node v2/scripts/smoke-card-pack-opening.mjs [screenshot-dir]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { availableCards, cardPlay, unmet } from "../card-game/cards.mjs";
import { heldItem } from "../card-game/held-item.mjs";
import { isLockedBox } from "../card-game/locked-box.mjs";
import { levelTier } from "../card-game/level-tiers.mjs";
import { REVEAL_ALL_OVER } from "../card-game/pack-opening.mjs";
import { cardLevel } from "../card-game/rarity.mjs";
import { tableQuests } from "../card-game/quest-hand.mjs";
import { TRAVEL_MS, travelFrames } from "../card-game/card-travel.mjs";
import {
  createWorld,
  encodeSave,
  legalActions,
  nameOf,
  people,
  places,
  play,
  things,
} from "../card-game/world.mjs";
import { createPipWorld } from "../card-game/pip-landing.mjs";
import { deck } from "../card-game/world/arcana.mjs";
import {
  clearSelection,
  focusedHandCard,
  holdItem,
  labelProblems,
  readyActionButton,
  selectCard,
  settleHand,
  tapCard,
  unreachableCards,
} from "./card-browser-helpers.mjs";

const shots = process.argv[2]
  ? new URL(`file://${process.argv[2].replace(/\/?$/u, "/")}`)
  : null;
if (shots) await mkdir(shots, { recursive: true });

// The place that deals the most cards, with one locked box and a Rare or better
// among them when one does. Counted now, from the rules, not named.
function chooseScenario() {
  let best = null;
  for (const place of Object.keys(places)) {
    let world;
    try {
      world = createWorld({ opening: false, seed: 7 });
      world.actors.vale.place = place;
    } catch {
      continue;
    }
    let here;
    try {
      here = availableCards(world).filter(
        (id) => id !== "vale" && !id.startsWith("quest:") && !unmet(world, id),
      );
    } catch {
      continue;
    }
    const boxes = here.filter((id) => isLockedBox(world, id)).length,
      rare = here.filter(
        (id) => !id.startsWith("quest:") && !isLockedBox(world, id) && levelTier(cardLevel(world, id)).rank >= 2,
      ).length;
    if (boxes > 1) continue;
    const score = here.length + (boxes ? 3 : 0) + (rare ? 3 : 0);
    if (!best || score > best.score) best = { place, score, here, world, boxes, rare };
  }
  assert.ok(best && best.here.length >= 4, "a place deals four or more cards");
  return best;
}
const scenario = chooseScenario();
console.log(
  `scenario: ${scenario.place}, ${scenario.here.length} cards, ${scenario.boxes} locked, ${scenario.rare} rare or better`,
);

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
});

async function openTable(
  width,
  motion,
  { covered, tag, place = scenario.place, world: given = null, controlTime = false },
) {
  const key = `cosyworld.reflected-shore.v1.${tag}`;
  const everything = [
    ...Object.keys(people),
    ...Object.keys(things),
    ...Object.keys(places),
  ];
  const world = given ?? createWorld({ opening: false, seed: 7 });
  if (!given) world.actors.vale.place = place;
  const page = await browser.newPage({
    viewport: { width, height: width < 600 ? 844 : 900 },
    reducedMotion: motion,
  });
  if (controlTime) await page.clock.install();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(
    ({ key, save, seen, covered }) => {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, save);
        localStorage.setItem(`${key}.seen`, JSON.stringify(seen));
        localStorage.setItem(`${key}.seen.covered`, JSON.stringify(covered));
      }
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", JSON.stringify({ enabled: false }));
    },
    {
      key,
      save: encodeSave(world),
      seen: everything.filter((id) => !covered.includes(id)),
      covered,
    },
  );
  await page.route("**/card-game/text", (route) => {
    const input = route.request().postDataJSON();
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        revision: input.revision,
        model: "pack-fixture",
        entries: input.entities.map(({ id }) => ({ id, text: "There is time to look around." })),
      }),
    });
  });
  await page.goto(`${origin}/?table=${tag}`);
  await page.waitForFunction(() => document.querySelector("#hand")?.dataset.cooling === "false");
  return { page, key, errors };
}

// The pack's one button is the whole descriptor: its words are the tap cue.
const buttons = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("#card-actions button")]
      .filter((b) => b.checkVisibility())
      .map((b) => b.textContent.trim()),
  );
const ASKS = {
  Reveal: "Tap to reveal",
  "Reveal all": "Tap to reveal all",
  "Tap to finish": "Tap to finish",
  Done: "Tap to continue",
};
const oneButton = async (page, ask, step) => {
  const text = ASKS[ask];
  await page.waitForFunction(
    (text) => {
      const shown = [...document.querySelectorAll("#card-actions button")].filter((b) =>
        b.checkVisibility(),
      );
      return (
        shown.length === 1 &&
        document.querySelector("#action-beat").getAttribute("data-card-tap") === "" &&
        shown[0].dataset.revealing === "false" &&
        shown[0].textContent.trim() === text
      );
    },
    text,
  );
  assert.deepEqual(await buttons(page), [text], step);
  // The button fills its descriptor: no strip is left under it.
  const fill = await page.evaluate(() => {
    const panel = document.querySelector("#action-beat").getBoundingClientRect(),
      button = document.querySelector("#card-actions button").getBoundingClientRect();
    return panel.height - button.height;
  });
  assert.ok(fill <= 4, `${step}: the button fills the descriptor (${fill}px left)`);
};
const unturned = (page, key) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(`${key}.seen.covered`) || "[]"),
    key,
  );
const handIds = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("#hand .card[data-card]")].map((c) => c.dataset.card),
  );

for (const [width, motion] of [
  [390, "no-preference"],
  [1440, "no-preference"],
  [390, "reduce"],
]) {
  const label = `${width}px ${motion}`;
  const tag = `pack-${width}-${motion}`;
  const members = scenario.here;
  const names = members.map((id) => nameOf(id)).filter(Boolean);
  const { page, key, errors } = await openTable(width, motion, { covered: members, tag, controlTime: true });
  const shot = async (name) => {
    if (shots) await page.screenshot({ path: new URL(`${tag}-${name}.png`, shots).pathname });
  };

  // 1. One face-down stack, thickness hinting at the count, nothing named.
  await page.waitForFunction(() => document.querySelectorAll('#hand [data-pack="closed"]').length > 1);
  const visibleStacks = await page.evaluate(
    () => [...document.querySelectorAll('#hand [data-pack="closed"]')].filter((f) => !f.hidden).length,
  );
  assert.equal(visibleStacks, 1, `${label}: the pack is one stack`);
  const edges = await page.locator('#hand [data-pack="closed"]:not([hidden]) > .place-edge').count();
  assert.ok(edges >= 1 && edges <= 3, `${label}: the stack's thickness shows ${edges} edges`);
  const hiddenInStack = await page.locator('#hand [data-pack="closed"][hidden]').count();
  assert.equal(hiddenInStack + 1, await page.locator('#hand [data-pack="closed"]').count());
  await oneButton(page, "Reveal all", `${label}: a lowered closed stack asks Reveal all`);
  const closedFacts = await page.evaluate(() => ({
    labels: [...document.querySelectorAll("#hand .card")].map((c) => c.getAttribute("aria-label") || ""),
    levels: [...document.querySelectorAll('#hand [data-pack] .card, #hand [data-pack] > .card')].map((c) => c.dataset.level),
    tells: document.querySelectorAll("#hand [data-tell]").length,
    text: document.body.innerText,
  }));
  for (const name of names)
    for (const text of [...closedFacts.labels, closedFacts.text])
      assert.ok(
        !text.toLowerCase().includes(name.toLowerCase()) || name.length < 4,
        `${label}: "${name}" is named before its card is turned`,
      );
  assert.equal(closedFacts.tells, 0, `${label}: a closed stack shows no tell`);
  const valeCard = (page) =>
    page.evaluate(() => {
      const c = document.querySelector('#hand .card[data-card="vale"]');
      return c && { label: c.getAttribute("aria-label"), numeral: c.querySelector(".card-level")?.textContent ?? null };
    });
  const blank = await valeCard(page);
  assert.ok(blank, `${label}: Vale's card is in the hand`);
  assert.doesNotMatch(blank.label, /level/u, `${label}: Vale with no cards reads no level`);
  assert.equal(blank.numeral, "", `${label}: Vale with no cards shows no numeral`);
  assert.deepEqual(await unreachableCards(page), [], `${label}: a closed pack's cards are reachable`);
  await shot("1-closed");

  // 2. Tap the pack: the hand rises, the cards rise face down, one button.
  const inspection = await page.locator("#hand").evaluateHandle((hand) => {
    const sample = {};
    hand.addEventListener("click", () => {
      const eligible = hand.querySelector(
        '[data-pack="open"]:not([hidden]) > .card:enabled[data-unrevealed="true"]:not([data-locked="true"])',
      );
      const cues = hand.getAnimations({ subtree: true }).filter((a) => a.id === "pack-inspect");
      sample.opened = cues.map((cue) => ({
        first: eligible?.contains(cue.effect.target),
        iterations: cue.effect.getTiming().iterations,
      }));
    }, { once: true });
    return sample;
  });
  const stack = page.locator('#hand [data-pack="closed"]:not([hidden]) > .card');
  if (motion === "reduce") await stack.press("Enter");
  else await tapCard(stack);
  await page.waitForFunction(() => document.querySelectorAll('#hand [data-pack="open"]').length > 1);
  assert.equal(await page.locator("body").getAttribute("data-hand-expanded"), "true");
  assert.deepEqual(await inspection.evaluate((sample) => sample.opened),
    motion === "reduce" ? [] : [{ first: true, iterations: 1 }],
    `${label}: the first available lid gets one opening cue`);
  await inspection.dispose();
  await page.waitForTimeout(400);
  assert.deepEqual(await buttons(page), [], `${label}: a raised hand puts Reveal all away`);
  const shownOpen = await page.evaluate(
    () => [...document.querySelectorAll('#hand [data-pack="open"]')].filter((f) => !f.hidden).length,
  );
  // Locks fan out alongside the new cards but never turn with them.
  assert.equal(await page.locator('#hand .card-frame:visible > [data-locked="true"]').count(), scenario.boxes);
  const packed = members.filter((id) => !isLockedBox(scenario.world, id));
  assert.ok(shownOpen >= packed.length, `${label}: every card of the pack is in the row`);
  const open = await page.evaluate(() =>
    [...document.querySelectorAll('#hand [data-pack="open"] > .card')].map((c) => ({
      id: c.dataset.card,
      level: c.dataset.level,
      tier: c.dataset.tier,
      tell: c.dataset.tell || "",
      unrevealed: c.dataset.unrevealed,
      locked: c.dataset.locked,
      glow: c.style.boxShadow,
      breathes: c
        .getAnimations()
        .some((a) => a.effect.getTiming().iterations === Infinity && a.effect.getKeyframes().some((k) => "opacity" in k)),
      name: c.querySelector(".name")?.textContent.trim() ?? "",
    })),
  );
  assert.equal(open.length, shownOpen);
  for (const card of open) {
    assert.equal(card.level, "1", `${label}: ${card.id} still reads level 1 face down`);
    assert.equal(card.tier, "common", `${label}: ${card.id} still reads common face down`);
    assert.equal(card.name, "", `${label}: ${card.id} has no name face down`);
  }
  const tells = open.filter((card) => card.tell);
  assert.ok(tells.length >= scenario.rare, `${label}: the Rare or better show a tell`);
  assert.ok(tells.length < open.length, `${label}: not every card shows a tell`);
  for (const card of tells) {
    assert.ok(card.glow, `${label}: ${card.id} glows`);
    assert.equal(card.breathes, false, `${label}: rarity rims stay steady`);
  }
  await page.waitForTimeout(700);
  assert.deepEqual(await unreachableCards(page), [], `${label}: an open pack's cards are reachable`);
  await shot("2-open-face-down");

  // 3. A tap inside a pack chooses the card; its own Reveal turns it.
  const first = open.find((card) => card.locked !== "true" && !card.id.startsWith("quest:"));
  const firstCard = page.locator(`#hand [data-card="${first.id}"]`);
  await firstCard.scrollIntoViewIfNeeded();
  await tapCard(firstCard);
  assert.equal(await firstCard.getAttribute("aria-pressed"), "true", `${label}: the tap chose the card`);
  await oneButton(page, "Reveal", `${label}: a chosen face-down card asks Reveal`);
  await page.locator(`#card-actions [data-open-box="${first.id}"]`).click();
  await page.waitForFunction(
    (id) => document.querySelector(`#hand [data-card="${id}"]`)?.dataset.unrevealed === "false",
    first.id,
  );
  assert.ok(!(await unturned(page, key)).includes(first.id), `${label}: the turned card is remembered`);
  await page.waitForFunction(() => !document.querySelector("#hand [data-revealing]"));
  await shot("3-one-turned");

  // Lowering the hand settles the pack; the rest lie closed and Reveal all returns.
  await page.keyboard.press("Escape");
  await page.mouse.move(2, 2);
  await page.waitForFunction(() => !document.querySelector('#hand [data-pack="open"]'));
  await oneButton(page, "Reveal all", `${label}: the lowered stack asks Reveal all again`);

  // Pause before Reveal all so browser and screenshot latency cannot run out the pack.
  await page.clock.pauseAt(Date.now() + 5000);
  await page.locator("#card-actions [data-pack='reveal']").click();
  assert.ok(members.includes(await focusedHandCard(page)), `${label}: Reveal all leaves focus on a card`);
  const finish = page.locator("#card-actions [data-pack='finish']");
  const tapFinish = () => finish.evaluate((button) => button.click());
  if ((await finish.getAttribute("data-revealing")) === "true") await tapFinish();
  await oneButton(page, "Tap to finish", `${label}: a run asks to be finished`);
  await tapFinish();
  assert.equal(await finish.count(), 1, `${label}: an immediate second tap does not skip`);

  // Cross the quarter-second tap guard before the next card can turn.
  await page.clock.runFor(250);
  await shot("4-mid-run");
  const faceDownCards = async () => (await unturned(page, key)).filter((id) => packed.includes(id));
  assert.ok((await faceDownCards()).length >= 1, `${label}: some cards are still face down to skip`);
  await tapFinish();
  assert.deepEqual(await faceDownCards(), [], `${label}: Finish turns the remaining cards immediately`);
  await page.clock.resume();
  await oneButton(page, "Done", `${label}: every card turned asks for Done`);
  await page.waitForFunction(() => !document.querySelector("#hand [data-revealing]"));
  const turned = await page.evaluate(() =>
    [...document.querySelectorAll('#hand [data-pack="open"] > .card')].map((c) => ({
      id: c.dataset.card,
      unrevealed: c.dataset.unrevealed,
      locked: c.dataset.locked,
      level: c.dataset.level,
      revealing: c.dataset.revealing || "",
      tell: c.dataset.tell || "",
      glow: c.style.boxShadow,
    })),
  );
  for (const card of turned) {
    assert.equal(card.unrevealed, "false", `${label}: ${card.id} is turned`);
    assert.equal(card.revealing, "", `${label}: ${card.id} is not half turned`);
    assert.equal(card.tell, "", `${label}: ${card.id} keeps no tell once turned`);
    assert.equal(card.glow, "", `${label}: ${card.id} keeps no glow once turned`);
  }
  for (const id of members.filter((id) => isLockedBox(scenario.world, id))) {
    assert.ok(!turned.some((card) => card.id === id), `${label}: the locked box ${id} is not dealt`);
    assert.ok((await unturned(page, key)).includes(id), `${label}: ${id} stays unturned`);
  }
  assert.match(
    await page.locator("#discovery-announcement").textContent(),
    /^\d+ cards turned\. Rarest: (Common|Uncommon|Rare|Epic|Legendary|Mythic)\.$/u,
    `${label}: one batched announcement`,
  );
  const shownNames = await page.evaluate(
    () => [...document.querySelectorAll('#hand [data-pack="open"] .name')].map((n) => n.textContent.trim()).filter(Boolean),
  );
  assert.ok(shownNames.length >= 1, `${label}: turned cards show their names`);
  await shot("5-all-turned-done");
  if (width === 390 && motion === "reduce") {
    const original = page.viewportSize();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    for (const size of [{ width: 390, height: 688 }, { width: 320, height: 568 }]) {
      await page.setViewportSize(size);
      const problems = await page.evaluate(labelProblems, { root: "#hand", lines: 3 });
      if (problems.length) {
        const evidence = new URL("../../output/pack-opening/", import.meta.url);
        await mkdir(evidence, { recursive: true });
        await page.screenshot({
          path: new URL(`turned-labels-${size.width}x${size.height}.png`, evidence).pathname,
        });
      }
      assert.deepEqual(problems, [], `${size.width}×${size.height}: turned pack labels`);
    }
    await page.setViewportSize(original);
  }

  // 6. Done settles the cards back into the hand.
  const before = await handIds(page);
  // A press right after the last turn is taken for the double tap of
  // "Tap to finish" and ignored (a quarter second).
  await page.waitForTimeout(300);
  await page.locator("#card-actions [data-pack='done']").click();
  await page.waitForFunction(() => !document.querySelector("#hand [data-pack]"));
  await page.waitForTimeout(700);
  assert.ok(before.includes(await focusedHandCard(page)), `${label}: Done leaves focus on a card`);
  assert.equal(await page.locator("body").getAttribute("data-hand-expanded"), "false");
  assert.deepEqual([...(await handIds(page))].sort(), [...before].sort(), `${label}: every card is in the hand`);
  const unknownQuests = tableQuests(scenario.world, "vale", members.filter(
    (id) => !isLockedBox(scenario.world, id),
  )).filter(({ quest }) => !quest).map(({ id }) => id).sort();
  assert.deepEqual(
    await page.locator("#hand .card[data-unrevealed='true']").evaluateAll(
      (cards) => cards.map((card) => card.dataset.questId ?? card.dataset.card).sort(),
    ),
    unknownQuests,
    `${label}: only unheard quests stay face down`,
  );
  assert.equal(await page.locator("#hand [data-pack]").count(), 0);
  assert.deepEqual(await unreachableCards(page), [], `${label}: settled cards are reachable`);
  await shot("6-settled");
  assert.deepEqual(errors, [], `${label}: no page errors`);
  await page.close();
}

function chooseArrival(held) {
  for (const from of Object.keys(places)) {
    try {
      let world = createWorld({ opening: false, seed: 7 });
      world.actors.vale.place = from;
      const item = held
        ? Object.keys(world.items).find((id) => {
            try {
              const tried = structuredClone(world);
              tried.items[id].holder = "vale";
              return heldItem(holdItem(tried, id), "vale") === id;
            } catch {
              return false;
            }
          })
        : null;
      if (held && !item) continue;
      if (item) world.items[item].holder = "vale";
      world = holdItem(world, item);
      const before = availableCards(world);
      for (const move of legalActions(world).filter((a) => a.kind === "move" && !a.item)) {
        const moved = play(world, move);
        if (!moved.ok || heldItem(moved.state, "vale") !== item) continue;
        if (item && cardPlay(moved.state, [item]).action) continue;
        const dealt = availableCards(moved.state).filter((id) => !unmet(moved.state, id));
        const stacked = dealt.filter((id) => isLockedBox(moved.state, id));
        const fresh = dealt.filter(
          (id) => id !== "vale" && !id.startsWith("quest:") && !before.includes(id) &&
            (stacked.length < 2 || !stacked.includes(id)),
        );
        if (fresh.length > REVEAL_ALL_OVER)
          return { world, to: move.target, fresh, item };
      }
    } catch {
      continue;
    }
  }
  return null;
}
for (const width of [390, 1440])
  for (const held of [false, true]) {
    const arrival = chooseArrival(held);
    assert.ok(arrival, "a move leads to a place that deals a pack");
    const label = `${width}px arrival ${held ? "holding a thing" : "empty handed"}`;
    const { page, errors } = await openTable(width, "no-preference", {
      covered: arrival.fresh,
      tag: `pack-arrival-${width}-${held}`,
      world: arrival.world,
    });
    const chosen = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('#hand .card[aria-pressed="true"]')].map((c) => c.dataset.card),
      );
    await selectCard(page, arrival.to);
    await readyActionButton(page, "move").click();
    await page.waitForFunction(() => document.querySelectorAll('#hand [data-pack="closed"]').length > 1);
    assert.equal(await page.locator("#play-status").isHidden(), true, `${label}: no status line repeats the pack`);
    assert.deepEqual(
      (await chosen()).sort(),
      [arrival.to, ...(held ? [arrival.item] : [])].sort(),
      `${label}: the move keeps its chosen cards`,
    );
    await page.keyboard.press("Escape");
    await settleHand(page);
    if (held) {
      assert.equal(await page.locator('#hand [data-pack="closed"]:not([hidden])').count(), 1, `${label}: the closed stack stays to tap`);
      assert.deepEqual(await buttons(page), [], `${label}: the held thing keeps the bar, so no Reveal all`);
    } else await oneButton(page, "Reveal all", `${label}: folding the hand asks Reveal all`);
    assert.deepEqual(await chosen(), held ? [arrival.item] : [], `${label}: only the held thing is chosen`);
    if (!held) assert.equal(await page.locator("#play-readout").textContent(), "", `${label}: the readout names no other play`);
    if (shots) await page.screenshot({ path: new URL(`pack-arrival-${width}-${held}.png`, shots).pathname });
    await tapCard(page.locator('#hand [data-card="vale"]'));
    assert.ok((await chosen()).includes("vale"), `${label}: Vale is chosen`);
    assert.equal(
      await page.locator("#card-actions [data-pack]").count(),
      0,
      `${label}: another chosen card puts Reveal all away`,
    );
    assert.deepEqual(errors, [], `${label}: no page errors`);
    await page.close();
  }

// Two unturned cards are a pack too, turned only by tapping the stack.
{
  const pair = scenario.here.filter((id) => !id.startsWith("quest:")).slice(0, 2);
  const { page, key, errors } = await openTable(390, "no-preference", {
    covered: pair,
    tag: "pack-pair",
  });
  await page.waitForTimeout(800);
  assert.equal(await page.locator("#hand [data-pack]").count(), 2, "two cards form a pack");
  assert.equal(await page.locator("#card-actions [data-pack]").count(), 0, "two cards offer no Reveal all");
  assert.equal((await unturned(page, key)).length, 2, "nothing turns without a tap");
  assert.deepEqual(errors, []);
  await page.close();
}

const handoverWorld = createWorld({ opening: false, seed: 7 });
const item = "oil", resident = "keeper", place = "station";
handoverWorld.actors.vale.place = place;
handoverWorld.actors[resident].place = place;
handoverWorld.items[item].holder = place;
const handoverCards = availableCards(handoverWorld).filter(
  (id) => id !== "vale" && !id.startsWith("quest:"),
);

const besideHolder = (page, item, holder) =>
  page.evaluate(
    ({ item, holder }) => {
      const frameOf = (id) => document.querySelector(`#hand [data-card="${id}"]`)?.parentElement,
        frame = frameOf(item),
        owner = frameOf(holder);
      if (!frame || !owner) return { missing: true };
      let lead = frame.previousElementSibling;
      while (lead && lead !== owner && lead.dataset.holder === holder)
        lead = lead.previousElementSibling;
      const shown = [...document.querySelectorAll("#hand > .card-frame")].filter((f) => !f.hidden),
        box = frame.getBoundingClientRect(),
        base = owner.getBoundingClientRect();
      return {
        holder: frame.dataset.holder,
        pack: frame.dataset.pack ?? null,
        hidden: frame.hidden,
        pressed: frame.querySelector(".card").getAttribute("aria-pressed"),
        grouped: lead === owner,
        requestsLeft: shown.every(f => f.dataset.questId !== `offer:${holder}` || f.getBoundingClientRect().left < base.left),
        between: shown.filter((f) => {
          const left = f.getBoundingClientRect().left;
          return f !== frame && f !== owner && left > base.left && left < box.left;
        }).map(f => f.dataset.questId ?? f.querySelector(".card")?.dataset.card),
        right: box.left - base.left,
        drop: Math.abs(box.top - base.top),
        height: base.height,
      };
    },
    { item, holder },
  );
const lies = async (page, item, holder, step, { settled = true } = {}) => {
  const at = await besideHolder(page, item, holder);
  assert.equal(at.holder, holder, `${step}: the card is its holder's`);
  assert.equal(at.pack, null, `${step}: the card has left the pack`);
  assert.equal(at.grouped, true, `${step}: the card lies in its holder's stack in the hand`);
  if (at.hidden || !settled) return at;
  assert.ok(at.requestsLeft, `${step}: requests fan left of the holder`);
  assert.deepEqual(at.between, [], `${step}: the held card sits next to its holder`);
  assert.ok(at.right > 0, `${step}: the card lies after its holder`);
  assert.ok(at.drop < at.height / 2, `${step}: the card lies in its holder's row`);
  return at;
};
const turnAndChoose = async (page, id) => {
  const card = page.locator(`#hand [data-card="${id}"]`);
  for (let tap = 0; tap < 3 && (await card.getAttribute("aria-pressed")) !== "true"; tap++) {
    await tapCard(card);
    const reveal = page.locator(`#card-actions [data-open-box="${id}"]:not([data-revealing="true"])`);
    if ((await card.getAttribute("data-unrevealed")) === "true") await reveal.click();
    await page.waitForFunction(
      (id) => {
        const card = document.querySelector(`#hand [data-card="${id}"]`);
        return card?.dataset.unrevealed === "false" && !card.dataset.revealing;
      },
      id,
    );
    await page.waitForTimeout(300);
  }
  assert.equal(await card.getAttribute("aria-pressed"), "true", `${id} is chosen`);
};
const redraw = async (page) => {
  await tapCard(page.locator('#hand [data-card="vale"]'));
  await page.waitForTimeout(600);
};

for (const [width, motion] of [
  [390, "no-preference"],
  [1440, "no-preference"],
  [390, "reduce"],
]) {
  const label = `${width}px ${motion} handover`;
  const { page, errors } = await openTable(width, motion, {
    covered: handoverCards,
    tag: `pack-handover-${width}-${motion}`,
    world: handoverWorld,
  });
  await page.waitForFunction(() => document.querySelectorAll('#hand [data-pack="closed"]').length > 1);
  await tapCard(page.locator('#hand [data-pack="closed"]:not([hidden]) > .card'));
  await page.waitForFunction(() => document.querySelectorAll('#hand [data-pack="open"]').length > 1);
  await page.waitForTimeout(900);
  assert.equal(await page.locator("#hand.showing-pack").count(), 1);
  await turnAndChoose(page, item);
  await page.evaluate(({ item, travelMs, signature }) => {
    const animate = Element.prototype.animate, motions = [];
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options);
      const flight = options?.duration === travelMs && Array.isArray(frames) &&
        frames.length === signature.length && frames.every((frame, index) =>
          frame.scale === signature[index].scale && frame.zIndex === signature[index].zIndex) &&
        frames.at(-1).translate === signature.at(-1).translate;
      if (flight && this.matches("#hand > .card-frame") && this.dataset.holder === "vale" &&
          this.querySelector(".card")?.dataset.card === item)
        motions.push(animation);
      return animation;
    };
    window.finishTakeMotion = () => {
      Element.prototype.animate = animate;
      return motions.map((animation) => ({
        state: animation.playState,
        duration: animation.effect.getTiming().duration,
      }));
    };
  }, { item, travelMs: TRAVEL_MS, signature: travelFrames({ left: 0, top: 0 }, { left: 0, top: 0 }) });
  await page.locator('#card-actions [data-action="take"]:not([data-revealing="true"])').click();
  const taken = await lies(page, item, "vale", `${label}: at once after Take`, { settled: false });
  assert.equal(taken.hidden, false, `${label}: the taken card shows`);
  assert.equal(taken.pressed, "true", `${label}: the taken card stays chosen`);
  const takeMotions = await page.evaluate(() => window.finishTakeMotion());
  if (motion === "reduce")
    assert.deepEqual(takeMotions, [], `${label}: reduced motion starts no handover flight`);
  else
    assert.ok(takeMotions.some(({ state }) => ["running", "finished"].includes(state)),
      `${label}: the handover flight runs or finishes: ${JSON.stringify(takeMotions)}`);
  if (motion === "reduce") await lies(page, item, "vale", `${label}: at once, without motion`);
  await page.waitForTimeout(700);
  await lies(page, item, "vale", `${label}: settled after Take`);
  assert.ok(
    (await page.locator('#hand [data-pack="open"]').count()) >= 1,
    `${label}: the rest of the pack stays open`,
  );
  await settleHand(page);
  await redraw(page);
  await lies(page, item, "vale", `${label}: after a redraw`);
  if ((await page.locator(`#hand [data-card="${item}"]`).getAttribute("aria-pressed")) !== "true")
    await tapCard(page.locator(`#hand [data-card="${item}"]`));
  await turnAndChoose(page, resident);
  await page.locator('#card-actions [data-action="give"]:not([data-revealing="true"])').click();
  await page.waitForFunction(
    ({ item, resident }) =>
      document.querySelector(`#hand [data-card="${item}"]`)?.parentElement.dataset.holder === resident,
    { item, resident },
  );
  await lies(page, item, resident, `${label}: at once after Give`, { settled: false });
  await page.waitForTimeout(700);
  await lies(page, item, resident, `${label}: settled after Give`);
  await settleHand(page);
  await redraw(page);
  await lies(page, item, resident, `${label}: after a redraw of the gift`);
  assert.deepEqual(errors, [], `${label}: no page errors`);
  await page.close();
}

// Routes already in the hand slide out of their pile when fanned.
for (const motion of ["no-preference", "reduce"]) {
  const world = createWorld({ opening: false, seed: 17, packScopes: { "greek-drama": "full" } });
  world.actors.vale.place = "greek-courtyard";
  const { page } = await openTable(1440, motion, { world, covered: [], tag: "fan-" + motion });
  await page.waitForTimeout(900);
  const result = await page.evaluate(() => {
    const ways = [...document.querySelectorAll('#hand [data-stack="ways"]')];
    const tucked = ways.filter(frame => frame.hidden);
    const top = ways.find(frame => !frame.hidden);
    const start = top.getBoundingClientRect().left;
    top.querySelector(".card").click();
    return tucked.map(frame => [
      frame.hidden,
      Math.abs(frame.getBoundingClientRect().left - start) < 1,
      frame.getAnimations().some(a => a.effect.getKeyframes().some(k => k.translate)),
    ]);
  });
  assert.ok(result.length >= 2);
  for (const state of result) assert.deepEqual(state, [false, motion !== "reduce", motion !== "reduce"]);
  await page.close();
}

// Known tarot art shows its canonical quests directly. The unknown card
// keeps its keyhole back and reveals its quest through the ordinary pack.
function spreadWorld() {
  let world = createPipWorld(5);
  const talk = legalActions(world, "vale").find((a) => a.kind === "talk" && a.target === "moth");
  world = play(world, talk, world.revision, "vale").state;
  const known = deck.cards.filter((card) => ![0, 21].includes(card.number)).map((card) => card.id);
  world.actors.vale.upgrades = ["arcanum-0", ...known.sort().slice(0, 4)].sort();
  world.actors.vale.arcana = { proved: [], did: [], level: 1, sale: true, calls: 3, dreamt: true };
  world.items.bell.holder = "vale";
  return world;
}
const tarotFaces = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#hand .want-card[data-quest-key^="tarot:vale:"]')].map((c) => ({
      key: c.dataset.questKey,
      face: c.dataset.face ?? "",
      unrevealed: c.dataset.unrevealed,
      back: c.querySelector(".card-back")?.getAttribute("src") ?? "",
      pack: c.parentElement.dataset.pack ?? null,
      shown: !c.parentElement.hidden,
      label: c.getAttribute("aria-label"),
    })),
  );
{
  const label = "spread";
  const { page, errors } = await openTable(390, "no-preference", {
    covered: [],
    tag: "pack-spread",
    world: spreadWorld(),
  });
  const levelled = await page.evaluate(() => document.querySelector('#hand .card[data-card="vale"]')?.getAttribute("aria-label") ?? "");
  assert.match(levelled, /, level 1$/u, `${label}: Vale with a card keeps the level`);
  await selectCard(page, "bell");
  await selectCard(page, "listener");
  await readyActionButton(page, "give").click();
  await settleHand(page);
  const offer = page.getByRole("button", {
    name: "Accept spread from the Listener",
  });
  await offer.waitFor();
  assert.deepEqual(
    await tarotFaces(page),
    [],
    `${label}: payment leaves the spread with the Listener`,
  );
  await tapCard(offer);
  await readyActionButton(page, "accept").click();
  await page.waitForFunction(
    () => document.querySelectorAll('#hand .want-card[data-quest-key^="tarot:vale:"]').length === 3,
  );
  await settleHand(page);
  await selectCard(page, "vale");
  await page.waitForFunction(() => {
    const known = [...document.querySelectorAll('#hand .want-card[data-face="up"]')];
    return known.length === 2 && known.every((card) => card.dataset.unrevealed === "false");
  });
  const dealt = await tarotFaces(page);
  for (const card of dealt.filter((entry) => entry.face === "up")) {
    assert.equal(card.pack, null, `${label}: owned art needs no Reveal pack`);
    assert.match(card.label, /^(Choose \d+ of \d+: |Quest: Level Up|Bonus quest)/u);
    assert.match(card.back, /tarot-back(?!-locked)/u);
  }
  const locked = dealt.find((card) => card.face === "locked");
  assert.ok(locked, `${label}: one unknown card remains`);
  assert.equal(locked.unrevealed, "true");
  assert.equal(locked.pack, "closed");
  assert.equal(locked.label, "1 new card, 2 locked. Select to fan out.");
  assert.equal(await page.locator('#hand .card-frame:visible > [data-locked="true"]').count(), 0);
  assert.match(locked.back, /tarot-back-locked/u);
  await tapCard(page.locator('#hand [data-pack="closed"]:not([hidden]) > .card'));
  await page.waitForFunction(() => document.querySelectorAll('#hand [data-pack="open"]').length === 1);
  await page.waitForTimeout(900);
  const card = page.locator(`#hand .want-card[data-quest-key="${locked.key}"]`);
  await tapCard(card);
  await oneButton(page, "Reveal", `${label}: a chosen face-down tarot asks Reveal`);
  await page.locator(`#card-actions [data-open-box="${locked.key}"]`).click();
  await page.waitForFunction(
    (key) => document.querySelector(`#hand [data-quest-key="${key}"]`)?.dataset.unrevealed === "false",
    locked.key,
  );
  assert.equal(
    await page.locator("#discovery-announcement").textContent(),
    "New card.",
    `${label}: turning the keyhole card does not name unknown art`,
  );
  await page.waitForFunction(() => !document.querySelector("#hand [data-revealing]"));
  assert.deepEqual(errors, [], `${label}: no page errors`);
  await page.close();
}

await browser.close();
server.close();
console.log("pack opening ok");
