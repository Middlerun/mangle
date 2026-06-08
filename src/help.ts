import { colors, colorizeSpec } from "./colors.js";
import { isActionOperation, type AnyOperation, type OperationBase } from "./operation.js";

/** Render a single operation's colorized usage line, e.g. for help listings. */
export function operationUsageLine(op: OperationBase): string {
  const { operand, args } = op.usage();
  return colorizeSpec(op.name, operand, args);
}

/** Build the full help text shown for `mangle`, `mangle -h`, or bad input. */
export function helpText(operations: AnyOperation[]): string {
  const lines: string[] = [];

  lines.push(colors.heading("mangle") + " — apply jscodeshift transforms with a simple spec");
  lines.push("");
  lines.push(colors.heading("USAGE"));
  lines.push(
    `  mangle ${colors.operation("<operation>")}${colors.separator(":")}${colors.operand("<operand>")}${colors.separator(":")}${colors.arg("<args...>")} ${colors.dim("<glob...>")}`,
  );
  lines.push("");
  lines.push(`  ${colors.dim("The first argument is a colon-delimited spec; the rest are file globs.")}`);
  lines.push("");
  lines.push(colors.heading("FLAGS"));
  lines.push(`  -d, --dry-run    ${colors.dim("Show what would change without writing files")}`);
  lines.push(`  -V, --verbose    ${colors.dim("Show extra detail (e.g. during customOpCreate)")}`);
  lines.push(`  -h, --help       ${colors.dim("Show this help")}`);
  lines.push(`  -v, --version    ${colors.dim("Show the version")}`);
  lines.push("");
  lines.push(colors.heading("OPERATIONS"));
  lines.push("");
  for (const [category, ops] of orderedGroups(operations)) {
    lines.push(`  ${colors.heading(category)}`);
    for (const op of ops) {
      const argHint = op.argSpec.length
        ? colors.separator(":") + op.argSpec.map((a) => colors.arg(`<${a}>`)).join(colors.separator(":"))
        : "";
      lines.push(
        `    ${colors.operation(op.name)}${colors.separator(":")}${colors.operand(`<${op.operandSpec}>`)}${argHint}`,
      );
      lines.push(`        ${colors.dim(op.description)}`);
      const globHint = isActionOperation(op) ? "" : ` ${colors.dim("./src/**/*.ts")}`;
      lines.push(`        ${colors.dim("e.g.")} mangle ${operationUsageLine(op)}${globHint}`);
      lines.push("");
    }
  }

  return lines.join("\n");
}

/** Group operations by their `category`, preserving the order in which each
 * category is first encountered in the registry. */
function groupByCategory(ops: AnyOperation[]): Map<string, AnyOperation[]> {
  const groups = new Map<string, AnyOperation[]>();
  for (const op of ops) {
    const existing = groups.get(op.category);
    if (existing) existing.push(op);
    else groups.set(op.category, [op]);
  }
  return groups;
}

/** Category groups in display order: first-seen order, but "Meta-operations"
 * always last (so user-created "Custom operations" appear before it). */
function orderedGroups(ops: AnyOperation[]): [string, AnyOperation[]][] {
  const metaLast = (category: string) => (category === "Meta-operations" ? 1 : 0);
  // Array.prototype.sort is stable, so non-meta groups keep their first-seen order.
  return [...groupByCategory(ops)].sort(
    ([a], [b]) => metaLast(a) - metaLast(b),
  );
}
