# syntax=docker/dockerfile:1
# Main-push deploys compile the binary on the runner with a saved target and
# pass it as the orchestrator-prebuilt build context. Every other build
# compiles it in the build stage below.
ARG ORCHESTRATOR_BINARY=build

FROM lukemathwalker/cargo-chef:0.1.77-rust-1-bookworm AS chef

WORKDIR /app/v2/orchestrator-rust

# Only Cargo manifests and Rust sources enter the Rust compile stages; runtime
# JS/JSON bundles (content.json, narrator.js, authored-text.json) are packaged
# in the assets stage below so content/narrator edits never invalidate Rust builds.
FROM scratch AS rust-source

COPY v2/orchestrator-rust/Cargo.toml v2/orchestrator-rust/Cargo.lock /app/v2/orchestrator-rust/
COPY v2/orchestrator-rust/src/*.rs /app/v2/orchestrator-rust/src/
COPY v2/orchestrator-rust/src/account_auth/*.rs /app/v2/orchestrator-rust/src/account_auth/
COPY v2/orchestrator-rust/src/card_boot/*.rs /app/v2/orchestrator-rust/src/card_boot/
COPY v2/orchestrator-rust/src/card_narrative/*.rs /app/v2/orchestrator-rust/src/card_narrative/
COPY v2/orchestrator-rust/src/card_shared/*.rs /app/v2/orchestrator-rust/src/card_shared/
COPY v2/orchestrator-rust/src/card_shared/sync/*.rs /app/v2/orchestrator-rust/src/card_shared/sync/
COPY v2/orchestrator-rust/src/card_voices/*.rs /app/v2/orchestrator-rust/src/card_voices/

FROM chef AS planner

COPY --from=rust-source /app/v2/orchestrator-rust /app/v2/orchestrator-rust

RUN cargo chef prepare --recipe-path /app/recipe.json

FROM chef AS dependencies

COPY --from=planner /app/recipe.json /app/recipe.json

# Cache third-party Rust dependencies in a separate layer.
RUN cargo chef cook --release --recipe-path /app/recipe.json

FROM dependencies AS build

ARG CARGO_BUILD_JOBS=1

COPY --from=rust-source /app/v2/orchestrator-rust /app/v2/orchestrator-rust

# Keep the complete Cargo target between builds, including fingerprints and
# local crate outputs. Seed a fresh cache from the dependency layer. Refresh
# source times so Cargo checks source copied from an older checkout as well.
# Small builders use one worker; CI can set this to match its memory budget.
RUN --mount=type=cache,id=cosyworld-release-target-v1,target=/app/v2/orchestrator-rust/target,from=dependencies,source=/app/v2/orchestrator-rust/target,sharing=locked \
  find src -type f -exec touch {} + \
  && CARGO_INCREMENTAL=1 CARGO_BUILD_JOBS=${CARGO_BUILD_JOBS} cargo build --release --locked \
  && mkdir -p /app/bin \
  && cp target/release/cosyworld-orchestrator /app/bin/cosyworld-orchestrator

FROM ${ORCHESTRATOR_BINARY} AS orchestrator-binary

# The rules bundle the server runs. It is built here and never committed; the
# esbuild version matches package-lock.json (test/infrastructure/dev-release.test.mjs).
FROM node:24.11.0-bookworm-slim AS rules

WORKDIR /app
RUN npm install --no-save --no-package-lock --no-audit --no-fund esbuild@0.25.11
RUN --mount=type=bind,source=v2/card-game,target=/app/v2/card-game \
  --mount=type=bind,source=v2/scripts,target=/app/v2/scripts \
  mkdir -p v2/orchestrator-rust/src/card_shared \
  && node v2/scripts/build-card-shared-engine.mjs \
  && node v2/scripts/build-card-bundle.mjs /app/bundle

# The public card-game files and their manifest, read by the server at startup.
# Images and audio form their own layer, which only art changes rebuild.
FROM node:24.11.0-bookworm-slim AS assets

WORKDIR /app
COPY v2/card-game /app/v2/card-game
COPY v2/scripts/build-card-assets.mjs v2/scripts/build-card-bundle.mjs /app/v2/scripts/
COPY v2/orchestrator-rust/src/card_shared/*.json v2/orchestrator-rust/src/card_shared/*.js \
  /app/v2/orchestrator-rust/src/card_shared/
COPY --from=rules /app/v2/orchestrator-rust/src/card_shared/engine.js \
  /app/v2/orchestrator-rust/src/card_shared/engine.js
COPY v2/orchestrator-rust/src/card_narrative/authored-text.json \
  /app/v2/orchestrator-rust/src/card_narrative/
COPY --from=rules /app/bundle /app/v2/card-game/bundle
RUN node v2/scripts/build-card-assets.mjs --release /out

FROM debian:bookworm-slim AS runtime

ENV DEBIAN_FRONTEND=noninteractive
ENV COSYWORLD_V2_ADDR=0.0.0.0:3000
ENV COSYWORLD_V2_SNAPSHOT_PATH=/data/cosyworld-v2-snapshot.json
ENV COSYWORLD_V2_EVENT_DB_PATH=/data/cosyworld-v2-events.sqlite
ENV RUST_LOG=cosyworld_orchestrator=info,tower_http=warn
ENV COSYWORLD_ASSETS_DIR=/app/assets

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl gosu \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system cosyworld \
  && useradd --system --no-create-home --gid cosyworld --shell /usr/sbin/nologin cosyworld \
  && mkdir -p /data \
  && chown cosyworld:cosyworld /data \
  && chmod 0770 /data

COPY --link --from=assets /out/media/ /app/assets/
COPY --link --from=assets /out/text/ /app/assets/
COPY --from=orchestrator-binary /app/bin/cosyworld-orchestrator /app/cosyworld-orchestrator
COPY v2/content /app/v2/content
COPY deploy/entrypoint.sh /app/entrypoint.sh
COPY deploy/release-store.sh /app/release-store.sh

RUN chmod 0755 /app/entrypoint.sh \
  && /app/cosyworld-orchestrator --check-assets > /dev/null

EXPOSE 3000

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["/app/cosyworld-orchestrator"]
