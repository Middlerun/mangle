import * as readline from "node:readline";

/**
 * Sequential line-oriented input over a single readline interface. Using one
 * interface (rather than creating a fresh one per question) keeps buffered
 * lines from being dropped when stdin is piped, and works the same in an
 * interactive terminal. Always `close()` when done.
 */
export class Prompter {
  private rl: readline.Interface;
  private queue: string[] = [];
  private waiting: ((line: string | null) => void) | null = null;
  private ended = false;

  constructor() {
    this.rl = readline.createInterface({ input: process.stdin, terminal: false });
    this.rl.on("line", (line) => {
      if (this.waiting) {
        const resolve = this.waiting;
        this.waiting = null;
        resolve(line);
      } else {
        this.queue.push(line);
      }
    });
    this.rl.on("close", () => {
      this.ended = true;
      if (this.waiting) {
        const resolve = this.waiting;
        this.waiting = null;
        resolve(null);
      }
    });
  }

  private nextLine(): Promise<string | null> {
    if (this.queue.length > 0) return Promise.resolve(this.queue.shift() ?? null);
    if (this.ended) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.waiting = resolve;
    });
  }

  /** Print a question and resolve with the single line the user types. */
  async line(question: string): Promise<string> {
    process.stdout.write(question);
    const line = await this.nextLine();
    return (line ?? "").trim();
  }

  /**
   * Print a prompt and collect lines until one whose trimmed content equals
   * `delimiter` (or EOF). Resolves with the joined lines (delimiter excluded).
   */
  async block(prompt: string, delimiter = "---"): Promise<string> {
    process.stdout.write(prompt);
    const lines: string[] = [];
    for (;;) {
      const line = await this.nextLine();
      if (line === null || line.trim() === delimiter) break;
      lines.push(line);
    }
    return lines.join("\n");
  }

  close(): void {
    this.rl.close();
  }
}
