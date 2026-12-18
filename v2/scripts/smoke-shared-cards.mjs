import { botToken, discordWorld } from "./discord-world-fixture.mjs";
import assert from "node:assert/strict";
import {
  clearSelection,
  holdItem,
  revealCard,
  readyActionButton,
  selectCard,
  openSettings,
  closeSettings,
} from "./card-browser-helpers.mjs";
import { mkdtemp, mkdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { orchestratorBinary } from "./cargo-target.mjs";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright";
import {
  createWorld,
  encodeSave,
  exits,
  legalActions,
  play,
  seedRun,
} from "../card-game/world.mjs";
import { enableMotives } from "../card-game/motives.mjs";
import { humanAvatars } from "../card-game/human-cast.mjs";
import { chanceLine } from "../card-game/voice-chance.mjs";
import { currentScene, backdrop } from "../card-game/scene.mjs";
import { preferredLocations } from "../card-game/preferred-locations.mjs";
import coreLocations from "../card-game/assets/staging/core.json" with { type: "json" };
import { packFixtures, transports } from "../card-game/pack-registry.mjs";

const dir = await mkdtemp(join(tmpdir(), "shared-full-world-smoke-"));
const output = resolve("output/shared-cards");
await mkdir(output, { recursive: true });
const voiceClip = await readFile(new URL("../card-game/assets/voices/vale.mp3", import.meta.url));
const requests = [];
const syncReplies = [];
const replies = new Map();
const providerTiming = new Map();
let holdReplies = false;
let failReplies = false;
const waitingReplies = [];
// Conversation prompts name the speaker and ask for its spoken words.
function speakerOf(input) {
  const system = input.messages?.find((message) => message.role === "system");
  if (!system?.content.includes("Reply with only what you say aloud")) return null;
  return (
    system.content.match(/^You are (?:the |a |an )?([^,.\n]+)/iu)?.[1] ?? null
  );
}
// A fresh managed room requests waking thoughts, memories and a check
// for facts carried by speech alongside its regular conversation turns.
function fixtureForNarrative(input, direction, prompt) {
  if (prompt.includes("State: waking") && prompt.includes("What is your first waking thought?"))
    return "I am awake.";
  if (/^(?:Recall this place|Write one short first-person memory paragraph per place)/u.test(direction)) {
    const { places } = JSON.parse(input.messages.at(-1).content);
    return JSON.stringify(Object.fromEntries(
      places.map(({ id, name }) => [id, "I remembered " + name + "."]),
    ));
  }
  if (direction.startsWith("Decide whether the reply communicates the fact to the listener.")) {
    const { fact, reply } = JSON.parse(input.messages.at(-1).content);
    const conveys = reply.includes(fact);
    return JSON.stringify({ conveys, evidence: conveys ? fact : "" });
  }
  return null;
}
// Ordinary lines only sometimes get a hosted voice. Choose a Vale
// reply eligible under the actual rule so both readers can test playback.
function fixtureLine(input, fact) {
  const say = (n) => (fact ? fact + " " : "") + "I pause for " + n + " quiet breaths.";
  if (speakerOf(input) !== "Vale") return say(requests.length);
  for (let n = 0; n < 1000; n++) {
    const text = say(requests.length * 1000 + n);
    if (chanceLine("vale", text)) return text;
  }
  assert.fail("No voiced fixture line found for Vale.");
}
const provider = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const input = JSON.parse(body || "{}");
  if (req.url === "/v1/audio/speech") {
    assert.equal(typeof input.input, "string");
    assert.equal(input.response_format, "mp3");
    res.writeHead(200, { "Content-Type": "audio/mpeg" });
    res.end(voiceClip);
    return;
  }
  assert.equal(req.url, "/v1/chat/completions");
  requests.push(input);
  const timing = {
    speaker: speakerOf(input),
    started: Date.now(),
    held: holdReplies,
  };
  providerTiming.set(input, timing);
  res.on("close", () => {
    timing.closed = Date.now();
    timing.finished = res.writableFinished;
  });
  if (holdReplies) await new Promise((resolve) => waitingReplies.push(resolve));
  if (failReplies) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        model: input.model,
        choices: [{ message: { content: "" }, finish_reason: "stop" }],
      }),
    );
    return;
  }
  // The last conversation message is the line answered or "X is here.".
  // Other parts keep "Current scene:" and a cue.
  const prompt = input.messages.map((message) => message.content).join("\n");
  const direction = input.messages[0].content;
  const auxiliary = fixtureForNarrative(input, direction, prompt);
  const reflection = input.messages.map(({ role }) => role).join(",") === "system,user,assistant,user" &&
    direction.startsWith("You are ") && !speakerOf(input) &&
    input.messages[1].content === "…" && input.messages[3].content === "…" &&
    /(?:I think to myself:|Who I am now:)$/u.test(input.messages[2].content);
  const movement = direction.match(/^My next reply is one short description of (.+?)'s observable body language,/u)?.[1];
  const expression = direction.startsWith("My next reply contains two to five of these symbols only:")
    ? "👋✨" : movement ? `${movement} tilts their head.` : null;
  assert.equal(typeof input.messages.at(-1).content, "string");
  if (!auxiliary && !expression && !reflection) assert.match(prompt, /Current scene:|^You are .+ Reply with only what you say aloud[.,]/mu);
  if (!auxiliary && !speakerOf(input) && !expression && !reflection)
    assert.match(input.messages.at(-1).content.trim(), /:$/u);
  timing.replied = Date.now();
  // A recorded fact the speaker may mention (for example, telling a resident
  // what it wants) is voiced in its own words; the validator checks it.
  const fact = prompt.match(
    /If it fits the conversation, I mention: (.+?)\s*$/mu,
  )?.[1];
  // A place's caption is impersonal: the validator refuses "I" there.
  const caption = /^An atmospheric caption/u.test(input.messages[0].content);
  const content = auxiliary || expression || (reflection ? "I remember this quiet moment." : caption
    ? `The air holds still for ${requests.length} quiet breaths.`
    : fixtureLine(input, fact));
  replies.set(input, content);
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({
      model: input.model,
      choices: [{ message: { content }, finish_reason: "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 20 },
    }),
  );
});
await new Promise((resolve) => provider.listen(0, "127.0.0.1", resolve));
const port = Number(process.env.COSYWORLD_SHARED_SMOKE_PORT || 4183);
const origin = `http://localhost:${port}`;
const env = {
  ...process.env,
  COSYWORLD_BOT_TOKEN: botToken,
  COSYWORLD_PRIMARY_GAME: "cards",
  COSYWORLD_V2_ADDR: `127.0.0.1:${port}`,
  COSYWORLD_V2_EVENT_DB_PATH: join(dir, "events.sqlite"),
  COSYWORLD_V2_SNAPSHOT_PATH: "off",
  COSYWORLD_V2_RESIDENT_CONTINUITY_PATH: join(dir, "residents.json"),
  COSYWORLD_WEBAUTHN_ORIGIN: origin,
  COSYWORLD_WEBAUTHN_RP_ID: "localhost",
  COSYWORLD_DEPLOY_PROFILE: "development",
  COSYWORLD_AI_BASE_URL: `http://127.0.0.1:${provider.address().port}/v1`,
  COSYWORLD_AI_API_KEY: "local-fixture",
  COSYWORLD_AI_MODEL: "openai/gpt-4.1-mini",
  COSYWORLD_CARD_TEXT_MODEL: "openai/gpt-4.1-mini",
  // Queue inspection deliberately holds the provider while both layouts are checked.
  // Keep that fixture budget below the shared worker's 60-second reservation.
  COSYWORLD_CARD_TEXT_CALL_TIMEOUT_SECS: "45",
  COSYWORLD_CARD_TEXT_SCENE_TIMEOUT_SECS: "50",
};
for (const key of [
  "OPENROUTER_API_KEY",
  "OPENAI_API_KEY",
  "COSYWORLD_AI_REGISTRY_JSON",
  "COSYWORLD_CARD_CHARACTER_MODELS_JSON",
])
  delete env[key];
