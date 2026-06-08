import type { Operation } from "./operation.js";
import { FunctionRemoveArg } from "./operations/functionRemoveArg.js";
import { FunctionAddArg } from "./operations/functionAddArg.js";
import { FunctionReorderArg } from "./operations/functionReorderArg.js";
import { JsxAddProp } from "./operations/jsxAddProp.js";
import { JsxRemoveProp } from "./operations/jsxRemoveProp.js";

/**
 * The list of all available operations. To add a new operation, create a file
 * under `src/operations/` exporting an `Operation` subclass, then add an
 * instance here.
 */
export const operations: Operation[] = [
  new FunctionRemoveArg(),
  new FunctionAddArg(),
  new FunctionReorderArg(),
  new JsxAddProp(),
  new JsxRemoveProp(),
];

/** Look up an operation by its CLI name, or return undefined if unknown. */
export function findOperation(name: string): Operation | undefined {
  return operations.find((op) => op.name === name);
}
