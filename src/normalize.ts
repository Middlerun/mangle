/**
 * Normalize source code for comparison: strip trailing whitespace from each
 * line and trim leading/trailing blank lines. Lets us compare a transform's
 * output to an expected snippet without being tripped up by trivial formatting
 * differences. Shared by the runtime example-verifier and the test suite.
 */
export function normalizeCode(code: string): string {
  return code
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();
}
