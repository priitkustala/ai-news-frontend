// The text marks of priitkustala/ai-news#304, owner corrections of 2026-12-25 (OC-2, Decisions rows 2281 and 2284):
// the small fixed set of marks an editor keeps in the existing text fields of an edition, read the same for the editor
// page and the Briefing tab. Two asterisks around text are bold, one asterisk italic; a line that starts with a
// hyphen and a space is a bullet, consecutive such lines one list; a bracketed text followed by an address in
// parentheses is a link, the address only http or https and free of white space, double quote, single quote, angle
// bracket, parenthesis and backslash. Bold and italic may hold each other and a link; a link text may hold bold and
// italic, never a link. Every other character, and every mark not closed on its line, shows as typed; other lines are
// joined by a line break. A text over MARKS_PLAIN_LIMIT characters (src/parameters.ts) is shown whole as plain text.
// The reading is linear in its input: each bracket is looked up in tables made in one pass of its line, and at most
// one bold and one italic are open at a time. markedNodes builds only elements and text nodes, never markup from a
// string, and sets on a link only its checked address, target _blank and rel noopener noreferrer; styleMarks then
// gives a link and a list the fixed classes of the screens.
import { MARKS_PLAIN_LIMIT } from './parameters.js';

export type MarkNode =
  | { kind: 'text'; text: string }
  | { kind: 'bold' | 'italic' | 'list' | 'item'; children: MarkNode[] }
  | { kind: 'link'; href: string; children: MarkNode[] }
  | { kind: 'break' };

const ADDRESS = /^https?:\/\/./;
const NOT_ADDRESS = /[\s"'<>()\\]/;
const BULLET = '- ';

type Delimiter = '*' | '**';

interface Frame {
  mark: Delimiter | '';
  children: MarkNode[];
}

// Appends a node, joining it to a text node just before it.
function pushNode(children: MarkNode[], node: MarkNode): void {
  const last = children.at(-1);
  if (node.kind === 'text' && last?.kind === 'text') last.text += node.text;
  else children.push(node);
}

function pushText(children: MarkNode[], text: string): void {
  pushNode(children, { kind: 'text', text });
}

// The open frame on top goes back to text: its delimiter as typed, then what it holds.
function unwind(stack: Frame[]): void {
  const frame = stack.pop()!;
  const parent = stack[stack.length - 1].children;
  pushText(parent, frame.mark);
  for (const child of frame.children) pushNode(parent, child);
}

// A delimiter closes the open frame of the same mark (what was opened inside it since goes back to text), or opens one.
// A pair with nothing between shows as typed.
function delimiter(stack: Frame[], mark: Delimiter): void {
  const index = stack.findIndex((frame) => frame.mark === mark);
  if (index < 1) {
    stack.push({ mark, children: [] });
    return;
  }
  while (stack.length - 1 > index) unwind(stack);
  const frame = stack.pop()!;
  const parent = stack[stack.length - 1].children;
  if (frame.children.length === 0) pushText(parent, mark + mark);
  else parent.push({ kind: mark === '**' ? 'bold' : 'italic', children: frame.children });
}

// The link that starts at each bracket of a line, read from three tables made in one backward pass: the next closing
// bracket, the next opening bracket and the end of the run of address characters at each index.
function linkFinder(line: string): (at: number) => { node: MarkNode; end: number } | undefined {
  const n = line.length;
  const nextClose = new Int32Array(n + 1).fill(-1);
  const nextOpen = new Int32Array(n + 1).fill(-1);
  const runEnd = new Int32Array(n + 1).fill(n);
  for (let at = n - 1; at >= 0; at -= 1) {
    nextClose[at] = line[at] === ']' ? at : nextClose[at + 1];
    nextOpen[at] = line[at] === '[' ? at : nextOpen[at + 1];
    runEnd[at] = NOT_ADDRESS.test(line[at]) ? at : runEnd[at + 1];
  }
  return (at) => {
    const close = nextClose[at + 1];
    if (close <= at + 1 || (nextOpen[at + 1] !== -1 && nextOpen[at + 1] < close) || line[close + 1] !== '(') return undefined;
    const start = close + 2;
    const end = start <= n ? runEnd[start] : n;
    if (end >= n || line[end] !== ')') return undefined;
    const href = line.slice(start, end);
    if (!ADDRESS.test(href)) return undefined;
    return { node: { kind: 'link', href, children: inline(line.slice(at + 1, close), undefined) }, end: end + 1 };
  };
}

// The bold, italic and (where findLink is given) link marks of one line.
function inline(line: string, findLink: ReturnType<typeof linkFinder> | undefined): MarkNode[] {
  const stack: Frame[] = [{ mark: '', children: [] }];
  let from = 0;
  let at = 0;
  const flush = (to: number) => {
    if (to > from) pushText(stack[stack.length - 1].children, line.slice(from, to));
  };
  while (at < line.length) {
    const link = line[at] === '[' && findLink ? findLink(at) : undefined;
    if (line[at] !== '*' && !link) {
      at += 1;
      continue;
    }
    flush(at);
    if (link) {
      stack[stack.length - 1].children.push(link.node);
      at = link.end;
    } else {
      const mark: Delimiter = line[at + 1] === '*' ? '**' : '*';
      delimiter(stack, mark);
      at += mark.length;
    }
    from = at;
  }
  flush(line.length);
  while (stack.length > 1) unwind(stack);
  return stack[0].children;
}

function lineNodes(line: string): MarkNode[] {
  return inline(line, linkFinder(line));
}

// The reading of a text into its nodes: lists of bullet lines, and other lines joined by a break.
export function parseMarks(text: string): MarkNode[] {
  if (text.length > MARKS_PLAIN_LIMIT) return [{ kind: 'text', text }];
  const nodes: MarkNode[] = [];
  let previous: 'none' | 'line' | 'list' = 'none';
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith(BULLET)) {
      const item: MarkNode = { kind: 'item', children: lineNodes(line.slice(BULLET.length)) };
      const last = nodes.at(-1);
      if (previous === 'list' && last?.kind === 'list') last.children.push(item);
      else nodes.push({ kind: 'list', children: [item] });
      previous = 'list';
      continue;
    }
    if (previous === 'line') nodes.push({ kind: 'break' });
    for (const node of lineNodes(line)) pushNode(nodes, node);
    previous = 'line';
  }
  return nodes;
}

