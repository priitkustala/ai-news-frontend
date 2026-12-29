// Tests of the text marks of priitkustala/ai-news#304, owner corrections of 2026-12-25 (OC-2, Decisions rows 2281 and
// 2284): src/marks.ts reads bold, italic, bullet list and link out of a text and builds them only as elements and text
// nodes; every other character, and every mark not closed on its line, shows as typed; src/editor/words.ts counts the
// words of a text without its marks. The tests compile src with the tsc of node_modules into a fresh folder under test
// and load the compiled modules from it; the folder is removed when the tests end. markedNodes runs on a small fake
// document of this file, which records each created tag, attribute and text and has no markup setter: its nodes are
// sealed, so an assignment of innerHTML or any other property throws.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TSC = join(ROOT, 'node_modules', '.bin', 'tsc');
const LINK_ATTRIBUTES = ['href', 'rel', 'target'];

let folder;
let marks;
let words;
let parameters;

function run(command, args, { cwd, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
  });
}

before(async () => {
  folder = mkdtempSync(join(HERE, '.marks-'));
  const compiled = await run(TSC, ['-p', join(ROOT, 'tsconfig.json'), '--outDir', join(folder, 'dist')], { cwd: ROOT, env: { PATH: process.env.PATH } });
  assert.equal(compiled.code, 0, `tsc failed: ${compiled.output}`);
  marks = await import(pathToFileURL(join(folder, 'dist', 'marks.js')).href);
  words = await import(pathToFileURL(join(folder, 'dist', 'editor', 'words.js')).href);
  parameters = await import(pathToFileURL(join(folder, 'dist', 'parameters.js')).href);
});

after(() => {
  if (folder) rmSync(folder, { recursive: true, force: true });
});

// The fake document: createElement and createTextNode only, each node sealed and recorded.
function fakeDocument() {
  const created = [];
  const doc = Object.freeze({
    createElement(tag) {
      const attributes = {};
      const children = [];
      const node = Object.seal({
        tag,
        attributes,
        children,
        setAttribute(name, value) {
          attributes[name] = String(value);
        },
        appendChild(child) {
          children.push(child);
          return child;
        },
      });
      created.push(node);
      return node;
    },
    createTextNode(text) {
      const node = Object.seal({ text });
      created.push(node);
      return node;
    },
  });
  return { doc, created };
}

// A built node as a short form for comparison: text as is, an element as <tag a="v">children</tag>.
function form(node) {
  if ('text' in node) return node.text;
  const attributes = Object.keys(node.attributes).sort().map((name) => ` ${name}="${node.attributes[name]}"`).join('');
  return `<${node.tag}${attributes}>${node.children.map(form).join('')}</${node.tag}>`;
}

function built(text) {
  const { doc, created } = fakeDocument();
  const nodes = marks.markedNodes(text, doc);
  return { nodes, created, shape: nodes.map(form).join('') };
}

// A text shown as typed: one text node holding it, and no element made.
function asTyped(text) {
  const { nodes, created } = built(text);
  assert.equal(nodes.length, 1, `one node for ${text}`);
  assert.deepEqual(nodes[0], { text }, `the text node holds ${text} as typed`);
  assert.deepEqual(created.filter((node) => 'tag' in node), [], `no element for ${text}`);
}

const LINK = (href, inner) => `<a href="${href}" rel="noopener noreferrer" target="_blank">${inner}</a>`;

test('M1 two asterisks make bold', () => {
  assert.equal(built('a **word** b').shape, 'a <strong>word</strong> b');
});

test('M2 one asterisk makes italic', () => {
  assert.equal(built('a *word* b').shape, 'a <em>word</em> b');
});

test('M3 consecutive lines after a hyphen and a space make one bullet list', () => {
  assert.equal(built('- one\n- two **2**\nafter').shape, '<ul><li>one</li><li>two <strong>2</strong></li></ul>after');
});

test('M4 a bracketed text followed by an https address makes a link with only href, target and rel', () => {
  const { nodes, created, shape } = built('see [the site](https://example.org/a?b=1) now');
  assert.equal(shape, `see ${LINK('https://example.org/a?b=1', 'the site')} now`);
  const links = created.filter((node) => node.tag === 'a');
  assert.equal(links.length, 1);
  assert.deepEqual(Object.keys(links[0].attributes).sort(), LINK_ATTRIBUTES);
  assert.equal(nodes.length, 3);
});

test('M5 an http address makes a link too', () => {
  assert.equal(built('[old](http://example.org)').shape, LINK('http://example.org', 'old'));
});

test('M6 italic inside bold and bold inside italic', () => {
  assert.equal(built('**a *b* c**').shape, '<strong>a <em>b</em> c</strong>');
  assert.equal(built('*a **b** c*').shape, '<em>a <strong>b</strong> c</em>');
});

