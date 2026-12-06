# Rules version retention

Every shared rules change adds a frozen bundle, `engine-v<N>.js`, pinned in `card_shared/rules.json`. A world opens on its checkpoint version and upgrades to the newest. Worlds below `full_floor::FLOOR` close and retire, keeping their rows and each traveler's progress.

To retire old bundles:

1. Read `lowest_seeded` from the production boot log line `event=rules_in_use`.
2. On a fresh branch with no other rules change, run `node v2/scripts/retire-shared-rules.mjs <floor> <lowest_seeded>` with a floor at most `lowest_seeded`.
3. Move or delete tests that name a removed bundle, run `npx vitest run`, `cargo test --locked -- card_shared::` and `npm run regen:check`, then open the PR with the log line.
