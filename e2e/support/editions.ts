// The Given of the editor scenarios of priitkustala/ai-news#303 (DDB-3): the editions of the seed radarnik-edition
// changed as the signed-in owner through the data interface, with the local publishable key and the owner's session
// as support/data.ts uses them, never the database. Every read goes through expectRows (code-quality rules 1 and 4),
// and every write must change exactly the rows it names, so a refused or empty write fails the set-up.
// The seed (radarnik-edition) resets every edition: an approved edition for tomorrow (three stories, one ticker
// line), an approved edition for yesterday, a draft for the day before yesterday (two stories) and none today, all
// by the date in time_zone of the settings row (support/edition-settings.ts, priitkustala/ai-news#304).
import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { dataUrl, expectRows, readRelation, type Row } from './data';
import { readEditionSettings, useEditionSettings, zoneDate } from './edition-settings';
import { requireEnv } from './env';

// The date of now in time_zone of the settings row, moved by days (1 is tomorrow, the next date the daily job drafts),
// as YYYY-MM-DD. The name is kept from #303, when the zone was fixed in the code, so that its callers do not change; the
// zone is read from the row at each call, after the seed of the scenario has set the run clock (priitkustala/ai-news#304).
export function tallinnDate(days: number): string {
  return zoneDate(readEditionSettings(), days);
}

// The next date: the date of tomorrow in time_zone of the settings row.
export function nextDate(): string {
  return tallinnDate(1);
}

// The words a reader sees by the rule A-2 of the item (the rule approve_edition counts by): the runs of non-space
// characters of every ticker line and of each story's title and What happened.
export function wordsOf(text: string): number {
  return text.split(/\s+/).filter((word) => word !== '').length;
}

export interface Owner {
  request: APIRequestContext;
  token: string;
}

function headers(owner: Owner, prefer?: string): Record<string, string> {
  const key = requireEnv('E2E_PUBLISHABLE_KEY', 'the local publishable key of the local Supabase interface');
  return { apikey: key, Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) };
}

// The owner's read of every edition.
export async function ownerEditions(owner: Owner): Promise<Row[]> {
  return expectRows(await readRelation(owner.request, 'editions', owner.token), 'the owner read of editions');
}

// The owner's read of the edition of a date; the set-up fails when the date has none.
export async function editionOf(owner: Owner, date: string): Promise<Row> {
  const rows = (await ownerEditions(owner)).filter((row) => row.edition_date === date);
  expect(rows, `the owner read of editions holds one edition of ${date}`).toHaveLength(1);
  return rows[0];
}

// The owner's read of the stories of the edition of a date, in position order; never empty.
export async function storiesOf(owner: Owner, date: string): Promise<Row[]> {
  const edition = await editionOf(owner, date);
  const rows = expectRows(await readRelation(owner.request, 'edition_stories', owner.token), 'the owner read of edition_stories');
  const stories = rows.filter((row) => row.edition_id === edition.id).sort((a, b) => Number(a.position) - Number(b.position));
  expect(stories.length, `the edition of ${date} holds stories`).toBeGreaterThan(0);
  return stories;
}

// The approved edition of a date back to draft, by the call edition_back_to_draft.
export async function toDraft(owner: Owner, date: string): Promise<void> {
  const edition = await editionOf(owner, date);
  const response = await owner.request.post(`${dataUrl()}/rpc/edition_back_to_draft`, { headers: headers(owner), data: { edition_id: edition.id } });
  expect(response.status(), `edition_back_to_draft of ${date}: ${await response.text()}`).toBeLessThan(300);
  expect((await editionOf(owner, date)).status, `the edition of ${date} is a draft`).toBe('draft');
}

// The draft of a date approved by the call approve_edition (priitkustala/ai-news#304): a refusal fails the set-up with
// the server's message, and the owner's read must then show the edition approved.
export async function approveEdition(owner: Owner, date: string): Promise<void> {
  const edition = await editionOf(owner, date);
  const response = await owner.request.post(`${dataUrl()}/rpc/approve_edition`, { headers: headers(owner), data: { edition_id: edition.id } });
  if (response.status() >= 300) {
    throw new Error(`approve_edition of ${date} was refused (${response.status()}): ${await response.text()}`);
  }
  expect((await editionOf(owner, date)).status, `the edition of ${date} is approved`).toBe('approved');
}

async function storyAt(owner: Owner, date: string, position: number): Promise<Row> {
  const story = (await storiesOf(owner, date)).find((row) => row.position === position);
  expect(story, `the edition of ${date} holds a story at position ${position}`).toBeDefined();
  return story!;
}

