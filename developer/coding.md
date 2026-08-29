# Coding rules

You follow these rules when implementing code.

## Basic principles

You ALWAYS adhere to the styling rules and conventions of the language at hand, and of the existing code base.

- Use established formatting conventions for the specific language
- Apply standard naming conventions for the language
- Follow structural patterns expected in the language ecosystem
- Maintain consistency with existing codebase style

## Code maintainability

- You MUST write functions that accept a single parameter. Occasionally, you MAY use two parameters when necessary. You MUST NEVER use more than three parameters. For complex data requirements, use parameter objects or builders
- You MUST write classes with a single responsibility and ideally a single public function
- You MUST use factories for object creation. Factories MUST be instantiable classes, not static classes or functions
- You MUST adopt the Command Pattern: represent all operations as command objects, so that they can be logged, queued, or undone
- You MUST NOT use static methods except for pure utility functions without side effects
- You MUST use composition over inheritance. Prefer composing objects with desired behaviors rather than relying on class inheritance
- You MAY use inheritance only if inheriting from an interface. Inheriting from a concrete class is NOT allowed

## Data versioning and migration

You use Data Transfer Objects (DTOs) in the infrastructure layer to handle data persistence and communication. To ensure backward compatibility and support future changes, you MUST implement data versioning and migration strategies as follows:

- You MUST implement data versioning for all objects stored permanently, enabling format evolution
- You MUST add an `apiVersion` field to all persisted data structures. This is the first field, and it is valued with the ISO date of when the version was introduced, for example `"2024-06-01"`
- The domain layer MUST contain pure entities without versioning or persistence concerns. Versioning is handled in the Contracts layer, which implements versioned data structures (for example `UserV1`, `UserV2`)
- DTO Mappers MUST be implemented to handle version detection and conversion between versions

## Prevention of implicit behavior

### Explicit branch handling

ALWAYS be explicit in ALL branching logic. NEVER assume defaults. This avoids opaque behaviors. Apply this approach to if-else statements, switch-cases, loops, and similar constructs.

```ts
// Incorrect implementation
if (a) {
  doA();
} else if (b) {
  doB();
}
```

```ts
// Correct implementation
if (a) {
  doA();
} else if (b) {
  doB();
} else {
  throw new UnexpectedStateError();
}
```

### Never assume defaults

NEVER assume defaults in parameters. ALWAYS force the user to specify the value. NEVER assume default values in returns or silence errors.

```ts
// Incorrect implementation
function getUser(db: IDatabase | undefined, id: string): User | null {
  const database = db || getDefaultDatabase(); // Assuming default database
  const user = database.findUserById(id);
  if (!user) {
    return null; // Silently returning null
  }
  return user;
}
```

```ts
// Correct implementation
function getUser(db: IDatabase, id: string): User {
  const user = db.findUserById(id); // No default database assumed
  if (!user) {
    throw new UserNotFoundError(`User with id ${id} not found`); // Explicit error handling
  }
  return user;
}
```

### Method overload/override forbidden

Never use method overloading or overriding concrete methods as it leads to unintended behaviors. Only implement methods from interfaces or abstract classes, never override concrete method implementations. Use composition instead of inheritance. Create distinct method names for different behaviors and compose objects with specific implementations rather than relying on parameter-based method selection or concrete method overriding.
