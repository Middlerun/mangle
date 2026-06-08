import jscodeshift, { type API, type Parser } from "jscodeshift";

/** Choose a jscodeshift parser based on a file's extension. */
export function parserForFile(filePath: string): "tsx" | "babel" {
  if (filePath.endsWith(".ts") || filePath.endsWith(".tsx")) return "tsx";
  return "babel";
}

/**
 * Build a jscodeshift `API` object (the second argument passed to a transform)
 * bound to the given parser. Mirrors the shape jscodeshift provides to its own
 * transform modules.
 */
export function buildApi(parser: "tsx" | "babel" | Parser): API {
  const j = jscodeshift.withParser(parser as Parser);
  return {
    j,
    jscodeshift: j,
    stats: () => {},
    report: () => {},
  };
}
