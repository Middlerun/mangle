import { it, expect } from "vitest";
import type { Operation } from "../../src/operation.js";
import { buildApi } from "../../src/parser.js";

/** Normalize whitespace so trivial formatting differences don't fail tests. */
function normalize(code: string): string {
  return code
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();
}

/**
 * Register the standard suite for an operation: run each before/after fixture
 * through its transform, and check that every fixture's operand/args validate.
 * Call this from inside a `describe` block in the operation's own test file.
 */
export function runExamples(op: Operation): void {
  op.examples.forEach((example, i) => {
    it(`example ${i + 1}: ${example.description}`, () => {
      const api = buildApi("tsx");
      const output = op.transform(
        { path: "test.tsx", source: example.before },
        api,
        example.operand,
        example.args,
      );
      // `undefined` means "no change", which should equal `before`.
      const actual = output === undefined ? example.before : output;
      expect(normalize(actual)).toBe(normalize(example.after));
    });
  });

  it("every example's operand/args pass validation", () => {
    for (const example of op.examples) {
      expect(() => op.validate(example.operand, example.args)).not.toThrow();
    }
  });
}
