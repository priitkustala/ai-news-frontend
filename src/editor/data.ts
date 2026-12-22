// The reads and writes of the editor page (priitkustala/ai-news#303, DDB-3): the editions and their stories of the
// dates of the day list, and the owner's changes of a draft, all through the client src/app.ts passes in, so every
// write goes out as the signed-in owner's session over the data interface (the policies and calls of DDB-1, migration
// 0025 of ai-news-backend). Every row passes one schema that refuses a missing column by its name (code-quality
// rule 1), and every read and change returns its outcome, a refusal with the server's own message (rule 3).
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';

export interface EditorStory {
  id: string;
  position: number;
  title: string;
  category: string;
  what_happened: string;
  why_it_matters: string;
  your_move: string;
  source_name: string;
  original_url: string;
}

export type EditionStatus = 'draft' | 'approved';

export interface EditorEdition {
  id: string;
  date: string;
  status: EditionStatus;
  ticker: string[];
  stories: EditorStory[];
}

// Why a change failed: no answer from the data service (network), a refusal with the server's own message (refused),
// or an update or delete the store answered with no row (no-row).
export type Failure = 'network' | 'refused' | 'no-row';

// The outcome of a change: done, or failed with the message a single save (a story's texts, the ticker) shows and
// keeps the screen with, and its cause. A reorder or a removal, whose earlier writes may have reached the store,
// reads the edition again and shows the line of its cause instead (edition.ts, afterChange), never that message.
export type Change = { ok: true } | { ok: false; message: string; cause: Failure };

// The texts of a story the editor corrects.
export type StoryText = Pick<EditorStory, 'what_happened' | 'why_it_matters' | 'your_move'>;

export const NETWORK_FAILURE = 'The data service could not be reached, so nothing was changed. Try again.';
// The line of a reorder or a removal that failed at the network, shown above what the read after it found stored.
export const WRITE_UNREACHED = 'The data service could not be reached while the change was saved. The page shows what is stored now.';
// The line shown in place of the edition when the read after a failed reorder or removal fails too.
export const ORDER_UNCONFIRMED = 'The order could not be confirmed because the data service could not be reached. Reload the page.';
// The sentence that follows the server's own message of a refused reorder or removal, above what the read after it
// found stored.
export const STORED_NOW = 'The page shows what is stored now.';
// The line of a reorder or a removal that ended on an update or delete the store answered with no row: the policies
// let the owner change a draft only, and the story may be gone; earlier writes of a reorder may have reached the store.
export const NOT_COMPLETED = `The change was not completed: a story could not be changed, because only a draft can be changed, and only by the owner, or the story is no longer there. ${STORED_NOW}`;
// The message of a single save the store answered with no row: the policies let the owner change a draft only.
const NOTHING_CHANGED = 'Nothing was changed: only a draft can be changed, and only by the owner.';

const STORY_COLUMNS = 'id,edition_id,position,title,category,what_happened,why_it_matters,your_move,source_name,original_url';

// The kinds of column the two schemas below check.
type Kind = 'text' | 'number' | 'lines' | 'status';

const FITS: Record<Kind, (value: unknown) => boolean> = {
  text: (value) => typeof value === 'string',
  number: (value) => typeof value === 'number',
  lines: (value) => Array.isArray(value) && value.every((line) => typeof line === 'string'),
  status: (value) => value === 'draft' || value === 'approved',
};

// The one schema of an editions row and of an edition_stories row: every column the editor draws is required.
const EDITION_SCHEMA: Record<string, Kind> = { id: 'text', edition_date: 'text', status: 'status', ticker_lines: 'lines' };
const STORY_SCHEMA: Record<string, Kind> = {
  id: 'text',
  edition_id: 'text',
  position: 'number',
  title: 'text',
  category: 'text',
  what_happened: 'text',
  why_it_matters: 'text',
  your_move: 'text',
  source_name: 'text',
  original_url: 'text',
};

// The first column of the schema a row lacks or holds in another form, or null when the row fits.
function misfit(row: unknown, schema: Record<string, Kind>): string | null {
  if (typeof row !== 'object' || row === null) return 'any column';
  const fields = row as Record<string, unknown>;
  const column = Object.entries(schema).find(([name, kind]) => !FITS[kind](fields[name]));
  return column ? column[0] : null;
}

// The outcome of a read: the editions, or the message of a refused read or of a row that breaks its schema (rule 1,
// named by its column), returned as the changes below return theirs.
export type Read = { ok: true; editions: EditorEdition[] } | { ok: false; message: string };

function unread(message: string): Read {
  console.error('editor read failed', message);
  return { ok: false, message };
}

// The rows of a read that fit the schema, or the message of the first row that does not.
function fitting(rows: unknown[], relation: string, schema: Record<string, Kind>): Record<string, unknown>[] | string {
  const broken = rows.map((row) => misfit(row, schema)).find((column) => column !== null);
  return broken ? `${relation} row without ${broken}` : (rows as Record<string, unknown>[]);
}

