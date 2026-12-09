# How CosyWorld is built

- **Cards.** A player plays a card: a legal action the rules offer now. `v2/card-game` draws the table and holds the rules.
- **One rules program.** The JavaScript rules run in the browser for solo play. For shared play the Rust server in `v2/orchestrator-rust` runs the same bundle in QuickJS with no clock, randomness, files or network.
- **Journal.** Each shared world is a SQLite journal. Each play also saves a checkpoint. The server runs one rules bundle, named by its hash; a world saved under other rules opens from its checkpoint and upgrades. A rules change mints the next bundle with `npm run v2:card:shared:next`.
- **Model after rules.** A play is saved before any model speaks. Generated lines are `generated: true`, never move state, and show "…" when they fail.
- **Packs are data.** `v2/worlds/card-table.json` mounts packs from `v2/content/<id>/` and `v2/worlds/<id>/`. `v2/scripts/build-card-worldpacks.mjs` compiles them to `v2/card-game/packs.json`. Prefer pack data to engine changes.

Start reading at `v2/card-game/world.mjs`, `v2/card-game/shared-world.mjs`, `v2/orchestrator-rust/src/card_shared/engine.rs` and `full.rs`.
