import type { API, FileInfo } from "jscodeshift";
import { Operation, type OperationExample, type UsageExample } from "../operation.js";

const COMPONENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const PROP_NAME_RE = /^[A-Za-z_$][A-Za-z0-9_$-]*$/;

/**
 * Remove a prop from every bare JSX element of a given component.
 *
 * Spec: `jsxRemoveProp:<componentName>:<propName>`
 *
 * Matches only `<componentName ...>` (a plain JSX identifier), not member
 * elements like `<Foo.componentName ...>`. Elements without the prop are left
 * untouched.
 */
export class JsxRemoveProp extends Operation {
  readonly name = "jsxRemoveProp";
  readonly category = "JSX operations";
  readonly description = "Remove prop <propName> from every <componentName> element";
  readonly operandSpec = "componentName";
  readonly argSpec = ["propName"];

  validate(operand: string, args: string[]): void {
    if (!operand || !COMPONENT_RE.test(operand)) {
      throw new Error(
        `expected a valid component name as the operand, got "${operand}"`,
      );
    }
    if (args.length !== 1) {
      throw new Error(`expected exactly one argument (propName), got ${args.length}`);
    }
    if (!PROP_NAME_RE.test(args[0])) {
      throw new Error(`expected a valid prop name, got "${args[0]}"`);
    }
  }

  transform(
    file: FileInfo,
    api: API,
    operand: string,
    args: string[],
  ): string | undefined {
    const j = api.jscodeshift;
    const propName = args[0];
    const root = j(file.source);
    let changed = false;

    root
      .find(j.JSXOpeningElement, {
        name: { type: "JSXIdentifier", name: operand },
      })
      .forEach((path) => {
        const attrs = path.node.attributes;
        if (!attrs) return;
        const kept = attrs.filter(
          (a) =>
            !(
              a.type === "JSXAttribute" &&
              a.name.type === "JSXIdentifier" &&
              a.name.name === propName
            ),
        );
        if (kept.length !== attrs.length) {
          path.node.attributes = kept;
          changed = true;
        }
      });

    return changed ? root.toSource() : undefined;
  }

  usage(): UsageExample {
    return { operand: "Button", args: ["onClick"] };
  }

  readonly examples: OperationExample[] = [
    {
      description: "removes the prop, keeping the others",
      operand: "Button",
      args: ["onClick"],
      before: '<Button onClick={fn} title="x" />;',
      after: '<Button title="x" />;',
    },
    {
      description: "removes the only prop",
      operand: "Button",
      args: ["title"],
      before: '<Button title="x" />;',
      after: "<Button />;",
    },
    {
      description: "removes a prop from the open/close tag form",
      operand: "Button",
      args: ["onClick"],
      before: "<Button onClick={fn}>Hi</Button>;",
      after: "<Button>Hi</Button>;",
    },
    {
      description: "leaves elements without the prop untouched",
      operand: "Button",
      args: ["missing"],
      before: '<Button title="x" />;',
      after: '<Button title="x" />;',
    },
    {
      description: "ignores other components",
      operand: "Button",
      args: ["onClick"],
      before: "<Other onClick={fn} />;",
      after: "<Other onClick={fn} />;",
    },
    {
      description: "ignores member-expression elements with the same name",
      operand: "Button",
      args: ["onClick"],
      before: "<Foo.Button onClick={fn} />;",
      after: "<Foo.Button onClick={fn} />;",
    },
  ];
}
