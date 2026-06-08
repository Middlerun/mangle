import { describe, it, expect } from "vitest";
import { JsxRemoveProp } from "../../src/operations/jsxRemoveProp.js";
import { runExamples } from "../support/runExamples.js";

describe("jsxRemoveProp", () => {
  const op = new JsxRemoveProp();

  runExamples(op);

  describe("validation", () => {
    it("rejects an empty operand", () => {
      expect(() => op.validate("", ["p"])).toThrow();
    });

    it("rejects an invalid component name", () => {
      expect(() => op.validate("1Bad", ["p"])).toThrow();
    });

    it("rejects a missing prop name", () => {
      expect(() => op.validate("Button", [])).toThrow();
    });

    it("rejects an invalid prop name", () => {
      expect(() => op.validate("Button", ["bad prop"])).toThrow();
    });

    it("accepts a hyphenated prop name", () => {
      expect(() => op.validate("div", ["data-id"])).not.toThrow();
    });

    it("accepts a valid spec", () => {
      expect(() => op.validate("Button", ["onClick"])).not.toThrow();
    });
  });
});
