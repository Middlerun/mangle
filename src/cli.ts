#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "./args.js";
import { findOperation } from "./registry.js";
import { helpText, operationUsageLine } from "./help.js";
import { colors } from "./colors.js";
import { runOperation } from "./runner.js";

function version(): string {
  try {
    const pkgUrl = new URL("../package.json", import.meta.url);
    const pkg = JSON.parse(readFileSync(fileURLToPath(pkgUrl), "utf8"));
    return pkg.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function fail(message: string): never {
  console.error(`${colors.error("error")}: ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2));

  if (parsed.version) {
    console.log(version());
    return;
  }

  if (parsed.help || !parsed.spec) {
    console.log(helpText());
    return;
  }

  const { operation, operand, args } = parsed.spec;
  const op = findOperation(operation);
  if (!op) {
    console.error(`${colors.error("error")}: unknown operation "${operation}"\n`);
    console.log(helpText());
    process.exit(1);
  }

  try {
    op.validate(operand, args);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    fail(
      `invalid ${colors.operation(op.name)} spec: ${message}\n` +
        `  usage: mangle ${operationUsageLine(op)} ${colors.dim("<glob...>")}`,
    );
  }

  if (parsed.globs.length === 0) {
    fail("no file globs provided — specify at least one path to transform");
  }

  let result;
  try {
    result = await runOperation(op, operand, args, parsed.globs, {
      dryRun: parsed.dryRun,
    });
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }

  if (result.scanned === 0) {
    fail(`no files matched: ${parsed.globs.join(" ")}`);
  }

  const verb = parsed.dryRun ? "would change" : "changed";
  console.log(
    `${colors.success("✓")} scanned ${result.scanned} file${result.scanned === 1 ? "" : "s"}, ` +
      `${verb} ${result.changed.length}`,
  );
  for (const path of result.changed) {
    console.log(`  ${colors.dim(parsed.dryRun ? "~" : "✎")} ${path}`);
  }
  if (parsed.dryRun && result.changed.length > 0) {
    console.log(colors.dim("\n(dry run — no files were written)"));
  }
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err));
});
