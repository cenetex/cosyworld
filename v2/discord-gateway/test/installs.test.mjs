import test from "node:test";
import assert from "node:assert/strict";
import { syncInstalls } from "../src/orchestrator.mjs";

const application = "110000000000000001";
const guilds = [{ id: "120000000000000001", name: "Forest 🌲" }];

test("the gateway submits a full authenticated install snapshot", async () => {
  const calls = [];
  const send = async (url, options) => {
    calls.push({ url, ...options });
    return Response.json({ ok: true });
  };
  assert.equal(await syncInstalls(send, "https://game", "secret", application, guilds), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://game/discord/installs");
  assert.equal(calls[0].method, "POST");
  assert.deepEqual(calls[0].headers, { authorization: "Bearer secret", "content-type": "application/json" });
  assert.deepEqual(JSON.parse(calls[0].body), { application, guilds });
  assert.ok(calls[0].signal instanceof AbortSignal);
});

test("transport failures and incomplete acknowledgments leave sync pending", async () => {
  for (const send of [
    async () => Response.json({ ok: true }, { status: 503 }),
    async () => Response.json({ ok: false }),
    async () => new Response("invalid"),
    async () => { throw new Error("offline"); },
  ]) assert.equal(await syncInstalls(send, "https://game", "secret", application, guilds), false);
});
