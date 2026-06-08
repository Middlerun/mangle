import type { API, FileInfo } from "jscodeshift";
import { Operation, type OperationExample, type UsageExample } from "../operation.js";

const IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Move an argument from one position to another in every bare call to a named
 * function.
 *
 * Spec: `functionReorderArg:<funcName>:<fromIndex>:<toIndex>`
 *
 * `toIndex` is the index the moved argument should occupy in the resulting call
 * (e.g. moving index 1 to 3 in `f(a, b, c, d)` yields `f(a, c, d, b)`). Matches
 * only direct calls `funcName(...)`, not `obj.funcName(...)`. Callsites are left
 * untouched if either index is out of range or if the indices are equal.
 */
export class FunctionReorderArg extends Operation {
  readonly name = "functionReorderArg";
  readonly category = "Function operations";
  readonly description =
    "Move the argument at <fromIndex> to <toIndex> in every call to <funcName>";
  readonly operandSpec = "funcName";
  readonly argSpec = ["fromIndex", "toIndex"];

  validate(operand: string, args: string[]): void {
    if (!operand || !IDENTIFIER_RE.test(operand)) {
      throw new Error(
        `expected a valid function name as the operand, got "${operand}"`,
      );
    }
    if (args.length !== 2) {
      throw new Error(
        `expected exactly two arguments (fromIndex, toIndex), got ${args.length}`,
      );
    }
    for (const [label, raw] of [
      ["fromIndex", args[0]],
      ["toIndex", args[1]],
    ] as const) {
      if (!/^\d+$/.test(raw)) {
        throw new Error(
          `expected ${label} to be a non-negative integer, got "${raw}"`,
        );
      }
    }
  }

  transform(
    file: FileInfo,
    api: API,
    operand: string,
    args: string[],
  ): string | undefined {
    const j = api.jscodeshift;
    const from = Number(args[0]);
    const to = Number(args[1]);
    const root = j(file.source);
    let changed = false;

    root
      .find(j.CallExpression, {
        callee: { type: "Identifier", name: operand },
      })
      .forEach((path) => {
        const callArgs = path.node.arguments;
        // Both indices must reference existing arguments; equal indices are a
        // no-op.
        if (from !== to && from < callArgs.length && to < callArgs.length) {
          const [moved] = callArgs.splice(from, 1);
          callArgs.splice(to, 0, moved);
          changed = true;
        }
      });

    return changed ? root.toSource() : undefined;
  }

  usage(): UsageExample {
    return { operand: "myFunc", args: ["0", "2"] };
  }

  readonly examples: OperationExample[] = [
    {
      description: "moves an argument toward the back",
      operand: "myFunc",
      args: ["1", "3"],
      before: ["myFunc(a, b, c, d);", "myFunc(w, x, y, z);"].join("\n"),
      after: ["myFunc(a, c, d, b);", "myFunc(w, y, z, x);"].join("\n"),
    },
    {
      description: "moves an argument toward the front",
      operand: "myFunc",
      args: ["2", "0"],
      before: "myFunc(a, b, c);",
      after: "myFunc(c, a, b);",
    },
    {
      description: "leaves calls untouched when an index is out of range",
      operand: "myFunc",
      args: ["1", "5"],
      before: "myFunc(a, b);",
      after: "myFunc(a, b);",
    },
    {
      description: "leaves calls untouched when the indices are equal",
      operand: "myFunc",
      args: ["1", "1"],
      before: "myFunc(a, b, c);",
      after: "myFunc(a, b, c);",
    },
    {
      description: "ignores method / member calls with the same name",
      operand: "myFunc",
      args: ["0", "1"],
      before: "obj.myFunc(a, b);",
      after: "obj.myFunc(a, b);",
    },
    {
      description: "ignores calls to a differently-named function",
      operand: "myFunc",
      args: ["0", "1"],
      before: "other(a, b);",
      after: "other(a, b);",
    },
  ];
}
