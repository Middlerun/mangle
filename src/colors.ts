import pc from "picocolors";

/**
 * Central color scheme for the CLI. picocolors automatically disables colors
 * when output is not a TTY or when NO_COLOR is set.
 */
export const colors = {
  /** Operation name, e.g. "functionRemoveArg". */
  operation: (s: string) => pc.cyan(s),
  /** Operand, e.g. "myFunc". */
  operand: (s: string) => pc.green(s),
  /** A single operation argument, e.g. "2". */
  arg: (s: string) => pc.yellow(s),
  /** The ":" separators in a spec. */
  separator: (s: string) => pc.dim(s),
  /** Secondary / muted text. */
  dim: (s: string) => pc.dim(s),
  /** Headings in the help output. */
  heading: (s: string) => pc.bold(s),
  /** Success accents. */
  success: (s: string) => pc.green(s),
  /** Error accents. */
  error: (s: string) => pc.red(s),
};

/**
 * Render a colorized spec like `functionRemoveArg:myFunc:2`, with each part
 * colored according to the scheme above.
 */
export function colorizeSpec(
  operation: string,
  operand: string,
  args: string[],
): string {
  const sep = colors.separator(":");
  const parts = [colors.operation(operation)];
  if (operand) parts.push(colors.operand(operand));
  parts.push(...args.map((a) => colors.arg(a)));
  return parts.join(sep);
}
