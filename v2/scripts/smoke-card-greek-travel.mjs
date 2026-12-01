import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import {
  encodeSave,
  legalActions,
  sealedWays,
  seedRun,
} from "../card-game/world.mjs";
import { profiles } from "../card-game/memory.mjs";
import { packDefinition } from "../card-game/pack-registry.mjs";
import { lanePath, learnLane } from "../card-game/pack-transport.mjs";
import { openDoorAction, openSeas } from "../../test/helpers/open-door.mjs";
import { selectCard, wordsFellSilent } from "./card-browser-helpers.mjs";
import { needsVoyage, nextVoyagePlay } from "../../test/helpers/voyage.mjs";

const output = new URL("../../output/greek-travel/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? {
          executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
          args: [
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
          ],
        }
      : {}),
  });
  const cityApproach = ["greek-civic-avenue", "greek-city-road-fork"];
  const countryside = ["greek-eleusis", "greek-eleusis-lower-precinct", "greek-attic-farm"];
  const athens = [
    ...cityApproach,
    "greek-road-athens-piraeus",
    "greek-piraeus",
    "greek-road-athens-piraeus",
    ...cityApproach.toReversed(),
    "greek-athens",
    "greek-road-athens-eleusis",
    ...countryside,
    "greek-colonus",
    ...countryside.toReversed(),
    "greek-road-athens-eleusis",
    "greek-athens",
    ...cityApproach,
    "greek-road-athens-piraeus",
    "greek-piraeus",
    "greek-ship",
    "greek-harbor",
    "greek-road-thebes",
    "greek-courtyard",
  ];
  // The land route from Piraeus (#2049, rules 94): the Long Walls, the
  // Agora, the Sacred Way, Eleusis, the Cithaeron road past its shrine and
  // Cithaeron to the battlefield outside the Theban City Gate.
  const land = [
    "greek-road-athens-piraeus",
    ...cityApproach.toReversed(),
    "greek-athens",
    "greek-road-athens-eleusis",
    "greek-eleusis",
    "greek-road-cithaeron-eleusis",
    "greek-cithaeron-shrine",
    "greek-cithaeron",
    "greek-battlefield",
  ];
  // While the gate is shut Mara walks back to Piraeus; once the guard has
  // opened it she walks on through Thebes to the Wine-Dark Harbor.
  const back = [...land].reverse().slice(1).concat("greek-piraeus");
  const home = [
    ...land,
    "greek-gate",
    "greek-courtyard",
    "greek-road-thebes",
    "greek-harbor",
  ];
  const lanes = [
    ["greek-harbor", "greek-piraeus"],
    ["greek-piraeus", "greek-harbor"],
    ["greek-piraeus", "hoppycat-signal-jetty"],
    ["hoppycat-signal-jetty", "greek-piraeus"],
  ];
  // The Black Pond route with the Travel Provisions aboard: out to Piraeus
  // and the Hoppy Cat jetty, then back.
  const charybdis = [
    "greek-ship",
    "greek-piraeus",
    "greek-ship",
    "hoppycat-signal-jetty",
    "greek-ship",
    "greek-piraeus",
  ];
  // The Open Door fixture left Creon's writ with the Gate Guard, who stands
  // aside while he holds it (rules 102); this one gives it back to Creon, so
  // the guard bars the gate both ways, as after an exposure.
  const gateShut = () => {
    const world = openSeas();
    world.items["greek-creon-writ"].holder = "greek-creon";
    return world;
  };
  const gateOpen = () => {
    const world = openSeas();
    world.items["greek-creon-writ"].holder = "greek-guard";
    return world;
  };
  const journeys = [
    // After the plea, the Suppliant Bough and the Olive Bough rest in
    // the Agora, so the Sacred Way and the Long Walls stand open from both
    // ends. Thebes ended in exposure.
    { name: "athens", start: "greek-athens", route: athens, make: openSeas },
    {
      name: "land",
      start: "greek-piraeus",
      route: [...land, ...back],
      make: gateShut,
      shut: true,
      cargo: false,
    },
    { name: "home", start: "greek-piraeus", route: home, make: gateOpen },
    {
      name: "charybdis",
      start: "greek-harbor",
      route: charybdis,
      make: openSeas,
      hoppy: true,
    },
  ];
  for (const width of [1440, 390])
    for (const journey of journeys) {
      const table = `greek-travel-${journey.name}-${width}`;
      const key = `cosyworld.reflected-shore.v1.${table}`;
      const fixture = seedRun(journey.make(), 1);
      fixture.playerActorId = "mara";
      fixture.sharedVersion = 1;
      fixture.controlledActors = ["vale", "mara"];
      fixture.presentActors = ["mara"];
      fixture.actors.mara.place = journey.start;
      for (const [from, to] of lanes) learnLane(fixture, "mara", from, to);
      fixture.usedUp = (fixture.usedUp || []).filter(
        (id) => id !== "greek-provisions",
      );
      fixture.items["greek-provisions"].holder =
        journey.cargo === false ? "greek-athens" : "greek-ship";
      // A thing from the jetty aboard carries the ship on to it.
      if (journey.hoppy)
        fixture.items["hoppycat-red-thread-spool"].holder = "greek-ship";
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
        reducedMotion: "reduce",
        hasTouch: width === 390,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.status() >= 400 && r.url().includes("/assets/"))
          errors.push(`${r.status()} ${r.url()}`);
      });
      await page.addInitScript(
        ({ key, save, seen }) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, save);
          localStorage.setItem(`${key}.seen`, JSON.stringify(seen));
          localStorage.setItem("cosyworld.dialogue.sound", "off");
          localStorage.setItem(
            "cosyworld.room-music",
            JSON.stringify({ enabled: false }),
          );
        },
        { key, save: encodeSave(fixture), seen: Object.keys(profiles) },
      );
      await page.route("**/card-game/text", async (route) => {
        const input = route.request().postDataJSON();
        await route.fulfill({
          json: {
            revision: input.revision,
            model: "greek-travel-browser-fixture",
            entries: input.entities.map(({ id }) => ({
              id,
              text: "The road lies ahead of us.",
            })),
          },
        });
      });
      const state = () =>
        page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
      const settle = async () => {
        await page.waitForSelector("#hand .card");
        for (let n = 0; n < 300; n++) {
          if (await page.locator("#dialogue-advance").isVisible())
            await page.locator("#dialogue-advance").click();
          assert.equal(await wordsFellSilent(page, key), false);
          if (
            (await page.locator("#hand").getAttribute("data-cooling")) ===
            "false"
          )
            return;
          await page.waitForTimeout(40);
        }
        throw new Error(`Journey remained busy at ${width}px`);
      };
      const step = async (kind, target) => {
        await settle();
        // Aboard, a port is a voyage: the course card, a round at sea, Disembark.
        for (
          let n = 0;
          n < 12 &&
          kind === "move" &&
          needsVoyage(await state(), "mara", target);
          n++
        ) {
          const next = nextVoyagePlay(await state(), "mara", target);
          await step(next.kind, next.target);
        }
        if (target === "greek-ship")
          for (
            let n = 0;
            n < 32 &&
            !legalActions(await state()).some(
              (a) => a.kind === "move" && a.target === target,
            );
            n++
          )
            await step("wait");
        const before = await state();
        const action = openDoorAction(before, kind, target ? { target } : {});
        await page.keyboard.press("Escape");
        await selectCard(page, action.cards[0] || "mara", {
          touch: width === 390,
        });
        if (kind === "wait") {
          const wait = page
            .locator("#card-actions")
            .getByRole("button", { name: /^Wait(?: for .+)?$/u });
          // Choosing the same cards after Wait offers Sleep. Choose Mara
          // afresh so each wait calls the ship and keeps the voyage moving.
          if (!(await wait.count())) {
            await selectCard(page, "mara", { touch: width === 390 });
            await selectCard(page, "mara", { touch: width === 390 });
          }
          await wait.click();
        } else
          await page
            .locator(`#card-actions [data-action="${kind}"]`)
            .first()
            .click();
        await settle();
        const after = await state();
        assert.equal(after.turn, before.turn + 1);
        if (kind === "wait")
          assert.equal(Boolean(after.actors.mara.sleeping), false);
        if (kind === "move") assert.equal(after.actors.mara.place, target);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
      };
      await page.goto(`${origin}/?table=${table}`);
      await settle();
      if (journey.name === "athens") {
        assert.match(
          await page.locator("#backdrop").getAttribute("src"),
          /athens-grand-agora(?:-night)?\.webp/,
        );
        await page.screenshot({
          path: new URL(`athens-empty-${width}.png`, output).pathname,
          fullPage: true,
        });
      }
      let branchSeen = false,
        shutSeen = false;
      for (const target of journey.route) {
        await step("move", target);
        // The retired Coast Road never leads from Piraeus.
        if (target === "greek-piraeus")
          assert.equal(
            await page.locator('#hand [data-card="greek-road-coast"]').count(),
            0,
          );
        // Without Creon's writ the guard keeps Thebes shut to the land
        // route: the battlefield offers no way in.
        if (journey.shut && target === "greek-battlefield" && !shutSeen) {
          shutSeen = true;
          const here = await state();
          assert.ok(
            !legalActions(here, "mara").some(
              (a) => a.kind === "move" && a.target === "greek-gate",
            ),
          );
          // A guarded way shows only its shut card (rules 100).
          assert.equal(
            await page.locator('#hand [data-card="greek-gate"]').count(),
            sealedWays(here, "mara").some((r) => r.to === "greek-gate") ? 1 : 0,
          );
          await page.screenshot({
            path: new URL(`battlefield-gate-shut-${width}.png`, output)
              .pathname,
            fullPage: true,
          });
        }
        // The olive branch rests in the Agora.
        if (target === "greek-athens" && !branchSeen) {
          branchSeen = true;
          await selectCard(page, "greek-olive-branch", {
            touch: width === 390,
          });
          const art = page.locator(
            '#hand [data-card="greek-olive-branch"] .art img',
          );
          await art.evaluate((img) => img.decode());
          assert.match(await art.getAttribute("src"), /olive-branch\.webp/);
          await page.evaluate(
            () =>
              new Promise((done) =>
                requestAnimationFrame(() => requestAnimationFrame(done)),
              ),
          );
          await page.screenshot({
            path: new URL(`olive-branch-${width}.png`, output).pathname,
            fullPage: true,
          });
          await page.keyboard.press("Escape");
        }
        // The Charybdis at each port of its route, and on deck.
        if (
          ["land", "charybdis"].includes(journey.name) &&
          [
            "greek-ship",
            "greek-harbor",
            "greek-piraeus",
            "hoppycat-signal-jetty",
          ].includes(target)
        ) {
          const at = (await state()).transports["greek-ship"].dock;
          await page.screenshot({
            path: new URL(
              `${journey.name}-${target}-${at}-${width}.png`,
              output,
            ).pathname,
            fullPage: true,
          });
        }
        const road = packDefinition("greek-drama").places[target]?.road;
        // On a road, the way back sits left of the road card and the other
        // end waits on the right.
        if (road) {
          const back = (await state()).arrival.fromLocationId,
            visibleOrder = await page
              .locator("#hand > .card-frame:not([hidden]) > [data-card]")
              .evaluateAll(
                (cards, ids) =>
                  cards
                    .map((card) => card.dataset.card)
                    .filter((id) => ids.includes(id)),
                ["mara", road[0], target, road[1]],
              );
          assert.deepEqual(visibleOrder, [
            back,
            target,
            "mara",
            road.find((end) => end !== back),
          ]);
          await page.screenshot({
            path: new URL(`road-${journey.name}-${target}-${width}.png`, output)
              .pathname,
            fullPage: true,
          });
          await page.keyboard.press("Escape");
        }
        if (
          [
            "greek-road-athens-piraeus",
            "greek-athens",
            "greek-piraeus",
          ].includes(target)
        ) {
          await page.waitForFunction(() =>
            [...document.querySelectorAll("#backdrop")].every(
              (img) => img.complete && img.naturalWidth > 0,
            ),
          );
          await page.screenshot({
            path: new URL(`${target}-${width}.png`, output).pathname,
            fullPage: true,
          });
        }
        if (target === "greek-road-athens-piraeus") {
          const before = await state();
          await page.reload();
          await settle();
          assert.equal(
            (await state()).actors.mara.place,
            before.actors.mara.place,
          );
          await selectCard(page, "greek-city-road-fork", { touch: width === 390 });
          assert.equal(
            await page
              .locator('#hand [data-card="greek-city-road-fork"]')
              .getAttribute("aria-pressed"),
            "true",
          );
          await page.keyboard.press("Escape");
        }
      }
      if (journey.cargo === false) {
        await step("wait");
        const stranded = await state();
        const { dock } = stranded.transports["greek-ship"];
        assert.notEqual(dock, "greek-piraeus");
        assert.equal(lanePath(stranded, "greek-ship", dock, "greek-piraeus"), null);
        assert.ok(
          !legalActions(stranded, "mara").some((a) => a.target === "greek-ship"),
        );
        assert.equal(
          await page.locator('#hand [data-card="greek-ship"]').count(),
          0,
        );
      }
      assert.deepEqual(errors, []);
      console.log(
        `Greek travel (${journey.name}): ${width}px, Mara first, roads with the way back left and the way on right, the gates, reload, and return passed.`,
      );
      await page.close();
    }
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
