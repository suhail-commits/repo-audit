# Lessons

Each was a confidently-wrong result that looked correct until tested against real code.

- **Barrel files read as dead code.** Re-export targets (`export * from "./x"`) live on oxc's
  *export* records, not `staticImports`. Missing them made every barrel's targets look orphaned.
- **Monorepo entry points read as dead code.** Entry-point patterns were anchored to the repo root,
  so `packages/*/src/index.ts` matched nothing.
- **`react` reported as an unused dependency.** The modern JSX transform uses it without an import.
- **Workspace dependencies reported as unused.** After moving to a real resolver they resolve
  *internally*, so they never appeared in `externalPackages`.
- **A bare `test.js` counted as authored source.** Small packages keep their whole suite there. The
  report simultaneously claimed "no tests" and flagged duplication inside the test file.
- **Only Jest/Vitest assertions were recognised.** Every AVA, tape, and `node:test` project read as
  "asserts nothing at all".
- **Nested tsconfig path aliases were ignored.** Only the scan root's tsconfig was read, so in a
  monorepo `@/…` imports failed to resolve and their targets looked orphaned. Resolvers are now
  pooled per tsconfig and chosen by nearest ancestor.
- **`next-env.d.ts` counted as authored source.** Framework-emitted ambient declarations are never
  imported and never written by a human.
- **Every file in every Python repo read as unreachable.** `ImportGraph` resolves JS/TS only, so
  Python files have no edges at all — and `orphan-files` scored that absence as 1.00, pushing every
  Python project toward "AI-generated".
- **A tsconfig that `extends` an uninstalled package killed all import resolution.** We never run
  `npm install`, so `"extends": "@sindresorhus/tsconfig"` cannot load its base and oxc-resolver
  fails *every* resolution against that config with "Tsconfig not found". On `sindresorhus/ky` that
  meant 0 internal edges from 206 imports, so 29 of 30 files read as dead code. `ResolverPool` now
  falls back to a tsconfig-free resolver. Extending a shared config is common, so this affected a
  large share of real TypeScript repos.
- **A few agent commits in a long history read as "certain".** `agent-trailers` saturated at 0.6 on
  any hit. `colinhacks/zod` has 10 agent-attributed commits out of 2,612 from drive-by
  contributors, and scored 32/100 at `certain` confidence. The value now scales with the attributed
  *share* below 10%, and `scoreDimension` requires a ground-truth signal ≥ 0.6 before claiming
  `certain` — evidence that agents *touched* a repo is not evidence the repo is agent-written.
- **devDependencies reported as unused.** `rollup`, `size-limit`, `xo`, `c8` are CLI tools invoked
  from scripts and config, never imported. Only `runtimeDependencies` is checked now — an unused
  *runtime* dep is the real tell.
- **A top-level `test/` directory matched nothing.** The pattern required a leading separator, so
  `test/benchmark.js` at the repo root counted as authored source. Same anchoring mistake as the
  bare `test.js` case above.
- **Destructured assertions read as no assertions.** `import { equal } from 'node:assert'` binds a
  name matching no known assertion root, so all 52 of `ai/nanoid`'s tests reported "assert nothing
  at all". Local bindings imported from assertion modules now count.
- **`tsd` type tests read as dead code.** `test-d/*.test-d.ts` matched no test pattern, so on
  `sindresorhus/execa` 151 of 261 files counted as authored source that nothing imports —
  `orphan-files` maxed at 1.00 and health scored 22 on a well-kept repository. Nothing is *meant*
  to import a type test; `tsd` reads them directly. Fourth entry in the same family as the bare
  `test.js` and top-level `test/` cases: **a test convention we do not recognise becomes a finding
  about dead code.**
- **Go's `_test.go` files counted as authored source.** The `_test\.pyi?$` pattern was
  Python-only, so Go's toolchain-enforced suffix matched nothing. Seen on `spf13/cobra`: *every*
  clone family was in a `_test.go` file and `duplicate-logic` read **0.80** on a well-regarded
  hand-written library. After the fix, 594 functions drop to 205 and the surviving families are
  genuine — three parallel shell-completion generators. Fifth instance of the same mistake.
- **Rust's inline `#[cfg(test)]` modules counted as source.** Path-based test detection cannot see
  tests that live at the bottom of the module they test, which is Rust's dominant convention. Seen
  on `BurntSushi/ripgrep`, where table-shaped test functions inside genuine source files
  (`crates/core/flags/defs.rs`) drove `duplicate-logic` to 0.57. Clone detection now skips items
  annotated `#[cfg(test)]` / `#[test]`; 1,524 functions drop to 1,010. **Attributes are siblings of
  the item they annotate, not children**, so this walks ordered children rather than using
  `collectNamed`.
