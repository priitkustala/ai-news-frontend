// The edition editor of one date (priitkustala/ai-news#303, mockups 02 to 06): the state line, then for a date with
// an edition its ticker lines and its stories in position order, the lead (position 1) marked Lead; on every edition,
// an approved or published one included (priitkustala/ai-news#304 added scope, Decisions row 2125, point 3), every
// story and the ticker can be corrected, and the stories reordered (Make lead, Up) or removed; on a draft Approve asks
// the call approve_edition; an approved edition has Back to draft until the publish hour of its date, and a published edition no
// control in the bar. A date with no edition shows the empty text of the item (D-1 of the settlement), never an empty editor.
// A refused save or approval shows the server's message and keeps what was typed; a network failure of a save says
// so in one line and changes nothing; after any failure of a reorder or removal the edition is read again, with one
// line that says the page shows what is stored now and never that nothing was changed (failureNote).
// The text fields of a story and every ticker line have the text tools above them (./tools.ts), and their closed texts
// are drawn with their marks (src/marks.ts); the ticker starts with its lines, with no label (priitkustala/ai-news#304,
// owner corrections OC-2 and OC-3, Decisions rows 2281 and 2284). The hours a state text names are PUBLISH_TIME and
// DRAFT_TIME of src/settings.ts (priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values).
import type { SupabaseClient } from '@supabase/supabase-js';
import { el } from '../dom.js';
import { markedNodes, styleMarks } from '../marks.js';
import { approve, backToDraft, NOT_COMPLETED, ORDER_UNCONFIRMED, removeStory, reorder, saveStory, saveTicker, STORED_NOW, WRITE_UNREACHED, type Change, type EditorEdition, type EditorStory, type Failure, type StoryText } from './data.js';
import { DRAFT_TIME, PUBLISH_TIME } from '../settings.js';
import { dayState, shownHour, type DayState } from './days.js';
import { toolbar } from './tools.js';

// What the editor of a date needs: the client, the date, the next date and the instant the states are read at, the
// edition read (undefined: none), and reload, which reads the edition again and draws it with a note line, or shows
// the line unread alone when that read fails.
export interface EditionContext {
  client: SupabaseClient;
  date: string;
  next: string;
  now: number;
  edition: EditorEdition | undefined;
  reload: (note?: string, unread?: string) => void;
}

// The state line of each state: the mockup texts (D-1) and the line that follows them, with the hours of the settings.
const OUT = shownHour(PUBLISH_TIME);
const STATE_TEXT: Record<DayState, [string, string]> = {
  'No draft yet': ['No draft yet.', 'The daily job makes one attempt a day to draft the next date.'],
  'No edition': ['No edition for this date.', 'Only the next date is drafted.'],
  Draft: ['Draft.', `Out at ${OUT} on its date once approved.`],
  'Not approved': ['Draft.', `Not approved: out at ${shownHour(DRAFT_TIME)} with its draft.`],
  Approved: [`Approved, out at ${OUT}.`, `Readers see it from ${OUT} on its date. You can take it back to draft until then.`],
  Published: ['Published.', 'Readers have it.'],
};

// The empty texts of a date with no edition, as the item words them (D-1): the next date, and any other date.
const NEXT_EMPTY = 'No draft yet. The daily job makes one attempt a day to draft the next date.';
const OTHER_EMPTY = 'No edition for this date. Only the next date is drafted.';

// The category names of the v1 design, as the Briefing tab shows them (src/briefing/index.ts); the editor keeps its
// own copy so that it imports nothing of the reader screens. A category this list does not know shows its id.
const CATEGORY_NAMES: Record<string, string> = {
  releases: 'Model and product releases',
  research: 'Research',
  policy: 'Regulation and policy',
  business: 'Business and developer tools',
  other: 'Other',
};

const STATE_CLASS: Record<DayState, string> = {
  'No draft yet': 'editor-state-empty',
  'No edition': 'editor-state-empty',
  Draft: 'editor-state-draft',
  'Not approved': 'editor-state-draft',
  Approved: 'editor-state-approved',
  Published: 'editor-state-approved',
};

