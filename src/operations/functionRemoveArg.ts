import type { API, FileInfo } from "jscodeshift";
import { Operation, type OperationExample, type UsageExample } from "../operation.js";

const IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Remove the argument at a given index from every bare call to a named
 * function.
 *
 * Spec: `functionRemoveArg:<funcName>:<argIndex>`
 *
 * Matches only direct calls of the form `funcName(...)`. Method/member calls
 * such as `obj.funcName(...)` or `this.funcName(...)` are intentionally left
 * untouched. Callsites with fewer arguments than `argIndex + 1` are left
 * untouched.
 */
export class FunctionRemoveArg extends Operation {
  readonly name = "functionRemoveArg";
  readonly category = "Function operations";
  readonly description =
    "Remove the argument at <argIndex> from every call to <funcName>";
  readonly operandSpec = "funcName";
  readonly argSpec = ["argIndex"];

  validate(operand: string, args: string[]): void {
    if (!operand || !IDENTIFIER_RE.test(operand)) {
      throw new Error(
        `expected a valid function name as the operand, got "${operand}"`,
      );
    }
    if (args.length !== 1) {
      throw new Error(
        `expected exactly one argument (argIndex), got ${args.length}`,
      );
    }
    const raw = args[0];
    if (!/^\d+$/.test(raw)) {
      throw new Error(
        `expected argIndex to be a non-negative integer, got "${raw}"`,
      );
    }
  }

  transform(
    file: FileInfo,
    api: API,
    operand: string,
    args: string[],
  ): string | undefined {
    const j = api.jscodeshift;
    const argIndex = Number(args[0]);
    const root = j(file.source);
    let changed = false;

    root
      .find(j.CallExpression, {
        callee: { type: "Identifier", name: operand },
      })
      .forEach((path) => {
        const callArgs = path.node.arguments;
        if (argIndex < callArgs.length) {
          callArgs.splice(argIndex, 1);
          changed = true;
        }
      });

    return changed ? root.toSource() : undefined;
  }

  usage(): UsageExample {
    return { operand: "myFunc", args: ["2"] };
  }

  readonly examples: OperationExample[] = [
    {
      description: "removes the arg at the given index from all matching calls",
      operand: "myFunc",
      args: ["2"],
      before: [
        "myFunc(a, b, c, d);",
        "const x = myFunc(1, 2, 3);",
      ].join("\n"),
      after: [
        "myFunc(a, b, d);",
        "const x = myFunc(1, 2);",
      ].join("\n"),
    },
    {
      description: "leaves calls with too few arguments untouched",
      operand: "myFunc",
      args: ["2"],
      before: "myFunc(a, b);",
      after: "myFunc(a, b);",
    },
    {
      description: "ignores calls to a differently-named function",
      operand: "myFunc",
      args: ["2"],
      before: "other(a, b, c, d);",
      after: "other(a, b, c, d);",
    },
    {
      description: "ignores method / member calls with the same name",
      operand: "myFunc",
      args: ["2"],
      before: "obj.myFunc(a, b, c, d);",
      after: "obj.myFunc(a, b, c, d);",
    },
  ];
}
