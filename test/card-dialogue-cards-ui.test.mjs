import { expect, it } from "vitest";
import { imageUrl } from "../v2/card-game/images.mjs";
import { renderBeatCards } from "../v2/card-game/dialogue-cards.mjs";

function element(tag) {
  const attributes = {};
  const props = {};
  return {
    tag,
    children: [],
    dataset: {},
    hidden: false,
    textContent: "",
    attributes,
    props,
    style: { setProperty: (name, value) => (props[name] = value) },
    setAttribute: (name, value) => (attributes[name] = value),
    append(...items) {
      this.children.push(...items);
    },
    replaceChildren(...items) {
      this.children = items;
    },
  };
}

const names = { vale: "Vale", moth: "Pip", lamp: "Lamp", hush: "Hush", well: "Well" };
const covered = new Set(["hush"]);
const options = {
  world: null,
  speaker: "vale",
  node: (tag, text, className) =>
    Object.assign(element(tag), text === undefined ? {} : { textContent: text }, { className }),
  beatIcon: (glyph) => Object.assign(element("span"), { textContent: glyph }),
  displayName: (id) => names[id],
  cardArt: (id) => `art/${id}.png`,
  cardIsCovered: (id) => covered.has(id),
};

const text = (token) => token.children.map((child) => child.textContent).join(" ");

it("hides an empty tray", () => {
  const host = element("span");
  host.children = [element("span")];
  renderBeatCards(host, [], options);
  expect(host.hidden).toBe(true);
  expect(host.children).toEqual([]);
  expect(() => renderBeatCards(null, [{ kind: "item", id: "lamp" }], options)).not.toThrow();
});

it("shows a want card as owner and target", () => {
  const host = element("span");
  renderBeatCards(host, [{ kind: "want", id: "lamp", owner: "moth" }], options);
  const [token] = host.children;
  expect(host.hidden).toBe(false);
  expect(token.dataset).toMatchObject({ kind: "want", dir: "receive", fresh: "false", entity: "lamp" });
  expect(token.attributes["aria-label"]).toBe("Want card: Pip to Lamp");
  expect(text(token)).toContain("Pip → Lamp");
  expect(token.children.filter((child) => child.tag === "img").map((img) => img.src))
    .toEqual(["art/moth.png", "art/lamp.png"]);
  renderBeatCards(host, [{ kind: "want", id: "lamp", owner: "vale" }], options);
  expect(text(host.children[0])).toBe(" Lamp ←");
});

it("shows given and rumoured cards with direction and no prose", () => {
  const host = element("span");
  renderBeatCards(host, [
    { kind: "item", id: "lamp", dir: "give", fresh: true },
    { kind: "rumour", id: "hush" },
  ], options);
  const [given, rumour] = host.children;
  expect(given.dataset).toMatchObject({ dir: "give", fresh: "true" });
  expect(given.attributes["aria-label"]).toBe("Given card: Lamp");
  expect(text(given)).toBe(" Lamp →");
  expect(rumour.dataset).toMatchObject({ kind: "rumour", dir: "receive", covered: "true" });
  expect(rumour.attributes["aria-label"]).toBe("Shared card: covered");
  expect(text(rumour)).not.toContain("Hush");
  for (const token of host.children) expect(text(token)).not.toMatch(/[a-z]\s[a-z]|[.!?]/i);
});

it("uses the hand back for a covered owner or a missing portrait", () => {
  const host = element("span");
  renderBeatCards(host, [{ kind: "want", id: "lamp", owner: "hush" }], {
    ...options,
    cardArt: (id) => id === "lamp" ? "" : options.cardArt(id),
  });
  const [token] = host.children;
  const back = imageUrl("./assets/card-back.webp", "card");
  expect(token.children.filter((child) => child.tag === "img").map((img) => img.src))
    .toEqual([back, back]);
  expect(token.attributes["aria-label"]).toBe("Want card: covered to Lamp");
});

it("keeps up to three cards per direction on a single reply", () => {
  const host = element("span");
  const cards = ["vale", "moth", "lamp", "hush", "well"].map((id) => ({ kind: "person", id }));
  renderBeatCards(host, cards, options);
  expect(host.children).toHaveLength(3);
  const first = host.children[0];
  renderBeatCards(host, cards.map((card) => ({ ...card })), options);
  expect(host.children[0]).toBe(first);
  renderBeatCards(host, [...cards, ...cards.map(c => ({ ...c, dir: "give" }))], options);
  expect(host.children.map(c => c.dataset.dir)).toEqual(["receive", "receive", "receive", "give", "give", "give"]);
  renderBeatCards(host, [{ kind: "boundary", id: "well" }], options);
  expect(host.children).toHaveLength(1);
  expect(text(host.children[0])).toBe(" Well ⚑");
  expect(host.children[0].attributes["aria-label"]).toBe("Boundary card: Well");
});