function control(label: string, testid: string, action: () => void): HTMLButtonElement {
  const button = el('button', { type: 'button', class: 'editor-control', 'data-testid': testid }, label);
  button.addEventListener('click', action);
  return button;
}

function field(value: string, testid: string, label: string): HTMLTextAreaElement {
  const area = el('textarea', { class: 'editor-field', rows: '2', 'data-testid': testid, 'aria-label': label });
  area.value = value;
  return area;
}

// A text with its marks drawn, in a div with the testid of the text.
function marked(text: string, testid: string): HTMLElement {
  const box = el('div', { 'data-testid': testid }, ...markedNodes(text));
  styleMarks(box);
  return box;
}

function show(line: HTMLElement, message: string): void {
  line.textContent = message;
  line.hidden = false;
}

// The one line of a refusal or failure; hidden until it has a message.
function errorLine(testid: string, note: string | undefined): HTMLElement {
  const line = el('p', { role: 'alert', class: 'editor-error', 'data-testid': testid, hidden: '' });
  if (note) show(line, note);
  return line;
}

// Runs a change from a control, the control disabled and the line of the last failure hidden meanwhile.
async function run(button: HTMLButtonElement, error: HTMLElement, change: () => Promise<Change>): Promise<Change> {
  button.disabled = true;
  error.hidden = true;
  const outcome = await change();
  button.disabled = false;
  return outcome;
}

// After an approval or Back to draft: done reads the edition again; a refusal or failure shows its message and keeps
// the screen, with whatever is typed.
function afterCall(outcome: Change, ctx: EditionContext, error: HTMLElement): void {
  if (outcome.ok) ctx.reload();
  else show(error, outcome.message);
}

// The line of a failed reorder or removal by its cause: at the network WRITE_UNREACHED; a refusal, the server's own
// message followed by STORED_NOW; an update or delete that changed no row, NOT_COMPLETED. Never the message of a
// single save that says nothing was changed, as earlier writes of a reorder may have reached the store.
const FAILURE_NOTES: Record<Failure, (message: string) => string> = {
  network: () => WRITE_UNREACHED,
  refused: (message) => `${message} ${STORED_NOW}`,
  'no-row': () => NOT_COMPLETED,
};

function failureNote(outcome: { message: string; cause: Failure }): string {
  return FAILURE_NOTES[outcome.cause](outcome.message);
}

// After a reorder or a removal: done reads the edition again; any failure, a network failure included, reads it again
// with the line of failureNote, so the screen shows what the store holds; when that read fails too, the page shows
// ORDER_UNCONFIRMED in place of an order it cannot confirm.
function afterChange(outcome: Change, ctx: EditionContext): void {
  if (outcome.ok) ctx.reload();
  else ctx.reload(failureNote(outcome), ORDER_UNCONFIRMED);
}

function stateLine(state: DayState): HTMLElement {
  const [strong, rest] = STATE_TEXT[state];
  return el(
    'div',
    { class: `editor-state ${STATE_CLASS[state]}` },
    el('p', { class: 'font-bold', 'data-testid': 'editor-edition-state' }, strong),
    el('p', {}, rest),
  );
}

function tickerLines(lines: string[]): HTMLElement[] {
  if (lines.length === 0) return [el('p', { class: 'text-muted-foreground' }, 'No ticker lines.')];
  return lines.map((line) => marked(line, 'editor-ticker-line'));
}