let processLog = "",
  child,
  browser;
function start() {
  child = spawn(
    process.env.COSYWORLD_SHARED_BINARY ||
      process.env.COSYWORLD_SMOKE_BINARY ||
      orchestratorBinary(),
    [],
    {
      cwd: resolve("v2/orchestrator-rust"),
      env,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout.on("data", (data) => {
    processLog += data;
  });
  child.stderr.on("data", (data) => {
    processLog += data;
  });
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  const ended = new Promise((resolve) => child.once("exit", resolve));
  child.kill("SIGTERM");
  await ended;
}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function serverDiagnostics() {
  const warnings = processLog
    .split("\n")
    .filter((line) =>
      /\b(?:WARN|ERROR)\b|Exception|shared card publication failed/u.test(line),
    )
    .slice(-20)
    .join("\n");
  return [warnings, processLog.slice(-3000)].filter(Boolean).join("\n");
}
async function until(test, label, rounds = 40, interval = 1250) {
  let last = "";
  for (let n = 0; n < rounds; n++) {
    try {
      if (await test()) return;
    } catch (error) {
      last = error.message;
    }
    await delay(interval);
  }
  throw new Error(`Timed out: ${label}\n${last}\n${serverDiagnostics()}`);
}
const ready = () =>
  until(async () => (await fetch(origin + "/health")).ok, "server starts");
async function expectStage(page, recent) {
  const state = await snapshot(page);
  const cast = currentScene({
    ...state.world,
    playerActorId: state.actor,
  }).slots.filter(Boolean);
  recent = [...recent, ...cast.filter((actor) => !recent.includes(actor))];
  assert.deepEqual(
    new Set(recent),
    new Set(cast),
    "the expected players share the stage with its current residents",
  );
  const place = state.world.actors[state.actor].place;
  const spots = preferredLocations(place, backdrop(place, state.world), cast, coreLocations.places);
  const scales = recent.map((id, rank) => Math.sqrt([13, 8, 5, 3, 2, 1][rank] / 13) * (spots[id]?.[2] ?? 1));
  await page.waitForFunction(({ ids, scales }) => {
    const stage = document.getElementById("stage").getBoundingClientRect();
    const figures = [...document.querySelectorAll('#cast .portrait[aria-hidden="false"]')];
    return figures.length === ids.length && ids.every((id) => figures.some((figure) => figure.dataset.avatar === id)) &&
      figures.every((figure) => {
        const rank = ids.indexOf(figure.dataset.avatar);
        const size = parseFloat(figure.style.getPropertyValue("--stage-size")) / 100;
        const rect = figure.getBoundingClientRect();
        const style = getComputedStyle(figure);
        return Math.abs(size - scales[rank]) < 0.01 &&
          figure.dataset.depth === (rank < 2 ? "foreground" : "back") &&
          style.visibility === "visible" && Number(style.opacity) >= 0.99 &&
          rect.width > 0 && rect.height > 0 &&
          rect.left >= stage.left - 1 && rect.right <= stage.right + 1 &&
          rect.top >= stage.top - 1 && rect.bottom <= stage.bottom + 1;
      });
  }, { ids: recent, scales });
}
const names = ["vale", "mara", "ash", "nell", "tavi", "rue", "orin", "ada"];
const avatarOf = (id) => humanAvatars.find((a) => a.id === id);
const ships = new Set(Object.values(transports).map((t) => t.place));
// Each avatar's walk from home in this world's rules: alone, holding its own
// belonging, ringing any fixture it passes (the clearing's Steam Clock opens
// its crossing to the pond), and never boarding a ship. Returns place -> path.
function walkingRoutes(world, id) {
  const s = structuredClone(world);
  s.controlledActors = s.presentActors = s.heldActors = [id];
  s.items[avatarOf(id).item.id].holder = id;
  for (const [fixture, { packId }] of Object.entries(packFixtures))
    if (s.packs[packId]) (s.packs[packId].sounds ??= {})[fixture] = s.turn + 3;
  const start = id === "vale" ? world.actors.vale.place : avatarOf(id).home.id;
  const routes = new Map([[start, [start]]]);
  for (const [place, path] of routes) {
    s.actors[id].place = place;
    for (const to of exits(s, place, id))
      if (!ships.has(to) && !routes.has(to)) routes.set(to, [...path, to]);
  }
  return routes;
}
// Since #1994 each home's door is the world's seeded pick, so the visitors
// meet where the most avatars can walk, then by the fewest steps in all.
function meetingPlan(world) {
  const routes = Object.fromEntries(
    names.map((id) => [id, walkingRoutes(world, id)]),
  );
  const [best] = [...new Set(names.flatMap((id) => [...routes[id].keys()]))]
    .map((place) => {
      const who = names.filter((id) => routes[id].has(place));
      const steps = who.reduce((n, id) => n + routes[id].get(place).length, 0);
      return { place, who, steps };
    })
    .sort(
      (a, b) =>
        b.who.length - a.who.length ||
        a.steps - b.steps ||
        a.place.localeCompare(b.place),
    );
  return { ...best, routes };
}
let seed = enableMotives(createWorld({ opening: true }));
// Stow to open the mirror, cross, then hold the lamp at the pond.
seed = holdItem(seed, null);
const crossing = legalActions(seed).find((a) => a.kind === "move" && a.target === "pond");
assert(crossing, "the dark attic opens the way to the pond");
const crossed = play(seed, crossing);
assert(crossed.ok);
seed = holdItem(crossed.state, "lamp");
seedRun(seed, 3160098175);
const initialSave = encodeSave(seed);
const seen = [
  ...Object.keys(seed.actors),
  ...Object.keys(seed.items),
  "attic",
  "pond",
  "station",
];
let worldId;
const apiAt = new WeakMap();
async function api(page, body) {
  const at = Math.max(apiAt.get(page) || 0, Date.now());
  apiAt.set(page, at + 1500);
  await delay(Math.max(0, at - Date.now()));
  return page.evaluate(
    async ({ worldId, body }) => {
      const response = await fetch(
        `/card-game/shared/worlds/${worldId}${body ? "/command" : ""}`,
        body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {},
      );
      return { status: response.status, body: await response.json() };
    },
    { worldId, body },
  );
}
const snapshot = async (page) => {
  const response = await api(page);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return response.body;
};
async function hold(page, item) {
  const { actor, world } = await snapshot(page);
  const response = await api(page, { op: "hold", action: { item, revision: world.revision } });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.world.turn, world.turn, "holding takes no turn");
  assert.equal(response.body.world.actors[actor].heldItem, item);
  return response.body;
}
const idle = (page) =>
  until(
    async () =>
      !(await snapshot(page)).queue.some(
        (q) => q.actor === names[pages.indexOf(page)],
      ),
    "player's queued play finishes",
    60,
    2000,
  );
const pages = [],
  sessions = [],
  errors = [];
async function actionFor(page, kind, target = undefined, item = undefined) {
  const state = await snapshot(page);
  const actions = legalActions({ ...state.world, playerActorId: state.actor });
  return actions.find(
    (a) =>
      a.kind === kind &&
      (target === undefined || a.target === target) &&
      (item === undefined || a.item === item),
  );
}
async function perform(page, kind, target = undefined, item = undefined) {
  const action = await actionFor(page, kind, target, item);
  assert(action, `available ${kind} ${target || ""} ${item || ""}`);
  const result = await api(page, {
    op: "play",
    key: crypto.randomUUID(),
    action,
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  await idle(page);
  const finished = await snapshot(page);
  const recent = finished.history.find(
    (entry) => entry.actor === finished.actor,
  );
  if (kind === "move")
    assert.equal(
      finished.world.actors[finished.actor].place,
      target,
      `${finished.actor} completes the queued move: ${JSON.stringify(recent)}`,
    );
  if (kind === "take")
    assert.equal(
      finished.world.items[item].holder,
      finished.actor,
      `${finished.actor} completes the queued pickup: ${JSON.stringify(recent)}`,
    );
  return finished;
}
// A viewer hears the room only once they have uncovered their own avatar
// and the place it stands in (#1575), so a new visitor taps both first.
async function wake(page) {
  const { actor, world } = await snapshot(page);
  await page.locator(`#hand [data-card="${actor}"]`).waitFor({ state: "attached" });
  for (const id of [actor, world.actors[actor].place])
    await until(async () => {
      const card = page.locator(`#hand [data-card="${id}"]`);
      if (!(await card.count())) return true;
      if ((await card.getAttribute("data-unrevealed")) !== "true") return true;
      await revealCard(page, id);
      return false;
    }, `${actor} uncovers ${id}`);
  await clearSelection(page);
}
async function readSharedLine(page, text, finishEarlier = false) {
  await until(async () => {
    if ((await page.locator("#dialogue-text").textContent())?.trim() === text)
      return true;
    const next = page.locator(finishEarlier ? "#dialogue-advance" : '#dialogue-advance[data-revealing="false"][aria-label="Continue to the next beat"]');
    if (await next.isVisible()) await next.click();
    return false;
  }, `the reader reaches ${text}`, 80, 250);
}
async function expectSharedReveal(page, requestStart, speaker = "Vale") {
  let expected;
  await until(() => {
    const human = requests
      .slice(requestStart)
      .find((request) => speakerOf(request) === speaker);
    expected = replies.get(human);
    return typeof expected === "string";
  }, "the selected human receives its plain fixture reply");
  // Observe the actual letter transitions in-page, even when the driver checks later.
  try {
    await readSharedLine(page, expected);
    await page.waitForFunction(
      ({ expected, speaker }) => {
        const samples = window.sharedReveals.filter(
          (sample) =>
            sample.text === expected &&
            sample.speaker === speaker &&
            sample.shown > 0 &&
            sample.shown < sample.total,
        );
        return new Set(samples.map((sample) => sample.shown)).size >= 2;
      },
      { expected, speaker },
    );
  } catch (error) {
    console.error(
      "Shared reveal failure",
      JSON.stringify({
        expected,
        speaker,
        server: serverDiagnostics(),
        observed: await page.evaluate(() => window.sharedReveals),
        history: (await snapshot(page)).history.slice(0, 5),
        provider: requests.slice(requestStart).map((request) => ({
          ...providerTiming.get(request),
          reply: replies.get(request),
        })),
      }),
    );
    throw error;
  }
  return { text: expected, speaker };
}
// Step back through the beat stack, then tap the front card toward live.
async function catchUpWithStack(page) {
  await page.locator("#beat-behind").click({ position: { x: 80, y: 6 } });
  for (let step = 0; step < 200; step++) {
    if (!(await page.locator("#live-line").isVisible())) break;
    await page.locator("#dialogue-advance").click();
  }
  assert.equal(
    await page.locator("#live-line").isVisible(),
    false,
    "the front card steps forward to live",
  );
}
// ● live returns from an earlier beat with the newer count.
async function catchUpWithLive(page) {
  const latest = await page.locator("#dialogue-text").textContent();
  await page.locator("#beat-behind").click({ position: { x: 80, y: 6 } });
  const live = page.getByRole("button", { name: /^Return to live dialogue/ });
  assert(await live.isVisible());
  assert.match(await live.textContent(), /live\s*·\s*\d/u);
  await live.click();
  assert.equal(await live.isVisible(), false);
  assert.equal(await page.locator("#dialogue-text").textContent(), latest);
}
try {
  start();
  await ready();
  browser = await chromium.launch({ headless: true });
  for (let i = 0; i < 8; i++) {
    const context = await browser.newContext({
      viewport:
        i === 1 ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    });
    await context.addInitScript(() => {
      localStorage.setItem("cosyworld.room-music", JSON.stringify({ enabled: false }));
      window.sharedVoiceClips = 0;
      window.sharedReveals = [];
      window.addEventListener("DOMContentLoaded", () => {
        const text = document.getElementById("dialogue-text");
        new MutationObserver(() => {
          const total = text.querySelectorAll(".speech-letter").length;
          const shown = text.querySelectorAll(".speech-letter.revealed").length;
          if (shown > 0 && shown < total) {
            const sample = {
              text: text.textContent,
              speaker: document.getElementById("speaker").textContent.trim(),
              shown,
              total,
            };
            const previous = window.sharedReveals.at(-1);
            if (
              previous?.text !== sample.text ||
              previous?.speaker !== sample.speaker ||
              previous?.shown !== shown
            ) {
              window.sharedReveals.push(sample);
              if (window.sharedReveals.length > 400)
                window.sharedReveals.shift();
            }
          }
        }).observe(text, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["class"],
        });
      });
      const original = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration > 3) window.sharedVoiceClips++;
        return original.apply(this, args);
      };
    });
    if (i === 0)
      await context.addInitScript(
        ({ initialSave, seen }) => {
          const key = "cosyworld.reflected-shore.v1";
          if (!localStorage.getItem(key)) {
            localStorage.setItem(key, initialSave);
            localStorage.setItem(key + ".seen", JSON.stringify(seen));
          }
        },
        { initialSave, seen },
      );
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    pages.push(page);
    page.on("pageerror", (error) => errors.push(error.stack || error.message));
    page.on("response", async (response) => {
      if (
        !response.url().includes("/card-game/shared/worlds/") ||
        !response.ok()
      )
        return;
      try {
        const value = await response.json();
        if (value.sync) syncReplies.push({ player: i, value });
      } catch {}
    });
    const cdp = await context.newCDPSession(page);
    sessions.push(cdp);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    await page.goto(origin);
    await page.evaluate(async () =>
      (await import("/card-game/shared-auth.mjs")).passkey(true),
    );
  }
  const [vale, mara, , , , rue] = pages;
  worldId = await discordWorld(origin);
  async function joinRanked(page) {
    await page.goto(origin + "/?world=" + worldId);
    await page.locator('#lobby-worlds[aria-pressed="true"]').waitFor();
    await page.locator("#lobby-play").click();
    await page.waitForURL(/\?world=[^&]+$/);
    await page.locator("#toolbar-menu-button").waitFor();
  }
  await vale.reload();
  await joinRanked(vale);
  assert.equal(new URL(vale.url()).searchParams.get("world"), worldId);
  console.log("Vale has a managed seat with a fresh passkey.");
  const initial = await snapshot(vale);
  assert.equal(initial.mode, "worlds");
  assert.equal(initial.actor, "vale");
  assert.equal(initial.world.actors.vale.place, "attic");
  assert.equal(initial.world.turn, initial.world.began);
  const local = await vale.evaluate(() => localStorage.getItem("cosyworld.reflected-shore.v1"));
  assert(local, "the separate local run remains on this device");
  // While unclaimed these residents can pick up their own belongings.
  // Seat the cast before anyone plays so every home starts untouched.
  for (let i = 1; i < 8; i++) {
    // Fresh accounts automatically take distinct seats in this room.
    await joinRanked(pages[i]);
    assert.equal(new URL(pages[i].url()).searchParams.get("world"), worldId);
    await pages[i].locator("#shared-lobby").waitFor({ state: "hidden" });
    await pages[i].locator("#stage").waitFor({ state: "visible" });
    const home = await snapshot(pages[i]);
    const avatar = avatarOf(names[i]);
    assert.equal(home.actor, names[i]);
    assert.equal(home.world.items[avatar.item.id].holder, avatar.home.id);
    assert(
      !home.exits.includes(home.world.doors[avatar.home.id]),
      "new avatars start with a closed home door",
    );
  }
  assert.equal((await snapshot(vale)).claimed.filter(Boolean).length, 8);
  console.log("Eight fresh passkeys claimed distinct characters in the same room.");
  // Reach the pond using server actions. The local save already there must
  // never be the source of a ranked room or its progress.
  await idle(vale);
  await hold(vale, null);
  await perform(vale, "move", "pond");
  const shared = await hold(vale, "lamp");
  assert.equal(shared.world.actors.vale.place, "pond");
  assert.equal(shared.world.items.lamp.holder, "vale");
  assert.equal(shared.world.actors.vale.heldItem, "lamp");
  assert(shared.world.turn > initial.world.turn);
  assert(
    shared.world.actors.moth &&
      shared.world.actors.keeper &&
      shared.world.actors.badger,
  );
  assert(
    shared.world.actors["greek-antigone"] &&
      shared.world.items["greek-water-jar"],
  );
  for (const id of Object.keys(seed.packs)) assert(shared.world.packs[id], id);
  // The setup walk used the server command route. Reopen the browser
  // at that committed scene before testing the dialogue reader.
  await vale.reload();
  await wake(vale);
  for (const id of ["moth", "station"]) await revealCard(vale, id);
  await clearSelection(vale);
  await vale.locator("#stage").waitFor({ state: "visible" });
  const pondBackdrop = await vale.evaluate(async () =>
    (await import("/card-game/images.mjs")).imageUrl("./assets/pond.png"),
  );
  await until(
    async () =>
      (await vale.locator("#backdrop").getAttribute("src")) === pondBackdrop,
    "the original pond finishes rendering",
  );
  assert.equal(
    await vale.locator("#backdrop").getAttribute("src"),
    pondBackdrop,
  );
  assert(
    await vale.locator('#hand [data-card="moth"]').count(),
    "Pip stays in the existing pond hand",
  );
  assert(
    await vale.locator('#hand [data-card="station"]').count(),
    "the original station remains connected",
  );
  await wake(vale);
  // Unlike an imported save the walk has a live arrival exchange.
  // Read through its last line before testing the next two-speaker Talk.
  const arrival = shared.history.find((scene) => scene.room === "pond");
  await readSharedLine(vale, arrival.lines.at(-1).text, true);
  console.log("Vale reached the pond and finished reading the arrival.");
  const requestStart = requests.length;
  await selectCard(vale, "moth");
  await readyActionButton(vale, "talk").click();
  await vale.keyboard.press("Escape");
  // Read Vale's line, then continue to Pip's answer in the same play.
  await expectSharedReveal(vale, requestStart, "Vale");
  await vale.locator('#dialogue-advance[data-revealing="false"][aria-label="Continue to the next beat"]').click();
  await expectSharedReveal(vale, requestStart, "Pip");
  await vale.screenshot({
    path: join(output, "shared-dialogue-reveal.png"),
    fullPage: true,
  });
  // Finishing the latest line leaves the reader on that beat.
  await vale.locator("#dialogue-advance").click();
  const finishedText = await vale.locator("#dialogue-text").textContent();
  await delay(500);
  assert(
    (await vale.locator("#dialogue-text").textContent()).length >=
      finishedText.length,
    "a tap at live keeps the current beat",
  );
  await until(
    async () => (await snapshot(vale)).world.turn > shared.world.turn,
    "the original Talk button submits a shared play",
  );
  await idle(vale);
  assert(
    (await vale.evaluate(() => window.sharedVoiceClips)) > 0,
    "shared speech plays a hosted voice clip as its letters appear",
  );
  assert(
    requests.length > requestStart,
    "the shared NPC conversation reaches the provider",
  );
  assert.deepEqual(
    (await snapshot(vale)).history[0].lines.map((line) => line.actorId),
    ["vale", "moth"],
  );
  assert.equal((await hold(vale, null)).world.items.lamp.lit, false);
  for (const page of pages.slice(1)) await wake(page);
  const ownAvatarFirst = async (page) => {
    const state = await snapshot(page);
    const ids = await page
      .locator("#hand > .card-frame:not([data-pack]) > .card.avatar[data-card]")
      .evaluateAll((cards) => cards.map((card) => card.dataset.card));
    assert.equal(
      ids[0],
      state.actor,
      "the player's own avatar leads the groups outside the discovery pack",
    );
  };
  // Rue's carriage door opens at the station, its one authored door
  // (#1994); the route board must be near it.
  await perform(rue, "take", undefined, "routes");
  assert(await actionFor(rue, "move", "station"));
  assert(!(await actionFor(rue, "move", "pond")));
  const earlierCarriageExit = await actionFor(rue, "move", "station");
  await perform(rue, "drop", "train", "routes");
  await rue.reload();
  await rue
    .locator('#hand [data-card="routes"]')
    .waitFor({ state: "attached" });
  assert(!(await actionFor(rue, "move", "station")));
  assert.equal(
    (
      await api(rue, {
        op: "play",
        key: crypto.randomUUID(),
        action: earlierCarriageExit,
      })
    ).status,
    409,
  );
  await perform(rue, "take", undefined, "routes");
  await perform(rue, "move", "station");
  assert.equal((await snapshot(rue)).world.actors.rue.place, "station");
  await ownAvatarFirst(rue);
  await rue.reload();
  await rue.locator('#hand [data-card="rue"]').waitFor();
  assert(await actionFor(rue, "move", "train"));
  await perform(rue, "move", "train");

  // The theatre's one door opens at the clearing (#1994).
  const door = (await snapshot(mara)).world.doors.theatre;
  await mara.locator('#hand [data-card="mask"]').waitFor({ state: "attached" });
  assert.equal(await mara.locator(`#hand [data-card="${door}"]`).count(), 0);
  await until(
    () =>
      mara.locator("#cast > .portrait").evaluateAll(
        (figures) =>
          figures.length > 0 &&
          figures.every((figure) => {
            const image = figure.querySelector("img");
            return (
              image.complete &&
              image.naturalWidth > 0 &&
              Number(getComputedStyle(figure).opacity) >= 0.99
            );
          }),
      ),
    "Mara arrives beside the floor item",
  );
  await mara.screenshot({
    path: join(output, "item-floor-phone.png"),
    fullPage: true,
  });
  await selectCard(mara, "mask");
  await readyActionButton(mara, "take").click();
  await until(
    async () => (await snapshot(mara)).world.items.mask.holder === "mara",
    "pickup commits",
  );
  await idle(mara);
  // The door's place joins the location stack face down (#1780).
  await mara
    .locator(`#hand [data-card="${door}"]`)
    .waitFor({ state: "attached" });
  const earlierTravel = await actionFor(mara, "move", door);
  await clearSelection(mara);
  await selectCard(mara, "mask");
  await selectCard(mara, "theatre");
  await readyActionButton(mara, "drop").click();
  await until(
    async () => (await snapshot(mara)).world.items.mask.holder === "theatre",
    "put down commits",
  );
  await idle(mara);
  await until(
    async () => !(await mara.locator(`#hand [data-card="${door}"]`).count()),
    "put down closes the door's card",
  );
  assert.equal(
    (
      await api(mara, {
        op: "play",
        key: crypto.randomUUID(),
        action: earlierTravel,
      })
    ).status,
    409,
  );
  await mara.reload();
  await mara.locator('#hand [data-card="mask"]').waitFor({ state: "attached" });
  assert.equal(await mara.locator(`#hand [data-card="${door}"]`).count(), 0);
  await mara.setViewportSize({ width: 1440, height: 900 });
  await mara.screenshot({
    path: join(output, "item-floor-desktop.png"),
    fullPage: true,
  });
  await mara.setViewportSize({ width: 390, height: 844 });
  await perform(mara, "take", undefined, "mask");
  const plan = meetingPlan((await snapshot(vale)).world);
  const meet = plan.place;
  // Vale and Mara read the meeting; two more visitors fill the room, and a
  // fifth who could walk there finds it full.
  assert(plan.who.includes("vale") && plan.who.includes("mara"));
  assert(plan.who.length >= 5, `five can meet: ${JSON.stringify(plan)}`);
  const [ashId, nellId, taviId] = plan.who.filter(
    (id) => id !== "vale" && id !== "mara",
  );
  const [ash, nell, tavi] = [ashId, nellId, taviId].map(
    (id) => pages[names.indexOf(id)],
  );
  console.log(`The visitors meet at ${meet}: ${plan.who.join(", ")}.`);
  // Walk an avatar's route to the meeting, ringing a fixture where a crossing
  // waits on sound; `short` stops that many steps early.
  async function walk(id, short = 0) {
    const page = pages[names.indexOf(id)];
    const path = plan.routes[id].get(meet);
    const here = (await snapshot(page)).world.actors[id].place;
    for (const to of path.slice(path.indexOf(here) + 1, path.length - short)) {
      if (!(await actionFor(page, "move", to))) await perform(page, "ring");
      await perform(page, "move", to);
    }
  }
  await walk("vale");
  await walk("mara");
  await ownAvatarFirst(mara);
  assert.equal((await hold(vale, "lamp")).world.items.lamp.lit, true);
  await perform(mara, "move", "attic");
  assert.equal(
    (await snapshot(mara)).world.actors.mara.place,
    "attic",
    "a friend uses the existing mirror route",
  );
  await perform(mara, "move", meet);
  for (const id of [ashId, nellId, taviId]) {
    const page = pages[names.indexOf(id)];
    const item = avatarOf(id).item.id;
    if ((await snapshot(page)).world.items[item].holder !== id)
      await perform(page, "take", undefined, item);
    await walk(id, id === taviId ? 1 : 0);
  }
  // The last step is open but for the four humans in the room.
  const roomy = async () => {
    const world = (await snapshot(tavi)).world;
    const present = world.presentActors.filter((id) => id !== nellId);
    return exits(
      { ...world, presentActors: present },
      world.actors[taviId].place,
      taviId,
    ).includes(meet);
  };
  if (!(await roomy())) await perform(tavi, "ring");
  assert(await roomy(), "only the room's four humans close the last step");
  assert(
    !(await actionFor(tavi, "move", meet)),
    "full room hides the route while NPCs still fit",
  );
  await tavi.locator(`#hand [data-card="${meet}"][data-locked="true"]`).waitFor({ state: "attached" });
  assert(
    (await snapshot(vale)).world.actors.moth,
    "original NPC remains part of shared world",
  );
  const beforeForgery = (await snapshot(vale)).world.revision;
  const forged = { ...(await actionFor(vale, "wait")), actor: "mara" };
  assert.equal(
    (await api(vale, { op: "play", key: crypto.randomUUID(), action: forged }))
      .status,
    409,
  );
  assert.equal((await snapshot(vale)).world.revision, beforeForgery);
  for (const page of [vale, mara]) {
    await wake(page);
    const state = await snapshot(page);
    for (const id of currentScene({ ...state.world, playerActorId: state.actor }).slots.filter(Boolean))
      await revealCard(page, id);
    await clearSelection(page);
    const latest = state.history.find((scene) => scene.room === meet).lines.at(-1);
    await readSharedLine(page, latest.text, true);
    await catchUpWithStack(page);
    await catchUpWithLive(page);
  }
  const clipsBefore = await Promise.all(
    [vale, mara].map((page) => page.evaluate(() => window.sharedVoiceClips)),
  );
  const slow = Number(process.env.COSYWORLD_SHARED_CPU_SLOWDOWN || 1);
  const latency = Number(process.env.COSYWORLD_SHARED_NETWORK_LATENCY || 0);
  for (const session of sessions.slice(0, 2)) {
    if (slow > 1)
      await session.send("Emulation.setCPUThrottlingRate", { rate: slow });
    if (latency > 0)
      await session.send("Network.emulateNetworkConditions", {
        offline: false,
        latency,
        downloadThroughput: 5000000,
        uploadThroughput: 5000000,
      });
  }
  const queueRequestStart = requests.length;
  holdReplies = true;
  const queued = [];
  for (const page of [vale, mara, ash, nell]) {
    const command = {
      op: "play",
      key: crypto.randomUUID(),
      action: await actionFor(page, "wait"),
    };
    assert.equal((await api(page, command)).status, 200);
    queued.push(command);
  }
  await until(() => waitingReplies.length > 0, "first queued speech starts");
  assert.equal((await snapshot(vale)).queue.length, 4);
  // Vale's Wait is committed before its speech, so Vale holds the front of
  // the stage while the later Waits are still queued.
  for (const page of [vale, mara]) {
    await expectStage(page, ["vale", nellId, ashId, "mara"]);
    // Waiting plays have no chips (owner, 2026-11-01).
    assert.equal(
      await page.locator("#shared-queue, .shared-play-avatar").count(),
      0,
    );
    assert.equal(await page.locator("#live-line").isVisible(), false);
    await page.locator("#beat-behind").click({ position: { x: 80, y: 6 } });
    const returnLive = page.getByRole("button", {
      name: /^Return to live dialogue/,
    });
    assert.equal(await returnLive.count(), 1);
    await returnLive.click();
    assert.equal(await page.locator("#live-line").isVisible(), false);
    await page.screenshot({
      path: join(
        output,
        page === vale ? "shared-queue-desktop.png" : "shared-queue-phone.png",
      ),
      fullPage: true,
    });
    if (page === mara) {
      await page.setViewportSize({ width: 390, height: 640 });
      await expectStage(page, ["vale", nellId, ashId, "mara"]);
      await page.waitForFunction(() => {
        const dialogueTop = document
          .querySelector(".dialogue")
          .getBoundingClientRect().top;
        return [
          ...document.querySelectorAll(
            '#cast .portrait[data-depth="foreground"]',
          ),
        ].every((figure) => {
          const rect = figure.getBoundingClientRect();
          return rect.top + rect.height * 0.25 < dialogueTop;
        });
      });
      await page.screenshot({
        path: join(output, "shared-stage-short-phone.png"),
        fullPage: true,
      });
      await page.setViewportSize({ width: 390, height: 844 });
    }
  }
  assert.equal(
    (await api(vale, { ...queued[0], key: crypto.randomUUID() })).status,
    409,
  );
  assert.equal(
    (await api(vale, queued[0])).status,
    200,
    "repeated play key is idempotent",
  );
  // A waiting player withdraws its play. While Vale's play is being voiced,
  // the room's Thinking card is Vale's (app.mjs withPending), so the visitor
  // sends the cancel its own Thinking card would send.
  assert.equal(
    (await api(ash, { op: "cancel", key: queued[2].key })).status,
    200,
  );
  await until(
    async () => (await snapshot(vale)).queue.length === 3,
    "a waiting player withdraws its play",
  );
  await Promise.all(
    [vale, mara].map((page) =>
      page.evaluate(() => {
        window.sharedReveals = [];
      }),
    ),
  );
  await delay(Number(process.env.COSYWORLD_SHARED_PROVIDER_HOLD_MS || 0));
  for (const request of requests.slice(queueRequestStart)) {
    const timing = providerTiming.get(request);
    if (timing.held)
      assert.equal(
        timing.closed,
        undefined,
        `The held fixture reply stays connected: ${JSON.stringify(timing)}`,
      );
  }
  // Keep one reader in a menu while every queued scene reaches the browser.
  // Closing it must reveal Vale, Mara and the third visitor in order, with
  // partial letters.
  const speakers = ["Vale", "Mara", avatarOf(nellId).name];
  await openSettings(mara);
  holdReplies = false;
  for (const resolve of waitingReplies.splice(0)) resolve();
  await Promise.all([vale, mara, nell].map(idle));
  await closeSettings(mara);
  for (const page of [vale, mara]) {
    const expected = [];
    for (const speaker of speakers)
      expected.push(await expectSharedReveal(page, queueRequestStart, speaker));
    const order = await page.evaluate(
      (expected) => [
        ...new Set(
          window.sharedReveals
            .filter((sample) =>
              expected.some(
                (line) =>
                  line.speaker === sample.speaker && line.text === sample.text,
              ),
            )
            .map((sample) => sample.speaker),
        ),
      ],
      expected,
    );
    assert.deepEqual(
      order,
      speakers,
      "shared readers see every queued speaker in order",
    );
  }
  for (const page of [vale, mara]) {
    await expectStage(page, [nellId, "mara", "vale", ashId]);
    await page.screenshot({
      path: join(
        output,
        page === vale ? "shared-stage-desktop.png" : "shared-stage-phone.png",
      ),
      fullPage: true,
    });
  }
  for (const [index, page] of [vale, mara].entries())
    assert(
      (await page.evaluate(() => window.sharedVoiceClips)) >
        clipsBefore[index],
      "the next shared exchange animates and sounds after arrow-only catch-up",
    );
  const first = await snapshot(vale),
    other = await snapshot(mara);
  assert.deepEqual(
    first.history[0].lines.map((line) => line.actorId),
    [first.history[0].actor],
  );
  assert.deepEqual(
    first.history[0],
    other.history[0],
    "people in the room receive one shared exchange",
  );
  await until(
    async () =>
      (await vale.locator("#dialogue-text").textContent()).includes(
        "quiet breaths.",
      ),
    "the shared actor line stays visible",
  );
  assert.equal((await api(vale, { op: "nudge", target: "mara" })).status, 200);
  await until(
    async () => (await snapshot(mara)).nudge === "vale",
    "nudge reaches friend",
  );
  await perform(vale, "give", "mara", "lamp");
  assert.equal((await snapshot(vale)).world.items.lamp.holder, "mara");
  await perform(mara, "move", "station");
  assert.equal((await snapshot(mara)).world.actors.mara.place, "station");
  const stationBackdrop = await mara.evaluate(async () =>
    (await import("/card-game/images.mjs")).imageUrl("./assets/station.png"),
  );
  await until(
    async () =>
      (await mara.locator("#backdrop").getAttribute("src")) === stationBackdrop,
    "the original station finishes rendering",
  );
  assert.equal(
    await mara.locator("#backdrop").getAttribute("src"),
    stationBackdrop,
  );
  await walk(taviId);
  const saved = await snapshot(vale);
  await stop();
  start();
  await ready();
  await vale.reload();
  await until(
    async () => (await snapshot(vale)).world.revision === saved.world.revision,
    "restart restores shared world",
  );
  const restored = await snapshot(vale);
  assert.equal(restored.actor, "vale");
  assert.deepEqual(restored.world.items, saved.world.items);
  for (const id of ["vale", "mara"]) {
    assert.deepEqual(
      restored.world.actors[id].want,
      saved.world.actors[id].want,
    );
    assert.equal(restored.world.actors[id].xp, saved.world.actors[id].xp);
  }
  assert.deepEqual(restored.history, saved.history);
  assert.equal(
    await vale.evaluate(() =>
      localStorage.getItem("cosyworld.reflected-shore.v1"),
    ),
    initialSave,
    "the source browser save remains available",
  );
  for (const [i, page] of [vale, mara].entries()) {
    await until(
      async () =>
        (await page.locator("#backdrop").getAttribute("src")) ===
        (i ? stationBackdrop : pondBackdrop),
      "reconnected game finishes rendering",
    );
    await page.locator("#toolbar-menu-button").waitFor({ state: "visible" });
    await until(
      async () =>
        await page
          .locator("#backdrop")
          .evaluate((img) => img.complete && img.naturalWidth > 0),
      "reconnected room art loads",
    );
    assert.equal(
      (await page.locator("body").innerText()).includes("Failed to fetch"),
      false,
      "a lost connection shows no error text",
    );
    await until(
      async () =>
        await page.locator("#cast > .portrait").evaluateAll(
          (figures) =>
            figures.length > 0 &&
            figures.every((figure) => {
              const image = figure.querySelector("img");
              const body = figure.querySelector(".portrait-body");
              return (
                image.complete &&
                image.naturalWidth > 0 &&
                getComputedStyle(figure).visibility === "visible" &&
                Number(getComputedStyle(figure).opacity) >= 0.99 &&
                Number(getComputedStyle(body).opacity) >= 0.99
              );
            }),
        ),
      "present cast finishes its arrival",
    );
    await page.screenshot({
      path: join(output, `same-world-${i ? "phone" : "desktop"}.png`),
      fullPage: true,
    });
  }
  // The journal's ops after a sequence number, read and closed at once.
  const journalOps = (after) => {
    const db = new DatabaseSync(join(dir, "events.sqlite"), { readOnly: true });
    try {
      return db
        .prepare(
          "SELECT seq, json_extract(command, '$.op') AS op FROM card_full_log WHERE seq > ? ORDER BY seq",
        )
        .all(after);
    } finally {
      db.close();
    }
  };
  for (const width of [1440, 390]) {
    await vale.setViewportSize({ width, height: 900 });
    failReplies = true;
    // A Talk always voices Vale; a Wait may pass in silence.
    const action = await actionFor(vale, "talk");
    assert(action, "Vale has someone at the pond to talk with");
    const command = { op: "play", key: crypto.randomUUID(), action };
    const seq = journalOps(0).at(-1).seq;
    assert.equal((await api(vale, command)).status, 200);
    // Words that fail complete the play as silence: the seat frees at once,
    // nothing is journaled for them, and Vale's beat shows "…" alone.
    await until(
      async () => {
        const view = await snapshot(vale);
        const scene = view.history.find((entry) => entry.play === command.key);
        return scene?.failed && !scene.lines.length && !view.queue.length;
      },
      "shared speech failure completes silently",
      60,
      1000,
    );
    const failedView = await snapshot(vale);
    const failedScene = failedView.history.find(
      (entry) => entry.play === command.key,
    );
    assert.equal(failedScene.error ?? null, null);
    assert.equal(failedView.notice ?? null, null);
    assert.equal(typeof failedScene.after, "number");
    assert(failedScene.silent.includes("vale"), "the Talk voiced Vale");
    assert(
      !journalOps(seq).some((row) => row.op === "speech"),
      "no speech is journaled for words that failed",
    );
    await readSharedLine(vale, "…");
    assert.equal(await vale.locator("#story-status").isVisible(), false);
    assert.equal(await vale.locator("#story-retry, #story-error").count(), 0);
    assert.doesNotMatch(
      await vale.locator("body").innerText(),
      /didn.t arrive|\bRetry\b|play is saved|503/iu,
    );
    const before = failedView.world;
    const settled = journalOps(0).at(-1).seq;
    failReplies = false;
    const recoveryRequestStart = requests.length;
    // The next play is taken at once and speaks: one play, one speech, and
    // perhaps the speaker's private reflection (shared-worlds.md).
    const next = {
      op: "play",
      key: crypto.randomUUID(),
      action: await actionFor(vale, "talk"),
    };
    assert(next.action, "Vale can talk again");
    assert.equal((await api(vale, next)).status, 200);
    await until(
      async () => {
        const { history, queue } = await snapshot(vale);
        return (
          history.find((entry) => entry.play === next.key)?.lines?.length &&
          !queue.length
        );
      },
      "the next shared play speaks",
      60,
      1000,
    );
    let after, ops;
    await until(
      async () => {
        after = (await snapshot(vale)).world;
        ops = journalOps(settled).map((row) => row.op);
        return after.revision === before.revision + ops.length;
      },
      "the next play's records settle",
      30,
      1000,
    );
    assert.equal(
      ops.filter((op) => op === "speech").length,
      1,
      "one shared speech commit",
    );
    assert.deepEqual(
      new Set(ops.filter((op) => op !== "speech" && op !== "reflect")),
      new Set(["play"]),
    );
    assert(after.turn > before.turn, "the next play ran");
    await expectSharedReveal(vale, recoveryRequestStart);
    assert.equal(await vale.locator("#story-retry, #story-error").count(), 0);
  }
  assert.deepEqual(errors, []);
  for (const player of [0, 1]) {
    const replies = syncReplies
      .filter((reply) => reply.player === player)
      .map((reply) => reply.value);
    assert(
      replies.some((value) => value.sync.kind === "snapshot"),
      "Each layout opens with a sync snapshot.",
    );
    assert(
      replies.some(
        (value) => value.sync.kind === "events" && value.events.length,
      ),
      "Each layout receives shared events.",
    );
    assert(
      replies.some(
        (value) => value.sync.kind === "events" && value.events.length === 0,
      ),
      "Quiet sync carries only the clock and cursor.",
    );
    assert(
      replies
        .filter((value) => value.sync.kind === "events")
        .every((value) => !value.state && !value.history),
      "Event replies carry changes to the view.",
    );
  }
  console.log(
    "Shared managed world: independent local save, eight passkeys, original pond/station/attic, NPCs, packs, quests (wants), room capacity, shared speech, item handoff, nudge, restart, desktop and phone passed.",
  );
} catch (error) {
  console.error(error);
  console.error(
    "Held provider timing",
    JSON.stringify(
      [...providerTiming.values()].filter((timing) => timing.held),
    ),
  );
  console.error(
    "Latest shared history",
    JSON.stringify((await snapshot(pages[0])).history.slice(0, 5)),
  );
  for (const [index, page] of pages.entries()) {
    console.error(
      names[index],
      page.url(),
      await page.locator("body").innerText(),
    );
    if (index < 2)
      console.error(
        "Stage:",
        await page.locator("#cast .portrait").evaluateAll((figures) =>
          figures.map((figure) => ({
            actor: figure.dataset.avatar,
            size: figure.style.getPropertyValue("--stage-size"),
            depth: figure.dataset.depth,
          })),
        ),
      );
    await page.screenshot({
      path: join(output, `failure-${names[index]}.png`),
      fullPage: true,
    });
  }
  console.error("Browser errors:", errors, "Server:", serverDiagnostics());
  throw error;
} finally {
  holdReplies = false;
  for (const resolve of waitingReplies.splice(0)) resolve();
  if (browser) await browser.close();
  await stop();
  await new Promise((resolve) => provider.close(resolve));
}
