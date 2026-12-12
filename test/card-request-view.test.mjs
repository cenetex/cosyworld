import { expect, it } from "vitest";
import { requestDescriptor } from "../v2/card-game/card-descriptor.mjs";

const request = {
  from: "Pip", item: "Lamp", offer: "Cloth", remaining: 2,
  give: { kind: "give" }, trade: { kind: "trade" }, keep: { kind: "keep" },
};

it("names the exchange and submits only the selected legal reply", () => {
  const sent = [], talk = { kind: "talk", target: "Pip" };
  const beat = requestDescriptor([request], talk, () => true, id => id, a => sent.push(a));
  expect(beat.name).toBe("Pip offers Cloth for Lamp");
  expect(beat.info).toBe("2 turns left");
  expect(beat.buttons.map(b => b.label)).toEqual(["Talk", "Give", "Trade for Cloth", "Keep"]);
  expect(sent).toEqual([]);
  for (const b of beat.buttons) b.run();
  expect(sent).toEqual([talk, request.give, request.trade, request.keep]);
});

it("respects hidden cards, other speakers, expiry and unavailable replies", () => {
  const show = (hidden, talk, changes) =>
    requestDescriptor([{ ...request, ...changes }], talk, id => id !== hidden, id => id);
  expect(show("Pip")).toBeNull();
  expect(show("Lamp")).toBeNull();
  expect(show(null, { target: "Keeper" })).toBeNull();
  const hidden = show("Cloth", null, { remaining: 1 });
  expect(JSON.stringify(hidden)).not.toContain("Cloth");
  expect(hidden.info).toBe("Last turn");
  expect(hidden.buttons.map(b => b.label)).toEqual(["Give", "Keep"]);
  expect(show(null, null, { offer: null, trade: null }).name).toBe("Pip asks for Lamp");
  expect(show(null, null, { give: null }).buttons.map(b => b.label)).toEqual(["Trade for Cloth", "Keep"]);
  expect(requestDescriptor([])).toBeNull();
});
