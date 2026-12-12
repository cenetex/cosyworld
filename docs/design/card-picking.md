# Card picking and reading

**Keep the player in control.** A card tap previews one choice. Its caption carries one action in the lower right. Tapping the caption commits that choice. Keep the entire caption tappable and preserve keyboard activation. Add no separate controls.

## What the review found

- On a 390 × 844 screen, opening Pip’s request left part of the selected Give card beyond the right edge. The caption stayed legible. Pip, Black cloth and the request spread across the hand, making the relationship harder to follow.
- At 1440 × 900 the cards fit more comfortably, but the small action cue sat far from its sentence. The caption used 16px Georgia and the action cue used 10px Arial. Mobile card labels can also be as small as 10px.
- Dialogue already waits for a tap between speakers. The last line can clear when its text and voice finish. Pip’s opening can begin a scene change after a further 1.8 seconds. The action caption can finish revealing text and submit a choice on the same tap.

## Recommended order

### 1. Give every decision its own tap

Hold the final line, quest result and opening scene until the player continues. If text is still appearing, the first tap only finishes it. Show the existing **Tap to continue** cue for the next step. A tap while waiting for a reply must never carry over. Keep explicit Reveal all and deliberate travel animations. Allow shared events to arrive without taking over the local reading position.

Start with `dialogue.mjs`, `dialogue-stack.mjs`, the Pip transition in `app.mjs` and the caption click handler in `action-panel.mjs`.

**Pass when** a 30-second pause, speech ending, a late reply, a menu closing and a return from the background each leave the same line visible. A rapid double tap cannot execute a different action.

### 2. Make the selected card easy to follow

Bring the selected card fully into view after the hand expands. Use the same scroll behavior for touch and keyboard. Keep the owner and its quest adjacent when there is room. Leave unrelated stacks folded. Preserve the first choice while previewing a possible pair. Tapping a selected card again should undo just that selection.

Start with `hand-cards.mjs`, `hand-dock.mjs` and `hand-state.mjs`.

**Pass when** Pip offers Talk, Pip’s request offers Help Pip, and Lamp plus Pip previews Give. Switching, deselecting and scrolling perform no world action. The active card’s title and both side edges remain visible.

### 3. Improve spacing and type together

Keep the illustrated cards and serif narrative text. Try 16–18px body text at 1.4 line height and 12–13px action cues and labels. Reduce letter spacing on uppercase labels. Reserve a line for the lower-right cue, with 12px side padding and at least 8px between the sentence and cue. Allow long names to wrap. Keep a 44px touch target for picking a folded quest by widening its exposed area when the stack opens.

Start with the hand, quest and caption rules in `style.css`. Check the visual result before adopting the sizes.

**Pass when** the cue, title and seal count remain clear at 320px, 390px, 768px and 1440px, with longer names, enlarged text and reduced motion. Repeat the same sequence using touch and keyboard. Check both solo and shared play.
