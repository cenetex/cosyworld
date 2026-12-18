# Seventh Gate, ink painter first look (2026-12-18)

## Short answer

The ink painter does not paint. With the painter chosen, the frame is
pixel for pixel the same as with `?ink=0`, by day and by night. It falls
back to today's stage ink on every frame, and it does so silently: the
console shows neither "Falling back from the ink painter" nor "Skipping
stage ink".

## Not captured on the live host

https://cosyworld.fly.dev shows "Invited players only. Sign in with your
passkey." and the game does not start without a sign-in. I did not sign in
or go around that gate.

Instead the four frames come from a local server of the same commit
(d262f263f), with `?ink=1` standing in for the host default. The files the
live host serves are byte for byte the same as that commit:
`ink-painter.mjs`, `shore-view.mjs`, `stage-ink.mjs`, `shore-gpu.mjs`,
`shore-gpu.wasm` (sha256 compared at about 21:10 UTC). The only thing not
exercised is the hostname check in `inkPainterChosen`.

Setup: same as `v2/scripts/capture-ink-seventh-gate.mjs`. Vale and Ismene
set down at `greek-seven-gates`, the Seven Against Thebes figure present,
1280x800 viewport, canvas 1830x1144, Chromium 1228 on Metal, reduced motion.
Day is turn 48 (hour 6, mist), night is turn 72 (hour 18, clear).

## Files

| File | Query | What it shows |
|---|---|---|
| `day-ink.png` | `?ink=1` | today's look (fell back) |
| `day-ink-off.png` | `?ink=0` | today's look |
| `night-ink.png` | `?ink=1` | today's look (fell back) |
| `night-ink-off.png` | `?ink=0` | today's look |
| `day-ink-forced.png` | `?ink=1`, painter patched | the ink painting |
| `night-ink-forced.png` | `?ink=1`, painter patched | the ink painting |

`day-ink.png` and `day-ink-off.png` have the same sha1 (d7958c9c40df…), and
so do the two night frames (7c7b0484aab2…).

## Console

- "Falling back from the ink painter": not shown.
- "Skipping stage ink": not shown.
- Only four 404 lines, all from the local server having no account, art or
  meta endpoints (`/auth/account` twice, `/card-game/art`, `/meta`).
- No page errors. `gl.getError()` is 0 after the frame.

## Why it falls back

`draw` in `ink-painter.mjs` asks `sceneTarget(x, y)` for a framebuffer that
has both a colour and a depth texture at canvas size. It never finds one, so
it returns `fallback(...)` before the `try` block, which is why nothing is
logged.

Measured in the page (painter instrumented, 77 draw calls with motion on):
`found` is false on every call. The painter's map holds three framebuffers
with a 1830x1144 colour texture, and none of them has a depth texture noted
at paint time. The renderer re-attaches colour and depth for each pass, so
by the time the painter runs, after the frame, the depth attachment it saw
has been cleared again. The pair only exists while the scene pass is drawn.

## What the painter looks like when it gets the targets

For the two `-forced` frames the served `ink-painter.mjs` was patched in the
browser for the capture only: when a depth texture is attached to a
framebuffer whose colour texture has the same size, that pair is remembered.
Nothing else was changed.

- Day: reads as an ink painting. Paper-coloured ground left blank, hatched
  ink tone on the stone, ink lines on blocks, steps, banners and the Greek
  key border, far hills fading out on the left. The three figures keep a
  quieter colour and have ink outlines.
- Night: stone in moonlight grey, the rest near black, the two door lamps
  and the gold trim kept warm, a warm pool at the doorway.
- Depth is the right way up. Nothing is black or blank. All three figures
  are there in both frames, and so is Vale's jug.
- Things to look at: the day floor shadows break into separate blots near
  the bottom edge; at night the far temple on the left turns into a few
  bright bars; the route marker on the right loses its colour by day.
- One small black square on the floor at night (about x=1200, y=1035 in the
  full frame) is also in `night-ink-off.png`, so it is not from the painter.
