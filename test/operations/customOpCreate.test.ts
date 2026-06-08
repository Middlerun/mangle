import { describe, it, expect } from "vitest";
import {
  CustomOpCreate,
  buildGenerationPrompt,
  buildFeedbackPrompt,
} from "../../src/operations/customOpCreate.js";
import { extractModuleCode } from "../../src/claude.js";
import { asCustomOperation } from "../../src/customOps.js";

describe("customOpCreate", () => {
  const op = new CustomOpCreate();

  describe("validate", () => {
    it("rejects an empty name", () => {
      expect(() => op.validate("", [])).toThrow();
    });
    it("rejects an invalid identifier name", () => {
      expect(() => op.validate("1bad", [])).toThrow();
    });
    it("accepts a valid name", () => {
      expect(() => op.validate("myCustomOp", [])).not.toThrow();
    });
  });

  it("is an action operation under Meta-operations", () => {
    expect(op.category).toBe("Meta-operations");
    expect(typeof (op as { run: unknown }).run).toBe("function");
  });

  describe("buildGenerationPrompt", () => {
    const prompt = buildGenerationPrompt("dropFirstArg", {
      description: "remove the first argument",
      before: "myFn(a, b);",
      after: "myFn(b);",
    });
    it("embeds the required name and category constraints", () => {
      expect(prompt).toContain('"dropFirstArg"');
      expect(prompt).toContain("Custom operations");
    });
    it("forbids imports and includes the user's snippets", () => {
      expect(prompt).toContain("DO NOT use `import`");
      expect(prompt).toContain("remove the first argument");
      expect(prompt).toContain("myFn(a, b);");
      expect(prompt).toContain("myFn(b);");
    });
  });

  describe("buildFeedbackPrompt", () => {
    it("describes a failing example with expected vs actual", () => {
      const msg = buildFeedbackPrompt([
        {
          description: "case 1",
          operand: "myFn",
          args: [],
          before: "myFn(a, b);",
          expected: "myFn(b);",
          actual: "myFn(a, b);",
        },
      ]);
      expect(msg).toContain("did not transform correctly");
      expect(msg).toContain("myFn(b);");
      expect(msg).toContain("case 1");
    });
    it("reports a load error when given one", () => {
      const msg = buildFeedbackPrompt([], "missing a `transform` method");
      expect(msg).toContain("could not be loaded");
      expect(msg).toContain("missing a `transform` method");
    });
  });
});

describe("extractModuleCode", () => {
  it("extracts a ```js fence", () => {
    expect(extractModuleCode("blah\n```js\nexport default 1;\n```\ndone")).toBe(
      "export default 1;",
    );
  });
  it("extracts a ```javascript fence", () => {
    expect(extractModuleCode("```javascript\nconst a = 1;\n```")).toBe("const a = 1;");
  });
  it("extracts an unlabeled fence", () => {
    expect(extractModuleCode("```\nx();\n```")).toBe("x();");
  });
  it("falls back to the whole trimmed text when no fence", () => {
    expect(extractModuleCode("  export default {};  ")).toBe("export default {};");
  });
});

describe("asCustomOperation", () => {
  const valid = {
    name: "x",
    category: "whatever",
    description: "d",
    operandSpec: "o",
    argSpec: [],
    examples: [],
    validate() {},
    transform() {
      return undefined;
    },
    usage() {
      return { operand: "o", args: [] };
    },
  };

  it("accepts a well-formed object and forces the Custom category", () => {
    const op = asCustomOperation(valid);
    expect(op.name).toBe("x");
    expect(op.category).toBe("Custom operations");
  });

  it("throws when transform is missing", () => {
    const { transform, ...rest } = valid;
    void transform;
    expect(() => asCustomOperation(rest)).toThrow(/transform/);
  });

  it("throws when name is missing", () => {
    const { name, ...rest } = valid;
    void name;
    expect(() => asCustomOperation(rest)).toThrow(/name/);
  });

  it("throws on a non-object", () => {
    expect(() => asCustomOperation(null)).toThrow();
  });
});
