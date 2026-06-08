import jscodeshift, { type JSCodeshift, type ASTNode } from "jscodeshift";

/**
 * Parse a value string into a single JS expression AST node. The value is
 * parsed as the sole argument of a throwaway call so that object literals
 * (`{ a: 1 }`) parse as expressions and no surrounding parentheses leak into
 * the output. Throws with a friendly message if the value is not a single
 * valid expression.
 */
export function parseExpression(j: JSCodeshift, value: string): ASTNode {
  let calls;
  try {
    calls = j(`__mangle_value__(${value});`).find(j.CallExpression);
  } catch {
    calls = null;
  }
  const callArgs = calls && calls.size() > 0 ? calls.paths()[0].node.arguments : [];
  if (callArgs.length !== 1) {
    throw new Error(`expected a single JS expression as the value, got: ${value}`);
  }
  return callArgs[0] as ASTNode;
}

/** A jscodeshift instance bound to the TSX parser, for parser-agnostic parsing
 * (e.g. validating a value at the command line before any file is read). */
export function tsx(): JSCodeshift {
  return jscodeshift.withParser("tsx");
}
