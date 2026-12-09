import { writeRules } from "../v2/scripts/build-card-shared-engine.mjs";

// The rules bundle is not committed; tests that run it need it built.
export default async function setup() {
  await writeRules();
}
