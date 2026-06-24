#!/usr/bin/env node

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs"
import { join, extname, resolve } from "node:path"

const VERSION = "1.0.0"

const SOURCE_EXTS = new Set([
  ".js", ".mjs", ".cjs", ".jsx",
  ".ts", ".mts", ".cts", ".tsx",
  ".vue", ".svelte", ".astro",
])

const IGNORE_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "out",
  ".next", ".nuxt", ".output", "coverage", ".turbo",
])

function usage() {
  console.log(`unused-deps v${VERSION}

Find dependencies in package.json never imported in your source code.

Usage:
  unused-deps [options] [directory]

Options:
  --dev          Include devDependencies (excluded by default)
  --json         Output as JSON
  --ignore <dir> Additional directory to ignore (repeatable)
  --help         Show this help
  --version      Show version

Examples:
  unused-deps
  unused-deps --dev
  unused-deps --json ./my-project
  unused-deps --ignore vendor --ignore generated`)
}

function parseArgs(argv) {
  const args = { dir: ".", dev: false, json: false, ignore: [], help: false, version: false }
  let i = 0
  while (i < argv.length) {
    const a = argv[i]
    if (a === "--dev") args.dev = true
    else if (a === "--json") args.json = true
    else if (a === "--help" || a === "-h") args.help = true
    else if (a === "--version" || a === "-v") args.version = true
    else if (a === "--ignore" && i + 1 < argv.length) { args.ignore.push(argv[++i]) }
    else if (!a.startsWith("-")) args.dir = a
    i++
  }
  return args
}

function readPackageJson(dir) {
  const p = join(dir, "package.json")
  if (!existsSync(p)) {
    console.error(`Error: No package.json found in ${resolve(dir)}`)
    process.exit(1)
  }
  return JSON.parse(readFileSync(p, "utf8"))
}

function collectFiles(dir, ignoreDirs) {
  const files = []
  function walk(d) {
    let entries
    try { entries = readdirSync(d, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (!ignoreDirs.has(e.name)) walk(join(d, e.name))
      } else if (e.isFile() && SOURCE_EXTS.has(extname(e.name))) {
        files.push(join(d, e.name))
      }
    }
  }
  walk(dir)
  return files
}

// Patterns that reference a package name:
//   import ... from "pkg"
//   require("pkg")
//   import("pkg")
//   @import "pkg"  (CSS-in-JS, Sass)
//   /// <reference types="pkg" />
const IMPORT_RE = /(?:from\s+|require\s*\(\s*|import\s*\(\s*)['"]([^./'"@][^'"]*|@[^/'"]+\/[^'"]+)['"]/g
const REFERENCE_RE = /\/\/\/\s*<reference\s+types\s*=\s*['"]([^'"]+)['"]/g

function extractImports(files) {
  const used = new Set()
  for (const f of files) {
    let content
    try { content = readFileSync(f, "utf8") } catch { continue }
    for (const re of [IMPORT_RE, REFERENCE_RE]) {
      re.lastIndex = 0
      let m
      while ((m = re.exec(content)) !== null) {
        const spec = m[1]
        // @scoped/pkg/sub -> @scoped/pkg
        // pkg/sub -> pkg
        if (spec.startsWith("@")) {
          const parts = spec.split("/")
          used.add(parts.slice(0, 2).join("/"))
        } else {
          used.add(spec.split("/")[0])
        }
      }
    }
  }
  return used
}

function run() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) { usage(); return }
  if (args.version) { console.log(VERSION); return }

  const dir = resolve(args.dir)
  const pkg = readPackageJson(dir)
  const ignoreDirs = new Set([...IGNORE_DIRS, ...args.ignore])

  const deps = Object.keys(pkg.dependencies || {})
  const devDeps = args.dev ? Object.keys(pkg.devDependencies || {}) : []
  const allDeps = [...deps, ...devDeps]

  if (allDeps.length === 0) {
    console.log("No dependencies to check.")
    return
  }

  const files = collectFiles(dir, ignoreDirs)
  const usedPkgs = extractImports(files)

  // Also check config files at root that might reference deps implicitly
  const configFiles = ["tsconfig.json", "jest.config.js", "jest.config.ts",
    "vitest.config.ts", "vitest.config.js", ".eslintrc.js", ".eslintrc.json",
    "eslint.config.js", "eslint.config.mjs", "postcss.config.js",
    "tailwind.config.js", "tailwind.config.ts", "babel.config.js",
    "next.config.js", "next.config.mjs", "vite.config.ts", "vite.config.js",
    "webpack.config.js", "rollup.config.js", "rollup.config.mjs"]
  for (const cf of configFiles) {
    const cfPath = join(dir, cf)
    if (existsSync(cfPath)) {
      try {
        const content = readFileSync(cfPath, "utf8")
        IMPORT_RE.lastIndex = 0
        let m
        while ((m = IMPORT_RE.exec(content)) !== null) {
          const spec = m[1]
          if (spec.startsWith("@")) {
            usedPkgs.add(spec.split("/").slice(0, 2).join("/"))
          } else {
            usedPkgs.add(spec.split("/")[0])
          }
        }
        // Also check plain string references to package names in configs
        for (const d of allDeps) {
          if (content.includes(d)) usedPkgs.add(d)
        }
      } catch { /* skip */ }
    }
  }

  const unused = allDeps.filter(d => !usedPkgs.has(d)).sort()
  const usedCount = allDeps.length - unused.length

  if (args.json) {
    console.log(JSON.stringify({
      total: allDeps.length,
      used: usedCount,
      unused: unused.length,
      packages: unused,
    }, null, 2))
  } else {
    if (unused.length === 0) {
      console.log(`All ${allDeps.length} dependencies are referenced in source.`)
    } else {
      console.log(`Found ${unused.length} unused dependencies (of ${allDeps.length} total):\n`)
      for (const d of unused) {
        const isDev = (pkg.devDependencies || {})[d] !== undefined
        const label = isDev ? " (dev)" : ""
        console.log(`  ${d}${label}`)
      }
      console.log(`\nTo remove: npm uninstall ${unused.join(" ")}`)
    }
  }

  process.exit(unused.length > 0 ? 1 : 0)
}

run()