- **No HTTP route was ever found in a monorepo.** Both Next patterns were anchored to the scan
  root (`/^(?:src\/)?app\/…/`), so `apps/web/src/app/api/scans/route.ts` matched nothing. Seen on
  `suhail-commits/repo-audit` — this tool reported 0 routes in its own repository, which has one.
  Third instance of the same root-anchoring mistake, after monorepo entry points and top-level
  `test/`. The segment is now matched anywhere in the path, still exactly (`my-app/` does not
  match). **This one hid for a long time because nothing consumed the route count** — it surfaced
  only when the Security section started printing it.
- **`build-velocity` was a rate with neither a real numerator nor a real denominator.** It divided
  `files.totalSloc` — the repo's size *today* — by the number of days that happened to carry a
  commit, so a two-year project with commits on 40 distinct days reported `totalSloc / 40` as a
  daily rate. And `Math.max(1, activeDays)` turned a single day into a divisor. Seen on
  `suhail-commits/repo-audit`: with all its history in one dense day, it read 1.00 and carried the
  score to 26. Now measures `Commit.linesAdded` and reports unavailable below 3 active days.
  **Every other signal already guarded its sample size; this one guarded only its numerator**
  (`sloc < 200`). When adding a ratio, guard both ends.

- **`swallowed-errors` read deliberate swallows as careless ones.** `catch (_err) {}` is the
  near-universal convention for "considered and dropped" — it is ESLint's own default for
  intentionally-unused bindings. Seen on `colinhacks/zod`, whose benchmarks time the throwing path
  that way: 28 of 59 handlers counted as discarded, the signal read 0.72, and the repo hit **30/100
  — the exact number this project calls a bug rather than a result**. Underscore bindings now count
  as declared intent, the same as a comment inside the handler; zod drops to 1 of 59. The fix was
  to read a convention the signal was blind to, **not** to raise the threshold until the number
  went away.

- **Every `pages/api` route counted as state-changing.** Next's Pages API has no per-verb export,
  so `RouteTable` records it as `method: "ALL"` — and `ALL` was in `unauthenticated-routes`'
  mutating set. Seen on `colinhacks/zod`, whose `packages/docs/pages/api/_og.tsx` renders an Open
  Graph *image* and was reported as an unprotected state-changing route. **The only security
  finding the twenty-repo sweep has ever produced, and it was ours.** An `ALL` route now counts
  only when its body mentions a mutating verb, which is how such a handler decides what to do.

- **Every transitive package read as shipped production code.** `devOnly` was decided by asking
  whether a name appeared in a `package.json` — which is true of no transitive package at all, so
  they all defaulted to "ships". `esbuild` and `vite`, which reach this repository only through
  `vitest`, were reported as production dependencies. Fixed by walking pnpm's `importers:` roots
  through the `snapshots:` edges. **This is the whole difference between a useful dependency check
  and `npm audit`.**

- **The lockfile graph walk silently found nothing.** The snapshot-key pattern was `/^ {2}…/`,
  which matches *at least* two leading spaces — so the four-space `dependencies:` line matched it
  too, was taken for a package key, and skipped. Not one edge was ever recorded, the walk reached
  only direct dependencies, and every transitive package fell through to the default. **Nothing
  threw and no test failed.** When anchoring on indentation, anchor both ends: `/^ {2}(?! )/`.

- **`splitNpmSpec` read the wrong `@`.** pnpm writes `next@16.3.0(react@19.2.8)`, and taking the
  last `@` of the raw string lands *inside* the peer suffix, producing the package name
  `next@16.3.0(react`. Most entries in a real pnpm lockfile became names OSV would never match,
  with nothing to indicate a problem. Strip the parenthesised suffix first.

- **Clone detection reported one-line helpers as duplication.** `MIN_NODES` was 18 for JS/TS, and an
  annotated TypeScript one-liner reaches about 19 named nodes once its parameter types, return type
  and any inner arrow are counted. So **all eight Code health findings on this repository were pairs
  of trivial guards** — `isTestFile` and `isGeneratedPath`, both `return PATTERNS.some((p) =>
  p.test(relPath))`; `importsOf` and `importersOf`; `authorshipBand` and `healthBand`. Each really
  is the same shape, and saying so is useless. Raised to **30**, matching Go and Rust, which were
  already there for exactly this reason. This repo drops 15 duplicated functions to 2 and the
  survivor is genuine; the corpus max moves 25 → 24, so real clones are still found. **Found by
  reading the report this tool writes about itself** — no test failed and no sweep number was out of
  range.

