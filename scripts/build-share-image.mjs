import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const assets = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "v2",
  "card-game",
  "assets",
);
const WIDTH = 1200;
const HEIGHT = 630;
const SQUARE = 800;
const out = join(assets, "share", "lonely-forest.jpg");
const squareOut = join(assets, "share", "lonely-forest-square.jpg");

function vignette(width, height) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><radialGradient id="v" cx="50%" cy="50%" r="75%">
      <stop offset="0" stop-color="#14151d" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#14151d" stop-opacity="0.92"/>
    </radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#v)"/>
  </svg>`,
  );
}

async function writeShareImage(file, width, height, logoWidth) {
  const logo = await sharp(
    join(assets, "title", "transparent", "lonely-forest-2.png"),
  )
    .resize({ width: logoWidth })
    .toBuffer();
  const { height: logoHeight } = await sharp(logo).metadata();
  await sharp(join(assets, "lonely-forest", "trail.png"))
    .resize(width, height, { fit: "cover" })
    .modulate({ brightness: 0.8, saturation: 0.9 })
    .composite([
      { input: vignette(width, height) },
      {
        input: logo,
        left: Math.round((width - logoWidth) / 2),
        top: Math.round((height - logoHeight) / 2),
      },
    ])
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(file);
  console.log(`wrote ${file}`);
}

mkdirSync(dirname(out), { recursive: true });
await writeShareImage(out, WIDTH, HEIGHT, 1040);
await writeShareImage(squareOut, SQUARE, SQUARE, 720);
