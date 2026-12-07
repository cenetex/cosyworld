#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readJson(relative) {
  return JSON.parse(readFileSync(path.join(repoRoot, relative), 'utf8'));
}

function currentVersion() {
  const pkg = readJson('package.json');
  if (typeof pkg.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(pkg.version)) {
    console.error(`[version:bump] package.json has no valid semver "version" field.`);
    process.exitCode = 1;
    return null;
  }
  return pkg.version;
}

function nextVersion(from, requested) {
  if (requested) {
    if (!/^\d+\.\d+\.\d+$/.test(requested)) {
      console.error(`[version:bump] "${requested}" is not semver (expected MAJOR.MINOR.PATCH).`);
      process.exitCode = 1;
      return null;
    }
    return requested;
  }
  const [major, minor, patch] = from.split('.').map(Number);
  return `${major}.${minor}.${patch + 1}`;
}

function planPackageFiles(version) {
  const writes = [];
  for (const file of ['package.json', 'package-lock.json']) {
    const json = readJson(file);
    let touched = false;
    if (typeof json.version === 'string') {
      json.version = version;
      touched = true;
    }
    if (json.packages && json.packages[''] && typeof json.packages[''].version === 'string') {
      json.packages[''].version = version;
      touched = true;
    }
    if (!touched) {
      console.error(`[version:bump] No version fields found in ${file}.`);
      return null;
    }
    writes.push([file, `${JSON.stringify(json, null, 2)}\n`]);
  }
  return writes;
}

const MANIFEST_PATTERN = /^(\[package\][^[]*?^version = )"[^"]+"/ms;

function rustTargets(version) {
  return [
    ['v2/orchestrator-rust/Cargo.toml', MANIFEST_PATTERN, '[package] version'],
    ['v2/orchestrator-rust/Cargo.lock', /(name = "cosyworld-orchestrator"\nversion = )"[^"]+"/, 'cosyworld-orchestrator'],
    ['v2/desktop/src-tauri/Cargo.toml', MANIFEST_PATTERN, '[package] version'],
    ['v2/desktop/src-tauri/Cargo.lock', /(name = "cosyworld-desktop"\nversion = )"[^"]+"/, 'cosyworld-desktop'],
  ].map(([file, pattern, label]) => [file, pattern, label, `$1"${version}"`]);
}

function planRustFiles(version) {
  const writes = [];
  for (const [file, pattern, label, replacement] of rustTargets(version)) {
    const source = readFileSync(path.join(repoRoot, file), 'utf8');
    if (!pattern.test(source)) {
      console.error(`[version:bump] Could not find the ${label} in ${file}.`);
      return null;
    }
    writes.push([file, source.replace(pattern, replacement)]);
  }
  return writes;
}

const requested = process.argv[2] || process.env.npm_config_version || '';

const from = currentVersion();
if (!from) {
  process.exit(1);
}
const version = nextVersion(from, requested);
if (!version) {
  process.exit(1);
}
if (version === from) {
  console.error(`[version:bump] Requested version ${version} matches the current version.`);
  process.exit(1);
}

const packageWrites = planPackageFiles(version);
const rustWrites = packageWrites && planRustFiles(version);
if (!packageWrites || !rustWrites) {
  process.exit(1);
}
for (const [file, content] of [...packageWrites, ...rustWrites]) {
  writeFileSync(path.join(repoRoot, file), content);
}

console.log(`[version:bump] ${from} -> ${version}`);
console.log('[version:bump] updated: package.json, package-lock.json,');
console.log('[version:bump]          game and desktop Cargo.toml and Cargo.lock');
