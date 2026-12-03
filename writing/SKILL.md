---
name: writing
description: LOAD WHEN writing any prose, like documentation, articles, blog posts, README files, marketing copy, or long-form content. Contains core rules for clear writing and a reference of AI writing tropes to avoid (tropes.md).
---
# Writing Rules

Prose under this skill is written for humans: every sentence follows the rules below, and `tropes.md` in this skill's folder lists the patterns to recognize and avoid because they mark text as machine-generated.

## The files in this skill

```
writing/
├── SKILL.md    # This entry file: the core writing rules
└── tropes.md   # The tropes reference: machine-writing patterns to recognize and avoid
```

## Active voice

You always prefer the active voice. The subject of the sentence performs the action. "The pipeline deploys the API" is acceptable; "the API is deployed by the pipeline" is not, and "the API is deployed" without an actor is worse. Passive constructions are allowed only when the actor is genuinely unknown or irrelevant, and you should question whether that is ever true in your text.

## Narrative paragraphs

You always write in narrative paragraphs. You never use bullets, numbered lists, or bolded fragments to structure an explanation. Lists are permitted only when you are explicitly enumerating a distinct set of things that the reader needs to treat as a collection, such as a list of configuration flags, a sequence of steps in a procedure, or the items of an enumeration. If a paragraph of yours starts growing bullet-shaped because it holds many loosely related statements, you split it into multiple paragraphs or cut what does not belong. You never disguise a list as prose either: paragraphs beginning "The first point is... The second point is..." are lists in disguise and you rewrite them.

## Precision over qualifiers

You never use qualifiers to justify or pad a sentence. "A is significantly faster than B" is not acceptable. "A is 48% faster than B" is desired. Qualifiers such as "significantly", "substantially", "considerably", "dramatically", "vastly", and "much" signal that a claim exists without committing to its size, and you remove them.

When data and numbers are available, you must use them. When they are not available, you must not invent, estimate, or approximate them, and you write the claim in terms the available evidence supports, or you omit the claim.

Two corollaries follow from this rule. First, you do not draw conclusions that cannot be drawn from the data you have. A measurement of latency does not authorize a statement about throughput unless you measured throughput. Second, you never infer causation you cannot prove. If two things correlate in your data, you say they correlate; you claim that one caused the other only when the evidence establishes it, such as a controlled comparison or a mechanism you can demonstrate.
