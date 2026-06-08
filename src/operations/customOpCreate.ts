import { writeFile, rename, mkdir, unlink } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import type {
  ActionOperation,
  ActionOptions,
  UsageExample,
} from "../operation.js";
import type { ExampleFailure } from "../verify.js";
import { verifyExamples } from "../verify.js";
import { colors } from "../colors.js";
import { operationUsageLine } from "../help.js";
import { Prompter } from "../prompt.js";
import { claudeAvailable, runClaude, extractModuleCode } from "../claude.js";
import {
  customOpsDir,
  customOpPath,
  customOpTempPath,
  asCustomOperation,
} from "../customOps.js";

const NAME_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const MAX_RETRIES = 3;

/** Inputs collected interactively from the user. */
interface Snippets {
  description: string;
  before: string;
  after: string;
}

/** A worked reference module, in the exact `.mjs` form a custom op must take. */
const REFERENCE_MODULE = `export default {
  name: "functionRemoveArg",
  category: "Custom operations",
  description: "Remove the argument at <argIndex> from every call to <funcName>",
  operandSpec: "funcName",
  argSpec: ["argIndex"],

  validate(operand, args) {
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(operand)) {
      throw new Error(\`expected a valid function name, got "\${operand}"\`);
    }
    if (args.length !== 1 || !/^\\d+$/.test(args[0])) {
      throw new Error("expected exactly one non-negative integer argument");
    }
  },

  transform(file, api, operand, args) {
    const j = api.jscodeshift;
    const argIndex = Number(args[0]);
    const root = j(file.source);
    let changed = false;
    root
      .find(j.CallExpression, { callee: { type: "Identifier", name: operand } })
      .forEach((path) => {
        const callArgs = path.node.arguments;
        if (argIndex < callArgs.length) {
          callArgs.splice(argIndex, 1);
          changed = true;
        }
      });
    return changed ? root.toSource() : undefined;
  },

  usage() {
    return { operand: "myFunc", args: ["2"] };
  },

  examples: [
    {
      description: "removes the arg at the given index",
      operand: "myFunc",
      args: ["2"],
      before: "myFunc(a, b, c, d);",
      after: "myFunc(a, b, d);",
    },
  ],
};`;

/** Build the initial code-generation prompt sent to Claude. */
export function buildGenerationPrompt(name: string, snippets: Snippets): string {
  return [
    "You are generating a code transformation operation for `mangle`, a CLI that",
    "wraps jscodeshift. Output a single self-contained ES module that performs the",
    "transformation described below.",
    "",
    "## Output format (STRICT)",
    "- Reply with ONE fenced ```javascript code block and NOTHING else.",
    "- The module must `export default` a plain object with these members:",
    "  - name (string), category (string), description (string),",
    "    operandSpec (string), argSpec (string[]),",
    "  - validate(operand, args): throws an Error on invalid input,",
    "  - transform(file, api, operand, args): returns the new source string, or",
    "    `undefined` if nothing changed,",
    "  - usage(): returns { operand, args } for a help example,",
    "  - examples: an array of { description, operand, args, before, after }.",
    "",
    "## Hard constraints",
    "- DO NOT use `import` or `require`. There are no dependencies available.",
    "  Get jscodeshift from the api: `const j = api.jscodeshift;`. `file.source`",
    "  is the source string; return `j(file.source)....toSource()`.",
    `- The \`name\` MUST be exactly "${name}".`,
    '- The `category` MUST be exactly "Custom operations".',
    "- `transform` must return `undefined` (not the unchanged source) when it",
    "  makes no change, so unaffected files are left untouched.",
    "- `operandSpec` names the operand the user passes (e.g. \"funcName\"); design",
    "  `argSpec` for any extra colon-delimited arguments the transform needs.",
    "- Include an `examples` array. Its FIRST example MUST use the user's exact",
    "  before/after snippets below, with operand/args chosen so that running",
    "  `transform` on `before` yields `after`. Add more examples if helpful.",
    "",
    "## The transformation to implement",
    `Description: ${snippets.description}`,
    "",
    "BEFORE:",
    "```",
    snippets.before,
    "```",
    "",
    "AFTER:",
    "```",
    snippets.after,
    "```",
    "",
    "## Reference (an existing operation in the exact required format)",
    "```javascript",
    REFERENCE_MODULE,
    "```",
  ].join("\n");
}

