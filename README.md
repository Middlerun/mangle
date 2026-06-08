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

## Adding an operation

1. Create a file under `src/operations/` exporting a class that extends
   `Operation` (see `src/operation.ts`). Implement the name, description,
   `argSpec`, `validate`, `transform`, `usage`, and before/after `examples`.
2. Register an instance in `src/registry.ts`.

The `examples` are automatically picked up as unit tests, and the operation
appears in the help listing with a colorized usage example.
