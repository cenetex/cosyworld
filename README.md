# CosyWorld

CosyWorld is the engine behind **Lonely Forest**, a persistent adventure you play with cards, alone or with friends. [Play Lonely Forest in your browser](https://lonelyforest.com)

At the gate of Thebes, a guard bars the road to the battlefield. Give him Creon’s writ and he steps aside. The painting changes to show the open gate, and you can play the card that takes you through. By the time anyone speaks, the guard already has the writ.

![Vale, Antigone, and the guard at the Theban gate, with the player’s hand visible below the scene](docs/play/table.jpg)

*The Wine-Dark Sea, one of the game’s seven world packs. This local capture uses a test line of dialogue.*

Your hand changes with the people, places, and things around you. A gift can earn a resident’s trust. That trust can decide whether they’ll come with you on the next leg of a journey. At a shared table, the server keeps the world between visits. Your passkey brings you back as the same traveler.

## How the world remembers

The browser runs the rules for solo play. At a shared table, a Rust server runs the same JavaScript in QuickJS, checks who owns the seat, and records the play in SQLite. A language model can then write a line for someone in the scene. If the model is offline, the road through the gate is still open.

Each shared world records which rules it used. The server keeps released bundles for replay within the supported version range. It retires worlds saved below that range and preserves their journal entries. [Pinned rules](v2/orchestrator-rust/src/card_shared/rules.json) · [Retention policy](docs/design/rules-version-retention.md)

## Run it locally

On Linux or macOS, install Node.js 24 or newer, npm, and a Rust toolchain. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [the local table](http://127.0.0.1:3102/). On macOS, the launcher also tries to open it for you. Use `npm run v2:status` to check the server and `npm run v2:stop` to stop it.

Set `OPENROUTER_API_KEY` for hosted dialogue. Without a key, you can still play and save. A character whose line would have appeared shows “…” instead.

### Use a local dialogue model

The first command downloads and verifies the model. The second launches the game.

```sh
cargo run --locked --release --manifest-path v2/orchestrator-rust/Cargo.toml \
  --features local-tooling -- local prepare --model gemma3:4b
cargo run --locked --release --manifest-path v2/orchestrator-rust/Cargo.toml \
  --features local-tooling,embedded-llama -- local
```

Open [the local model table](http://127.0.0.1:3110/). For the smaller model, prepare `gemma3:1b` and set `COSYWORLD_LOCAL_MODEL=gemma3:1b` when launching. For spoken audio, `npm run play:cards:local` starts the optional Python Chatterbox service alongside the game.

<details>
<summary>Model, save, and asset locations</summary>

Preparation verifies the pinned download and caches it in `~/.cosyworld/models`. Set `COSYWORLD_LOCAL_MODEL_DIR` to an absolute path to move the cache, or `COSYWORLD_LOCAL_DATA_DIR` to move saves, audio, and the default cache together. Models prepared under `.runtime/models` can also run from the checkout.

A copied binary reads generated card assets from `assets/` beside the executable or from `COSYWORLD_ASSETS_DIR`.

</details>

## Explore the code

| To understand or change | Start here |
| --- | --- |
| The player’s hand and the rules for each card | [Browser client and rules](v2/card-game/) |
| Shared seats, journal replay, and model calls | [Rust orchestrator](v2/orchestrator-rust/) |
| A resident, an item, or a crossing between shores | [Pack content](v2/content/) · [World definitions](v2/worlds/) |
| Local model preparation and speech | [Local tooling](v2/local/) |

The architecture guide traces a card from the player’s hand to the journal. The design notes explain why the model speaks after the rules run and where individual packs need special handling. [Architecture](ARCHITECTURE.md) · [Engineering decisions](DECISIONS.md) · [Shared-systems audit](docs/design/shared-systems-audit.md)

[MIT License](LICENSE)