/** Build a feedback prompt describing why the generated module failed. */
export function buildFeedbackPrompt(
  failures: ExampleFailure[],
  loadError?: string,
): string {
  const lines: string[] = [];
  if (loadError) {
    lines.push(
      `The module you produced could not be loaded or is missing required members: ${loadError}`,
    );
  } else {
    lines.push("The module loaded, but these examples did not transform correctly:");
    lines.push("");
    for (const f of failures) {
      lines.push(`- Example: ${f.description}`);
      lines.push(`  operand: ${JSON.stringify(f.operand)}, args: ${JSON.stringify(f.args)}`);
      lines.push(`  INPUT:\n${indent(f.before)}`);
      lines.push(`  EXPECTED:\n${indent(f.expected)}`);
      if (f.error) {
        lines.push(`  but it threw an error: ${f.error}`);
      } else {
        lines.push(`  but GOT:\n${indent(f.actual ?? "")}`);
      }
      lines.push("");
    }
  }
  lines.push(
    "Please reply with a corrected, complete module in a single ```javascript block, following all the same constraints (no imports, correct name/category, return undefined when unchanged).",
  );
  return lines.join("\n");
}

function indent(text: string): string {
  return text
    .split("\n")
    .map((l) => `    ${l}`)
    .join("\n");
}

/**
 * Meta-operation: interactively generate a new custom operation with the help of
 * the Claude Code CLI, test it against the user's before/after snippets, and
 * install it into the custom operations directory.
 */
export class CustomOpCreate implements ActionOperation {
  readonly name = "customOpCreate";
  readonly category = "Meta-operations";
  readonly description =
    "Generate a new custom operation from before/after snippets (uses the Claude Code CLI)";
  readonly operandSpec = "newOpName";
  readonly argSpec: string[] = [];

  validate(operand: string): void {
    if (!operand || !NAME_RE.test(operand)) {
      throw new Error(
        `expected a valid operation name as the operand, got "${operand}"`,
      );
    }
  }

  usage(): UsageExample {
    return { operand: "myCustomOperation", args: [] };
  }

