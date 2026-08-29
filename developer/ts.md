# TypeScript rules

You follow these styling rules when writing TypeScript code.

## Naming and files

- Use camelCase for variable and function names
- Use PascalCase for class and interface names
- Use kebab-case for file names and folder names
- Prefix interfaces with `I` only when distinguishing them from a concrete implementation

## Language usage

- ALWAYS use async/await for asynchronous operations; NEVER use `.then()` or `.catch()` chaining
- Use named imports and exports exclusively; avoid default exports
- Organize imports into three groups: external libraries, internal modules, and relative imports, separated by blank lines
- Use arrow functions for inline callbacks and function expressions; use function declarations for top-level functions and methods
- Specify return types explicitly for all functions
- Create custom error classes extending the built-in `Error` class for error handling
- Ensure `tsconfig.json` includes `"strict": true` and `"noEmitOnError": true` in `compilerOptions` when setting up new projects or refactoring existing ones

## The Result pattern

Use the `Result<T, E>` pattern for operations that can fail. This is similar to Rust's `Result` type. Do not write your own: the `@walde.ai/sdk` package already exports the `Result` type with its `ok` and `err` helpers, and a Walde project MUST use those instead of rolling a local implementation.

```ts
import { Result, ok, err } from '@walde.ai/sdk';

function divide(a: number, b: number): Result<number, string> {
  if (b === 0) {
    return err('Division by zero');
  }
  return ok(a / b);
}
```

## Property parameter syntax

ALWAYS use property parameter syntax to define user-initializable properties in a class:

```ts
// Correct usage of property parameter syntax
class Content {
  constructor(
    public readonly id: string, // Visibility modifier and property parameter in constructor
    public readonly siteId: string,
  ) {}
}
```