// The ticker: its lines, and where editable Edit, which opens one field per line and one for a new line, each with the
// text tools above it; Save keeps the lines that are not blank.
function tickerBlock(edition: EditorEdition, editable: boolean, ctx: EditionContext, error: HTMLElement): HTMLElement {
  const block = el('div', { class: 'editor-ticker', 'data-testid': 'editor-ticker' });
  const draw = (): void => {
    const edit = editable ? [el('div', { class: 'editor-row' }, control('Edit', 'editor-ticker-edit', open))] : [];
    block.replaceChildren(...tickerLines(edition.ticker), ...edit);
  };
  const open = (): void => {
    const fields = [...edition.ticker, ''].map((line, index) => field(line, 'editor-ticker-line', `Ticker line ${index + 1}`));
    const save = control('Save', 'editor-ticker-save', async () => {
      const lines = fields.map((area) => area.value.trim()).filter((line) => line !== '');
      const outcome = await run(save, error, () => saveTicker(ctx.client, edition.id, lines));
      if (!outcome.ok) return show(error, outcome.message);
      edition.ticker = lines;
      draw();
    });
    block.replaceChildren(...fields.flatMap((area) => [toolbar(area), area]), el('div', { class: 'editor-row' }, save, control('Cancel', 'editor-ticker-cancel', draw)));
  };
  draw();
  return block;
}

function storyHead(story: EditorStory): HTMLElement {
  const lead = story.position === 1 ? [el('span', { class: 'editor-lead', 'data-testid': 'editor-story-lead' }, 'Lead')] : [];
  return el(
    'div',
    { class: 'flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground' },
    el('span', { class: 'font-bold' }, String(story.position)),
    ...lead,
    el('span', { class: 'font-semibold', 'data-testid': 'editor-story-category' }, CATEGORY_NAMES[story.category] ?? story.category),
    '·',
    el('span', { 'data-testid': 'editor-story-source' }, story.source_name),
  );
}

const TEXTS: [keyof StoryText, string, string][] = [
  ['what_happened', 'What happened', 'editor-story-what'],
  ['why_it_matters', 'Why it matters', 'editor-story-why'],
  ['your_move', 'Your move', 'editor-story-move'],
];

function label(text: string): HTMLElement {
  return el('p', { class: 'text-[13px] font-bold text-muted-foreground' }, text);
}

// A section heading of the editor (Ticker, Stories), at the page's side margin.
function heading(text: string): HTMLElement {
  return el('p', { class: 'px-4 pt-2.5 text-[13px] font-bold text-muted-foreground' }, text);
}

function original(story: EditorStory): HTMLElement {
  return el('a', { class: 'editor-original', href: story.original_url, target: '_blank', rel: 'noopener', 'data-testid': 'editor-story-original' }, 'Original');
}

// The new order with story moved to index.
function moved(stories: EditorStory[], story: EditorStory, index: number): EditorStory[] {
  const rest = stories.filter((candidate) => candidate !== story);
  return [...rest.slice(0, index), story, ...rest.slice(index)];
}

// The controls of a closed story: Edit, Make lead and Up where it is not first already, Remove.
function storyControls(story: EditorStory, edition: EditorEdition, ctx: EditionContext, error: HTMLElement, open: () => void): HTMLElement {
  const index = edition.stories.indexOf(story);
  const changing = (label: string, testid: string, change: () => Promise<Change>): HTMLButtonElement => {
    const button = control(label, testid, async () => afterChange(await run(button, error, change), ctx));
    return button;
  };
  const order = (to: number) => () => reorder(ctx.client, edition.stories, moved(edition.stories, story, to));
  const controls = [control('Edit', 'editor-story-edit', open)];
  if (story.position !== 1) controls.push(changing('Make lead', 'editor-story-make-lead', order(0)));
  if (index > 0) controls.push(changing('Up', 'editor-story-up', order(index - 1)));
  controls.push(changing('Remove', 'editor-story-remove', () => removeStory(ctx.client, story.id)));
  return el('div', { class: 'editor-row' }, ...controls);
}

// A closed story: every field as text, its link, and where editable its controls.
function closedStory(story: EditorStory, edition: EditorEdition, editable: boolean, ctx: EditionContext, error: HTMLElement, open: () => void): HTMLElement[] {
  const texts = TEXTS.flatMap(([key, name, testid]) => [label(name), marked(story[key], testid)]);
  const controls = editable ? [storyControls(story, edition, ctx, error, open)] : [];
  return [storyHead(story), el('p', { class: 'editor-title', 'data-testid': 'editor-story-title' }, story.title), ...texts, el('div', { class: 'editor-row' }, original(story)), ...controls];
}

