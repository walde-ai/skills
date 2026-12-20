---
name: developer
description: ALWAYS LOAD before writing any code. Teaches clean architecture, coupling, code maintainability, observability, and TypeScript craftsmanship, so the code you write stays correct and changeable.
---

# Software craftsmanship

Load this skill before writing any code, and when designing the structure of a new project or feature. It routes to four files, each with its own load condition:

```
developer/
├── SKILL.md          # This entry file: the load conditions
├── architect.md      # How to structure code: layers, entities, interactors, ports, the dependency rule, the architecture principles, and coupling
├── coding.md         # The rules every piece of code follows, whatever the language: naming, class design, data versioning, and the prevention of implicit behaviour
├── observability.md  # How code logs: every log an event with structured fields, the injected logger port, severities, and error logging
└── ts.md             # The TypeScript styling rules, including the Result pattern
```

Load `coding.md` before writing any code, together with whichever of the other files applies: `architect.md` when structuring code, defining layers, or deciding what a component depends on, `observability.md` when backend code logs or handles errors, `ts.md` when writing TypeScript.
