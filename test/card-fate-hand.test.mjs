import { expect, it, vi } from "vitest";
import { createFateHand } from "../v2/card-game/fate-hand.mjs";

function hand(reduced = false) {
  const images = [], announcement = {}, sound = vi.fn();
  const tray = {
    parentElement: { style: { setProperty() {} } },
    ownerDocument: {
      createElement(tag) {
        expect(tag).toBe("img");
        return Object.assign(new EventTarget(), {
          classList: { add() {}, remove() {} },
          remove() { this.isConnected = false; },
        });
      },
    },
    append(img) { images.push(img); img.isConnected = true; },
  };
  const draw = createFateHand(tray, announcement, sound, { matches: reduced });
  const show = (cards, turn, actor = "vale", opening = false) =>
    draw({ actors: { [actor]: { fateCards: cards } }, turn }, actor, opening);
  return { show, tray, images, announcement, sound };
}

it("draws only received Fates, keeps their nodes, and sounds once when a new card lands", () => {
  const { show, tray, images, announcement, sound } = hand();
  show({}, 0);
  expect(tray.hidden).toBe(true);
  show({ mute: 1 }, 1);
  const [first] = images;
  expect(first.src).toMatch(/assets\/fates\/mute\.webp/);
  expect(first.alt).toBe("Mute");
  expect(first.draggable).toBe(false);
  expect(announcement.textContent).toBe("Fate received: Mute.");
  show({ mute: 1 }, 2);
  expect(images).toHaveLength(1);
  expect(sound).not.toHaveBeenCalled();
  first.dispatchEvent(new Event("animationend"));
  first.dispatchEvent(new Event("animationend"));
  expect(sound).toHaveBeenCalledExactlyOnceWith(1);
});

it("quietly restores held cards, keeps avatars separate and handles reduced motion", () => {
  const { show, images, sound } = hand(true);
  show({ blind: 1 }, 8);
  show({ raving: 2 }, 8, "ada");
  expect(images[0].isConnected).toBe(false);
  expect(images[1].alt).toBe("Raving");
  show({ death: 8 }, 8, "ada", true);
  expect(sound).not.toHaveBeenCalled();
  show({ death: 8, exile: 9 }, 9, "ada");
  expect(sound).toHaveBeenCalledExactlyOnceWith(9);
});
