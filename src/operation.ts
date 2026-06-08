import type { API, FileInfo } from "jscodeshift";

/**
 * A before/after fixture for an operation. These double as the unit tests for
 * the transform: running `transform` on `before` (with `operand`/`args`) must
 * produce `after`.
 */
export interface OperationExample {
  /** Human-readable label for the case (shown in test output). */
  description: string;
  /** The operand this example exercises (e.g. a function name). */
  operand: string;
  /** The operation arguments this example exercises (e.g. ["2"]). */
  args: string[];
  /** Source code before the transform. */
  before: string;
  /**
   * Expected source after the transform. When the transform should make no
   * change, set this equal to `before`.
   */
  after: string;
}

/** The pieces needed to render a colorized usage example in the help output. */
export interface UsageExample {
  /** Example operand, e.g. "myFunc". */
  operand: string;
  /** Example arguments, e.g. ["2"]. */
  args: string[];
}

/**
 * Base class for a single codemod operation. Each operation lives in its own
 * file under `src/operations/` and is registered in `registry.ts`. To add a new
 * operation, extend this class and implement every member.
 */
export abstract class Operation {
  /** The operation name used in the CLI spec, e.g. "functionRemoveArg". */
  abstract readonly name: string;

  /** One-line summary shown in the help listing. */
  abstract readonly description: string;

  /**
   * Group heading the operation is listed under in the help output, e.g.
   * "Function operations".
   */
  abstract readonly category: string;

  /**
   * Name of the operand this operation accepts. Used for help text only
   * (e.g. ["functionName"]).
   */
  abstract readonly operandSpec: string;

  /**
   * Names of the positional arguments this operation accepts, in order. Used
   * for help text only (e.g. ["argIndex"]).
   */
  abstract readonly argSpec: string[];

  /**
   * Validate the parsed operand and arguments. Throw an `Error` with a helpful,
   * user-facing message if anything is wrong.
   */
  abstract validate(operand: string, args: string[]): void;

  /**
   * The transform itself. A pure function over source code: given a file and
   * the operand/args, return the new source, or `undefined` if no change was
   * made. `operand`/`args` are guaranteed to have passed `validate` first.
   */
  abstract transform(
    file: FileInfo,
    api: API,
    operand: string,
    args: string[],
  ): string | undefined;

  /** Sample operand/args used to render the colorized usage example. */
  abstract usage(): UsageExample;

  /** Before/after fixtures that are run as unit tests. */
  abstract readonly examples: OperationExample[];
}
