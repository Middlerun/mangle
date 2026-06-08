import { readFile, writeFile } from "node:fs/promises";
import { glob } from "tinyglobby";
import type { TransformOperation } from "./operation.js";
import { buildApi, parserForFile } from "./parser.js";

export interface RunOptions {
  dryRun: boolean;
}

export interface RunResult {
  /** Files matched by the globs. */
  scanned: number;
  /** Paths whose contents were changed by the transform. */
  changed: string[];
}

/** Expand globs into a sorted, de-duplicated list of file paths. */
export async function expandGlobs(globs: string[]): Promise<string[]> {
  const files = await glob(globs, {
    absolute: false,
    onlyFiles: true,
    ignore: ["**/node_modules/**", "**/.git/**"],
  });
  return [...new Set(files)].sort();
}

/**
 * Apply an operation's transform to every matched file. Writes changed files
 * back to disk unless `dryRun` is set.
 */
export async function runOperation(
  op: TransformOperation,
  operand: string,
  args: string[],
  globs: string[],
  options: RunOptions,
): Promise<RunResult> {
  const files = await expandGlobs(globs);
  const changed: string[] = [];

  for (const path of files) {
    const source = await readFile(path, "utf8");
    const api = buildApi(parserForFile(path));
    let output: string | undefined;
    try {
      output = op.transform({ path, source }, api, operand, args);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`failed to transform ${path}: ${message}`);
    }

    if (output !== undefined && output !== source) {
      changed.push(path);
      if (!options.dryRun) {
        await writeFile(path, output, "utf8");
      }
    }
  }

  return { scanned: files.length, changed };
}
