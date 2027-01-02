#!/usr/bin/env node
// Validation script for the skills package.
//
// Run with no arguments from anywhere inside the package:
//   node tools/validate.mjs        (or: npm run validate)
//
// Exits 0 when the package is valid, 1 otherwise. Prints one line per
// violation, naming the file and the failed rule. Uses only the Node
// standard library.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

// Internal vocabulary that must never appear in customer-facing markdown.
// Case-sensitive substrings. Grow this list as new internal terms are coined.
const FORBIDDEN_TERMS = [
  'em login',
  'em tenant',
  'em site',
  'em dataplane',
  'npm run em:',
  'tools/scripts',
  'tests/integ',
  'issues/',
  'accelerates-it',
  'app-writer',
  'agent-harness',
  'agent-runtime',
  'em-sdk',
  'em-cli',
  'em-api',
  'packages/api',
  'packages/cdk',
  'packages/hub',
  'packages/pipeline',
];

// Folders at the package root that are never skills (rule 1).
const NON_SKILL_FOLDERS = new Set(['node_modules', 'tools', 'assets']);

const violations = [];

function fail(file, message) {
  violations.push(`${file}: ${message}`);
}

function listDirectory(path) {
  return readdirSync(path, { withFileTypes: true });
}

function isDirectory(entry) {
  return entry.isDirectory();
}

function isSkillFolderName(name) {
  return !name.startsWith('.') && !NON_SKILL_FOLDERS.has(name);
}

function collectMarkdownFiles(path, accumulator) {
  for (const entry of listDirectory(path)) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') {
      continue;
    }
    const entryPath = join(path, entry.name);
    if (entry.isDirectory()) {
      collectMarkdownFiles(entryPath, accumulator);
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      accumulator.push(entryPath);
    }
  }
  return accumulator;
}

function parseFrontmatter(file, content) {
  if (!content.startsWith('---\n')) {
    fail(file, 'rule 2: missing YAML frontmatter block');
    return null;
  }
  const end = content.indexOf('\n---', 4);
  if (end === -1) {
    fail(file, 'rule 2: unterminated YAML frontmatter block');
    return null;
  }
  const block = content.slice(4, end);
  const nameMatch = block.match(/^name:[ \t]*(.*?)[ \t]*$/m);
  const descriptionMatch = block.match(/^description:[ \t]*(.*?)[ \t]*$/m);
  return {
    name: nameMatch === null ? null : nameMatch[1],
    description: descriptionMatch === null ? null : descriptionMatch[1],
  };
}

// ------------------------------------------------------------------ //
// Rule 1 — every immediate subfolder (minus exclusions) is a skill
//          and must contain a SKILL.md.
// ------------------------------------------------------------------ //

const skillFolders = [];
for (const entry of listDirectory(PKG_ROOT)) {
  if (!isDirectory(entry) || !isSkillFolderName(entry.name)) {
    continue;
  }
  skillFolders.push(entry.name);
  if (!existsSync(join(PKG_ROOT, entry.name, 'SKILL.md'))) {
    fail(entry.name, 'rule 1: skill folder has no SKILL.md');
  }
}

// ------------------------------------------------------------------ //
// Rule 2 — frontmatter carries a non-empty name and a single-line
//          non-empty description, and name equals the folder name.
// ------------------------------------------------------------------ //

for (const skill of skillFolders) {
  const file = join(skill, 'SKILL.md');
  const absolute = join(PKG_ROOT, file);
  if (!existsSync(absolute)) {
    continue; // already reported by rule 1
  }
  const frontmatter = parseFrontmatter(file, readFileSync(absolute, 'utf8'));
  if (frontmatter === null) {
    continue;
  }
  if (frontmatter.name === null || frontmatter.name === '') {
    fail(file, 'rule 2: frontmatter has no name');
  } else if (frontmatter.name !== skill) {
    fail(file, `rule 2: frontmatter name "${frontmatter.name}" does not equal folder name "${skill}"`);
  }
  if (frontmatter.description === null || frontmatter.description === '') {
    fail(file, 'rule 2: frontmatter has no description');
  } else if (frontmatter.description.includes('\n')) {
    fail(file, 'rule 2: description must be a single line');
  }
}

// ------------------------------------------------------------------ //
// Rule 3 — no forbidden internal term in any markdown file.
// ------------------------------------------------------------------ //

const markdownFiles = collectMarkdownFiles(PKG_ROOT, []);
for (const absolute of markdownFiles) {
  const file = relative(PKG_ROOT, absolute);
  const content = readFileSync(absolute, 'utf8');
  for (const term of FORBIDDEN_TERMS) {
    if (content.includes(term)) {
      fail(file, `rule 3: forbidden internal term "${term}"`);
    }
  }
}

// ------------------------------------------------------------------ //
// Rule 4 — every relative .md reference inside a skill's markdown
//          resolves to an existing file. Code fences are skipped: they
//          hold example commands over the customer's own files.
// ------------------------------------------------------------------ //

const REFERENCE_PATTERN = /[A-Za-z0-9._/-]+\.md/g;
for (const skill of skillFolders) {
  const skillDir = join(PKG_ROOT, skill);
  for (const absolute of collectMarkdownFiles(skillDir, [])) {
    const file = relative(PKG_ROOT, absolute);
    const content = readFileSync(absolute, 'utf8');
    const stripped = content.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '').replace(/https?:\/\/\S+/g, '');
    for (const match of stripped.matchAll(REFERENCE_PATTERN)) {
      const reference = match[0].replace(/^\.\//, '');
      if (reference.startsWith('..')) {
        continue; // reference outside the skill folder is not a sibling
      }
      if (!existsSync(join(skillDir, reference))) {
        fail(file, `rule 4: referenced file "${reference}" does not exist`);
      }
    }
  }
}

