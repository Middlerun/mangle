import { describe, it, expect } from "vitest";
import { FunctionReorderArg } from "../../src/operations/functionReorderArg.js";
import { runExamples } from "../support/runExamples.js";

describe("functionReorderArg", () => {
  const op = new FunctionReorderArg();

  runExamples(op);

  describe("validation", () => {
    it("rejects an empty operand", () => {
      expect(() => op.validate("", ["0", "1"])).toThrow();
    });

    it("rejects an invalid identifier operand", () => {
      expect(() => op.validate("1bad", ["0", "1"])).toThrow();
    });

    it("rejects a missing toIndex", () => {
      expect(() => op.validate("foo", ["0"])).toThrow();
    });

    it("rejects a non-integer index", () => {
      expect(() => op.validate("foo", ["0", "x"])).toThrow();
    });

    it("rejects a negative index", () => {
      expect(() => op.validate("foo", ["-1", "0"])).toThrow();
    });

    it("accepts a valid spec", () => {
      expect(() => op.validate("foo", ["0", "2"])).not.toThrow();
    });
  });
});
