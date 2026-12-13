import { botToken, discordWorld } from "./discord-world-fixture.mjs";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { orchestratorBinary } from "./cargo-target.mjs";
import { chromium } from "playwright";
import { encodeSave } from "../card-game/world.mjs";
import { dispatchShared } from "../card-game/shared-world.mjs";
import { humanAvatarIds } from "../card-game/human-cast.mjs";
import { courseToward, learnLane } from "../card-game/pack-transport.mjs";
import { DAYLIGHT_TURNS, isNight } from "../card-game/daylight.mjs";
import { greekTravelTargets } from "../../test/helpers/greek-travel.mjs";
import { stowProvisions } from "../../test/helpers/provisions.mjs";
import {
  agoraVisitors,
  agoraView,
  crowdedAgoraWorld,
} from "../../test/helpers/greek-capacity.mjs";

const AVENUE = "greek-civic-avenue";
const FORK = "greek-city-road-fork";

// This uses five separate passkeys, the HTTP service, Rust seat guard,
// QuickJS rules, SQLite journal, and a fixture speech provider.
const dir = await mkdtemp(join(tmpdir(), "greek-capacity-"));
const output = resolve("output/greek-capacity");
await mkdir(output, { recursive: true });
const provider = createServer(async (req, res) => {
  let body = "";
  for await (const part of req) body += part;
  const input = JSON.parse(body);
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({
      model: input.model,
      choices: [
        {
          message: { content: "I will leave a little room for you." },
          finish_reason: "stop",
        },
      ],
    }),
  );
});
await new Promise((done) => provider.listen(0, "127.0.0.1", done));
const port = Number(process.env.COSYWORLD_GREEK_CAPACITY_PORT || 4197);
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
};
for (const key of [
  "OPENROUTER_API_KEY",
  "OPENAI_API_KEY",
  "COSYWORLD_AI_REGISTRY_JSON",
  "COSYWORLD_CARD_CHARACTER_MODELS_JSON",
])
  delete env[key];
let child,
  browser,
  processLog = "",
  worldId;
const evidence = { origin, checks: [] };
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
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
  const ended = new Promise((done) => child.once("exit", done));
  child.kill("SIGTERM");
  await ended;
}
async function until(check, label, interval = 250) {
  for (let n = 0; n < 120; n++) {
    try {
      if (await check()) return;
    } catch {}
    await delay(interval);
  }
  throw new Error(`${label}: ${processLog.slice(-2000)}`);
}
const ready = () =>
  until(
    async () => (await fetch(`${origin}/health`)).ok,
    "local server starts",
  );
