import assert from "node:assert/strict";

export const botToken = "local-only-discord-smoke-credential-" + crypto.randomUUID();
export async function discordWorld(origin) {
  const guild = "100000000000000001";
  const post = async (path, body) => {
    const res = await fetch(origin + "/discord/" + path, {
      method: "POST",
      headers: { authorization: "Bearer " + botToken, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await res.json();
    assert.equal(res.status, 200, JSON.stringify(result));
    return result;
  };
  await post("installs", {
    application: "123456789012345678",
    guilds: [{ id: guild, name: "Local playtest" }],
  });
  const { id, path } = await post("world", { guild });
  assert.equal(path, "/?world=" + id);
  return id;
}
