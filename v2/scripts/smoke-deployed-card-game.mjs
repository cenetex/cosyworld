import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import { publicAssets } from "../card-game/public-assets.mjs";

const ASSET_CHECK_CONCURRENCY = 8;
const retryable = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT",
]);

async function download(url, { headers, timeout }) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(timeout),
      });
      return { response, bytes: Buffer.from(await response.arrayBuffer()) };
    } catch (error) {
      const temporary = error.name === "TimeoutError" || retryable.has(error.cause?.code);
      if (!temporary || attempt === 3)
        throw new Error(`${url}: failed to download`, { cause: error });
      console.warn(`${url}: ${error.cause?.code || error.name}; retrying download`);
      await setTimeout(500 * attempt);
    }
  }
}

const head = (page) =>
  page.replace(/^ *<(?:link rel="(?:stylesheet|modulepreload|preload|cosy-later)"|script type="module").*\n/gmu, "");
const targets = process.argv.slice(2);
const known =
  process.env.COSYWORLD_SMOKE_MANIFEST &&
  JSON.parse(readFileSync(process.env.COSYWORLD_SMOKE_MANIFEST, "utf8")).files;
assert(targets.length, "Pass at least one deployed card-game URL.");
const { version } = JSON.parse(
  await readFile(new URL("../../package.json", import.meta.url)),
);
for (const target of targets) {
  const base = new URL(target);
  const { response: metadataResponse, bytes: metadata } = await download(
    new URL("/meta", base),
    { timeout: 15_000 },
  );
  assert.equal(metadataResponse.status, 200, `${base.origin}: metadata status`);
  const meta = JSON.parse(metadata.toString());
  assert.equal(meta.version, version, `${base.origin}: metadata release`);
  if (meta.commit && process.env.GITHUB_SHA) {
    assert(
      process.env.GITHUB_SHA.startsWith(meta.commit),
      `${base.origin}: commit ${meta.commit}`,
    );
  }
  assert.equal(
    meta.primary_game,
    "card-table",
    `${base.origin}: selected game`,
  );
  assert.equal(meta.card_game.source_root, "v2/card-game/");
  assert.equal(meta.card_game.entry_url, "/");
  assert.deepEqual(meta.card_game.play_modes, ["local", "shared"]);
  const bundle = known?.["card_shared/engine.js"]?.sha256;
  assert.match(
    meta.card_game.shared_rules_version,
    bundle
      ? new RegExp(`^full-card-world/${bundle.slice(0, 16)}$`)
      : /^full-card-world\/[0-9a-f]{16}$/,
  );
  assert.deepEqual(meta.card_game.catalogs, {
    forest: "/card-game/forest.json",
    shared_avatars: "/card-game/shared-cast.json",
    character_profiles: "/card-game/entity-profiles.json",
    mounted_packs: "/card-game/packs.json",
  });
  assert.equal(
    meta.metadata_scopes,
    undefined,
    `${base.origin}: classic metadata scopes are gone`,
  );
  console.log(
    `${base.origin}: ${meta.primary_game} ${meta.version}${meta.commit ? `+${meta.commit}` : ""}, rules ${meta.card_game.shared_rules_version}`,
  );
  const checkAsset = async ({ file, contentType, source, offset = 0 }) => {
    const url = new URL(
      file === "index.html" ? "/" : `/card-game/${file}`,
      base,
    );
    const local = new URL(`../card-game/${source || file}`, import.meta.url);
    const etag = known && !existsSync(local) && `"${known[`card-game/${file}`].sha256}"`;
    const { response, bytes } = await download(url, {
      headers: etag ? { "if-none-match": etag } : {},
      timeout: 30_000,
    });
    assert.equal(response.status, etag ? 304 : 200, `${url}: status`);
    assert.equal(
      response.headers.get("x-cosyworld-card-version"),
      version,
      `${url}: version`,
    );
    assert(
      response.headers.get("content-type")?.startsWith(contentType),
      `${url}: content type`,
    );
    if (etag) return;
    let expected = (await readFile(local)).subarray(offset);
    let actual = bytes;
    if (file === "index.html") {
      const page = actual.toString();
      const builds = new Set(page.match(/\.\/build\/[0-9a-f]{16}\//gu));
      assert.equal(builds.size, 1, `${url}: modules from one build`);
      const [build] = builds;
      assert(
        page.includes(`<script type="module" async fetchpriority="high" src="${build}bundle/start.mjs"></script>`),
        `${url}: starts from its build`,
      );
      const names = page.match(/(?<=\.\/build\/[0-9a-f]{16}\/)bundle\/[\w.-]+/gu);
      assert(names.length > 3, `${url}: names its bundle`);
      for (const name of names) {
        const module = new URL(`/card-game/${build.slice(2)}${name}`, base);
        const { response: packed, bytes: body } = await download(module, {
          headers: { "accept-encoding": "br" },
          timeout: 30_000,
        });
        assert.equal(packed.status, 200, `${module}: status`);
        assert.match(packed.headers.get("cache-control"), /immutable/u, `${module}: caching`);
        assert.equal(packed.headers.get("content-encoding"), "br", `${module}: compression`);
        if (known)
          assert.equal(
            createHash("sha256").update(body).digest("hex"),
            known[`card-game/${name}`]?.sha256,
            `${module}: differs from this release`,
          );
      }
      for (const name of ["start.mjs", "entry.mjs"]) {
        const module = new URL(`/card-game/${build.slice(2)}${name}`, base);
        const { response: stamped, bytes: source } = await download(module, { timeout: 30_000 });
        assert.equal(stamped.status, 200, `${module}: status`);
        assert.match(stamped.headers.get("cache-control"), /immutable/u, `${module}: caching`);
        assert(
          source.equals(await readFile(new URL(`../card-game/${name}`, import.meta.url))),
          `${module}: differs from this release`,
        );
      }
      actual = Buffer.from(
        head(page.replaceAll(build, "./").replaceAll(`${url.origin}/`, "https://lonelyforest.com/")),
      );
      expected = Buffer.from(head(expected.toString()));
    }
    assert(actual.equals(expected), `${url}: differs from this release`);
    if (file.endsWith(".mp3")) {
      const { response: range, bytes: prefix } = await download(url, {
        headers: { Range: "bytes=0-2" },
        timeout: 30_000,
      });
      assert.equal(range.status, 206, `${url}: range status`);
      assert.equal(
        range.headers.get("content-range"),
        `bytes 0-2/${expected.length}`,
      );
      assert(
        prefix.equals(expected.subarray(0, 3)),
        `${url}: MP3 source bytes`,
      );
    }
  };
  const queue = [...publicAssets];
  await Promise.all(
    Array.from({ length: ASSET_CHECK_CONCURRENCY }, async () => {
      while (queue.length) await checkAsset(queue.shift());
    }),
  );
  const { response: health, bytes: healthBody } = await download(
    new URL("/health", base),
    { timeout: 15_000 },
  );
  assert.equal(health.status, 200, `${base.origin}: health status`);
  assert.equal(JSON.parse(healthBody.toString()).ok, true, `${base.origin}: health`);
  console.log(
    `${base.origin}: card game ${version}, all ${publicAssets.length} files match, service healthy`,
  );
}
