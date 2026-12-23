# Repo Audit

Static analysis that tells you how much of a codebase was AI-generated, with evidence, and what
that left behind. Paste a public GitHub repo, get a report.

**What matters most**

- **The engine comes first.** Depth in the analysis beats breadth in features.
- **The failure mode is "someone technical pastes their own repo and gets an obviously wrong
  answer."** False positives are the top risk, ahead of missing findings. Two were already found
  on the first real repo tested (`sindresorhus/p-limit`) — see `docs/lessons.md`.

Read these when the task needs them:

- `docs/architecture.md`: what is built, how the pieces fit, and the limits of a deployed scan.
- `docs/lessons.md`: every confidently wrong result found so far, and its cause.
- `docs/decisions.md`: ideas that were measured and rejected. Check before proposing a new signal.

---

## Git commits — mandatory format

**Every commit uses the template for its type, with all sections filled in. Every commit, every
time.** Subject line ≤72 chars, imperative mood, no trailing period.

**`fix:` — bug fix**
```
fix(<scope>): <what was broken>

## Problem
<What broke, observably. 1-3 sentences.>

## Root cause
<Why it broke. Name the file/function.>

## Solution
<What this commit changes.>
```

**`feat:` — new capability**
```
feat(<scope>): <what it adds>

## What it does
<From the user's perspective. 1-3 sentences.>

## Why we built it
<The motivation.>
```

**`refactor:` — restructure, no behaviour change**
```
refactor(<scope>): <what was restructured>

## What changed
## Why
```

**`perf:` — performance**
```
perf(<scope>): <what got faster>

## What was slow
## What changed
## Improvement
<Measured, e.g. 206 imports resolved 0 → 157.>
```

**`test:` / `chore:` / `docs:`** — subject line alone is fine, body optional.

**Scopes**: `engine`, `rules`, `shared`, `web`, `ingest`, `index`, `analyzers`, `score`,
`scripts`, `docs`, `ci`, `deps`.

**Signal fixes cite the repo that exposed them.** This project's bugs are found by scanning real
codebases, and which repo broke it is the most useful fact in the message — write
"seen on `sindresorhus/ky`", not "fixed a resolver bug".

## Working rules

1. **Verify, don't assert.** Check the actual version, run the actual command, read the actual
   file. Every confident claim in this project that went unchecked turned out wrong: `pkill` not
   killing Windows processes, an oxc version emitting different AST node names, `pnpm typecheck`
   silently skipping the entire web app.
2. **Never commit red.** `pnpm vitest run` and `pnpm typecheck` both pass before every commit. No
   exceptions.
3. **Real repos beat fixtures.** Synthetic tests passed 52 green while two real false positives sat
   undetected. After touching any signal, run `pnpm sweep` — a score above ~30 on a known
   hand-written repo is a bug, not a result.
4. **Every bug fixed on a real repo gets a regression test and a line in `docs/lessons.md`.**
   That list is why the same mistake is not made twice; three separate assertion-style bugs shipped
   before the pattern was recognised.
5. **A false positive costs more than a missed finding.** The failure mode is a reviewer pasting
   their own repo and getting an obviously wrong answer. When uncertain, report less and say so.
6. **Report honestly.** If tests fail, show the output. If something was skipped, say so. If a
   claim was wrong, correct it plainly and move on. Never describe work as done that is not done.
7. **Dependencies are a cost.** Six runtime dependencies today, in a tool that flags dependency
   bloat. Adding one needs a reason beyond convenience.

## Execution flow

### The loop

Every task runs this sequence. Steps are not skipped because something "looks small" — the
expensive mistakes in this repo all came from skipping step 2.

1. **Understand.** Restate the ask in one line. Find the code that already does something similar
   and reuse it. `scanRepository()`, `TemplateNarrator`, `createFixtureRepo()` and the extraction
   guards all exist; rebuilding them is a bug, not a contribution.
2. **Verify the assumptions the change rests on.** Read the file, check the installed version, run
   the command. Do not build on top of a belief.
3. **Change in small steps.** One coherent thing at a time, with the test written alongside — not
   a large edit followed by a hunt for what broke.
