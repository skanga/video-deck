import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Constrain metadata to this valid YAML subset without adding a runtime YAML dependency.
// A real YAML parser is also used during maintenance validation.
test('skill metadata uses a name and an indented folded description', () => {
  const text=fs.readFileSync(new URL('../SKILL.md',import.meta.url),'utf8').replaceAll('\r\n','\n');
  const match=/^---\nname: ([a-z0-9-]+)\ndescription: >-\n((?:  [^\n]+\n)+)---\n/.exec(text);
  assert.ok(match,'frontmatter must use an indented YAML folded description');
  assert.equal(match[1],'video-deck');
  assert.match(match[2],/animated deck/);
});
