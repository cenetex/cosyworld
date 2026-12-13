import { it, expect } from "vitest";
import { createServer } from "../v2/card-game/serve.mjs";
import { travellerAssets } from "../v2/card-game/black-pond/traveller-assets.mjs";
import packs from "../v2/card-game/black-pond/clips.json" with { type: "json" };
import { readFileSync } from "node:fs";
import { once } from "node:events";

it("downloads identical standing tracks once and recovers from a stale partial reply", async () => {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const calls = [];
    const load = travellerAssets(async (path, options) => {
      const root =
        "http://127.0.0.1:" + server.address().port + "/card-game/black-pond/";
      const response = await fetch(new URL(path, root), options);
      calls.push([
        response.status,
        Number(response.headers.get("Content-Length")),
      ]);
      if (calls.length === 2)
        return new Response(
          new Uint8Array(await response.arrayBuffer()).fill(0),
          { status: 206 },
        );
      return response;
    });
    for (const id of [...Object.keys(packs.models), "ada"]) {
      const bytes = await load(id);
      const disk = readFileSync(
        new URL(
          "../v2/card-game/assets/black-pond/" + id + ".glb",
          import.meta.url,
        ),
      );
      expect(Buffer.from(bytes).equals(disk)).toBe(true);
      if (id !== "ada")
        expect(calls.at(-1)[1]).toBe(
          disk.length - (calls.at(-1)[0] === 206 ? packs.shared : 0),
        );
    }
    expect(calls.map((x) => x[0])).toEqual([
      200, 206, 200, 206, 206, 206, 206, 206, 200,
    ]);
  } finally {
    server.close();
  }
});
