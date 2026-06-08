import { describe, it, expect } from "vitest";
import { JsxAddProp } from "../../src/operations/jsxAddProp.js";
import { runExamples } from "../support/runExamples.js";

describe("jsxAddProp", () => {
  const op = new JsxAddProp();

  runExamples(op);

  describe("validation", () => {
    it("rejects an empty operand", () => {
      expect(() => op.validate("", ["p", "1"])).toThrow();
    });

    it("rejects an invalid component name", () => {
      expect(() => op.validate("1Bad", ["p", "1"])).toThrow();
    });

    it("rejects a missing value", () => {
      expect(() => op.validate("Button", ["p"])).toThrow();
    });

    it("rejects an invalid prop name", () => {
      expect(() => op.validate("Button", ["bad prop", "1"])).toThrow();
    });

    it("rejects a value that is not a valid JS expression", () => {
      expect(() => op.validate("Button", ["p", "not valid"])).toThrow();
    });

    it("accepts a hyphenated prop name", () => {
      expect(() => op.validate("div", ["data-id", "1"])).not.toThrow();
    });

    it("accepts a valid spec", () => {
      expect(() => op.validate("Button", ["count", "n"])).not.toThrow();
    });
  });
});