// Each member may send 120 requests a minute. Voyages add rounds, so a fast
// host can reach that limit; the table then asks the member to try again.
async function request(page, body, path) {
  for (let attempt = 0; ; attempt++) {
    const result = await send(page, body, path);
    if (
      result.status !== 409 ||
      result.body?.error !== "Give the table a moment, then try again." ||
      attempt >= 30
    )
      return result;
    await delay(2000);
  }
}
async function send(page, body, path) {
  return page.evaluate(
    async ({ body, path }) => {
      const response = await fetch(
        path,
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
    {
      body,
      path:
        path || `/card-game/shared/worlds/${worldId}${body ? "/command" : ""}`,
    },
  );
}
async function view(page) {
  const result = await request(page);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  return result.body;
}
async function command(page, body) {
  const result = await request(page, body);
  if (result.status !== 200) {
    const meta = await fetch(`${origin}/meta`, { signal: AbortSignal.timeout(3000) })
      .then((response) => response.json()).catch(() => null);
    console.error("Failed command", body.op, body.action?.kind, meta?.card_shared);
  }
  assert.equal(result.status, 200, JSON.stringify(result.body));
  return result.body;
}
try {
  start();
  await ready();
  worldId = await discordWorld(origin);
  browser = await chromium.launch({ headless: true });
  const pages = [];
  for (const avatar of agoraVisitors) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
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
    if (avatar !== "vale") {
      const store = new DatabaseSync(join(dir, "events.sqlite"));
      store.exec("PRAGMA busy_timeout = 5000");
      store.prepare("INSERT OR IGNORE INTO card_unlocks(user, actor) SELECT id, ? FROM auth_users")
        .run(humanAvatarIds.indexOf(avatar));
      store.close();
    }
    pages.push(page);
    const result = await request(page, { mode: "worlds", world: worldId, avatar }, "/card-game/shared/lobby");
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.actor, avatar);
    if (avatar === "vale") {
      const saved = crowdedAgoraWorld();
      saved.actors.vale.place = AVENUE;
      learnLane(saved, "vale", "greek-piraeus", "greek-harbor");
      stowProvisions(saved, "greek-ship");
      assert.equal(result.body.id, worldId);
      // The public API never imports a save. Seed just this temporary test
      // database, then let the server replay the real claim and entrance.
      await stop();
      const db = new DatabaseSync(join(dir, "events.sqlite"));
      const seed = dispatchShared({ op: "create", save: encodeSave(saved) }).world;
      db.exec("BEGIN IMMEDIATE");
      db.prepare("DELETE FROM card_full_plays WHERE world=?").run(worldId);
      db.prepare("DELETE FROM card_full_checkpoints WHERE world=?").run(worldId);
      db.prepare("DELETE FROM card_full_log WHERE world=? AND json_extract(command,'$.op') NOT IN ('seed','claim','enter')").run(worldId);
      const changed = db.prepare("UPDATE card_full_log SET command=json_set(command,'$.state.game',json(?)) WHERE world=? AND json_extract(command,'$.op')='seed'").run(JSON.stringify(seed), worldId);
      assert.equal(changed.changes, 1);
      db.exec("COMMIT");
      db.close();
      start();
      await ready();
    } else assert.equal(result.body.id, worldId);
  }
  const [vale, , , , tavi] = pages;
  const presentPages = new Set(pages);
  async function step(kind, target) {
    for (const page of presentPages) await command(page, { op: "heartbeat" });
    const state = await view(vale);
    const action = state.actions.find(
      (a) => a.kind === kind && (!target || a.target === target),
    );
    assert.ok(action, `${kind} ${target || "at the port"} is offered: ${JSON.stringify({ place: state.world.actors.vale.place, ship: state.world.transports["greek-ship"], actions: state.actions.map((a) => a.key) })}`);
    await command(vale, { op: "play", key: crypto.randomUUID(), action });
    await until(
      async () => !(await view(vale)).queue.length,
      `${kind} ${target || "at the port"} commits`,
      2000,
    );
  }
  async function move(to) {
    const from = (await view(vale)).world.actors.vale.place;
    // Vale learned the Piraeus lane by sailing it to the harbor, so the way
    // back is the same lane and does not pass the full Agora.
    const targets =
      from === "greek-harbor" && to === "greek-piraeus"
        ? ["greek-ship", to]
        : greekTravelTargets(from, to);
    for (const target of targets) {
      if (target === "greek-ship")
        for (let n = 0; n < 32; n++) {
          if (
            (await view(vale)).actions.some(
              (a) => a.kind === "move" && a.target === target,
            )
          )
            break;
          await step("wait");
        }
      // Aboard, a port is a voyage: course cards and rounds at sea.
      for (let n = 0; n < 12; n++) {
        const here = await view(vale);
        if (
          here.world.actors.vale.place !== "greek-ship" ||
          here.actions.some((a) => a.kind === "move" && a.target === target)
        )
          break;
        const lane = courseToward(here.world, "greek-ship", target);
        if (here.actions.some((a) => a.kind === "course" && a.target === lane))
          await step("course", lane);
        else await step("wait");
      }
      for (let n = 0; n < DAYLIGHT_TURNS; n++) {
        const here = await view(vale);
        if (
          !isNight(here.world) ||
          here.actions.some((a) => a.kind === "move" && a.target === target)
        )
          break;
        await step("wait");
      }
      await step("move", target);
      assert.equal((await view(vale)).world.actors.vale.place, target);
    }
  }
  const blocked = await view(vale);
  assert.equal(blocked.world.presentActors.length, 5);
  assert.equal(blocked.world.actors.vale.place, AVENUE);
  assert.ok(!blocked.exits.includes("greek-athens"));
  assert.ok(blocked.exits.includes(FORK));
  const earlier = crowdedAgoraWorld();
  earlier.actors.vale.place = AVENUE;
  const oldAction = agoraView(earlier, ["vale"]).actions.find(
    (a) => a.kind === "move" && a.target === "greek-athens",
  );
  assert.ok(oldAction);
  const denied = await request(vale, {
    op: "play",
    key: crypto.randomUUID(),
    action: oldAction,
  });
  assert.equal(denied.status, 409, JSON.stringify(denied.body));
  evidence.checks.push({
    name: "five authenticated members; full Agora keeps the return to Piraeus open",
    present: blocked.world.presentActors,
    exits: blocked.exits,
    denied,
  });
  await vale.reload();
  assert.ok(!(await view(vale)).exits.includes("greek-athens"));
  // Walk via the City Road Fork and Long Walls with the Agora still full.
  for (const destination of ["piraeus", "harbor", "piraeus"]) {
    const state = await view(vale);
    assert.ok(!state.exits.includes("greek-athens"));
    await move(`greek-${destination}`);
    const next = await view(vale);
    assert.equal(next.world.actors.vale.place, `greek-${destination}`);
    for (const id of agoraVisitors.slice(1))
      assert.equal(next.world.actors[id].place, "greek-athens");
  }
  evidence.checks.push({
    name: "Piraeus connects to the harbor around four present people in Agora",
    passed: true,
  });
  await move(AVENUE);
  await command(tavi, { op: "leave" });
  presentPages.delete(tavi);
  const open = await view(vale);
  assert.ok(open.exits.includes("greek-athens"));
  await step("move", "greek-athens");
  const arrived = await view(vale);
  assert.equal(arrived.world.actors.vale.place, "greek-athens");
  await command(tavi, { op: "enter" });
  assert.equal((await view(tavi)).world.presentActors.includes("tavi"), false);
  // Vale leaves by the Eleusis road, which is always open from the Agora.
  await step("move", "greek-road-athens-eleusis");
  await command(tavi, { op: "enter" });
  assert.equal((await view(tavi)).world.presentActors.includes("tavi"), true);
  presentPages.add(tavi);
  assert.ok(!(await view(vale)).exits.includes("greek-athens"));
  for (let n = 0; n < 24 && !(await view(vale)).actions.some((a) => a.kind === "move" && a.target === "greek-eleusis"); n++)
    await step("wait");
  await step("move", "greek-eleusis");
  evidence.checks.push({
    name: "leave restores road; full room delays re-entry; freed place admits re-entry",
    passed: true,
  });
  const before = await view(vale);
  await stop();
  start();
  await ready();
  const replayed = await view(vale);
  assert.equal(
    replayed.world.actors.vale.place,
    before.world.actors.vale.place,
  );
  assert.equal(replayed.world.turn, before.world.turn);
  assert.deepEqual(replayed.world.packs, before.world.packs);
  evidence.checks.push({
    name: "journal survives server restart",
    passed: true,
    turn: replayed.world.turn,
  });
  console.log(
    "Agora capacity: five passkeys, the Piraeus side route, room limit, leave/rejoin, reload, and server replay passed.",
  );
} finally {
  await writeFile(
    join(output, "evidence.json"),
    JSON.stringify(evidence, null, 2),
  );
  await browser?.close();
  await stop();
  await new Promise((done) => provider.close(done));
}
