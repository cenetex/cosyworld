import { expect, it, vi } from "vitest";
import { createCardArt, holdKey, shownSlots } from "../v2/card-game/card-art.mjs";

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
    .toEqual(["hold-torch-lit-not-wet", "form-rare"]);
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
    .toEqual(["hold-torch-lit-not-wet", "form-rare", "portrait"]);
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
