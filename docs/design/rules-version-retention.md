# Rules version retention

Each change to the shared game rules adds a frozen bundle,
`v2/orchestrator-rust/src/card_shared/engine-v<N>.js` (about 630 KB). The
bundles are pinned by hash in `card_shared/rules.json` and in
`test/card-released-rules.test.mjs`. This note says when an old bundle is still
needed, and how to retire the ones no stored world needs.

## How versions are used today

- **Every world names one version.** A world's saved state (`World.version`,
  `full-card-world/<N>`) is kept in its checkpoint (`card_full_checkpoints`),
  which every commit rewrites with the journal row (`full_store::commit`). The
  journal (`card_full_log`) starts with a `seed` row holding the world's first
  state and version.
- **Opening a world** (`full_store::world`) reads the checkpoint and replays
  only the journal rows after it, under the checkpoint's version. Normally
  there are none. Without a checkpoint it replays the whole journal from the
  seed, under each version the journal ran on.
- **An old world is upgraded when it opens.** If the version is an older pinned
  one, the server appends an `upgrade` row and runs it with the **current**
  bundle (`World::apply`). The old bundle's code does not run for that step, but
  its version must still be pinned, or the upgrade is refused. A world nobody
  opens stays on its old version, so idle worlds keep old versions in use.
- **Exact replay** of a journal from its seed runs the seed version's bundle up
  to the first `upgrade`, then each later version in turn. That is why every
  bundle from the oldest seed onwards was kept.
- **The floor** (`full_floor::FLOOR`, now 187) is the oldest version a world may
  run on. A world whose checkpoint (or, with no checkpoint, seed) is older is
  never opened or replayed. It shows "This world has closed." and is retired
  the next time its traveler lists or claims worlds (`full_floor::sweep`). Its
  rows stay, and the traveler keeps avatar levels and upgrades. At startup the
  server refuses to boot if `rules.json` misses any version from the floor to
  the newest (`engine::pinned`). Bundles below the floor can therefore be
  deleted safely, which is how versions below 187 went.

So an old bundle `N` is still needed while a world not yet retired has its
checkpoint at `N` (opening it needs `N` pinned) or was seeded at or below `N`
(an exact replay from the start would run it).

## What was added

- `full_floor::in_use` reads, for every world not yet retired, the version its
  checkpoint opens on and the version its journal was seeded on. Only versions
  are read; nothing is replayed.
- At boot the server logs it once, in the background, as `event=rules_in_use`
  with `floor`, `newest`, `worlds`, `below_floor` (worlds that retire unopened),
  `lowest_opened` (lowest checkpoint version) and `lowest_seeded` (lowest seed
  version of a world at or above the floor).
- `v2/scripts/retire-shared-rules.mjs <floor> <lowest_seeded>` deletes the
  bundles below the new floor and drops them from `rules.json` and the released
  list. It also sets `FLOOR`. It refuses a floor above the in-use version you
  pass, at or below the current floor, or above the newest version. The pins
  and the floor change together, so the boot check still passes.
- Tests about the floor now follow `FLOOR` instead of naming 133.

No bundle was retired in this change.

## Retiring old versions

1. Deploy a build with this change and read the production boot log:
   `fly logs | grep rules_in_use`. Note `lowest_seeded`. If it is empty, no
   world is above the floor, so the newest version may be used.
2. Choose the new floor `F`, at most `lowest_seeded`. This keeps exact replay
   from the start possible for every live world. A floor up to `lowest_opened`
   also keeps every world opening, but a world seeded below `F` could then be
   replayed only from its checkpoint. A floor above `lowest_opened` closes
   worlds; that is a reset, not a retirement.
3. On a fresh branch from main with no other rules change, run
   `node v2/scripts/retire-shared-rules.mjs F <lowest_seeded>`. Do not raise
   the floor in the same change as a new rules version.
4. Some tests use one old bundle by name (for example
   `test/card-cut-topics.test.mjs` uses rules 200, and
   `test/card-open-door-repack.test.mjs` uses rules 137) or set an old version in
   a Rust test. Run `npx vitest run` and
   `cargo test --locked -- card_shared::` (from `v2/orchestrator-rust`), and
   move any test that fails to a retained version or delete it.
5. Run `npm run regen:check`, then open the pull request. Say which production
   log line chose `F`.

A world that is still below the new floor is not lost. It shows "This world
has closed.", and the floor sweep retires it, keeping its rows and each
traveler's progress.
