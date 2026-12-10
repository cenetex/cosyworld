import { expect, it, vi } from "vitest";
import {
  createCardArt, holdKey, shownSlots, tableItemArt, tablePlaceArt,
} from "../v2/card-game/card-art.mjs";
import { placeTierPainting } from "../v2/card-game/scene.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

const people = {
  kid: { portrait: "kid.webp" },
  posed: { portrait: "posed.webp", poses: [{ requires: [{ kind: "holding", item: "cup" }] }] },
};
const items = { cup: {}, torch: {} };
const art = (authored = {}) => ({
  people,
  items,
  plain: (_, id) => !authored[id]?.awake,
  sleepArt: (_, id) => Boolean(authored[id]?.sleep),
});
const world = (rank = 0) => ({
  revision: 1,
  actors: { kid: { level: rank }, posed: { level: rank } },
  items: {
    torch: { holder: "kid", lit: true, wet: false, weight: 2 },
    cup: { holder: "posed" },
    key: { holder: "kid" },
  },
});
it("builds the held item key the way the server does", () => {
  expect(holdKey("torch", { holder: "kid", lit: true, wet: false, weight: 2 }))
    .toBe("hold-torch-lit-not-wet");
  expect(holdKey("cup", { holder: "posed" })).toBe("hold-cup");
});

it("lets authored art win over a drawing", () => {
  const painted = art({ kid: { awake: true, sleep: true } });
  expect(shownSlots(world(20), "kid", false, painted)).toEqual([]);
  expect(shownSlots(world(20), "kid", true, painted)).toEqual([]);
  expect(shownSlots(world(20), "kid", false, art()))
    .toEqual(["hold-torch-lit-not-wet", "form-rare", "form-uncommon"]);
  expect(shownSlots(world(20), "kid", true, art())).toEqual(["sleep"]);
});

it("keeps solo play offline and loads shared drawings without spending points", async () => {
  const send = vi.fn(async () => new Response(JSON.stringify({
    drawings: [{ card: "kid", slot: "sleep", sha: "aa" }],
  })));
  const solo = createCardArt(null, vi.fn(), send);
  await solo.observe();
  expect(send).not.toHaveBeenCalled();
  const redraw = vi.fn();
  const shared = createCardArt("w1", redraw, send);
  await shared.observe();
  await shared.observe();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toBe("/card-game/art");
  expect(send.mock.calls[0][1].method ?? "GET").toBe("GET");
  expect(shared.source(world(), "kid", true, art())).toBe("/card-game/art/aa");
  expect(shared.source(world(), "kid", false, art())).toBeNull();
  expect(redraw).toHaveBeenCalledOnce();
});

it("shows reference portraits after the earned form and held items", () => {
  const school = { ...art(), reference: (id) => id === "kid" };
  expect(shownSlots(world(20), "kid", false, school))
    .toEqual(["hold-torch-lit-not-wet", "form-rare", "form-uncommon", "portrait"]);
});

it("shows the highest painted grave tier earned in this world, including in a solo table", async () => {
  const hollow = "greek-polynices-hollow";
  const worldAt = (level) => ({
    packs: { "greek-drama": { flags: { "greek-burial-performed": true } } },
    polynicesRitual: { deliveries: Array.from({ length: level - 3 }), offerings: [] },
  });
  const offers = ["greek-bread"];
  const index = { polynicesOfferings: offers, drawings: ["uncommon", "epic"].map((tier) => ({
    card: "grave-greek-polynices-shade", slot: "form-" + tier, sha: tier,
  })) };
  const send = vi.fn(async () => new Response(JSON.stringify(index)));
  const client = createCardArt(null, vi.fn(), send);
  await client.observe(worldAt(3));
  expect(client.offerings).toEqual(offers);
  expect(client.grave(worldAt(3), hollow)).toBeNull();
  expect(client.grave(worldAt(6), hollow)).toBe("/card-game/art/uncommon");
  expect(client.grave(worldAt(11), hollow)).toBe("/card-game/art/uncommon");
  expect(client.grave(worldAt(15), hollow)).toBe("/card-game/art/epic");
  expect(client.grave(worldAt(15), "greek-battlefield")).toBeNull();
});

it("reveals the shared item, place and traveler paintings at each world's own tier", async () => {
  const item = "greek-guards-spear", place = "greek-athens";
  const index = {
    drawings: [item, place, "vale"].flatMap((card) =>
      ["uncommon", "epic"].map((tier) => ({
        card, slot: `form-${tier}`, sha: `${card}-${tier}`,
      })),
    ),
  };
  const send = vi.fn(async () => new Response(JSON.stringify(index)));
  const hosted = createCardArt("first-world", vi.fn(), send);
  const local = createCardArt(null, vi.fn(), send);
  const first = createWorld({ seed: 5 }), second = createWorld({ seed: 8 });
  const path = (id, tier) => `/card-game/art/${id}-${tier}`;
  const show = () => false;
  const withTier = (game, level) => {
    game.ecosystem = { itemLevel: { [item]: level }, placeLevel: { [place]: level } };
    game.actors.vale.arcana = { questCount: level * (level + 1) / 2 };
  };
  await hosted.observe(first);
  await local.observe(second);
  expect(send).toHaveBeenCalledTimes(1);
  expect(hosted.tier(first, item)).toBeNull();
  expect(hosted.tier(first, place)).toBeNull();
  expect(hosted.source(first, "vale", false)).toBeNull();
  withTier(first, 15);
  expect(tableItemArt(first, item, show, hosted)).toBe(path(item, "epic"));
  expect(tablePlaceArt(first, place, show, hosted)).toBe(path(place, "epic"));
  expect(hosted.source(first, "vale", false)).toBe(path("vale", "epic"));
  withTier(second, 6);
  await local.observe(second);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls.every(([, init]) => !init.method || init.method === "GET")).toBe(true);
  expect(tableItemArt(second, item, show, local)).toBe(path(item, "uncommon"));
  expect(tablePlaceArt(second, place, show, local)).toBe(path(place, "uncommon"));
  expect(local.source(second, "vale", false)).toBe(path("vale", "uncommon"));
  expect(tableItemArt(second, item, () => true, local)).not.toBe(path(item, "uncommon"));
  expect(tablePlaceArt(second, place, () => true, local)).not.toBe(path(place, "uncommon"));
  withTier(second, 11);
  expect(local.source(second, "vale", false)).toBe(path("vale", "uncommon"));
  second.actors.vale.upgrades = ["scarf"];
  expect(local.source(second, "vale", false)).toBeNull();
});

it("keeps an item's current state art and a place's authored scene ahead of tier art", async () => {
  const game = createWorld(), show = () => false;
  const drawings = createCardArt("shared", vi.fn(), async () => new Response(JSON.stringify({
    drawings: [{ card: "lamp", slot: "form-uncommon", sha: "lamp" }],
  })));
  await drawings.observe(game);
  expect(drawings.tier(game, "lamp")).toBe("/card-game/art/lamp");
  game.items.lamp.lit = false;
  expect(tableItemArt(game, "lamp", show, drawings)).toBe("./assets/lamp-card-doused.webp");
  const tier = "/card-game/art/landscape";
  expect(placeTierPainting(game, "greek-polynices-hollow", show, tier)).toBeNull();
  expect(placeTierPainting(game, "greek-athens", show, tier)).toBe(tier);
});