// An open story: a field for each text, Save and Cancel; a refused save shows the server's message beside the story
// and keeps the fields as typed.
function openStory(story: EditorStory, client: SupabaseClient, close: () => void): HTMLElement[] {
  const fields = TEXTS.map(([key, name, testid]) => [key, name, field(story[key], testid, name)] as const);
  const error = errorLine('editor-story-error', undefined);
  const save = control('Save', 'editor-story-save', async () => {
    const texts = Object.fromEntries(fields.map(([key, , area]) => [key, area.value])) as StoryText;
    const outcome = await run(save, error, () => saveStory(client, story.id, texts));
    if (!outcome.ok) return show(error, outcome.message);
    Object.assign(story, texts);
    close();
  });
  const inputs = fields.flatMap(([, name, area]) => [label(name), toolbar(area), area]);
  return [storyHead(story), el('p', { class: 'editor-title', 'data-testid': 'editor-story-title' }, story.title), ...inputs, error, el('div', { class: 'editor-row' }, save, control('Cancel', 'editor-story-cancel', close), original(story))];
}

function storyBlock(story: EditorStory, edition: EditorEdition, editable: boolean, ctx: EditionContext, error: HTMLElement): HTMLElement {
  const block = el('article', { class: 'editor-story', 'data-testid': 'editor-story', 'data-position': String(story.position) });
  const draw = (): void => block.replaceChildren(...closedStory(story, edition, editable, ctx, error, open));
  const open = (): void => block.replaceChildren(...openStory(story, ctx.client, draw));
  draw();
  return block;
}

function barButton(text: string, testid: string, kind: string, change: () => Promise<Change>, ctx: EditionContext, error: HTMLElement): HTMLButtonElement {
  const button = el('button', { type: 'button', class: kind, 'data-testid': testid }, text);
  button.addEventListener('click', async () => afterCall(await run(button, error, change), ctx, error));
  return button;
}

// The control of the bar: Approve on a draft, Back to draft on an approved edition before the publish hour, none once published.
function barControl(state: DayState, edition: EditorEdition, ctx: EditionContext, error: HTMLElement): HTMLButtonElement[] {
  if (state === 'Published') return [];
  if (edition.status === 'draft') return [barButton('Approve', 'editor-approve', 'editor-approve', () => approve(ctx.client, edition.id), ctx, error)];
  return [barButton('Back to draft', 'editor-back-to-draft', 'editor-secondary', () => backToDraft(ctx.client, edition.id), ctx, error)];
}

// The editor of the date; note is the line of a failure the reload was asked with.
export function editionView(ctx: EditionContext, note?: string): HTMLElement {
  const state = dayState(ctx.date, ctx.edition, ctx.next, ctx.now);
  const error = errorLine('editor-approve-error', note);
  const section = el('section', { class: 'flex flex-col pb-4', 'data-testid': 'editor-edition', 'data-state': state }, error, stateLine(state));
  const edition = ctx.edition;
  if (!edition) {
    section.append(el('p', { class: 'editor-empty', 'data-testid': 'editor-empty' }, ctx.date === ctx.next ? NEXT_EMPTY : OTHER_EMPTY));
    return section;
  }
  const editable = true; // every edition can be corrected (priitkustala/ai-news#304 added scope, Decisions row 2125)
  const stories = edition.stories.map((story) => storyBlock(story, edition, editable, ctx, error));
  const bar = barControl(state, edition, ctx, error);
  section.append(heading('Ticker'), tickerBlock(edition, editable, ctx, error), heading('Stories, in edition order'), ...stories);
  if (bar.length > 0) section.append(el('div', { class: 'editor-bar' }, ...bar));
  return section;
}
