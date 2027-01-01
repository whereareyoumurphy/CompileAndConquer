import { describe, expect, it } from "vitest";
import { leastToOpenAnIssue, tooStrong } from "./margin.ts";

// The figures are from a table of the binomial distribution, or worked out apart from the code.
describe("how much a one-tactic robot has to win to count as too strong", () => {
  it("is so much that a robot as good as Hunter gets there by chance no more than once in 1000 nights", () => {
    // Of 10 tosses of a coin, all 10 are heads once in 1024, and 9 or more eleven times in 1024.
    expect(leastToOpenAnIssue(10)).toBe(10);
    // Of 20, 17 or more are heads 1351 times in 1048576, and 18 or more 211 times.
    expect(leastToOpenAnIssue(20)).toBe(18);
  });

  it("comes nearer to half the more battles there are", () => {
    // Half, and about 3.1 times the spread of half the square root of the battles.
    expect(leastToOpenAnIssue(100) / 100).toBeCloseTo(0.66, 2);
    expect(leastToOpenAnIssue(600) / 600).toBeCloseTo(0.565, 2);
  });

  it("is never reached in too few battles to tell", () => {
    expect(leastToOpenAnIssue(5)).toBe(Infinity);
  });

  it("is judged on all the battles together, with a shared win as half", () => {
    expect(tooStrong({ won: 17.5, battles: 20 })).toBe(false);
    expect(tooStrong({ won: 18, battles: 20 })).toBe(true);
  });
});
