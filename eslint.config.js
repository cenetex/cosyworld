import globals from "globals";

const browserAndNodeGlobals = Object.fromEntries(
  Object.entries({
    ...globals.browser,
    ...globals.node,
    structuredClone: 'readonly',
  }).map(([k, v]) => [k.trim(), v]),
);

export default [
  {
    ignores: [
      '**/node_modules/**',
      'node_modules_backup/**',
      '**/target/**',
      '.worktrees/**',
      '.runtime/**',
      'dist/**',
      'images/**',
      'docs/**',
      'reference-library/**',
      'coverage/**',
      'output/**',
      'tmp/**',
      'v2/card-game/assets/**',
      'v2/card-game/shore-gpu.mjs',
      'v2/media/**',
      'v2/content/**',
      'v2/orchestrator-rust/**',
      'v2/world-check-rust/**',
      'v2/client-rust/**',
      'v2/desktop/bundle/**',
      'v2/desktop/src-tauri/gen/**',
      '**/*.min.js'
    ]
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        console: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        URL: 'readonly',
        fetch: 'readonly',
        global: 'readonly',
        URLSearchParams: 'readonly',
        TextEncoder: 'readonly',
        setImmediate: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        AbortSignal: 'readonly',
        FormData: 'readonly',
        Blob: 'readonly',
        structuredClone: 'readonly'
      }
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-undef': 'error',
      'no-console': 'off',
      'no-prototype-builtins': 'off'
    }
  },
  {
    files: ['v2/card-game/**/*.mjs', 'v2/discord-gateway/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: browserAndNodeGlobals
    },
    rules: {
      'no-undef': 'error'
    }
  },
  {
    files: ['v2/card-game/world/**/*.mjs', 'v2/card-game/migrations/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        structuredClone: 'readonly'
      }
    },
    rules: {
      'no-undef': 'error'
    }
  },
  {
    files: ['v2/card-game/shore-view.mjs'],
    rules: {
      'no-shadow': ['error', { allow: ['key', 'site', 'cast', 'frame', 'pending', 'last', 'approach', 'rest', 'crossing'] }],
    },
  },
];
