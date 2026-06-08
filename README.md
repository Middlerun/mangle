# mangle

A friendly CLI wrapper around [jscodeshift](https://github.com/facebook/jscodeshift).
Run codemods with a single colon-delimited spec instead of writing transform files.

```
mangle functionRemoveArg:myFunc:2 ./src/**/*.ts
```

- `functionRemoveArg` — the **operation**
- `myFunc` — the **operand** (the symbol the operation acts on)
- `2` — operation **argument(s)** (here, the argument index to remove)
- `./src/**/*.ts` — one or more file globs

## Usage

```
mangle <operation>:<operand>:<args...> <glob...>

Flags:
  -d, --dry-run    Show what would change without writing files
  -V, --verbose    Show extra detail (e.g. during customOpCreate)
  -h, --help       Show help and list available operations
  -v, --version    Show the version
```

Globs are expanded by `mangle` itself (so `**` works regardless of your shell),
and `node_modules` / `.git` are ignored. Files are written in place; use
`--dry-run` to preview.

Run `mangle` or `mangle -h` to see the available operations with colorized
usage examples.

## Operations

### `functionRemoveArg:<funcName>:<argIndex>`

Removes the argument at `argIndex` from every direct call to `funcName`.
Method/member calls (`obj.funcName(...)`) are left untouched, as are calls with
too few arguments.

```ts
// before
myFunc(a, b, c, d);
// after  (functionRemoveArg:myFunc:2)
myFunc(a, b, d);
```

### `functionAddArg:<funcName>:<position>:<value>`

Inserts `value` at `position` in every direct call to `funcName`. The value is
parsed as a JS expression and inserted verbatim — an identifier, literal,
object, etc. Method/member calls are left untouched, and callsites whose current
argument count is below `position` are skipped (`position` may equal the count,
which appends at the end).

```ts
// before
myFunc(a, b);
// after  (functionAddArg:myFunc:1:newArg)
myFunc(a, newArg, b);
```

**Quoting:** the value is whatever survives your shell. Bare identifiers and
numbers are fine as-is; for string literals, objects, or anything with spaces or
`:` characters, single-quote the whole spec so the shell doesn't eat the quotes:

```sh
mangle 'functionAddArg:log:0:"INFO"'        # -> log("INFO", ...)
mangle 'functionAddArg:init:1:{ retries: 3 }'  # -> init(..., { retries: 3 })
```

### `functionReorderArg:<funcName>:<fromIndex>:<toIndex>`

Moves the argument at `fromIndex` to `toIndex` in every direct call to
`funcName`. `toIndex` is the position the moved argument ends up at in the
resulting call. Method/member calls are left untouched, as are callsites where
either index is out of range or the two indices are equal.

```ts
// before
myFunc(a, b, c, d);
// after  (functionReorderArg:myFunc:1:3)
myFunc(a, c, d, b);
```

### `jsxAddProp:<componentName>:<propName>:<value>`

Adds a prop to every JSX element named `componentName`. The value is parsed as a
JS expression and rendered idiomatically: a string becomes `prop="text"`,
boolean `true` becomes a shorthand `prop`, and anything else becomes
`prop={value}`. Matches only `<componentName …>` (a plain identifier), not
member elements like `<Foo.componentName …>`. Elements that already have the
prop are skipped. Prop names may be hyphenated (`data-id`, `aria-label`).

```tsx
// before
<Button>Save</Button>
// after  (mangle 'jsxAddProp:Button:variant:"primary"')
<Button variant="primary">Save</Button>

<Button disabled />     // jsxAddProp:Button:disabled:true
<Button count={n} />    // jsxAddProp:Button:count:n
```

As with `functionAddArg`, single-quote the whole spec when the value contains
quotes, spaces, or `:` (e.g. `'jsxAddProp:Button:style:{ color: "red" }'`).

### `jsxRemoveProp:<componentName>:<propName>`

Removes a prop from every JSX element named `componentName`. Member elements
(`<Foo.componentName …>`) and elements without the prop are left untouched.

```tsx
// before
<Button onClick={fn} title="x" />
// after  (jsxRemoveProp:Button:onClick)
<Button title="x" />
```

## Creating your own operations

You can generate a new operation from examples — no coding required — with the
`customOpCreate` meta-operation. It uses the [Claude Code
CLI](https://docs.claude.com/claude-code) (`claude`) to write and self-test the
transform.

```
mangle customOpCreate:myCustomOperation
```

You'll be prompted for:

1. a one-line **description** of the transform,
2. a **before** snippet, then a line containing just `---`,
3. an **after** snippet, then a line containing just `---`.

mangle sends these to Claude, then runs the generated transform against your
snippets. If it doesn't reproduce your `before → after`, mangle feeds the
failure back to Claude and retries (up to 3 times). On success the operation is
saved and immediately usable:

```
$ mangle customOpCreate:renameCall
Describe the transform: rename calls of a function, keeping the arguments
Paste the BEFORE snippet, then a line with just --- :
foo(a, b);
---
Paste the AFTER snippet, then a line with just --- :
bar(a, b);
---
Generating the operation with Claude…
Testing against your snippets…
✓ created renameCall (~/.config/mangle/operations/renameCall.mjs)
  usage: mangle renameCall:foo:bar <glob...>

$ mangle renameCall:foo:bar ./src/**/*.ts     # works like a built-in
```

- Custom operations are stored as `.mjs` files under
  `${XDG_CONFIG_HOME:-~/.config}/mangle/operations/`, loaded at startup, and
  listed under **Custom operations** in `mangle -h`.
- Pass `--verbose` to see the generated module and per-attempt diffs.
- If all retries fail, the last attempt is kept as `<name>.mjs.rejected` for you
  to fix by hand (rename it to drop the `.rejected` suffix once it works).
- A malformed custom op is skipped with a warning and never breaks the CLI.

> **Note:** custom operation files are executed in-process when mangle starts
> and during transforms — treat the operations directory like a plugins folder
> and only keep operations there that you trust.

## Development

Node is provided via fnm. If it isn't on your PATH:

```sh
export PATH="$HOME/.local/share/fnm/node-versions/v24.15.0/installation/bin:$PATH"
```

```sh
npm install
npm test          # run the before/after fixture tests (vitest)
npm run build     # compile to dist/
npm run dev -- functionRemoveArg:foo:0 './src/**/*.ts' --dry-run
```

## Adding a built-in operation

1. Create a file under `src/operations/` exporting a class that extends
   `Operation` (see `src/operation.ts`). Implement `name`, `category`,
   `description`, `operandSpec`, `argSpec`, `validate`, `transform`, `usage`, and
   before/after `examples`.
2. Register an instance in `src/registry.ts`.

The `examples` are automatically picked up as unit tests (via `runExamples`),
and the operation appears in the help listing grouped by `category` with a
colorized usage example.

Operations come in two kinds (`src/operation.ts`): a **`TransformOperation`**
(the common case — rewrites the globbed files) and an **`ActionOperation`**
(performs its own side-effecting work and ignores globs, like `customOpCreate`).
End-users author `TransformOperation`s at runtime via `customOpCreate`; the
generated modules are plain objects implementing the same contract.
