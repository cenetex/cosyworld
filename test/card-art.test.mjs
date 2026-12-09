import { expect, it, vi } from "vitest";
import { createCardArt, drawButton, drawPlan, holdKey, shownSlots } from "../v2/card-game/card-art.mjs";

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
const world = (level = 0) => ({
  revision: 1,
  actors: { kid: { level }, posed: { level } },
  items: {
    torch: { holder: "kid", lit: true, wet: false, weight: 2 },
    cup: { holder: "posed" },
    key: { holder: "kid" },
  },
});
const open = { on: true, price: 25, points: { share: 100, claimed: true, balance: 50 } };
const plan = { missing: ["sleep"], skip: [] };

it("builds the held item key the way the server does", () => {
  expect(holdKey("torch", { holder: "kid", lit: true, wet: false, weight: 2 }))
    .toBe("hold-torch-lit-not-wet");
  expect(holdKey("cup", { holder: "posed" })).toBe("hold-cup");
});

it("lists missing drawings in the server's order and skips what it cannot show", () => {
  expect(drawPlan(world(11), "kid", new Map(), art())).toEqual({
    missing: ["form-rare", "sleep", "hold-torch-lit-not-wet"],
    skip: ["strike", "brace", "hit"],
  });
  expect(drawPlan(world(11), "kid", new Map([["sleep", "a"]]), art()).missing)
    .toEqual(["form-rare", "hold-torch-lit-not-wet"]);
  expect(drawPlan(world(), "posed", new Map(), art()).missing).toEqual(["sleep"]);
  expect(drawPlan(world(), "stranger", new Map(), art())).toBe(null);
});

it("lets authored art win over a drawing", () => {
  const painted = art({ kid: { awake: true, sleep: true } });
  expect(shownSlots(world(11), "kid", false, painted)).toEqual([]);
  expect(shownSlots(world(11), "kid", true, painted)).toEqual([]);
  expect(drawPlan(world(11), "kid", new Map(), painted)).toEqual({
    missing: [],
    skip: ["form-rare", "sleep", "hold-torch-lit-not-wet", "strike", "brace", "hit"],
  });
  expect(shownSlots(world(11), "kid", false, art()))
    .toEqual(["hold-torch-lit-not-wet", "form-rare"]);
  expect(shownSlots(world(11), "kid", true, art())).toEqual(["sleep"]);
});

it("words the one button for each state", () => {
  expect(drawButton(open, plan)).toEqual({ label: "Draw portrait (25)", press: "draw" });
  expect(drawButton({ ...open, busy: true }, plan)).toEqual({ label: "Drawing…", blocked: true });
  expect(drawButton({ ...open, points: { share: 80, claimed: false, balance: 0 } }, plan))
    .toEqual({ label: "Claim 80 points", press: "claim" });
  expect(drawButton({ ...open, points: { share: 0, claimed: false, balance: 0 } }, plan))
    .toEqual({ label: "No points left today", blocked: true });
  expect(drawButton({ ...open, points: { share: 100, claimed: true, balance: 0 } }, plan))
    .toEqual({ label: "No points left today", blocked: true });
});

it("hides the button when drawing is off, signed out, refused or done", () => {
  expect(drawButton({ ...open, on: false }, plan)).toBe(null);
  expect(drawButton({ ...open, points: null }, plan)).toBe(null);
  expect(drawButton({ ...open, refused: true }, plan)).toBe(null);
  expect(drawButton(open, { missing: [], skip: [] })).toBe(null);
  expect(drawButton(open, null)).toBe(null);
});

it("shows nothing in a solo world and asks the server for nothing", () => {
  const send = vi.fn();
  const solo = createCardArt(null, () => {}, send);
  solo.observe(world());
  expect(solo.button(world(), "kid", art())).toBe(null);
  expect(solo.source(world(), "kid", false, art())).toBe(null);
  expect(send).not.toHaveBeenCalled();
});

it("loads the index, shows a drawing, then claims and draws through one button", async () => {
  const state = { drawings: [{ card: "kid", slot: "sleep", sha: "aa" }], claimed: false, balance: 0 };
  const sent = [];
  const send = async (url, init) => {
    sent.push([init.method, url, init.body]);
    if (init.method === "POST" && url.endsWith("/points")) Object.assign(state, { claimed: true, balance: 100 });
    else if (init.method === "POST") {
      state.drawings.push({ card: "kid", slot: "hold-torch-lit-not-wet", sha: "bb" });
      state.balance -= 25;
    }
    const body = url.endsWith("/points")
      ? { share: 100, claimed: state.claimed, balance: state.balance }
      : { on: true, price: 25, drawings: state.drawings };
    return new Response(JSON.stringify(body));
  };
  const redraw = vi.fn();
  const shared = createCardArt("w1", redraw, send);
  shared.observe(world());
  await vi.waitFor(() => expect(shared.button(world(), "kid", art())?.label).toBe("Claim 100 points"));
  expect(shared.source(world(), "kid", true, art())).toBe("/card-game/art/aa");
  expect(shared.source(world(), "kid", false, art())).toBe(null);
  await shared.button(world(), "kid", art()).press();
  const draw = shared.button(world(), "kid", art());
  expect(draw.label).toBe("Draw portrait (25)");
  await draw.press();
  expect(JSON.parse(sent.find(([method, url]) => method === "POST" && url === "/card-game/art")[2]))
    .toEqual({ world: "w1", card: "kid", skip: ["strike", "brace", "hit"] });
  expect(shared.source(world(), "kid", false, art())).toBe("/card-game/art/bb");
  expect(shared.button(world(), "kid", art())).toBe(null);
  expect(redraw).toHaveBeenCalled();
});

it("opens the plain portrait slot where a pack's paintings are references", () => {
  const school = { ...art(), reference: (id) => id === "kid" };
  expect(drawPlan(world(11), "kid", new Map(), school).missing)
    .toEqual(["portrait", "form-rare", "sleep", "hold-torch-lit-not-wet"]);
  expect(shownSlots(world(11), "kid", false, school))
    .toEqual(["hold-torch-lit-not-wet", "form-rare", "portrait"]);
  expect(drawPlan(world(), "posed", new Map(), school).missing).toEqual(["sleep"]);
});
