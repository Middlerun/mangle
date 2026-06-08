import { describe, it, expect } from "vitest";
import { FunctionAddArg } from "../../src/operations/functionAddArg.js";
import { buildApi } from "../../src/parser.js";
import { runExamples } from "../support/runExamples.js";

describe("functionAddArg", () => {
  const op = new FunctionAddArg();

  runExamples(op);

  it("rejoins a value containing colons (split by the spec parser)", () => {
    // The CLI splits the spec on ":", so an object value arrives pre-split.
    const args = ["0", "{ id", " 1 }"];
    expect(() => op.validate("myFunc", args)).not.toThrow();
    const out = op.transform(
      { path: "t.tsx", source: "myFunc(x);" },
      buildApi("tsx"),
      "myFunc",
      args,
    );
    expect(out).toContain("id: 1");
    expect(out).toContain("x");
  });

  describe("validation", () => {
    it("rejects an empty operand", () => {
      expect(() => op.validate("", ["0", "x"])).toThrow();
    });

    it("rejects an invalid identifier operand", () => {
      expect(() => op.validate("1bad", ["0", "x"])).toThrow();
    });

    it("rejects a missing value", () => {
      expect(() => op.validate("foo", ["0"])).toThrow();
    });

    it("rejects a non-integer position", () => {
      expect(() => op.validate("foo", ["x", "y"])).toThrow();
    });

    it("rejects a negative position", () => {
      expect(() => op.validate("foo", ["-1", "y"])).toThrow();
    });

    it("rejects a value that is not a valid JS expression", () => {
      expect(() => op.validate("foo", ["0", "not valid"])).toThrow();
    });

    it("accepts a valid spec", () => {
      expect(() => op.validate("foo", ["0", "myVar"])).not.toThrow();
    });
  });
});
