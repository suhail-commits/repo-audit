# Investigated and rejected

Kept so nobody spends the afternoon again.

- **Lockfile churn does not distort `commit-size`.** `index/git.ts` sums every file into `churn`
  with no filtering, so a regenerated `pnpm-lock.yaml` counts. Measured across all 18 sweep repos:
  excluding lockfiles and generated paths changed the signal value by **0.000 everywhere**. Median
  commit churn is 6–63 lines on every one of them, far below the 80-line ramp floor, so the outlier
  commits lockfiles inflate never move the median. That is what a median is for.
  **But the aggregate effect is enormous** — 88% of `ai/nanoid`'s total churn is lockfile or
  generated output, 68% of `vercel/ms`, 67% of `pmndrs/zustand`. Any future signal using *mean* or
  *total* churn must exclude them; the median one does not need to.
- **`commit-size` firing on this repository is not a bug.** The median commit here really is
  ~500 lines. Leave it.
- **Two of GitClear's three findings do not survive as per-repository signals.** GitClear's 211M-line
  study is the best external validation this project has — code-block duplication up ~8× and
  error-masking constructs up 47% independently confirm `duplicate-logic` and `swallowed-errors`.
  Three more of its findings looked portable. **Measured across all 20 sweep repos before building
  anything, two are not:**
  - **Early rework** (share of a file's initial lines deleted again within 14 days) reads **0.003 to
    0.814 on hand-written code** — `colinhacks/zod` 0.814, `debug-js/debug` 0.565, `ai/nanoid` 0.536
    against `remeda` 0.027 and `p-limit` 0.003. There is no threshold that keeps zod quiet and still
    ever fires. GitClear saw a 3.1% → 5.7% shift *in aggregate across millions of commits*; at
    single-repository scale the quantity is dominated by how the project happens to work.
  - **Reuse density** (internal `ImportGraph` edges per JS/TS source file) reads **0.00 on
    `debug-js/debug`** — a hand-written library sitting at the maximally-generated end of the scale,
    because it is CommonJS and `require()` produces no static import records. The same blind spot as
    every other entry here: *a signal that cannot see something reports its absence as a finding.*
    Not shippable without CJS resolution.
  - **Refactor ratio** (`deleted / churn` of the median commit) is the one that holds: **0.333–0.500
    across all 20**, tightly clustered, with 9 of them at 0.40–0.50. But **this repository reads
    0.085**, far below the corpus floor — truthfully, because it is 20 commits over two days and has
    had no occasion to delete anything yet. So it needs a maturity guard in the shape of
    `build-velocity`'s: a project too young to have refactored is a point, not a measurement.
  **Also measured and discarded: a cross-file "moved lines" estimator** — `min(shed, gained)` within
  a commit — reads **exactly 0.000 on all 20** at the median, because most multi-file commits are
  net-additive in every file they touch. Its aggregate form varies (0.015–0.256) but divides by
  *total* churn, which is the lockfile trap recorded above.

- **A `doc-style` signal cannot be validated with the corpus we have.** README tells were measured
  across all 18 sweep repos before building anything. Every candidate fires on hand-written work:
  `sindresorhus/execa` has emoji on **50%** of its README bullets, `encode/httpx` runs 3.64
  superlatives per 1,000 words, `remeda/remeda` hits 4 of 7 boilerplate headings. The one tell that
  looks clean — emoji in headings, 0% across all 18 — is clean because the corpus is eighteen
  utility libraries by a handful of authors, not because emoji headings are rare in hand-written
  READMEs. Three of the repos have no real README at all.
  **The deeper problem is that the corpus is one-sided.** It can show a signal stays quiet on
  hand-written code; it cannot show one fires on generated code, because there is no labelled
  AI-written corpus here. For structural signals the synthetic fixtures cover that side. For prose
  they cannot. Shipping would mean shipping a signal whose true-positive behaviour was never
  measured, aimed at the single most-read file in a repository.
