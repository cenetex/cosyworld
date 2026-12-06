# CosyWorld

CosyWorld is the engine behind **Lonely Forest**, a persistent adventure you play with cards, alone or with friends. [Play Lonely Forest](https://lonelyforest.com)

![The Theban gate, with the player's hand below the scene](docs/play/table.jpg)

## Run it locally

Install Node.js 24+, npm and a Rust toolchain, then from the repository root:

```sh
npm ci
npm run dev
```

Open [the local table](http://127.0.0.1:3102/). `npm run v2:status` checks the server and `npm run v2:stop` stops it. Set `OPENROUTER_API_KEY` for hosted dialogue; without it a line shows "…".

For a local model:

```sh
cargo run --locked --release --manifest-path v2/orchestrator-rust/Cargo.toml \
  --features local-tooling -- local prepare --model gemma3:4b
cargo run --locked --release --manifest-path v2/orchestrator-rust/Cargo.toml \
  --features local-tooling,embedded-llama -- local
```

Then open [the local model table](http://127.0.0.1:3110/). See [ARCHITECTURE.md](ARCHITECTURE.md) for how it fits together.

[MIT License](LICENSE)