test('M7 bold inside a link text, and a link inside bold', () => {
  assert.equal(built('[**b** c](https://x.org)').shape, LINK('https://x.org', '<strong>b</strong> c'));
  assert.equal(built('**[b](https://x.org)**').shape, `<strong>${LINK('https://x.org', 'b')}</strong>`);
});

test('M8 a link text never holds a link', () => {
  const { created, shape } = built('[a [b](https://x.org)](https://y.org)');
  assert.equal(shape, `[a ${LINK('https://x.org', 'b')}](https://y.org)`);
  assert.equal(created.filter((node) => node.tag === 'a').length, 1);
});

test('M9 an unclosed mark of each kind shows as typed', () => {
  for (const text of ['**open', '*open', 'open**', '[open](https://x.org', '[open]', '[](https://x.org)', '[open] (https://x.org)', '-no space', '****', '**']) {
    asTyped(text);
  }
});

test('M10 a mark is closed only on its own line; other lines are joined by a line break', () => {
  assert.equal(built('**a\nb**').shape, '**a<br></br>b**');
});

test('M11 a script tag is one text', () => {
  asTyped('<script>window.flag = 1</script>');
});

test('M12 an img tag with an onerror attribute is one text', () => {
  asTyped('<img src="x" onerror="window.flag = 1">');
});

test('M13 a bracketed text with a javascript address shows as typed, with no a', () => {
  asTyped('[open](javascript:window.flag=1)');
  asTyped('[open](JavaScript:window.flag=1)');
});

test('M14 an address holding a double quote or a single quote shows as typed, with no a', () => {
  asTyped('[x](https://example.org/"onmouseover="a)');
  asTyped("[x](https://example.org/'onmouseover='a)");
  asTyped('[x](https://example.org/<b>)');
  asTyped('[x](https://example.org/a\\b)');
  asTyped('[x](https://example.org/a b)');
});

test('M15 a 1,000,000-character input is one text node', () => {
  const text = '**b** [c](https://x.org) '.repeat(40_000);
  assert.equal(text.length, 1_000_000);
  assert.ok(text.length > parameters.MARKS_PLAIN_LIMIT, 'the input stands above MARKS_PLAIN_LIMIT');
  asTyped(text);
});

// The lengths of M16 are computed from MARKS_PLAIN_LIMIT of src/parameters.ts: each input stands at or under the
// limit, so the parser reads it and the plain text branch of a longer text is never taken.
test('M16 MARKS_PLAIN_LIMIT opening brackets and as many asterisks are each read by the parser in under one second', () => {
  const limit = parameters.MARKS_PLAIN_LIMIT;
  assert.ok(Number.isSafeInteger(limit) && limit > 0, 'MARKS_PLAIN_LIMIT is a positive whole number');
  const texts = ['['.repeat(limit), '*'.repeat(limit), '[]('.repeat(Math.floor(limit / 3)), '*a'.repeat(Math.floor(limit / 2))];
  for (const text of texts) {
    assert.ok(text.length > 0 && text.length <= limit, `${text.slice(0, 3)}... of ${text.length} characters stands at or under the limit ${limit}`);
    const started = performance.now();
    const shown = marks.plainText(text);
    const took = performance.now() - started;
    assert.ok(took < 1000, `${text.slice(0, 3)}... read in ${took} ms`);
    assert.ok(shown.length > 0);
  }
  assert.equal(marks.plainText('['.repeat(limit)), '['.repeat(limit));
  assert.equal(marks.plainText('*'.repeat(limit)), '*'.repeat(limit));
  assert.ok(marks.parseMarks(texts[3]).some((node) => node.kind === 'italic'), 'the pairs at the limit are read as italic: the parser ran');
});

test('M17 plainText of each mark is the shown text without marks', () => {
  assert.equal(marks.plainText('**bold**'), 'bold');
  assert.equal(marks.plainText('*italic*'), 'italic');
  assert.equal(marks.plainText('[link](https://x.org)'), 'link');
  assert.equal(marks.plainText('- one\n- two'), 'one\ntwo');
  assert.equal(marks.plainText('before\n- one\nafter'), 'before\none\nafter');
  assert.equal(marks.plainText('a <b>'), 'a <b>');
});

test('M18 the word count of a bulleted, linked text counts the words a reader reads, not its marks', () => {
  const edition = {
    ticker: ['- one [two words](https://example.org/a)'],
    stories: [{ title: 'Title', what_happened: '**Bold** and *more*', why_it_matters: 'not counted', your_move: 'not counted' }],
  };
  assert.equal(words.editionWords(edition), 3 + 1 + 3);
});

test('M19 an empty text has no node', () => {
  assert.deepEqual(marks.parseMarks(''), []);
  assert.deepEqual(built('').nodes, []);
});
