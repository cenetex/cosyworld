import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (path) =>
  readFileSync(
    new URL(
      `../../v2/orchestrator-rust/src/card_shared/${path}`,
      import.meta.url,
    ),
    "utf8",
  );

// The bundle the server runs, built by test/global-setup.mjs.
export const currentBundle = () => read("engine.js");

export function currentSharedEngine(transform = (source) => source) {
  const runtime = vm.createContext({
    structuredClone,
    cardContent: JSON.parse(read("content.json")),
  });
  vm.runInContext(transform(currentBundle()), runtime);
  return runtime;
}
