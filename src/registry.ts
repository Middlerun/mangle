import type { AnyOperation } from "./operation.js";
import { FunctionRemoveArg } from "./operations/functionRemoveArg.js";
import { FunctionAddArg } from "./operations/functionAddArg.js";
import { FunctionReorderArg } from "./operations/functionReorderArg.js";
import { JsxAddProp } from "./operations/jsxAddProp.js";
import { JsxRemoveProp } from "./operations/jsxRemoveProp.js";
import { CustomOpCreate } from "./operations/customOpCreate.js";

/**
 * The built-in operations. To add a new one, create a file under
 * `src/operations/` exporting an `Operation` subclass, then add an instance
 * here. User-created custom operations are loaded separately at runtime — see
 * `customOps.ts` and `loadAllOperations`.
 *
 * Order here determines the help listing order (by first-seen category):
 * Function operations → JSX operations → Meta-operations → (then Custom).
 */
export const builtinOperations: AnyOperation[] = [
  new FunctionRemoveArg(),
  new FunctionAddArg(),
  new FunctionReorderArg(),
  new JsxAddProp(),
  new JsxRemoveProp(),
  new CustomOpCreate(),
];