- **Our own documented workaround read as an unused dependency.** `tree-sitter-wasms` is loaded
  through a specifier assembled at runtime — `["tree-sitter-wasms","out",name].join("/")` — because
  handing Turbopack a literal makes it try to bundle a `.wasm`. That produces no import record, so
  `unused-dependencies` flagged it. `unusedDependencies` now also accepts packages named in a string
  literal anywhere in the source, **matched with a surrounding quote**: a bare `includes(name)` would
  match `ms` inside "items" and "forms", and short package names are common.

- **A committed private key was invisible.** `deploy/id_rsa` has no extension and matched nothing
  in `isRelevantFile`, so the file was never indexed and the secret scanner could not see the one
  thing it most exists to find. `.pem`, `.key` and the `id_*` filenames are now read.

- **`LICENSE` was never indexed either.** Same shape as the key above, found while building the
  licence checks rather than after shipping them: no extension, in no filename list, so
  `isRelevantFile` rejected it and the file never reached `FileIndex`. Had the check shipped first,
  it would have reported "no licence" on every repository in existence and looked like a working
  signal doing its job. `isLicenseFile` now matches `LICENSE`/`LICENCE`/`COPYING`/`NOTICE` with an
  empty, `.md`, `.txt` or `.rst` extension — **constrained on extension deliberately**, or a source
  file named `license.ts` becomes the project's terms. **Second instance of "the file the check most
  exists to read is the one the index cannot see".** When adding a check, confirm its input is
  indexed before trusting that it found nothing.

- **A truncated scan analysed whichever files the walk happened to reach first.** `walkRepo`
  applied the file-count and byte caps *during* traversal and returned early — **before** the
  `files.sort()` at the bottom of the function. So on any repository large enough to truncate, the
  surviving subset was an artifact of `readdir` order, and two scans of the same repository on
  different filesystems could analyse different files and produce different scores. The README's
  central claim is that the same repository always produces the same report. Candidates are now
  collected, sorted, and *then* capped, so the subset is a deterministic prefix. Found by reading
  the walk while auditing memory, not by any test — and the regression test was confirmed to fail
  against the old shape before being kept.

- **The size gate measured the git object store and the memory ceiling was five times too high.**
  `maxTotalBytes` was 150 MB, chosen as "generous for real source trees" with nothing measured.
  Source bytes are nowhere near the peak: `FileIndex` retains every file's content as a UTF-16
  string while `AstIndex` and `StructuralIndex` hold a tree per file, all live at once. Measured
  with `--expose-gc`: `p-limit` 0.2 MB source → 93 MB RSS, `zod` 3 MB → 286 MB, `facebook/react`
  36 MB → 583 MB. That is a ~90 MB floor plus ~14 MB of RSS per MB of source, so the old cap
  permitted a scan needing over 2 GB on a platform giving about 1 GB — **the gate that exists to
  produce an honest refusal instead produced an out-of-memory kill with no message.** Now 40 MB,
  which admits `facebook/react` whole. Separately, `MAX_REPO_KB` gates on GitHub's reported repo
  size, which is packed git history and relates only loosely to how much source is read; it is
  documented as a cheap pre-filter rather than the limit.

- **Truncation never reached the score.** `FileIndex.truncated` produced a warning string and
  nothing else, so a repository where a fifth of the files were read reported the *same*
  confidence as one read completely — every signal "available", coverage 100%, `high`. Signal
  coverage measures how many checks ran, not how much they ran over. A truncated scan now caps
  every dimension at `low` and says why. It caps rather than scales because the honest quantity is
  unknown: the walk stops when a cap is hit, so we never learn how much was left, and a ratio
  would be a fabricated denominator.

- **`schemaVersion` was written and never read.** Four references repo-wide: one write, one type
  declaration, two test fixtures. Meanwhile the report called `.includes()` directly on
  `analysedDimensions` — a *required* field added long after the first rows were stored. Results
  are persisted as jsonb and read back by whatever code is deployed later, so a row is an instance
  of whatever the interface was the day it was written, and TypeScript cannot tell. The identical
  crash already happened once with `focus`, and the fix then was applied to that one field rather
  than to the class. `readScanResult` is now the single read path: it fills defaults for
  everything added since v1, and *refuses* a row missing `repo` or `scores` rather than rendering
  an empty report about a repository nothing was measured on.

- **The coverage tests claimed a dimension they did not check.** `narrator.test.ts` asserted
  "Every dimension that carries a score, not just authorship" in a comment and then built its list
  from authorship and health only, so security's seven signals and six rules were guarded by
  nothing — and `analyzeSecurity` was not even exported from the engine's public API. Nothing was
  actually missing behind the gap, which is the point: the guard was absent, not the prose.
  **The first fixture written to close it passed while measuring nothing** — the AWS key was
  written as `"AKIA" + "QRST…"` *inside* the fixture's file text, so it reached disk with the
  prefix split and matched no pattern. The test now names every rule it requires rather than
  counting them.

