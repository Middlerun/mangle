import { mkdir, readdir } from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import type { TransformOperation } from "./operation.js";
import { colors } from "./colors.js";

/** Directory where user-created custom operations are stored as `.mjs` files. */
export function customOpsDir(): string {
  const configHome =
    process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config");
  return path.join(configHome, "mangle", "operations");
}

/** Path of a custom operation's module file. */
export function customOpPath(name: string): string {
  return path.join(customOpsDir(), `${name}.mjs`);
}

/**
 * Path of a custom operation's in-progress temp file. Dot-prefixed so it still
 * ends in `.mjs` (and is therefore importable by Node) but is skipped by the
 * loader, which ignores dotfiles. This keeps a stray temp file from a crashed
 * run from ever being loaded as a real operation.
 */
export function customOpTempPath(name: string): string {
  return path.join(customOpsDir(), `.${name}.mjs`);
}

/**
 * Validate that a value loaded from a `.mjs` module satisfies the operation
 * contract. Returns the operation (with category forced to "Custom operations")
 * or throws a descriptive error naming what's missing.
 */
export function asCustomOperation(value: unknown): TransformOperation {
  const op = value as Partial<TransformOperation>;
  const problems: string[] = [];
  if (typeof op?.name !== "string") problems.push("a string `name`");
  if (typeof op?.description !== "string") problems.push("a string `description`");
  if (typeof op?.operandSpec !== "string") problems.push("a string `operandSpec`");
  if (!Array.isArray(op?.argSpec)) problems.push("an array `argSpec`");
  if (!Array.isArray(op?.examples)) problems.push("an array `examples`");
  if (typeof op?.validate !== "function") problems.push("a `validate(operand, args)` method");
  if (typeof op?.transform !== "function") problems.push("a `transform(file, api, operand, args)` method");
  if (typeof op?.usage !== "function") problems.push("a `usage()` method");
  if (problems.length > 0) {
    throw new Error(`operation module must export a default object with ${problems.join(", ")}`);
  }
  // Custom ops are always grouped under "Custom operations" regardless of what
  // the module declares.
  return { ...(op as TransformOperation), category: "Custom operations" };
}

/**
 * Load all user-created custom operations from the config directory. Malformed
 * or throwing modules are skipped with a warning so a single bad file never
 * breaks the CLI.
 */
export async function loadCustomOperations(): Promise<TransformOperation[]> {
  const dir = customOpsDir();
  await mkdir(dir, { recursive: true });

  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }

  const ops: TransformOperation[] = [];
  for (const entry of entries.sort()) {
    // Skip dotfiles (e.g. in-progress temp files) and anything not a module.
    if (entry.startsWith(".") || !entry.endsWith(".mjs")) continue;
    const file = path.join(dir, entry);
    try {
      const mod = await import(pathToFileURL(file).href);
      ops.push(asCustomOperation(mod.default));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(
        `${colors.error("warning")}: skipping custom operation ${entry}: ${message}`,
      );
    }
  }
  return ops;
}
