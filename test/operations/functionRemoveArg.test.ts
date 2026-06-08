import { describe, it, expect } from "vitest";
import { FunctionRemoveArg } from "../../src/operations/functionRemoveArg.js";
import { runExamples } from "../support/runExamples.js";

describe("functionRemoveArg", () => {
  const op = new FunctionRemoveArg();

  runExamples(op);

  describe("validation", () => {
    it("rejects an empty operand", () => {
      expect(() => op.validate("", ["0"])).toThrow();
    });

    it("rejects an invalid identifier operand", () => {
      expect(() => op.validate("1bad", ["0"])).toThrow();
    });

    it("rejects a missing argIndex", () => {
      expect(() => op.validate("foo", [])).toThrow();
    });

    it("rejects a non-integer argIndex", () => {
      expect(() => op.validate("foo", ["x"])).toThrow();
    });

    it("rejects a negative argIndex", () => {
      expect(() => op.validate("foo", ["-1"])).toThrow();
    });

    it("accepts a valid spec", () => {
      expect(() => op.validate("foo", ["0"])).not.toThrow();
    });
  });
});