4. **Pass the gate** (below). Non-negotiable.
5. **Report** what happened, including what did not work and what was left out.

### The gate — before every commit

```bash
pnpm vitest run      # all green
pnpm typecheck       # covers packages AND apps/web
```

Additionally, **if a signal, index, or the scorer changed**:

```bash
pnpm scan .          # authorship ~23, health ~4, security ~29-31; see below for which signals fire
pnpm sweep           # median ~5, max under 30, nothing claiming `certain`
```

`pnpm scan .` is the fastest real check that exists, but it is **no longer a "everything must read
0.00" check** — six signals legitimately fire on this repository and knowing which is the point:

- `agent-tooling` **1.00** — `CLAUDE.md` is right there. Correct, and the reason the signal exists.
- `build-velocity` **1.00** — 30,864 lines added across 3 active days, about 10,288 per author per
  day. It reported *unavailable* for most of this project's life because `MIN_ACTIVE_DAYS` is 3 and
  there were only 2; the third day of commits crossed the guard and it fired immediately at full
  value. A true measurement, and the signal working exactly as designed — a rate needs a span
  before it means anything.
- `commit-size` **~0.72** — the median commit here really is around 465 lines. A true measurement.
- `unauthenticated-routes` **1.00** — `POST /api/scans` really is open to anyone, by design. It is
  the only state-changing route in the repo, so the ratio is 1/1. A true measurement of a
  deliberate choice.
- `missing-license` **1.00** — there is no `LICENSE` file in this repository and `package.json`
  declares none, so by default the code is all rights reserved. A true measurement of a state that
  has not been decided yet, and it is deliberately not "fixed" by generating one: a licence is a
  legal declaration about someone's own work, so it comes from the owner or it does not exist.
- `vulnerable-dependencies` **~0.13** — one advisory in the installed tree. Drifts on its own; see
  below.

**Security lands around 29–31 here and that is the baseline**, not a bug; it was 21 before the
licence checks landed. The arithmetic is easy to check by hand: available weight is 15.5, and
`unauthenticated-routes` + `missing-license` alone contribute 4.5 of it.

**Security is the one dimension whose baseline legitimately drifts on its own**, because
`vulnerable-dependencies` is the only signal that reaches the network and OSV keeps publishing.
Seen live: 29 one day and 31 the next across an identical 237-package tree, purely because
`GHSA-2v37-7h3g-55p8` appeared for `nanoid`. **Before treating a security move on this repo as a
regression, read the advisory list** — `pnpm scan .` prints every one.

`pnpm scan . --offline` reads **35 at medium confidence**, which is *higher*, and that is invariant
2 rather than a contradiction of it: dropping `vulnerable-dependencies` redistributes its 2.5 across
the remaining signals, two of which are saturated. A missing signal must never lower the
score, and here it raises it. Use the online number as the baseline; reach for `--offline` to prove
degradation works, not to get a stabler figure.

`refactor-ratio` still reports **unavailable** here — under fifty commits is too short a history to
have refactored anything. **That guard is load-bearing:** this repository's median commit deletes
only 8.5% of what it changes, against 33–50% across the whole hand-written corpus, so without it
the signal would fire at nearly full value here, on too little history to support the claim. (This
repository was built with AI, so the signal would have pointed the right way, but by luck.)

`license-mismatch` also reports **unavailable** — it needs both a licence file and a declaration to
compare, and there is neither.

`build-velocity` **used to** report unavailable here and no longer does: a third active day of
commits crossed `MIN_ACTIVE_DAYS`, and it fired immediately at full value. Worth knowing about as a
class — an unavailable signal becoming available redistributes weight across the whole dimension,
so every other score moves even though nothing about any existing signal changed.

**Anything beyond those four firing is a false positive to investigate.**

`pnpm sweep --emit-baseline` additionally prints `CORPUS_BASELINE` as pasteable source. **Run it
whenever a signal is added or changed** — a new signal redistributes weight across every score, so
the distribution the report compares against goes stale even though nothing about the corpus moved.

### Playbook — adding or changing an authorship signal

1. Implement in `packages/engine/src/analyzers/authorship/`, returning a `Signal`. If inputs can be
   missing, return `available: false` with an `unavailableReason` — **never** a value of 0.
