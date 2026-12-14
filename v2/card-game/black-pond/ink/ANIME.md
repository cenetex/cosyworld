# Stroke Trace

Open **Anime studio** in the Black Pond cast panel or visit `/card-game/black-pond/ink/anime.html`. The offline edition opens directly in a browser. All rendering, tracing, composition and encoding run on the device. The editor keeps the working project in memory. Use **Save** before leaving the page.

## Make a film

Enter a direction in **Scene**, choose a seed, then select **Generate sequence**. A fixed seed and the same direction and overrides give the same shots. A shuffle changes the seed. Fields set to **Auto** follow the scene words or a seeded choice. **Clear overrides** resets those fields.

```text
A farewell at the harbor at night. Fireflies.
Ada: There goes the last boat.
Orin: Then who is carrying that light?
Ada: Wait. It knows the way home.
```

The director uses a local vocabulary and a set of story patterns. It can combine the following elements.

| Element | Choices |
| --- | --- |
| Two characters | Vale, Mara, Ash, Ada, Rue, Orin, Nell, Tavi |
| Setting | Station, harbor, shrine |
| Light | Dawn, dusk, night |
| Motif | Paper bird, fireflies, petals |
| Story | Reunion, farewell, wish |

Start a new line with a character name, `Lead:` or `Partner:` to supply dialogue. The editor accepts up to 22 dialogue lines, 120 characters per line and 3,200 characters in the scene field. Each line gets a shot between the opening and closing shots. With no dialogue, the director supplies lines. The cast moves its eyes, mouth and body to the timing of the captions. Audio is an instrumental score.

Select a storyboard frame to change the speaker, expression, action, lens, camera movement, location, time, dialogue or duration. Move, duplicate, insert or remove shots to change the edit. A project holds up to 24 shots of 6 to 96 frames each. **Generate sequence** replaces these edits. **Undo** restores the previous cut list. **Open** reads the JSON project from **Save** and restores its render settings.

**Anime** draws variable-width strokes over the scene. **Ink** isolates the contours. **Drawn** uses the illustrated cast, which is also available when WebGL 2 cannot load the models. Use **Trace** to replay the lines on a frame or a local PNG, JPEG or WebP up to 25 MB. The longest side of a source image is capped at 1,600 pixels. Adjust line detail and weight, then choose ink and paper colors. **Back to film** returns to the original frame.

## Export

- **Movie** encodes the full film at 1280 × 720 and 12 fps, including enabled captions and music. In Trace it exports a six-second silent drawing. Use a browser with WebCodecs, VP8 and Opus support such as Chrome. Muting removes the audio requirement.
- **Current frame** saves the visible canvas as PNG.
- **Ink paths** exports all contours as transparent SVG. The paths are filled outlines with tapered tips. Color fills, paper and captions stay out of the vector file.

## Render a frame

Run this in a browser module beside `anime.html`. The live rig loader resolves the models relative to the document. The offline builder embeds all eight models.

```js
import { createEngine, generate, traceSvg } from "./anime-engine.mjs";

const canvas = document.createElement("canvas");
canvas.width = 1280;
canvas.height = 720;
const engine = createEngine(canvas);
try {
  const film = generate({ seed: "54", cue: "Vale and Nell at a shrine at dawn" });
  await engine.prepare(film);
  const result = engine.render(41, { style: "anime", detail: 0.45, weight: 1 });
  const svg = traceSvg(result.paths);
  console.log(result.index, result.strokes, svg.length);
} finally {
  engine.dispose();
}
```

Use `project(data)` to validate a saved film, `direct(film, frame)` to inspect the direction at any frame and `frameCount(film)` to get the duration in frames. The engine can seek in either direction. It reuses prepared models, painted scenery and tracing buffers. GPU output and font rasterization can vary between devices.

For a standalone tracer, pass RGBA ImageData to `traceImage(image, { detail: 0.5 })`. For a sequence, call `const trace = createTracer()` once and then `trace(image)` for each frame. Returned paths retain their own point coordinates and pressure. Use `drawTrace(ctx, result, { progress: 0.5 })` to reveal half the total stroke length.

## Build and test

Run these from the repository root with dependencies and Playwright browsers installed. The builder requires a new output path.

```sh
node_modules/.bin/vitest run test/anime*.test.mjs
node v2/scripts/smoke-anime-studio.mjs
node v2/scripts/build-anime-studio.mjs /tmp/Stroke-Trace.html
node v2/scripts/smoke-anime-studio.mjs /tmp/Stroke-Trace.html
node v2/scripts/smoke-black-pond-ink.mjs
```
