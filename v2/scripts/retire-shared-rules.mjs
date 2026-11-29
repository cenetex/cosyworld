// node v2/scripts/retire-shared-rules.mjs <floor> <lowest_seeded> (docs/design/rules-version-retention.md)
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RULES = "v2/orchestrator-rust/src/card_shared";
const FLOOR_RS = `${RULES}/full_floor.rs`;
const RELEASED = "test/card-released-rules.test.mjs";
const FLOOR_LINE = /^pub\(super\) const FLOOR: u32 = (\d+);$/mu;
const PIN_LINE = /^\s*(\d+): "[0-9a-f]{64}",$/u;

export function retire(root, floor, inUse) {
  const at = (path) => join(root, path);
  const read = (path) => readFileSync(at(path), "utf8");
  const floorRs = read(FLOOR_RS);
  const current = Number(FLOOR_LINE.exec(floorRs)?.[1]);
  const pins = JSON.parse(read(`${RULES}/rules.json`));
  const newest = Math.max(...Object.keys(pins).map(Number));
  if (!Number.isInteger(floor) || floor <= current || floor > newest)
    throw new Error(`Choose a floor above ${current} and at most ${newest}.`);
  if (!Number.isInteger(inUse) || inUse < floor)
    throw new Error(
      `Stored worlds still use rules ${inUse}; the floor may not pass them.`,
    );
  const gone = [];
  for (const name of readdirSync(at(RULES))) {
    const n = Number(/^engine-v(\d+)\.js$/u.exec(name)?.[1]);
    if (n < floor) {
      unlinkSync(at(`${RULES}/${name}`));
      gone.push(n);
    }
  }
  for (const n of Object.keys(pins)) if (Number(n) < floor) delete pins[n];
  writeFileSync(
    at(`${RULES}/rules.json`),
    `${JSON.stringify(pins, null, 2)}\n`,
  );
  const released = read(RELEASED)
    .split("\n")
    .filter((line) => !(Number(PIN_LINE.exec(line)?.[1]) < floor));
  writeFileSync(at(RELEASED), released.join("\n"));
  writeFileSync(
    at(FLOOR_RS),
    floorRs.replace(FLOOR_LINE, `pub(super) const FLOOR: u32 = ${floor};`),
  );
  return gone.sort((a, b) => a - b);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [floor, inUse] = process.argv.slice(2).map(Number);
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const gone = retire(root, floor, inUse);
  console.log(
    `Retired rules ${gone.join(", ") || "none"}; the floor is ${floor}.`,
  );
}
