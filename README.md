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
