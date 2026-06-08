import type { API, FileInfo, JSCodeshift, ASTNode } from "jscodeshift";
import { Operation, type OperationExample, type UsageExample } from "../operation.js";
import { parseExpression, tsx } from "../expression.js";

const COMPONENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
// JSX attribute names: an identifier that may contain hyphens (e.g. data-id,
// aria-label). Namespaced names (a:b) are not supported by the colon spec.
const PROP_NAME_RE = /^[A-Za-z_$][A-Za-z0-9_$-]*$/;

/** value is everything after the prop name, rejoined so values with colons
 * (`{ a: 1 }`, ternaries) survive the spec's `:` split. */
function valueFromArgs(args: string[]): string {
  return args.slice(1).join(":");
}

function isStringLiteral(node: ASTNode): node is ASTNode & { value: string } {
  return (
    node.type === "StringLiteral" ||
    (node.type === "Literal" && typeof (node as { value: unknown }).value === "string")
  );
}

function isBooleanTrue(node: ASTNode): boolean {
  const value = (node as { value?: unknown }).value;
  return (
    (node.type === "BooleanLiteral" || node.type === "Literal") && value === true
  );
}

/**
 * Add a prop to every bare JSX element of a given component.
 *
 * Spec: `jsxAddProp:<componentName>:<propName>:<value>`
 *
 * The value is parsed as a JS expression and rendered idiomatically: a string
 * literal becomes `prop="text"`, boolean `true` becomes a shorthand `prop`, and
 * anything else becomes `prop={value}`. String values need their quotes kept
 * through the shell, e.g. `mangle 'jsxAddProp:Button:label:"Save"'`.
 *
 * Matches only `<componentName ...>` (a plain JSX identifier), not member
 * elements like `<Foo.componentName ...>`. Elements that already have the prop
 * are left untouched.
 */
export class JsxAddProp extends Operation {
  readonly name = "jsxAddProp";
  readonly category = "JSX operations";
  readonly description =
    "Add prop <propName>=<value> to every <componentName> element";
  readonly operandSpec = "componentName";
  readonly argSpec = ["propName", "value"];

  validate(operand: string, args: string[]): void {
    if (!operand || !COMPONENT_RE.test(operand)) {
      throw new Error(
        `expected a valid component name as the operand, got "${operand}"`,
      );
    }
    if (args.length < 2 || args[0] === "") {
      throw new Error("expected two arguments: <propName> and <value>");
    }
    if (!PROP_NAME_RE.test(args[0])) {
      throw new Error(`expected a valid prop name, got "${args[0]}"`);
    }
    const value = valueFromArgs(args);
    if (value.trim() === "") {
      throw new Error("expected a non-empty value");
    }
    // Throws if the value isn't a valid JS expression.
    parseExpression(tsx(), value);
  }

  private buildAttribute(j: JSCodeshift, propName: string, value: string) {
    const expr = parseExpression(j, value);
    const name = j.jsxIdentifier(propName);
    if (isStringLiteral(expr)) {
      return j.jsxAttribute(name, j.stringLiteral(expr.value));
    }
    if (isBooleanTrue(expr)) {
      return j.jsxAttribute(name, null);
    }
    return j.jsxAttribute(name, j.jsxExpressionContainer(expr as never));
  }

  transform(
    file: FileInfo,
    api: API,
    operand: string,
    args: string[],
  ): string | undefined {
    const j = api.jscodeshift;
    const propName = args[0];
    const value = valueFromArgs(args);
    const root = j(file.source);
    let changed = false;

    root
      .find(j.JSXOpeningElement, {
        name: { type: "JSXIdentifier", name: operand },
      })
      .forEach((path) => {
        const attrs = path.node.attributes ?? [];
        const exists = attrs.some(
          (a) =>
            a.type === "JSXAttribute" &&
            a.name.type === "JSXIdentifier" &&
            a.name.name === propName,
        );
        if (exists) return;
        // Build a fresh node per element so attributes are never shared.
        attrs.push(this.buildAttribute(j, propName, value));
        path.node.attributes = attrs;
        changed = true;
      });

    return changed ? root.toSource() : undefined;
  }

  usage(): UsageExample {
    return { operand: "Button", args: ["variant", '"primary"'] };
  }

  readonly examples: OperationExample[] = [
    {
      description: "adds a string prop idiomatically (prop=\"...\")",
      operand: "Button",
      args: ["variant", '"primary"'],
      before: "<Button />;",
      after: '<Button variant="primary" />;',
    },
    {
      description: "adds a boolean true prop as a shorthand",
      operand: "Button",
      args: ["disabled", "true"],
      before: "<Button>Hi</Button>;",
      after: "<Button disabled>Hi</Button>;",
    },
    {
      description: "adds a non-string value as an expression container",
      operand: "Button",
      args: ["count", "items.length"],
      before: "<Button />;",
      after: "<Button count={items.length} />;",
    },
    {
      description: "adds an object value (colons in value survive)",
      operand: "Button",
      args: ["data", "{ id", " 1 }"],
      before: "<Button />;",
      after: "<Button data={{ id: 1 }} />;",
    },
    {
      description: "skips elements that already have the prop",
      operand: "Button",
      args: ["variant", '"primary"'],
      before: '<Button variant="secondary" />;',
      after: '<Button variant="secondary" />;',
    },
    {
      description: "ignores other components",
      operand: "Button",
      args: ["variant", '"primary"'],
      before: "<Other />;",
      after: "<Other />;",
    },
    {
      description: "ignores member-expression elements with the same name",
      operand: "Button",
      args: ["variant", '"primary"'],
      before: "<Foo.Button />;",
      after: "<Foo.Button />;",
    },
  ];
}
