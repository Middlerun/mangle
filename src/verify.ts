import type { TransformOperation, OperationExample } from "./operation.js";
import { buildApi } from "./parser.js";
import { normalizeCode } from "./normalize.js";

/** A single example that did not transform as expected. */
export interface ExampleFailure {
  description: string;
  operand: string;
  args: string[];
  before: string;
  expected: string;
  /** The actual output, or undefined if the transform/validate threw. */
  actual?: string;
  /** The error message if the operation threw on this example. */
  error?: string;
}

export interface VerifyResult {
  ok: boolean;
  failures: ExampleFailure[];
}

/** Run one example through an operation and return a failure, or null if it passed. */
function verifyExample(
  op: TransformOperation,
  example: OperationExample,
): ExampleFailure | null {
  const base = {
    description: example.description,
    operand: example.operand,
    args: example.args,
    before: example.before,
    expected: example.after,
  };
  try {
    op.validate(example.operand, example.args);
    const api = buildApi("tsx");
    const output = op.transform(
      { path: "example.tsx", source: example.before },
      api,
      example.operand,
      example.args,
    );
    const actual = output === undefined ? example.before : output;
    if (normalizeCode(actual) !== normalizeCode(example.after)) {
      return { ...base, actual };
    }
    return null;
  } catch (err) {
    return { ...base, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Run all of an operation's before/after examples through its transform and
 * report which (if any) failed. Used to self-test a freshly generated custom
 * operation against the user's snippets.
 */
export function verifyExamples(op: TransformOperation): VerifyResult {
  const failures: ExampleFailure[] = [];
  for (const example of op.examples) {
    const failure = verifyExample(op, example);
    if (failure) failures.push(failure);
  }
  return { ok: failures.length === 0, failures };
}
