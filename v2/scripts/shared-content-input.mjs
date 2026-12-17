// esbuild plugin for the shared rules bundle: when content input is on, every
// JSON module the rules import is read from globalThis.cardContent, which the
// Rust host fills from a stored content revision, instead of being baked in.
import { relative, resolve, sep } from "node:path";

// On from the v58 rules.
export const CONTENT_INPUT = true;

export function sharedContentInput(root, { only = null } = {}) {
  return {
    name: "shared-content-input",
    setup(build) {
      if (!CONTENT_INPUT) return;
      build.onResolve({ filter: /\.json$/ }, (args) => {
        // Bundle keys must match the host's content.json key format
        // (forward slashes) on every platform: relative() returns
        // platform-native separators, which breaks the Windows build.
        const path = relative(root, resolve(args.resolveDir, args.path)).split(sep).join("/");
        if (only && !only.has(path)) return null;
        return {
          path,
          namespace: "card-content",
        };
      });
      build.onLoad({ filter: /.*/, namespace: "card-content" }, (args) => ({
        contents: `export default globalThis.cardContent.files[${JSON.stringify(args.path)}];`,
        loader: "js",
      }));
    },
  };
}