  async run(operand: string, _args: string[], options: ActionOptions = {}): Promise<void> {
    const name = operand;

    // 1. Don't clobber an existing operation.
    if ((options.existingNames ?? []).includes(name)) {
      throw new Error(
        `an operation named "${name}" already exists — choose a different name`,
      );
    }

    // 2. Require the claude CLI.
    if (!claudeAvailable()) {
      throw new Error(
        "the `claude` CLI is required but was not found on your PATH.\n" +
          "  Install it with:  npm install -g @anthropic-ai/claude-code\n" +
          "  Docs:             https://docs.claude.com/claude-code\n" +
          "Then run this command again.",
      );
    }

    // 3. Collect the description and snippets interactively.
    console.log(
      colors.dim(
        `Creating a new operation "${name}". You'll describe the transform, then paste a before and after snippet.`,
      ),
    );
    const prompter = new Prompter();
    let description: string;
    let before: string;
    let after: string;
    try {
      description = await prompter.line(colors.heading("Describe the transform: "));
      before = await prompter.block(
        colors.heading("Paste the BEFORE snippet, then a line with just --- :\n"),
      );
      after = await prompter.block(
        colors.heading("Paste the AFTER snippet, then a line with just --- :\n"),
      );
    } finally {
      prompter.close();
    }
    if (!description || !before.trim() || !after.trim()) {
      throw new Error("a description, a before snippet, and an after snippet are all required");
    }
    const snippets: Snippets = { description, before, after };

    // 4-6. Generate, test, and retry.
    await mkdir(customOpsDir(), { recursive: true });
    const tmpPath = customOpTempPath(name);
    let sessionId: string | undefined;
    let lastFailures: ExampleFailure[] = [];
    let lastLoadError: string | undefined;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      const isRetry = attempt > 0;
      console.log(
        colors.dim(
          isRetry
            ? `Attempt ${attempt + 1}/${MAX_RETRIES + 1}: asking Claude to fix the transform…`
            : "Generating the operation with Claude…",
        ),
      );

      let result: string;
      try {
        const prompt = isRetry
          ? buildFeedbackPrompt(lastFailures, lastLoadError)
          : buildGenerationPrompt(name, snippets);
        const res = runClaude({ prompt, resume: sessionId });
        sessionId = res.sessionId;
        result = res.result;
      } catch (err) {
        throw new Error(
          `Claude invocation failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      const code = extractModuleCode(result);
      if (options.verbose) {
        console.log(colors.dim("--- generated module ---"));
        console.log(code);
        console.log(colors.dim("------------------------"));
      }
      await writeFile(tmpPath, code, "utf8");

      console.log(colors.dim("Testing against your snippets…"));
      const outcome = await loadAndVerify(tmpPath, name, attempt);
      lastFailures = outcome.failures;
      lastLoadError = outcome.loadError;

      if (outcome.ok) {
        const finalPath = customOpPath(name);
        await rename(tmpPath, finalPath);
        const loaded = asCustomOperation(
          (await import(cacheBust(finalPath, "ok"))).default,
        );
        console.log(
          `${colors.success("✓")} created ${colors.operation(name)} ${colors.dim(`(${finalPath})`)}`,
        );
        console.log(
          `  ${colors.dim("usage:")} mangle ${operationUsageLine(loaded)} ${colors.dim("<glob...>")}`,
        );
        console.log(
          colors.dim("  It's now listed in `mangle -h` and works like a built-in operation."),
        );
        return;
      }

      if (options.verbose) {
        if (lastLoadError) console.log(colors.error(`  load error: ${lastLoadError}`));
        for (const f of lastFailures) {
          console.log(colors.error(`  ✗ ${f.description}`));
          if (f.error) console.log(colors.dim(`    error: ${f.error}`));
        }
      }
    }

    // Exhausted retries — keep the last attempt for manual editing.
    const rejectedPath = customOpPath(name) + ".rejected";
    await rename(tmpPath, rejectedPath).catch(() => unlink(tmpPath).catch(() => {}));
    throw new Error(
      `could not produce a working transform after ${MAX_RETRIES + 1} attempts.\n` +
        `  The last attempt was saved to: ${rejectedPath}\n` +
        "  You can fix it by hand and rename it to remove the .rejected suffix.",
    );
  }
}

/** Dynamic-import with a cache-busting query so re-imports pick up new content. */
function cacheBust(file: string, tag: string | number): string {
  return `${pathToFileURL(file).href}?v=${tag}`;
}

interface LoadVerifyResult {
  ok: boolean;
  loadError?: string;
  failures: ExampleFailure[];
}

/** Import the temp module, shape-check it, and verify its examples. */
async function loadAndVerify(
  tmpPath: string,
  expectedName: string,
  attempt: number,
): Promise<LoadVerifyResult> {
  let op;
  try {
    const mod = await import(cacheBust(tmpPath, attempt));
    op = asCustomOperation(mod.default);
    if (op.name !== expectedName) {
      return { ok: false, loadError: `the module's name is "${op.name}" but it must be "${expectedName}"`, failures: [] };
    }
    if (!op.examples || op.examples.length === 0) {
      return { ok: false, loadError: "the module has no examples to verify against", failures: [] };
    }
  } catch (err) {
    return {
      ok: false,
      loadError: err instanceof Error ? err.message : String(err),
      failures: [],
    };
  }
  const { ok, failures } = verifyExamples(op);
  return { ok, failures };
}
