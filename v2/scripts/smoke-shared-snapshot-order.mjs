import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { dispatchShared } from "../card-game/shared-world.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { readyActionButton, selectCard } from "./card-browser-helpers.mjs";

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
async function checkClockFocus(width) {
  let { world } = dispatchShared({
    op: "create",
    save: encodeSave(createWorld({ seed: 17 })),
  });
  const seats = { actor: "vale", claimed: ["vale", "mara"], present: ["vale", "mara"] };
  const state = {
    ...dispatchShared({ op: "view", world, ...seats }),
    id: "clock-focus",
    version: "full-card-world/9",
    claimed: [1, 1, 0, 0, 0, 0, 0, 0],
    present: [1, 1, 0, 0, 0, 0, 0, 0],
    now: Date.now(),
    queue: [],
    history: [],
  };
  const head = { stream: "clock-focus", sequence: 0, hash: "0".repeat(64) };
  const cursor = `${head.stream}:${head.sequence}:${head.hash}`;
  const firstClock = Promise.withResolvers();
  const nextTurn = Promise.withResolvers();
  const clock = state.now + 60_000;
  const commands = [];
  let delivered = false;
  function playTurn(action, actor) {
    const played = dispatchShared({ ...seats, actor, op: "play", action, world });
    assert(played.ok, played.error);
    world = played.world;
    Object.assign(state, dispatchShared({ op: "view", ...seats, world }), {
      now: clock + world.revision + 1,
    });
  }
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
    hasTouch: width === 390,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.addInitScript(
      (seen) => {
        const key = "cosyworld.reflected-shore.v1.shared.clock-focus.vale.seen";
        localStorage.setItem(key, JSON.stringify(seen));
      },
      [
        ...Object.keys(world.actors),
        ...Object.keys(world.items),
        ...Object.keys(world.locations),
      ],
    );
    await page.route("**/auth/account", (route) =>
      route.fulfill({
        json: {
          authenticated: true,
          user_id: "smoke-user",
          account_revision: 0,
        },
      }),
    );
    await page.route(
      /\/card-game\/shared\/worlds\/clock-focus(?:\/command)?$/,
      async (route) => {
        const request = route.request();
        const body = request.postDataJSON();
        const snapshot = () => route.fulfill({ json: { state, sync: { kind: "snapshot", head } } });
        if (body?.op === "play") {
          commands.push(body.action);
          playTurn(body.action, "vale");
          state.history = [{ play: body.key, room: "station", lines: [] }];
        }
        if (
          request.headers()["x-cosyworld-sync"] === "snapshot" ||
          body
        )
          return snapshot();
        assert.equal(request.headers()["x-cosyworld-sync"], cursor);
        if (delivered) {
          await nextTurn.promise;
          return snapshot();
        }
        await firstClock.promise;
        delivered = true;
        return route.fulfill({
          json: {
            sync: { kind: "events", head },
            events: [],
            now: clock,
          },
        });
      },
    );
    await page.goto(`${origin}/?world=clock-focus`);
    await page.waitForFunction(() => document.body.inert === false);
    await selectCard(page, "vale", { touch: width === 390 });
    const wait = readyActionButton(page, "wait");
    await wait.focus();
    const original = await wait.elementHandle();
    const glyph = await original.evaluateHandle((button) => button.firstChild);
    assert(
      await original.evaluate((button) => document.activeElement === button),
    );
    const nextPoll = page.waitForRequest(
      (request) =>
        delivered &&
        request.method() === "GET" &&
        request.url().endsWith("/worlds/clock-focus") &&
        request.headers()["x-cosyworld-sync"] === cursor,
    );
    firstClock.resolve();
    await nextPoll;
    assert(
      await original.evaluate((button) => button.isConnected),
      `${width}px: a clock update keeps the Wait button`,
    );
    assert(
      await original.evaluate((button) => document.activeElement === button),
      `${width}px: a clock update keeps keyboard focus`,
    );
    const mara = dispatchShared({ ...seats, actor: "mara", op: "view", world });
    playTurn(mara.actions.find((action) => action.kind === "wait"), "mara");
    nextTurn.resolve();
    await page.waitForFunction(
      (revision) => document.querySelector("#hand").dataset.presentedRevision === String(revision),
      world.revision,
    );
    assert(await original.evaluate((button, child) =>
      button.isConnected && document.activeElement === button && button.firstChild === child, glyph));
    assert.equal(await wait.getAttribute("aria-label"), "Wait");
    const current = state.actions.find((action) => action.kind === "wait" && !action.sleep);
    await Promise.all([
      page.waitForResponse((response) => response.request().postDataJSON()?.op === "play"),
      page.keyboard.press("Enter"),
    ]);
    assert.deepEqual(commands, [current], `${width}px: Enter plays the focused current action`);
    await page.waitForFunction((revision) =>
      document.querySelector("#hand").dataset.presentedRevision === String(revision), world.revision);
    assert(await original.evaluate((button) => !button.isConnected));
    await original.evaluate((button) => button.click());
    assert.equal(commands.length, 1, "The detached action cannot play again");
    assert.deepEqual(errors, []);
    console.log(
      `Shared clock and unrelated turns preserve the focused current action at ${width}px.`,
    );
  } finally {
    firstClock.resolve();
    nextTurn.resolve();
    await page.close();
  }
}
// The words a play's outcome shows: the status line, or once that is clear,
// a refused play's own disabled button.
const shows = (text) =>
  (document.querySelector("#play-status").hidden
    ? document.querySelector("#card-actions [data-blocked=refused]")
        ?.textContent
    : document.querySelector("#play-status").textContent) === text;