2. Register it with a weight in `analyzers/authorship/index.ts`.
3. If it emits a `Finding`, write its template in `packages/rules/src/templates.ts`.
   `narrator.test.ts` fails if an engine rule falls through to the generic fallback.
4. Unit-test both directions against `createFixtureRepo()`: the case that fires, and a clean case
   that must stay silent. The silent case is the one that matters.
5. Run `pnpm scan .`, then `pnpm sweep`. A signal that fires on hand-written code is not finished.
6. If it can be unavailable, prove the degradation lowers *confidence* and leaves the score alone.

### Playbook — a false positive found on a real repo

1. **Reproduce it directly first**, calling the analyzer against the cloned repo, before changing a
   line. Twice in this project a "fix" was judged against a stale worker process still running the
   old code.
2. Fix the cause, not the symptom. Three assertion-style bugs shipped separately because each was
   patched as a one-off instead of at the import level.
3. Add a regression test that **names the repo** that exposed it.
4. Re-run `pnpm sweep` and compare the before/after numbers explicitly.
5. Add an entry to `docs/lessons.md` with the repo and the figure.

### Playbook — adding a dependency

1. Justify it beyond convenience. Six runtime dependencies today, in a tool that flags dependency bloat.
2. Confirm it installs on Windows with no build toolchain — prebuilt binaries or WASM only.
3. Native bindings or runtime file access → add to `serverExternalPackages` in
   `apps/web/next.config.ts`, or it breaks only at runtime.
4. Confirm it survives the deploy target: no `git` binary, no writable filesystem outside `/tmp`,
   a hard function duration cap.

### Playbook — publishing the CLI

The package is **`how-much-ai`** on npm; the binary it installs is `repo-audit`. `repo-audit` was
already taken by a codebase-health tool, which is the worst kind of collision.

1. `pnpm build` — one esbuild call into `packages/cli/dist`, a generated staging directory, so every
   `packages/*` stays `private: true` and what ships is exactly what the build wrote.
2. **The output must be ESM.** CJS rewrites `import.meta.url`, and `structural.ts` builds its
   grammar resolver from `createRequire(import.meta.url)` — a CJS bundle kills every structural
   language at load, silently.
3. **Five dependencies stay external**: `oxc-parser`, `oxc-resolver`, `web-tree-sitter`,
   `tree-sitter-wasms`, `tar-stream`. The list is *derived* from `packages/engine/package.json` and
   becomes both esbuild's `external` and the published `dependencies`, so they cannot drift.
4. `pnpm verify:package` — packs, installs into a temp directory **outside the repo**, scans a
   Python/Go/Rust fixture, then **breaks the install and requires the same checks to fail**. Both
   halves are mandatory. Read the entries in `docs/lessons.md`: the verification passed
   against a package with no grammars in it at all until `NODE_PATH` was stripped from the child
   environment.
5. Assert only on things a broken package cannot fake — `duplicate-functions` over non-JS/TS files,
   `routes`, a `moduleGraph` with edges. **Never `analysisTier`**, which is computed from file
   extensions and reads "structural" on a completely dead engine.
6. `npm publish` from `packages/cli/dist` stays a human action. It is irreversible after 72 hours.

**Only Windows is verified.** oxc ships a different native binary per platform and there is no CI;
the README says so rather than implying coverage that does not exist.

### Playbook — upgrading `oxc-parser`

Pre-1.0, ships a minor roughly weekly, and has already renamed AST nodes once — silently returning
zero routes rather than erroring.

1. Upgrade deliberately, never as part of a blanket update.
2. Run `pnpm vitest run parser-contract` **first**; it pins the node names and module-record shape.
3. Then the full suite and `pnpm sweep`.

---

## Invariants

These are load-bearing. Breaking one is a correctness bug, not a style preference.

1. **Never execute analyzed code.** No install, no build, no test run, no hooks. Read and parse
   only. We process untrusted repositories.
2. **A missing signal lowers *confidence*, never the score.** Unavailable signals are excluded and
   their weight redistributed across the rest. Treating a missing signal as zero would make a repo
   with no git history score *cleaner* than the same repo with it — exactly backwards. See
   `packages/engine/src/score/index.ts`.
