import type { AnyOperation } from "./operation.js";
import { builtinOperations } from "./registry.js";
import { loadCustomOperations } from "./customOps.js";

/**
 * Built-in operations plus all loaded custom operations. Kept separate from
 * `customOps.ts` so that module (used by the `customOpCreate` operation) doesn't
 * import the registry and create an import cycle.
 */
export async function loadAllOperations(): Promise<AnyOperation[]> {
  const custom = await loadCustomOperations();
  return [...builtinOperations, ...custom];
}