function plainOf(nodes: MarkNode[]): string {
  return nodes
    .map((node, index) => {
      if (node.kind === 'text') return node.text;
      if (node.kind === 'break') return '\n';
      if (node.kind !== 'list') return plainOf(node.children);
      const items = node.children.map((item) => plainOf([item])).join('\n');
      return `${index > 0 ? '\n' : ''}${items}${index < nodes.length - 1 ? '\n' : ''}`;
    })
    .join('');
}

// The shown text without its marks: what a reader reads, one line per line and per list item.
export function plainText(text: string): string {
  return plainOf(parseMarks(text));
}

const TAGS = { bold: 'strong', italic: 'em', list: 'ul', item: 'li' } as const;

type Builder = Pick<Document, 'createElement' | 'createTextNode'>;

function build(node: MarkNode, doc: Builder): Node {
  if (node.kind === 'text') return doc.createTextNode(node.text);
  if (node.kind === 'break') return doc.createElement('br');
  const element = doc.createElement(node.kind === 'link' ? 'a' : TAGS[node.kind]);
  if (node.kind === 'link') {
    element.setAttribute('href', node.href);
    element.setAttribute('target', '_blank');
    element.setAttribute('rel', 'noopener noreferrer');
  }
  for (const child of node.children) element.appendChild(build(child, doc));
  return element;
}

// The nodes of a text with its marks, made only by createElement and createTextNode of doc.
export function markedNodes(text: string, doc: Builder = document): Node[] {
  return parseMarks(text).map((node) => build(node, doc));
}

// The fixed classes of the screens for a link and a list among drawn marks, set on the elements markedNodes made.
const LINK_CLASS = 'text-[#1F4FD1] underline';
const LIST_CLASS = 'list-disc pl-5';

export function styleMarks(root: ParentNode): void {
  for (const link of root.querySelectorAll('a')) link.className = LINK_CLASS;
  for (const list of root.querySelectorAll('ul')) list.className = LIST_CLASS;
}