3. **`certain` confidence is reserved for ground truth.** A `Co-Authored-By: Claude` trailer is
   ground truth. A heuristic never claims `certain`.
4. **Calibration withholds ground-truth signals.** The separation test runs with
   `structuralOnly: true` so it proves the *structural* signals work rather than proving we can
   grep for a commit trailer. Never "fix" a failing calibration by re-enabling them.
5. **Report what you could not determine.** Unresolvable routes are counted and surfaced, never
   assumed safe. Unsupported languages are named, not silently skipped.
6. **The LLM may filter, rank, and explain — never originate a finding.** Every claim must trace
   back to something measured. (BYOK is not built yet.)
7. **The user's API key never reaches the server.** BYOK calls go from the browser to the provider.

---

## Layout

```
packages/shared   types + score bands       (no dependencies)
packages/engine   all analysis              (shared)
packages/rules    report prose, personas    (shared; engine as devDep for tests)
packages/cli      the terminal product      (all three)
apps/web          Next.js UI                (all three)
```

Dependency direction is one-way: `shared ← engine ← rules ← {cli, web}`. `engine` must never
import `rules`.

**`packages/cli` is a fourth leaf, not a home for logic.** It needs *both* engine and rules, so it
cannot live inside either without inverting the layering — engine must never import rules, and
rules holds engine only as a devDependency for tests. It contains argument parsing, terminal
primitives and pure `ScanResult → string` renderers, and nothing else: any prose it needed lives in
`packages/rules`, and any arithmetic in `packages/shared`, so the terminal and the web report
cannot describe the same repository differently. It has **no npm dependencies of its own** —
`util.parseArgs` and `util.styleText` are built in, and `styleText` already honours `NO_COLOR` and
TTY detection. The prompts and spinner are hand-rolled on `node:readline` for the same reason.

**Run with no arguments in a terminal and it asks.** The wizard is gated on `stdin` *and* `stdout`
both being TTYs **and** no positional argument — a CLI that prompts with nothing attached hangs
forever with no output, which is the worst failure a tool can have inside a pipeline. `pnpm scan .`
passes a positional, so the commit gate can never enter it; a test pins that.

**Branches are a GitHub-only concept here, deliberately.** `scanGitHubRepository` fetches the
tarball and the commit history at one ref, so the tree and the history always match. A local scan
reads whatever is checked out and *reports* it (`RepoInfo.branch`, from `.git/HEAD`) but never
selects it: `git log` reads `HEAD` while `FileIndex` reads the working tree, so honouring a branch
flag locally would score one branch's files against another's history, silently, with a `headSha`
whose tree was never analysed.

### Engine pipeline

`ingest → index → analyze → score → render`

The **index layer is the central design decision**: every file is parsed exactly once and all
analyzers read from shared indexes. Analyzers are pure functions of an `AnalysisContext`
(`packages/engine/src/analyzers/context.ts`) and never touch the filesystem.

| Index | Purpose |
|---|---|
| `FileIndex` | every relevant file, read once — content, sloc, hash, test/generated flags |
| `AstIndex` | oxc parse trees for **JS/TS only** |
| `PythonIndex` | tree-sitter trees for Python. Async (WASM init) |
| `GitIndex` | commits, authors, churn. **`Commit[]` is the seam** — analyzers read only that array, so `GitIndex.build(path)` (local) and `GitIndex.fromCommits()` (GitHub API) are interchangeable |
| `ImportGraph` | module edges via `oxc-resolver`, including re-exports. **JS/TS only** |
| `RouteTable` | HTTP routes: Next App Router, Pages API, Express/Hono/Fastify |
| `languages` | per-language line shares and the analysis tier |

### Analysis tiers

| Tier | Languages | Signals |
|---|---|---|
| full | JS/TS (oxc) | all 16 |
| structural | Python (tree-sitter) | clones, obvious comments, test assertions, swallowed errors, + history |
| structural | Go, Rust (tree-sitter) | clones, obvious comments, + history |
| history | everything else | trailers, commit shape, velocity, platform |

