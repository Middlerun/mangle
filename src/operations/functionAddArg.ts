import type { API, FileInfo } from "jscodeshift";
import { Operation, type OperationExample, type UsageExample } from "../operation.js";
import { parseExpression, tsx } from "../expression.js";

const IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Recover the value string from the raw args: position is args[0], the value
 * is everything after it rejoined with ":" (so values containing colons, like
 * `{ id: 1 }` or `a ? b : c`, survive the spec's `:` split). */
function valueFromArgs(args: string[]): string {
  return args.slice(1).join(":");
}

/**
 * Insert a new argument at a given position in every bare call to a named
 * function.
 *
 * Spec: `functionAddArg:<funcName>:<position>:<value>`
 *
 * The value is parsed as a JS expression and inserted verbatim — an identifier
 * (`myVar`), a literal (`42`, `true`, `"hi"`), an object (`{ id: 1 }`), etc.
 * String literals need their quotes preserved through the shell, e.g.
 * `mangle 'functionAddArg:myFunc:2:"hi"'`.
 *
 * Matches only direct calls `funcName(...)`, not `obj.funcName(...)`. Callsites
 * whose current argument count is less than `position` are left untouched
 * (`position` may equal the count, which appends at the end).
 */
export class FunctionAddArg extends Operation {
  readonly name = "functionAddArg";
  readonly category = "Function operations";
  readonly description =
    "Insert <value> at <position> in every call to <funcName>";
  readonly operandSpec = "funcName";
  readonly argSpec = ["position", "value"];

  validate(operand: string, args: string[]): void {
    if (!operand || !IDENTIFIER_RE.test(operand)) {
      throw new Error(
        `expected a valid function name as the operand, got "${operand}"`,
      );
    }
    if (args.length < 2 || args[0] === "") {
      throw new Error("expected two arguments: <position> and <value>");
    }
    if (!/^\d+$/.test(args[0])) {
      throw new Error(
        `expected position to be a non-negative integer, got "${args[0]}"`,
      );
    }
    const value = valueFromArgs(args);
    if (value.trim() === "") {
      throw new Error("expected a non-empty value to insert");
    }
    // Throws if the value isn't a valid JS expression.
    parseExpression(tsx(), value);
  }

  transform(
    file: FileInfo,
    api: API,
    operand: string,
    args: string[],
  ): string | undefined {
    const j = api.jscodeshift;
    const position = Number(args[0]);
    const value = valueFromArgs(args);
    const root = j(file.source);
    let changed = false;

    root
      .find(j.CallExpression, {
        callee: { type: "Identifier", name: operand },
      })
      .forEach((path) => {
        const callArgs = path.node.arguments;
        // `position === callArgs.length` appends at the end; beyond that is
        // out of range and skipped.
        if (position <= callArgs.length) {
          // Parse a fresh node per callsite so we never share one AST node
          // across multiple call expressions.
          const node = parseExpression(j, value);
          callArgs.splice(position, 0, node as never);
          changed = true;
        }
      });

    return changed ? root.toSource() : undefined;
  }

  usage(): UsageExample {
    return { operand: "myFunc", args: ["2", "newArg"] };
  }

  readonly examples: OperationExample[] = [
    {
      description: "inserts the value at the given position in matching calls",
      operand: "myFunc",
      args: ["2", "newArg"],
      before: ["myFunc(a, b, c);", "const x = myFunc(1, 2);"].join("\n"),
      after: [
        "myFunc(a, b, newArg, c);",
        "const x = myFunc(1, 2, newArg);",
      ].join("\n"),
    },
    {
      description: "inserts a string literal value",
      operand: "myFunc",
      args: ["1", '"hi"'],
      before: "myFunc(a, b);",
      after: 'myFunc(a, "hi", b);',
    },
    {
      description: "inserts a numeric literal at the front",
      operand: "myFunc",
      args: ["0", "42"],
      before: "myFunc(a);",
      after: "myFunc(42, a);",
    },
    {
      description: "leaves calls whose arg count is below the position untouched",
      operand: "myFunc",
      args: ["5", "x"],
      before: "myFunc(a);",
      after: "myFunc(a);",
    },
    {
      description: "ignores method / member calls with the same name",
      operand: "myFunc",
      args: ["0", "x"],
      before: "obj.myFunc(a, b);",
      after: "obj.myFunc(a, b);",
    },
    {
      description: "ignores calls to a differently-named function",
      operand: "myFunc",
      args: ["0", "x"],
      before: "other(a, b);",
      after: "other(a, b);",
    },
  ];
}