function toEdition(row: Record<string, unknown>): EditorEdition {
  return { id: row.id as string, date: row.edition_date as string, status: row.status as EditionStatus, ticker: row.ticker_lines as string[], stories: [] };
}

// The stories of the rows put into their editions, in the position order of the read.
function attach(editions: EditorEdition[], rows: Record<string, unknown>[]): EditorEdition[] {
  for (const { edition_id, ...story } of rows) editions.find((edition) => edition.id === edition_id)?.stories.push(story as unknown as EditorStory);
  return editions;
}

// The editions of the dates, each with its stories in position order. Neither read is retried (supabase-js retries a
// failed GET for about 7 seconds), so that a failure shows at once.
export async function readEditions(client: SupabaseClient, dates: string[]): Promise<Read> {
  const editions = await client.from('editions').select('id,edition_date,status,ticker_lines').in('edition_date', dates).retry(false);
  if (editions.error) return unread(`the editions could not be read: ${editions.error.message}`);
  const rows = fitting(editions.data as unknown[], 'editions', EDITION_SCHEMA);
  if (typeof rows === 'string') return unread(rows);
  if (rows.length === 0) return { ok: true, editions: [] };
  const parsed = rows.map(toEdition);
  const stories = await client.from('edition_stories').select(STORY_COLUMNS).in('edition_id', parsed.map((edition) => edition.id)).order('position', { ascending: true }).retry(false);
  if (stories.error) return unread(`the edition stories could not be read: ${stories.error.message}`);
  const storyRows = fitting(stories.data as unknown[], 'edition_stories', STORY_SCHEMA);
  if (typeof storyRows === 'string') return unread(storyRows);
  return { ok: true, editions: attach(parsed, storyRows) };
}

// A refusal with the server's message, or the network line for an answer that never came (status 0); the cause of a
// network failure is logged, as its message is not shown.
function refusal(error: PostgrestError, answer: number): Change {
  if (answer !== 0) return { ok: false, message: error.message, cause: 'refused' };
  console.error('editor change failed', error.message);
  return { ok: false, message: NETWORK_FAILURE, cause: 'network' };
}

// The outcome of an update or delete that returns the rows it changed: one row is done, none is a no-row failure.
function changed(answer: { error: PostgrestError | null; status: number; data: unknown[] | null }): Change {
  if (answer.error) return refusal(answer.error, answer.status);
  return answer.data && answer.data.length > 0 ? { ok: true } : { ok: false, message: NOTHING_CHANGED, cause: 'no-row' };
}

async function updateStory(client: SupabaseClient, id: string, fields: Partial<EditorStory>): Promise<Change> {
  return changed(await client.from('edition_stories').update(fields).eq('id', id).select('id'));
}

// Saves the corrected texts of a story.
export function saveStory(client: SupabaseClient, id: string, fields: StoryText): Promise<Change> {
  return updateStory(client, id, fields);
}

// Removes a story from its draft.
export async function removeStory(client: SupabaseClient, id: string): Promise<Change> {
  return changed(await client.from('edition_stories').delete().eq('id', id).select('id'));
}

// Saves the ticker lines of a draft.
export async function saveTicker(client: SupabaseClient, editionId: string, ticker: string[]): Promise<Change> {
  return changed(await client.from('editions').update({ ticker_lines: ticker }).eq('id', editionId).select('id'));
}

// Writes the order of the stories given (D-3 of the settlement): every story whose position changes is first parked
// above the highest position, then given its final one, so the unique key of edition and position is never hit. It
// stops at the first failure (at the network, a refusal, or an update that changed no row) and returns it, when
// earlier updates may already be stored; the caller then reads the edition again.
export async function reorder(client: SupabaseClient, stories: EditorStory[], order: EditorStory[]): Promise<Change> {
  const moved = order.map((story, index) => ({ story, position: index + 1 })).filter(({ story, position }) => story.position !== position);
  const top = Math.max(...stories.map((story) => story.position));
  const steps = [...moved.map(({ story }, index) => ({ id: story.id, position: top + 1 + index })), ...moved.map(({ story, position }) => ({ id: story.id, position }))];
  for (const step of steps) {
    const outcome = await updateStory(client, step.id, { position: step.position });
    if (!outcome.ok) return outcome;
  }
  return { ok: true };
}

async function call(client: SupabaseClient, name: 'approve_edition' | 'edition_back_to_draft', editionId: string): Promise<Change> {
  const answer = await client.rpc(name, { edition_id: editionId });
  return answer.error ? refusal(answer.error, answer.status) : { ok: true };
}

// Approves a draft by the call approve_edition, which refuses an incomplete or too long edition with its message.
export function approve(client: SupabaseClient, editionId: string): Promise<Change> {
  return call(client, 'approve_edition', editionId);
}

// Takes an approved edition back to draft by the call edition_back_to_draft.
export function backToDraft(client: SupabaseClient, editionId: string): Promise<Change> {
  return call(client, 'edition_back_to_draft', editionId);
}
