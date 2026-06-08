import { spawnSync } from "node:child_process";

export interface ClaudeResult {
  /** The assistant's text response (the `result` field of the JSON output). */
  result: string;
  /** The conversation id, used to resume for follow-up feedback. */
  sessionId: string;
}

export interface RunClaudeOptions {
  /** The prompt to send. */
  prompt: string;
  /** A session id to resume (for follow-up turns in the same conversation). */
  resume?: string;
}

/** True if the `claude` CLI is installed and runnable. */
export function claudeAvailable(): boolean {
  const probe = spawnSync("claude", ["--version"], { encoding: "utf8" });
  return probe.status === 0;
}

/**
 * Invoke the Claude Code CLI in non-interactive print mode with JSON output and
 * return the assistant text plus session id. Throws on a non-zero exit, missing
 * binary, or unparseable output. Arguments are passed as an array (no shell) so
 * multi-line prompts need no escaping.
 */
export function runClaude(options: RunClaudeOptions): ClaudeResult {
  const args = ["-p", options.prompt, "--output-format", "json"];
  if (options.resume) args.push("--resume", options.resume);

  const proc = spawnSync("claude", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });

  if (proc.error) {
    throw new Error(`failed to run claude: ${proc.error.message}`);
  }
  if (proc.status !== 0) {
    const stderr = (proc.stderr || "").trim();
    throw new Error(
      `claude exited with code ${proc.status}${stderr ? `: ${stderr}` : ""}`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(proc.stdout);
  } catch {
    throw new Error("could not parse claude JSON output");
  }

  const obj = parsed as { result?: unknown; session_id?: unknown };
  if (typeof obj.result !== "string" || typeof obj.session_id !== "string") {
    throw new Error("unexpected claude JSON shape (missing result/session_id)");
  }
  return { result: obj.result, sessionId: obj.session_id };
}

/**
 * Extract a JavaScript module from a Claude response. Prefers the first fenced
 * ```js / ```javascript / ```mjs block; falls back to the trimmed whole text.
 */
export function extractModuleCode(response: string): string {
  const fence = response.match(/```(?:javascript|js|mjs)?\s*\n([\s\S]*?)```/);
  if (fence) return fence[1].trim();
  return response.trim();
}