// ------------------------------------------------------------------ //
// Rule 5 — required files at the package root.
// ------------------------------------------------------------------ //

const REQUIRED_ROOT_FILES = ['README.md', 'SETUP.md', 'LICENSE', 'package.json', 'assets/walde.png'];
for (const required of REQUIRED_ROOT_FILES) {
  const absolute = join(PKG_ROOT, required);
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    fail(required, 'rule 5: required file missing at package root');
  }
}

// ------------------------------------------------------------------ //
// Rule 6 — the estimate skill's market dataset exists and carries the
//          exact header, so the reading guide never points at a
//          missing or reshaped file.
// ------------------------------------------------------------------ //

const DATASET_PATH = join(PKG_ROOT, 'estimate', 'market-prices.csv');
const DATASET_HEADER =
  'line-item,line-item-code,quote-id,agency-id,country,zone,cadence,price,tag,date';
if (!existsSync(DATASET_PATH) || !statSync(DATASET_PATH).isFile()) {
  fail('estimate/market-prices.csv', 'rule 6: the market dataset file is missing');
} else {
  const firstLine = readFileSync(DATASET_PATH, 'utf8').split('\n')[0];
  if (firstLine !== DATASET_HEADER) {
    fail(
      'estimate/market-prices.csv',
      `rule 6: dataset header is "${firstLine}", want "${DATASET_HEADER}"`
    );
  }
}

// ------------------------------------------------------------------ //
// Rule 7 — every supporting markdown file of a skill is referenced
//          by file name from that skill's SKILL.md (no orphans).
// ------------------------------------------------------------------ //

for (const skill of skillFolders) {
  const skillDir = join(PKG_ROOT, skill);
  const entryPath = join(skillDir, 'SKILL.md');
  if (!existsSync(entryPath)) {
    continue; // already reported by rule 1
  }
  const entryContent = readFileSync(entryPath, 'utf8');
  for (const absolute of collectMarkdownFiles(skillDir, [])) {
    if (absolute === entryPath) {
      continue;
    }
    const file = relative(PKG_ROOT, absolute);
    const supportingFileName = basename(absolute);
    if (!entryContent.includes(supportingFileName)) {
      fail(file, `rule 7: supporting file "${supportingFileName}" is not referenced from SKILL.md`);
    }
  }
}

// ------------------------------------------------------------------ //
// Rule 8 — the estimate skill's copy carries no internal role
//          vocabulary: no agent job titles, no PM abbreviation, no
//          Brief as a document type. Freshly onboarded users know
//          none of these concepts. Lowercase
//          "brief" (the adjective) stays legal, and the platform
//          skill teaches this vocabulary legitimately — so the rule
//          is scoped to the estimate skill folder alone.
// ------------------------------------------------------------------ //

const ESTIMATE_ROLE_VOCABULARY_PATTERNS = [
  { term: 'Product Manager', pattern: /Product Manager/ },
  { term: 'PM', pattern: /\bPMs?\b/ },
  { term: 'Brief', pattern: /\bBriefs?\b/ },
];
const estimateSkillDir = join(PKG_ROOT, 'estimate');
if (existsSync(estimateSkillDir)) {
  for (const absolute of collectMarkdownFiles(estimateSkillDir, [])) {
    const file = relative(PKG_ROOT, absolute);
    const content = readFileSync(absolute, 'utf8');
    for (const vocabulary of ESTIMATE_ROLE_VOCABULARY_PATTERNS) {
      if (vocabulary.pattern.test(content)) {
        fail(file, `rule 8: internal role vocabulary "${vocabulary.term}" must not appear in the estimate skill's copy`);
      }
    }
  }
}

// ------------------------------------------------------------------ //
// Rule 9 — the reading guide says which prices are real, and what it
//          says matches the dataset: the number of rows tagged ORG, the
//          number of quotes they come from, and the services they cover.
// ------------------------------------------------------------------ //

const GUIDE_FILE = 'estimate/market-data.md';
const guidePath = join(PKG_ROOT, GUIDE_FILE);
if (existsSync(guidePath) && existsSync(DATASET_PATH)) {
  const realCodes = new Set();
  const realQuotes = new Set();
  let realRowCount = 0;
  for (const line of readFileSync(DATASET_PATH, 'utf8').split('\n').slice(1)) {
    // Only the first field can hold a comma, so count the others from the end.
    const [code, quoteId, , , , , , tag] = line.split(',').slice(-9);
    if (tag === 'ORG') {
      realRowCount += 1;
      realCodes.add(code);
      realQuotes.add(quoteId);
    }
  }

  const guide = readFileSync(guidePath, 'utf8');
  const countSentence = `${realRowCount} rows of the file are real quote lines, from ${realQuotes.size} quotes`;
  if (!guide.includes(countSentence)) {
    fail(GUIDE_FILE, `rule 9: the guide must say "${countSentence}"`);
  }
  const servicesSentence = guide.match(/The real rows cover these services: ([^.]*)\./);
  const statedCodes = servicesSentence === null ? [] : servicesSentence[1].replaceAll('`', '').split(', ');
  if ([...statedCodes].sort().join() !== [...realCodes].sort().join()) {
    fail(
      GUIDE_FILE,
      `rule 9: the services with real rows must be listed as "The real rows cover these services: ${[...realCodes].join(', ')}."`
    );
  }
}

// ------------------------------------------------------------------ //
// Report
// ------------------------------------------------------------------ //

if (violations.length > 0) {
  for (const violation of violations) {
    console.error(violation);
  }
  console.error(`Invalid skills package: ${violations.length} violation(s).`);
  process.exit(1);
}

console.log(`Skills package is valid (${skillFolders.length} skill(s): ${skillFolders.join(', ')}).`);
