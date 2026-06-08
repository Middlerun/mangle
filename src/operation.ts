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

/** Options passed to an {@link ActionOperation}'s `run` method. */
export interface ActionOptions {
  /** Print extra detail (e.g. generated code, diffs) while running. */
  verbose?: boolean;
  /** Names of operations that already exist (built-in + custom), for collision
   * checks. Provided by the CLI, which has already loaded the full list. */
  existingNames?: string[];
}

/**
 * The members every operation shares, regardless of kind. These are all that
 * the help listing and CLI lookup need, so both transform-ops and action-ops
 * (and plain objects loaded from disk) can satisfy it structurally.
 */
export interface OperationBase {
  /** The operation name used in the CLI spec, e.g. "functionRemoveArg". */
  readonly name: string;
  /** One-line summary shown in the help listing. */
  readonly description: string;
  /**
   * Group heading the operation is listed under in the help output, e.g.
   * "Function operations".
   */
  readonly category: string;
  /** Name of the operand this operation accepts (help text only). */
  readonly operandSpec: string;
  /** Names of the positional arguments, in order (help text only). */
  readonly argSpec: string[];
  /**
   * Validate the parsed operand and arguments. Throw an `Error` with a helpful,
   * user-facing message if anything is wrong.
   */
  validate(operand: string, args: string[]): void;
  /** Sample operand/args used to render the colorized usage example. */
  usage(): UsageExample;
}

/**
 * An operation that rewrites source files: the common case. Applied across the
 * file globs passed on the command line.
 */
export interface TransformOperation extends OperationBase {
  /**
   * The transform itself. A pure function over source code: given a file and
   * the operand/args, return the new source, or `undefined` if no change was
   * made. `operand`/`args` are guaranteed to have passed `validate` first.
   */
  transform(
    file: FileInfo,
    api: API,
    operand: string,
    args: string[],
  ): string | undefined;
  /** Before/after fixtures that are run as unit tests. */
  examples: OperationExample[];
}

/**
 * An operation that performs a side-effecting action rather than transforming
 * the globbed files (e.g. the `customOpCreate` meta-operation). The CLI calls
 * `run` directly and does not require any file globs.
 */
export interface ActionOperation extends OperationBase {
  run(operand: string, args: string[], options?: ActionOptions): Promise<void>;
}

/** Any registerable operation. */
export type AnyOperation = TransformOperation | ActionOperation;

/** Type guard: is this an action-op (has a `run` method) rather than a transform-op? */
export function isActionOperation(op: AnyOperation): op is ActionOperation {
  return typeof (op as ActionOperation).run === "function";
}

/**
 * Base class for a file-transforming codemod operation. Each built-in operation
 * lives in its own file under `src/operations/` and is registered in
 * `registry.ts`. To add a new one, extend this class and implement every member.
 */
export abstract class Operation implements TransformOperation {
  abstract readonly name: string;
  abstract readonly description: string;
  abstract readonly category: string;
  abstract readonly operandSpec: string;
  abstract readonly argSpec: string[];
  abstract validate(operand: string, args: string[]): void;
  abstract transform(
    file: FileInfo,
    api: API,
    operand: string,
    args: string[],
  ): string | undefined;
  abstract usage(): UsageExample;
  abstract readonly examples: OperationExample[];
}
