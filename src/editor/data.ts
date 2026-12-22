// The reads and writes of the editor page (priitkustala/ai-news#303, DDB-3): the editions and their stories of the
// dates of the day list, and the owner's changes of a draft, all through the client src/app.ts passes in, so every
// write goes out as the signed-in owner's session over the data interface (the policies and calls of DDB-1, migration
// 0025 of ai-news-backend). Every row passes one schema that refuses a missing column by its name (code-quality
// rule 1), and every refusal comes back with the server's own message (rule 3).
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

// The outcome of a change: done, or refused with the message to show; network tells a failure that never reached
// the data service, which changes nothing on the screen.
export type Change = { ok: true } | { ok: false; message: string; network: boolean };

// The texts of a story the editor corrects.
export type StoryText = Pick<EditorStory, 'what_happened' | 'why_it_matters' | 'your_move'>;

export const NETWORK_FAILURE = 'The data service could not be reached, so nothing was changed. Try again.';
// An update the store answered with no row: the policies let the owner change a draft only.
const NOTHING_CHANGED = 'Nothing was changed: only a draft can be changed, and only by the owner.';

const STORY_COLUMNS = 'id,edition_id,position,title,category,what_happened,why_it_matters,your_move,source_name,original_url';

function record(row: unknown, relation: string): Record<string, unknown> {
  if (typeof row !== 'object' || row === null) throw new Error(`${relation} row is not an object`);
  return row as Record<string, unknown>;
}

function text(row: Record<string, unknown>, relation: string, column: string): string {
  const value = row[column];
  if (typeof value !== 'string') throw new Error(`${relation} row without ${column}`);
  return value;
}

function status(row: Record<string, unknown>): EditionStatus {
  const value = row.status;
  if (value !== 'draft' && value !== 'approved') throw new Error('editions row without status draft or approved');
  return value;
}

function lines(row: Record<string, unknown>): string[] {
  const value = row.ticker_lines;
  if (!Array.isArray(value) || !value.every((line) => typeof line === 'string')) throw new Error('editions row without ticker_lines');
  return value as string[];
}

// The one schema of an edition_stories row, with the edition it belongs to.
function parseStory(row: unknown): EditorStory & { edition_id: string } {
  const fields = record(row, 'edition_stories');
  if (typeof fields.position !== 'number') throw new Error('edition_stories row without position');
  const column = (name: string) => text(fields, 'edition_stories', name);
  return {
    id: column('id'),
    edition_id: column('edition_id'),
    position: fields.position,
    title: column('title'),
    category: column('category'),
    what_happened: column('what_happened'),
    why_it_matters: column('why_it_matters'),
    your_move: column('your_move'),
    source_name: column('source_name'),
    original_url: column('original_url'),
  };
}

// The one schema of an editions row; its stories are added by readEditions.
function parseEdition(row: unknown): EditorEdition {
  const fields = record(row, 'editions');
  return { id: text(fields, 'editions', 'id'), date: text(fields, 'editions', 'edition_date'), status: status(fields), ticker: lines(fields), stories: [] };
}

function failed(what: string, cause: PostgrestError): Error {
  return new Error(`${what}: ${cause.message}`, { cause });
}

// The editions of the dates, each with its stories in position order. Neither read is retried (supabase-js retries a
// failed GET for about 7 seconds), so that a failure shows at once; a failure throws with its cause.
export async function readEditions(client: SupabaseClient, dates: string[]): Promise<EditorEdition[]> {
  const editions = await client.from('editions').select('id,edition_date,status,ticker_lines').in('edition_date', dates).retry(false);
  if (editions.error) throw failed('the editions could not be read', editions.error);
  const parsed = (editions.data as unknown[]).map(parseEdition);
  if (parsed.length === 0) return parsed;
  const stories = await client.from('edition_stories').select(STORY_COLUMNS).in('edition_id', parsed.map((edition) => edition.id)).order('position', { ascending: true }).retry(false);
  if (stories.error) throw failed('the edition stories could not be read', stories.error);
  for (const { edition_id, ...story } of (stories.data as unknown[]).map(parseStory)) {
    parsed.find((edition) => edition.id === edition_id)?.stories.push(story);
  }
  return parsed;
}

// A refusal with the server's message, or the network line for an answer that never came (status 0); the cause of a
// network failure is logged, as its message is not shown.
function refusal(error: PostgrestError, answer: number): Change {
  if (answer !== 0) return { ok: false, message: error.message, network: false };
  console.error('editor change failed', error.message);
  return { ok: false, message: NETWORK_FAILURE, network: true };
}

// The outcome of an update or delete that returns the rows it changed: one row is done, none is refused.
function changed(answer: { error: PostgrestError | null; status: number; data: unknown[] | null }): Change {
  if (answer.error) return refusal(answer.error, answer.status);
  return answer.data && answer.data.length > 0 ? { ok: true } : { ok: false, message: NOTHING_CHANGED, network: false };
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
// stops at the first refusal; the caller then reads the edition again.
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
