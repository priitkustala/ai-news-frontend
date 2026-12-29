// The reading of the Briefing tab (priitkustala/ai-news#214, ED-2): the newest published Radarnik edition from
// the view edition_published of ai-news-backend (migration 0019, priitkustala/ai-news#213), which shows only
// approved editions whose publish time (publish_time of the settings row, in its time_zone) has passed; the app's own
// copy of those settings is src/settings.ts (priitkustala/ai-news#304, Decisions row 2345). Every row passes one schema,
// parseEditionRow, which refuses a row missing a required column and names it (code-quality rule 1). A successful
// read is kept on the device (src/offline); a failed one chooses offline or error as the feed's first read does
// (src/feed/data.ts, S-19), with the kept copy. Each story holds its three parts What happened, Why it matters and Your
// move (priitkustala/ai-news#304, owner corrections OC-1), each required as text.
import type { SupabaseClient } from '@supabase/supabase-js';
import { editionCopy, reachable, saveEdition, setMode, type Mode } from '../offline/index.js';

export interface EditionStory {
  position: number;
  title: string;
  category: string;
  what_happened: string;
  why_it_matters: string;
  your_move: string;
  source_name: string;
  original_url: string;
}

export interface Edition {
  id: string;
  date: string;
  ticker: string[];
  stories: EditionStory[];
}

interface EditionRow extends EditionStory {
  edition_id: string;
  edition_date: string;
  ticker_lines: string[];
}

const COLUMNS = 'edition_id,edition_date,ticker_lines,position,title,category,what_happened,why_it_matters,your_move,source_name,original_url';

function text(row: Record<string, unknown>, column: string): string {
  const value = row[column];
  if (typeof value !== 'string') throw new Error(`edition_published row without ${column}`);
  return value;
}

function record(row: unknown): Record<string, unknown> {
  if (typeof row !== 'object' || row === null) throw new Error('edition_published row is not an object');
  return row as Record<string, unknown>;
}

// The one schema of an edition_published row: every column the screen draws is required.
export function parseEditionRow(row: unknown): EditionRow {
  const fields = record(row);
  const ticker = fields.ticker_lines;
  if (!Array.isArray(ticker) || !ticker.every((line) => typeof line === 'string')) throw new Error('edition_published row without ticker_lines');
  if (typeof fields.position !== 'number') throw new Error('edition_published row without position');
  return {
    edition_id: text(fields, 'edition_id'),
    edition_date: text(fields, 'edition_date'),
    ticker_lines: ticker as string[],
    position: fields.position,
    title: text(fields, 'title'),
    category: text(fields, 'category'),
    what_happened: text(fields, 'what_happened'),
    why_it_matters: text(fields, 'why_it_matters'),
    your_move: text(fields, 'your_move'),
    source_name: text(fields, 'source_name'),
    original_url: text(fields, 'original_url'),
  };
}

function failed(what: string, cause: { message: string }): Error {
  return new Error(`${what}: ${cause.message}`, { cause });
}

// The newest published edition, or null when none is published. Two reads, neither retried (supabase-js
// retries a failed GET for about 7 seconds), so that a failure shows at once: the newest edition_date, then
// that date's rows in position order.
export async function readEdition(client: SupabaseClient): Promise<Edition | null> {
  const newest = await client.from('edition_published').select('edition_date').order('edition_date', { ascending: false }).limit(1).retry(false);
  if (newest.error) throw failed('the newest edition could not be read', newest.error);
  const [latest] = newest.data as unknown[];
  if (latest === undefined) return null;
  const date = text(record(latest), 'edition_date');
  const rows = await client.from('edition_published').select(COLUMNS).eq('edition_date', date).order('position', { ascending: true }).retry(false);
  if (rows.error) throw failed('the edition could not be read', rows.error);
  const parsed = (rows.data as unknown[]).map(parseEditionRow);
  if (parsed.length === 0) return null;
  const stories = parsed.map(({ position, title, category, what_happened, why_it_matters, your_move, source_name, original_url }) => ({ position, title, category, what_happened, why_it_matters, your_move, source_name, original_url }));
  return { id: parsed[0].edition_id, date, ticker: parsed[0].ticker_lines, stories };
}

// What the panel draws: the state (online, offline or error) and the edition, fresh or kept (null: none).
export interface BriefingResult {
  state: Mode;
  edition: Edition | null;
}

// A fresh edition is kept on the device and drawn online.
function fresh(edition: Edition | null): BriefingResult {
  if (edition) saveEdition(edition);
  setMode('online');
  return { state: 'online', edition };
}

// A failed read logs its cause and asks whether the app's own origin answers (S-19): no answer is offline, an
// answer is error, either with the kept copy.
async function kept(error: unknown): Promise<BriefingResult> {
  console.error('edition read failed', error instanceof Error ? error.message : String(error));
  const state = (await reachable()) ? 'error' : 'offline';
  setMode(state);
  return { state, edition: editionCopy() };
}

// One read of the tab: the fresh edition, or the kept one after a failure.
export function briefingRead(client: SupabaseClient): Promise<BriefingResult> {
  return readEdition(client).then(fresh, kept);
}
