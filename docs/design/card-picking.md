# Card picking and reading

## Reading at your own pace

A card tap previews a choice. When its sentence is still appearing, the lower right says **Tap to finish**. Tapping anywhere on that caption finishes the sentence. It takes a fresh tap to play the choice. The cue shares the caption’s touch area. Keyboard players can move to the caption with Tab and use Enter or Space.

The final line stays in place when speech ends, the game returns from the background or a menu closes. **Tap to continue** advances the reading. A tap while a reply is pending has no effect on the next line. Shared tables keep each reader’s place as new dialogue arrives. Pip’s introduction waits for the player to continue, including after a reload.

**Reveal all** and travel still play their animations when chosen. The separate dream spread keeps its direct card choice.

## Choosing cards

- Tap Pip to preview Talk. Tap the request beside Pip to see **Tap to help Pip**. The same distinction applies to items and locations.
- Select the Lamp and Pip to preview Give. Tap Pip again to keep the Lamp selected. The turn advances when the player commits Give.
- Choose the Listener’s offered card to preview the offer. Accept it in the caption. Tap the selected level card again to see the tarot card below it. Only one quest face shows at a time.

Touch and keyboard use the same hand positioning. The chosen card takes priority, with its owner or request beside it when both fit. Opening a request folds unrelated stacks. The raised hand exposes at least 44px of a folded quest. Level quests and requests from people, items and places use the moth-and-stars tarot back at half the width and height of an ordinary card. The stack fans to the left of its owner. Only the selected quest shows its face and a short caption. A request you haven’t learned yet tells you how to learn it. Major Arcana readings keep their full size and the keyhole for locked cards.

## Layout and checks

The serif text uses a 1.4 line height and scales from 16px to 18px at the default text size. The cue uses 12px type and 12px side padding. Its own line has at least 8px of space above it. Card labels use 12–13px type. Long titles can wrap. The level quest stays face down while requests remain. Its parallel card edges show the stack, with a gold check for a destination reached early. Selecting it spends no turn and opens no caption. Choosing a request puts that single task on top.

Run the browser checks from the repository root with Playwright’s Chromium installed, or set `CHROMIUM_PATH` to a local Chromium executable.

| Check | Coverage |
| --- | --- |
| `node v2/scripts/smoke-card-quest.mjs` | 320, 390, 768 and 1440px widths, enlarged text, reduced motion, touch, keyboard, double taps, pairing, early arrival at the Wine-Dark Harbor and the quest stack |
| `node v2/scripts/smoke-card-assist.mjs` | Carried items, return journeys, switching and setting requests aside |
| `node v2/scripts/smoke-card-sanctuary.mjs` | Wait, sleep, level gain and the first tarot choice at 390px |
| `node v2/scripts/smoke-card-pip.mjs` | Opening, offline reading, reloading and giving the Lamp |
| `node v2/scripts/smoke-card-reply-wait.mjs` | Late replies and shared reading positions |
| `node v2/scripts/smoke-card-listener.mjs` | The Listener’s offer, first reading and paid spread |
