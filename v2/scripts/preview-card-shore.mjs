import { createServer } from "../card-game/serve.mjs";
import { publicAssets } from "../card-game/public-assets.mjs";

const server = createServer({
  assetList: [
    ...publicAssets,
    {
      file: "shore.html",
      source: "../shore/preview.html",
      contentType: "text/html",
    },
    {
      file: "ismene.mjs",
      source: "../shore/ismene.mjs",
      contentType: "text/javascript",
    },
    {
      file: "preview.mjs",
      source: "../shore/preview.mjs",
      contentType: "text/javascript",
    },
  ],
});
server.listen(
  Number(process.env.COSYWORLD_CARD_PORT || 4186),
  "127.0.0.1",
  () =>
    console.log(`Open http://127.0.0.1:${server.address().port}/shore.html`),
);