// Writes fields of the story at a position of the draft of a date; exactly that story must change.
export async function patchStory(owner: Owner, date: string, position: number, fields: Record<string, string>): Promise<void> {
  const story = await storyAt(owner, date, position);
  const response = await owner.request.patch(`${dataUrl()}/edition_stories?id=eq.${story.id}`, { headers: headers(owner, 'return=representation'), data: fields });
  expect(response.status(), `the update of story ${position} of ${date}`).toBe(200);
  expect(await response.json(), `the update of story ${position} of ${date} changed one row`).toHaveLength(1);
}

// Removes the story at a position of the draft of a date; exactly that story must go.
export async function removeStory(owner: Owner, date: string, position: number): Promise<void> {
  const story = await storyAt(owner, date, position);
  const response = await owner.request.delete(`${dataUrl()}/edition_stories?id=eq.${story.id}`, { headers: headers(owner, 'return=representation') });
  expect(response.status(), `the removal of story ${position} of ${date}`).toBe(200);
  expect(await response.json(), `the removal of story ${position} of ${date} removed one row`).toHaveLength(1);
}

// The count of the edition of a date by the word rule, from the owner's reads.
export async function wordCount(owner: Owner, date: string): Promise<number> {
  const edition = await editionOf(owner, date);
  const ticker = edition.ticker_lines as string[];
  const stories = await storiesOf(owner, date);
  const texts = [...ticker, ...stories.flatMap((story) => [String(story.title), String(story.what_happened)])];
  return texts.reduce((sum, text) => sum + wordsOf(text), 0);
}

// Writes the What happened texts of the draft of a date so that its count by the word rule is exactly n: the ticker
// lines and titles stay, and the words left are shared out over the stories, each keeping at least one.
export async function setWords(owner: Owner, date: string, n: number): Promise<void> {
  const edition = await editionOf(owner, date);
  const stories = await storiesOf(owner, date);
  const fixed = [...(edition.ticker_lines as string[]), ...stories.map((story) => String(story.title))].reduce((sum, text) => sum + wordsOf(text), 0);
  const left = n - fixed;
  expect(left, `the ticker lines and titles of ${date} leave at least one word per story under ${n}`).toBeGreaterThanOrEqual(stories.length);
  const share = Math.floor(left / stories.length);
  for (const [index, story] of stories.entries()) {
    const words = index === 0 ? left - share * (stories.length - 1) : share;
    const text = Array.from({ length: words }, (_, word) => `word${word + 1}`).join(' ');
    await patchStory(owner, date, Number(story.position), { what_happened: text });
  }
  expect(await wordCount(owner, date), `the edition of ${date} counts ${n} words`).toBe(n);
}

// A seeded persona (owner or second-user) signed in to the client by the development sign-in command of
// E2E_APP_SIGNIN_COMMAND, its browser state saved to file, for a scenario that needs a persona other than the
// owner's fixture of support/session.ts.
export function signInPersona(persona: string, file: string): void {
  const template = requireEnv('E2E_APP_SIGNIN_COMMAND', 'the development sign-in of the client');
  const line = template.replace('{persona}', persona).replace('{file}', `"${file}"`);
  const result = spawnSync(line, { shell: true, encoding: 'utf8', timeout: 5 * 60 * 1000 });
  if (result.error || result.status !== 0) {
    throw new Error(`The development sign-in for ${persona} failed (exit ${result.status}): ${result.stderr}`, { cause: result.error });
  }
}

// The row of a date in the editor's day list (editor-day with data-date YYYY-MM-DD).
export function dayRow(page: Page, date: string): Locator {
  return page.getByTestId('editor-day').and(page.locator(`[data-date="${date}"]`));
}

// Opens the editor page at /#editor and the date by its row of the day list; returns the edition editor.
// The page runs with the four values of the settings row (useEditionSettings), given before its first navigation.
export async function openEditorDate(page: Page, date: string): Promise<Locator> {
  await useEditionSettings(page);
  await page.goto('/#editor');
  const day = dayRow(page, date);
  await expect(day, `first unmet step (303): the editor day list holds ${date}`).toBeVisible();
  await day.click();
  const edition = page.getByTestId('editor-edition');
  await expect(edition, `first unmet step (303): the edition editor of ${date}`).toBeVisible();
  return edition;
}

// The category names of the v1 design (design/ai-news-app/v1, Colours and contrast pairs), as the editor shows them.
export const CATEGORY_NAMES: Record<string, string> = {
  releases: 'Model and product releases',
  research: 'Research',
  policy: 'Regulation and policy',
  business: 'Business and developer tools',
  other: 'Other',
};