**The structural tier is not one thing.** Python's test and error conventions are wired in; Go's
and Rust's are not, because `assert_eq!` and `if err != nil` look nothing like the constructs those
signals match. `tierWarnings()` in `scan.ts` says which of the two a language got — claiming
"analyzed structurally" for all of them would promise checks that never ran.

**A grammar that loads is not a language that is analysed.** `tree-sitter-wasms` ships thirty-odd
grammars and every obvious one loads fine under the pinned ABI. What makes a language supported is
its node names being wired into `GRAMMAR_SHAPES` in `clones.ts` and a real repository in it being
swept — `collectStructuralFunctionShapes` returns nothing for a language with no table, because a
shape built from unrecognised node types hashes consistently and would report confident,
meaningless duplication.

**Any signal that depends on JS/TS-only machinery must check for it and report
unavailable.** `orphan-files` needs `ImportGraph`, which has no Python edges — judging Python
anyway reported every file in every Python repo as unreachable.

`scanRepository()` in `packages/engine/src/scan.ts` is the single entry point and returns a
complete `ScanResult`.

---

## Commands

```bash
pnpm vitest run                          # all tests
pnpm typecheck                           # tsc -b
pnpm sweep                               # false-positive sweep over known hand-written repos
pnpm repo-audit <path|owner/repo|url>    # the narrated report
pnpm repo-audit <path> --signals         # raw signal breakdown (the calibration view)
pnpm repo-audit <path> --structural-only # ground-truth signals disabled, as calibration runs
pnpm repo-audit <path> --persona=founder # a different reader
pnpm repo-audit                          # no arguments: it asks
pnpm repo-audit <path> --branch <name>   # a branch, tag or sha (GitHub only)
pnpm repo-audit --selftest               # which parsers and grammars actually loaded
pnpm scan / pnpm report                  # aliases, kept so the gate below is unchanged
pnpm web                                 # Next.js dev server
```

**Health moved 2 → 4 when the landing page and the CLI landed, and that is a true measurement.**
The whole of it is `test-coverage` at 0.24 — 27 test files against 85 source files. Six landing
components and the CLI's renderers are source files with no test file of their own, so the ratio
really did move. No signal changed: the sweep came back byte-identical (median 5, max 24, security
clean across 20), which is the control for exactly this question.

**`pnpm scan .` on this repo is the fastest sanity check.** Authorship lands around 23, health
around 4 and security around 29–31 (security drifts with live OSV data — see *The gate*), with six
signals above zero: `agent-tooling`, `build-velocity`, `commit-size`, `unauthenticated-routes`,
`missing-license` and `vulnerable-dependencies`. `refactor-ratio` and `license-mismatch` correctly
report unavailable. See *The gate* for why each is a true measurement. A **seventh** signal firing
here means something changed, so find out why before trusting it; that check has already caught two
real bugs. This repository was built with AI, so a higher authorship score is not wrong in itself.

---

## Testing

- Fixtures come from `createFixtureRepo()` (`packages/engine/src/testing/fixture-repo.ts`), which
  builds throwaway git repos on disk with real commit history. Exported as `@vibe/engine/testing`.
- `packages/rules/src/narrator.test.ts` fails if any engine rule has no hand-written template and
  falls through to the generic fallback. Every new rule needs a template in
  `packages/rules/src/templates.ts`.
- `packages/engine/src/index/parser-contract.test.ts` pins the oxc AST node names and module-record
  shape. It exists because oxc renamed nodes once and silently broke route extraction.

**Synthetic fixtures are not enough.** They passed 52 tests while missing two real false positives.
Test against real repositories before trusting a signal.

`pnpm sweep` (`scripts/false-positive-sweep.ts`) clones ~18 well-known, unambiguously hand-written
repos across JS/TS and Python and scores them. **Anything above ~30 is a bug to investigate, not a
result.** This is the highest-value test in the project, because the failure mode is a reviewer
pasting their own repo and getting an obviously wrong answer. Its first run found five distinct
false positives, all listed in `docs/lessons.md`. Clones are full, not shallow — a shallow clone compresses the
active-day span and makes `build-velocity` fire spuriously.

