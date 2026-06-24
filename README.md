# unused-deps

[![npm version](https://img.shields.io/npm/v/unused-deps)](https://www.npmjs.com/package/unused-deps)
[![zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](https://www.npmjs.com/package/unused-deps)
[![license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

Find dependencies in `package.json` that are never imported in your source code. Fast, zero dependencies.

## Why

Unused dependencies bloat install time, increase attack surface, and clutter lockfiles. Most existing tools (depcheck, knip) are powerful but heavy. **unused-deps** is a single file, zero-dep CLI that answers one question: _which packages can I safely remove?_

## Install

```bash
npx unused-deps          # one-shot
npm install -g unused-deps  # global
```

## Usage

```bash
# Check current directory
unused-deps

# Include devDependencies
unused-deps --dev

# Check a specific project
unused-deps ./packages/api

# JSON output (for CI/scripting)
unused-deps --json

# Ignore additional directories
unused-deps --ignore vendor --ignore generated
```

## Output

```
Found 3 unused dependencies (of 24 total):

  lodash
  moment
  chalk

To remove: npm uninstall lodash moment chalk
```

Exit code `1` if unused deps found (CI-friendly), `0` if clean.

## How it works

1. Reads `dependencies` (and optionally `devDependencies`) from `package.json`
2. Walks source files (`.ts`, `.js`, `.tsx`, `.jsx`, `.vue`, `.svelte`, `.astro`, etc.)
3. Extracts `import`/`require`/`import()` references
4. Also checks config files (tsconfig, eslint, vite, next, etc.) for implicit usage
5. Reports packages with zero references

## Options

| Flag | Description |
|------|-------------|
| `--dev` | Include devDependencies in the scan |
| `--json` | Output results as JSON |
| `--ignore <dir>` | Skip additional directory (repeatable) |
| `--help` | Show help |
| `--version` | Show version |

## Limitations

- Does not detect dependencies used only via CLI (e.g., `rimraf` in npm scripts). Check your `scripts` section manually.
- Does not resolve re-exports from barrel files in node_modules.
- CSS `@import` for npm packages is not detected (use `--ignore` for false positives).

## See also

- [dep-age](https://github.com/mivirize/dep-age) - Show how old each dependency is
- [dep-size](https://github.com/mivirize/dep-size) - Show install size of every package
- [pkg-footprint](https://github.com/mivirize/pkg-footprint) - Check npm package size before installing

## License

MIT
