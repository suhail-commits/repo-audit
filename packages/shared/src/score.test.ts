import { describe, expect, it } from "vitest";

import { authorshipPhrase, bandLabel, hasDirectEvidence, type ScoredSignals } from "./score";

function scored(score: number, id: string, over: Partial<ScoredSignals> = {}): ScoredSignals {
  return {
    dimension: "authorship",
    score,
    signals: [{ id, value: 1, weight: 1, available: true, evidence: [] }],
    ...over,
  };
}

describe("the authorship label", () => {
  it("is a likelihood when nothing records AI use", () => {
    expect(bandLabel(scored(21, "commit-size"))).toBe("unlikely");
    expect(authorshipPhrase(scored(21, "commit-size"))).toBe("unlikely to be AI-generated");
  });

  it("is an amount when the repository records AI use", () => {
    expect(bandLabel(scored(21, "agent-tooling"))).toBe("few signs");
    expect(bandLabel(scored(30, "agent-trailers"))).toBe("some signs");
    expect(bandLabel(scored(100, "builder-platform"))).toBe("nearly every sign");
    expect(authorshipPhrase(scored(21, "agent-tooling"))).toBe(
      "AI tools used, few signs in the code",
    );
  });

  it("ignores direct signals that did not fire or could not run", () => {
    const signal = { id: "agent-tooling", weight: 3, evidence: [] };
    const silent = { ...signal, value: 0, available: true };
    const missing = { ...signal, value: 1, available: false };
    expect(hasDirectEvidence(scored(5, "", { signals: [silent, missing] }))).toBe(false);
  });

  it("leaves the other dimensions on their own words", () => {
    expect(bandLabel(scored(10, "agent-tooling", { dimension: "health" }))).toBe("solid");
  });
});
