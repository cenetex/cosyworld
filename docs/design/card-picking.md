# Card picking and reading

## Reading at your own pace

A card tap previews a choice. When its sentence is still appearing, the lower right says **Tap to finish**. Tapping anywhere on that caption finishes the sentence. It takes a fresh tap to play the choice. The cue shares the caption’s touch area. Keyboard players can move to the caption with Tab and use Enter or Space.

The final line stays in place when speech ends, the game returns from the background or a menu closes. **Tap to continue** advances the reading. A tap while a reply is pending has no effect on the next line. Shared tables keep each reader’s place as new dialogue arrives. Pip’s introduction waits for the player to continue, including after a reload.

**Reveal all** and travel still play their animations when chosen. The separate dream spread keeps its direct card choice.

## Choosing cards

- Tap Pip to preview Talk. Tap the request beside Pip to see **Tap to help Pip**. The same distinction applies to items and locations.
- Select the Lamp and Pip to preview Give. Tap Pip again to keep the Lamp selected. The turn advances when the player commits Give.
- Choose the Listener’s offered card to preview the offer. Accept it in the caption. Tap the selected level card again to see the tarot card below it. Only one quest face shows at a time.

Touch and keyboard use the same hand positioning. The chosen card takes priority, with its owner or request beside it when both fit. Opening a request folds unrelated stacks. At rest the player’s quest shows its target level in gold along an 18px edge behind the avatar. Other requests show an 8px rim of the tarot back. Both share the owner’s tap and take no space in the row. Selecting an avatar, item or location tilts the stack out from behind its left edge. Tapping any exposed layer brings the top card upright. Deselecting returns the stack to its owner. With a keyboard, select the owner, press Left, then Enter to read it. Level quests and requests from people, items and places use the moth-and-stars tarot back at half the width and height of an ordinary card. The stack fans to the left of its owner. Only the selected quest shows its face and a short caption. A request you haven’t learned yet tells you how to learn it. Major Arcana readings keep their full size and the keyhole for locked cards.

## Card motion

Frank Thomas and Ollie Johnston described Disney’s animation principles in [The Illusion of Life](https://books.disney.com/book/the-illusion-of-life/). [Adobe’s illustrated guide](https://www.adobe.com/uk/creativecloud/animation/discover/principles-of-animation.html) covers their use in digital animation. The following timings are choices for Cosyworld.

| Principle | Application in the hand |
| --- | --- |
| Staging | Slide the stack out from behind the selected owner over 190 ms, stopping 4 px to the left. Keep its top 8% below the owner’s top, bounded to 10–20 px. The pair travels together. The edge shows selection. |
| Slow in and slow out | A dealt card accelerates into its rise, then eases into a short settling motion. The whole deal for one card takes 460 ms. |
| Arcs | During a handoff the card follows a shallow parabola. Its peak is 8% of the travel distance above the straight path, capped at 18 px. |
| Follow through | The dealt card travels 3 px above its final position, then settles. The quest stays attached throughout. |
| Overlapping action | When a quest turns up, the illustration turns in place over 200 ms. Its title fades in 65 ms after the start, as the illustration settles. |
| Timing | A tap takes effect immediately. Reduced motion skips the fan, moving reveal and handoff arc. |

## Layout and checks

The serif text uses a 1.4 line height and scales from 16px to 18px at the default text size. The cue uses 12px type and 12px side padding. Its own line has at least 8px of space above it. Card labels use 12–13px type. Long titles can wrap. Each outstanding request covers the level card. Tap the tarot back for a hint about where to find help. A chosen request goes on top. When the last request is complete, the level card points to a sanctuary. Reading spends no turn.

Run the browser checks from the repository root with Playwright’s Chromium installed, or set `CHROMIUM_PATH` to a local Chromium executable.

| Check | Coverage |
| --- | --- |
| `node v2/scripts/smoke-card-quest.mjs` | 320, 390, 768 and 1440px widths, enlarged text, reduced motion, touch, keyboard, double taps, pairing and a saved quest stack at the Wine-Dark Harbor |
| `node v2/scripts/smoke-card-quest-anchor.mjs` | Frame-by-frame position of Vale’s and Pip’s quest cards through folding, hover, selection and closing |
| `node v2/scripts/smoke-card-assist.mjs` | Carried items, return journeys, switching and setting requests aside |
| `node v2/scripts/smoke-card-sanctuary.mjs` | Wait, sleep, level gain and the first tarot choice at 390px |
| `node v2/scripts/smoke-card-pip.mjs` | Opening, offline reading, reloading and giving the Lamp |
| `node v2/scripts/smoke-card-reply-wait.mjs` | Late replies and shared reading positions |
| `node v2/scripts/smoke-card-listener.mjs` | The Listener’s offer, first reading and paid spread |