Current baseline: **median 5, max 24 across 20 repos, none above 30, none claiming `certain`.**
Health reads **median 14, max 42**. The health median is decided by a single repository —
`debug-js/debug` sits at rank 10 — and its whole score is `test-coverage` at 0.667, so that one
number moves the corpus median on its own. It read 13 once early in the CLI work and 14 on three
consecutive runs afterwards, including one with the resolver change reverted, so **the move is not
attributable to any signal and was not reproduced**; it is recorded here rather than explained.
Authorship and security were byte-identical across all four runs, which is what the sweep is
actually the control for.
The median moved 6 → 5 when `refactor-ratio` landed: a sixteenth signal redistributes weight across
every score, so absolute numbers shift even where nothing about an existing signal changed.

The sweep also prints **every security finding in full rather than a count**, because the corpus is
a far better oracle for security than for anything else. For authorship it can only show a signal
stays quiet on hand-written code; for secrets it is close to a true-negative proof, since a live
credential in one of the most-read repositories in open source would have been revoked years ago.
**Any security finding on the sweep is a bug in us until proven otherwise** — the current baseline
is *clean across all 20*, and the one finding it ever produced was our own false positive.

The max moved 19 → 28 when `agent-tooling` landed, and that is a correct result rather than a
regression: `colinhacks/zod` and `remeda/remeda` both carry committed agent configuration, and
`tkem/cachetools` scores 24 on real duplication. **When a sweep number rises, find the repo and
read its evidence before touching the signal.** Restoring an old number by weakening detection is
the one move that is never allowed here.

---

## Environment gotchas

Each of these cost real debugging time.

- **Turbopack has no `extensionAlias`.** The TypeScript `.js`-means-`.ts` convention does not
  resolve, so internal imports are **extensionless**. Keep it that way.
- **`import.meta.dirname` is `undefined` once bundled.** Reading a sibling asset at runtime
  silently becomes `path.join(undefined, …)`. Inline such content instead.
- **Packages with native binaries or runtime file access must be in `serverExternalPackages`**
  (`apps/web/next.config.ts`): `oxc-parser`, `oxc-resolver`, `web-tree-sitter`, `tree-sitter-wasms`.
  Bundling them breaks them in ways that surface only at runtime.
- **`oxc-parser` is pre-1.0 and ships a minor roughly weekly.** `^0.x` resolves to patches only, so
  upgrades are manual — and must be verified against the parser contract test.
- **`web-tree-sitter` is pinned to `0.24.7`** to match the prebuilt `tree-sitter-wasms` grammars;
  0.26 rejects them with an ABI mismatch.
- **The Python grammar path is assembled at runtime** (`["tree-sitter-wasms","out",…].join("/")`).
  Given a literal, Turbopack treats `require.resolve("….wasm")` as an import and fails the build
  trying to bundle a binary. It reaches the deployment via `outputFileTracingIncludes`.
- **Node's `child_process` rejects arguments containing NUL bytes.** `git log --pretty=format:`
  separators must use git's own `%x00` escapes rather than literal control characters.
- **`vitest.config.ts` covered only `packages/*`.** A test written beside web code was collected by
  nothing and passed by default — the same shape as `pnpm typecheck` silently skipping the whole web
  app. The include list is now `packages/*` **and** `apps/*`.
- **Next 16 refuses a second `next dev` for the same directory**, so there is no "start another one
  on a spare port" while yours is running. Separately, editing a workspace package mid-request makes
  HMR re-evaluate server modules between a `POST /api/scans` and the `GET /scan/<id>` that follows,
  and the report 404s. It is not the in-memory store being broken — let the edits settle and retry.
- **On Windows, `pkill -f` does not kill node processes.** Use `taskkill` via PowerShell, and
  verify the process is gone — stale processes running old code produce confusing results.
- **GitHub API requests are the scarce resource, not time.** Unauthenticated is 60/hour *total*.
  The obvious "list commits, then GET each commit for its stats" design costs one request per
  commit — 80+ for a small repo, which exhausts the whole budget in a single scan. `fetchCommits`
  uses GraphQL (one request per 100 commits, *with* additions/deletions) when a token is present
  and the REST list otherwise. **A scan is 3 requests.** Keep it that way; check
  `https://api.github.com/rate_limit` when calls start failing with 403.
