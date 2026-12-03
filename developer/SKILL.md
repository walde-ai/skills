---
name: developer
description: ALWAYS LOAD before writing any code. Teaches clean architecture, code maintainability, and TypeScript craftsmanship, so the code you write stays correct and changeable.
---

# Software craftsmanship

Load this skill before writing any code, and when designing the structure of a new project or feature. It routes to three files, each with its own load condition:

```
developer/
├── SKILL.md      # This entry file: the load conditions
├── architect.md  # How to structure code: layers, entities, interactors, ports, the dependency rule, and the architecture principles
├── coding.md     # The rules every piece of code follows, whatever the language: naming, class design, data versioning, and the prevention of implicit behaviour
└── ts.md         # The TypeScript styling rules, including the Result pattern
```

Load `coding.md` before writing any code, together with whichever of the other files applies: `architect.md` when structuring code or defining layers, `ts.md` when writing TypeScript.
