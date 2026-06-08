/** Parsed command-line invocation. */
export interface ParsedArgs {
  /** True if help was requested (no args, -h, or --help). */
  help: boolean;
  /** True if version was requested (-v / --version). */
  version: boolean;
  /** True if running in dry-run mode (-d / --dry-run). */
  dryRun: boolean;
  /** True if verbose output was requested (-V / --verbose). */
  verbose: boolean;
  /** The operation spec, split on ":" -> [opName, operand, ...args]. */
  spec?: { operation: string; operand: string; args: string[] };
  /** File globs to apply the transform to. */
  globs: string[];
}

/**
 * Parse `process.argv.slice(2)`. The first non-flag positional is the colon
 * spec; every remaining positional is a file glob. Flags may appear anywhere.
 */
export function parseArgs(argv: string[]): ParsedArgs {
  const result: ParsedArgs = {
    help: false,
    version: false,
    dryRun: false,
    verbose: false,
    globs: [],
  };

  const positionals: string[] = [];
  for (const arg of argv) {
    switch (arg) {
      case "-h":
      case "--help":
        result.help = true;
        break;
      case "-v":
      case "--version":
        result.version = true;
        break;
      case "-d":
      case "--dry-run":
        result.dryRun = true;
        break;
      case "-V":
      case "--verbose":
        result.verbose = true;
        break;
      default:
        positionals.push(arg);
    }
  }

  if (positionals.length === 0) {
    result.help = true;
    return result;
  }

  const [operation, operand = "", ...args] = positionals[0].split(":");
  result.spec = { operation, operand, args };
  result.globs = positionals.slice(1);
  return result;
}