- **The rate limiter counted results, so the cheap path went uncounted.** It counted rows in
  `scans`, and both cached branches of `POST /api/scans` return *before* a row is written — so
  cached hits never incremented the counter however many arrived. Measured on a running server:
  **12 consecutive cached hits against a burst ceiling of 5, every one allowed**, each
  out-of-window hit spending exactly one GitHub request (`x-ratelimit-remaining` 48 → 43 over five
  hits) charged to nobody. An attacker looping over already-scanned repositories could drain the
  whole quota with the counter never moving. Found by instrumenting the endpoint I had just
  written, not by any test — and the five-minute window that makes in-window hits free (48 → 48
  over ten hits) hid the shape of it, because the common case really is free. Fixed by counting
  attempts in a `request_log` table instead of results in `scans`, and by booking the estimated
  cost *before* the work rather than after. **A limiter that counts what succeeded cannot see what
  was asked for.**

- **The bundler compiled the grammar resolver into a `throw`, and every deployed scan of a Python,
  Go or Rust repository was wrong.** `grammarPath` assembled its specifier at runtime —
  `["tree-sitter-wasms","out",name].join("/")` — specifically so Turbopack would not try to bundle
  a `.wasm`. It stopped the bundling and then Turbopack replaced the `require.resolve` call itself
  with `function(){ let e = Error("Cannot find module as expression is too dynamic"); throw
  (e.code="MODULE_NOT_FOUND"), e }()`. So in **any** production build the resolve never ran, the
  `catch` at `getParser` swallowed it, and `StructuralIndex` reported the language unavailable.
  Seen on `psf/requests` through `next build && next start`: *"python grammar unavailable; those
  files were not analyzed structurally"*. `grammarPath` now tries module resolution and, when it has
  been compiled away, walks up from `process.cwd()` looking for the file on disk — the working
  directory being the one anchor a bundler cannot move. After the fix the same scan reports 23 of
  236 functions duplicated, which is unreachable without the grammar actually parsing.
  **No test caught this and no test can**: vitest runs unbundled source, so the only thing that
  reproduces it is building the app and scanning a non-JS repository. Third entry in the
  `import.meta`-once-bundled family, and the first where the workaround for one bundler problem
  *created* the next one.

- **`NODE_PATH` made a broken package look perfectly installed.** The clean-room check for the
  published CLI packs a tarball, installs it into a temp directory outside the repo, and asserts on
  `duplicate-functions` over a Python/Go/Rust fixture — a number unreachable without a grammar
  genuinely parsing. It passed. So did the sabotage control, which removes `tree-sitter-wasms`
  before anything scans and requires the same check to go **red** — it stayed green, in a room whose
  `node_modules` provably contained no `.wasm` file, while running the identical binary by hand a
  moment later failed correctly. Four wrong diagnoses came first: a pending-delete race, a
  memory-mapped file, a stale directory entry, a rename that had not taken. The cause was that
  **pnpm sets `NODE_PATH` for every script it runs**, pointing at the workspace's virtual store —
  which contains every package in the monorepo. The child inherited it and resolved *this
  repository's* grammars. The clean room defended the filesystem and left the environment wide open.
  `run()` now strips `NODE_PATH` from every child. **Without the sabotage control the whole
  verification would have been decorative** — it would have reported a healthy package whatever the
  tarball contained, which is the exact shape of every entry in this list.

- **Bundling CJS into an ESM output produced a package that installed and would not start.**
  `tar-stream` was excluded from the externals because its `imports` map keys on `"fs"` rather than
  `"#fs"`, so Node ignores it and `bare-fs` never loads — true, and irrelevant. `tar-stream` and its
  tree are CommonJS, and esbuild turns each `require()` into a shim that throws on a builtin:
  `Error: Dynamic require of "events" is not supported`. The build passed every static assertion and
  died on first run. Only the clean-room install caught it; the fix was to keep it external and
  accept ten installed-but-never-executed packages.

- **The build emitted two shebangs and the byte check said it was clean.** `packages/cli/src/index.ts`
  carries `#!/usr/bin/env node` and esbuild preserves it from the entry point, so adding a `banner`
  produced it twice. `#!` is legal only on line 1, so line 2 was a syntax error and the bundle would
  not start at all — while the assertion, `startsWith(SHEBANG + "
")`, was true either way. It now
  counts them.

The pattern: **a signal that cannot see something reports its absence as a finding.** When adding a
signal, ask what it looks like on a codebase that legitimately does things differently.

A second pattern, all four of the dependency bugs above: **a parser that silently produces nothing
looks exactly like a repository with nothing to find.** Every one of them passed the type checker
and the test suite. What caught them was printing the intermediate values and reading them.