async function settle(page, failed) {
  const deadline = Date.now() + 15000;
  while (failed && !failed() && Date.now() < deadline)
    await page.waitForTimeout(50);
  await page.waitForTimeout(2200);
}
async function checkPlayRecovery(width, scenario) {
  let world = dispatchShared({
    op: "create",
    save: encodeSave(createWorld()),
  }).world;
  const history = [],
    keys = [],
    errors = [];
  let releasePolls = false,
    pollFailed = false,
    failAfterRetry = false;
  const unaccepted = scenario.startsWith("unaccepted");
  const otherNotice = "Mara would like your attention.";
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/auth/account", (route) =>
    route.fulfill({ json: { authenticated: true, user_id: "smoke-user", account_revision: 0 } }),
  );
  await page.route(
    /\/card-game\/shared\/worlds\/recovery(?:\/command)?$/,
    async (route) => {
      const body = route.request().postDataJSON();
      if (body?.op === "play") {
        keys.push(body.key);
        if (
          scenario === "validation" ||
          (scenario === "unaccepted-retry-validation" && keys.length > 1)
        )
          return route.fulfill({
            status: 409,
            json: { error: "Choose a current play." },
          });
        {
          const firstUnaccepted = unaccepted && keys.length === 1;
          const actor = firstUnaccepted ? "mara" : "vale";
          const action = firstUnaccepted
            ? dispatchShared({
                op: "view",
                world,
                actor,
                claimed: ["vale", "mara"],
                present: ["vale", "mara"],
              }).actions.find((a) => a.kind === "wait")
            : body.action;
          const played = dispatchShared({
            op: "play",
            world,
            actor,
            claimed: ["vale", "mara"],
            present: ["vale", "mara"],
            action,
          });
          assert(played.ok);
          world = played.world;
          if (!firstUnaccepted)
            history.push({ play: body.key, room: "station", lines: [] });
        }
        if (!scenario.startsWith("unaccepted-retry") || keys.length === 1)
          return route.abort("failed");
      }
      if (
        releasePolls &&
        (scenario.endsWith("poll-error") || failAfterRetry) &&
        !pollFailed
      ) {
        pollFailed = true;
        return route.abort("failed");
      }
      const view = dispatchShared({
        op: "view",
        world,
        actor: "vale",
        claimed: ["vale"],
        present: ["vale"],
      });
      await route.fulfill({
        json: {
          ...view,
          id: "recovery",
          version: "full-card-world/9",
          claimed: [1, 0, 0, 0, 0, 0, 0, 0],
          present: [1, 0, 0, 0, 0, 0, 0, 0],
          now: Date.now(),
          queue:
            releasePolls && scenario === "queued"
              ? [{ id: keys[0], actor: "vale", status: "playing" }]
              : [],
          history: releasePolls && scenario !== "queued" ? history : [],
          notice:
            releasePolls && scenario === "new-notice" ? otherNotice : null,
        },
      });
    },
  );
  try {
    await page.goto(`${origin}/?world=recovery`);
    await page.waitForFunction(() => document.body.inert === false);
    await selectCard(page, "vale");
    await page.locator('#card-actions [data-action="wait"]').click();
    // A refused play says why on its own button while its cards stay
    // chosen; an unconfirmed send reads on the status line.
    const validation = scenario === "validation";
    const expected = validation
      ? "Choose a current play"
      : "The connection paused. Check the table, then try again.";
    await page.waitForFunction(shows, expected);
    releasePolls = true;
    // A recovered play that is queued or played retires the cue; its button
    // shows the pending play.
    if (["accepted", "accepted-poll-error", "queued"].includes(scenario))
      await page.waitForFunction(
        () => document.querySelector("#play-status").hidden,
      );
    else if (scenario === "new-notice")
      await page.waitForFunction(
        (text) => document.querySelector("#play-status").textContent === text,
        otherNotice,
      );
    await settle(page, scenario.endsWith("poll-error") && (() => pollFailed));
    if (scenario.endsWith("poll-error")) assert(pollFailed);
    assert.equal(
      keys.length,
      1,
      "Polling preserves the single submitted play.",
    );
    assert.equal(world.turn, scenario === "validation" ? 0 : 1);
    if (unaccepted || validation) await page.waitForFunction(shows, expected);
    if (scenario === "new-notice")
      assert.equal(
        await page.locator("#play-status").textContent(),
        otherNotice,
      );
    if (scenario.startsWith("unaccepted-retry")) {
      const validation = scenario.endsWith("validation");
      await page.locator('#card-actions [data-action="wait"]').click();
      // Its cards are still chosen, so the refused play's own button says
      // why, disabled, and the status line stays clear.
      await page.waitForFunction(
        validation
          ? shows
          : () => document.querySelector("#play-status").hidden,
        "Choose a current play",
      );
      failAfterRetry = true;
      await settle(page, () => pollFailed);
      assert(pollFailed);
      // A successful new play retires its earlier retry cue.
      await page.waitForFunction(
        validation
          ? shows
          : () => document.querySelector("#play-status").hidden,
        "Choose a current play",
      );
      assert.equal(keys.length, 2);
      assert.equal(world.turn, validation ? 1 : 2);
    }
    assert.deepEqual(errors, []);
    console.log(`Shared play recovery ${scenario} passed at ${width}px.`);
  } finally {
    await page.close();
  }
}
try {
  for (const width of [1440, 390]) await checkClockFocus(width);
  for (const width of [1440, 390]) {
    let world = dispatchShared({
      op: "create",
      save: encodeSave(createWorld()),
    }).world;
    const view = () =>
      dispatchShared({
        op: "view",
        world,
        actor: "vale",
        claimed: ["vale"],
        present: ["vale"],
      });
    const snapshot = () => ({
      ...view(),
      id: "ordering",
      version: "full-card-world/9",
      claimed: [1, 0, 0, 0, 0, 0, 0, 0],
      present: [1, 0, 0, 0, 0, 0, 0, 0],
      now: 1000,
      queue: [],
      history: [],
    });
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      isMobile: width === 390,
      hasTouch: width === 390,
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/auth/account", (route) =>
      route.fulfill({ json: { authenticated: true, user_id: "smoke-user", account_revision: 0 } }),
    );
    let hold = false;
    let release;
    await page.route(
      /\/card-game\/shared\/worlds\/ordering(?:\/command)?$/,
      async (route) => {
        const body = route.request().postDataJSON();
        if (body?.op === "play") {
          const played = dispatchShared({
            op: "play",
            world,
            actor: "vale",
            claimed: ["vale"],
            present: ["vale"],
            action: body.action,
          });
          assert(played.ok);
          world = played.world;
        }
        if (!body && hold) {
          hold = false;
          const stale = snapshot();
          await new Promise((resolve) => {
            release = resolve;
          });
          await route.fulfill({ json: stale });
        } else await route.fulfill({ json: snapshot() });
      },
    );
    await page.goto(`${origin}/?world=ordering`);
    await page.waitForFunction(() => document.body.inert === false);
    await selectCard(page, "pond", { touch: width === 390 });
    hold = true;
    const holdDeadline = Date.now() + 15000;
    while (!release && Date.now() < holdDeadline)
      await new Promise((resolve) => setTimeout(resolve, 25));
    assert(release, "The next poll reaches the held response.");
    await page.locator('#card-actions [data-action="move"]').click();
    await page.waitForFunction(() =>
      document.querySelector("#backdrop").src.includes("pond"),
    );
    const revision = world.revision;
    assert.equal(world.actors.vale.place, "pond");
    release();
    await page.waitForTimeout(300);
    assert.equal(
      await page.locator("#stage").getAttribute("data-presented-revision"),
      String(revision),
    );
    assert(
      (await page.locator("#backdrop").getAttribute("src")).includes("pond"),
    );
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      `Shared delayed poll keeps the accepted pond arrival at ${width}px.`,
    );
  }
  for (const width of [1440, 390])
    for (const scenario of [
      "accepted",
      "accepted-poll-error",
      "queued",
      "new-notice",
      "unaccepted",
      "unaccepted-poll-error",
      "unaccepted-retry",
      "unaccepted-retry-validation",
      "validation",
    ])
      await checkPlayRecovery(width, scenario);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
