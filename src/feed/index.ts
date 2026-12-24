// The feed screen of priitkustala/ai-news#45 (S-08): the headline feed read through the data
// interface with the owner's session (the feed, categories and ingestion_runs relations;
// owner-only policies of S-05), drawn after the approved artboards 01, 03 and 07
// (design/ai-news-app/v1). The page carries one last-updated element, from the last finished run,
// completed or partial (B-21, priitkustala/ai-news#221): its run date under the app bar, or, when that
// run ended more than a day ago (B-17), the Stale state above the items with its end time as its headline. Below it
// the category filter (priitkustala/ai-news-frontend#2, ./categories.ts, counts of the shown stories of
// the first read, priitkustala/ai-news#300): each tap reads the feed view again for that category, All for
// every row. While a read is open feed-list holds the loading state (artboard 02); a read with no row shows
// the Empty state (artboard 04), with the number of sources switched off when there are any (#300). Each feed-item keeps the approved order (OD-17 B, OD-19): the
// metadata line (source, category, time), the title, the card text where there is one (./card-text.ts,
// priitkustala/ai-news#210: the opening of the story page text, the digest or else the feed's own
// summary, never more than half of it), the image slot (S-09, ./image.ts: the picture or the owned placeholder by the source's
// image policy), then the link to the original. The title opens the item in the article view
// (priitkustala/ai-news-frontend#1, src/article). The Sources list (priitkustala/ai-news#299,
// ./source-filter.ts) leaves the stories of the switched-off sources out when the rows are drawn, online
// and from the kept copy alike; what is read and kept does not change. A successful first read is kept on the device
// (priitkustala/ai-news-frontend#4, S-19, src/offline); when the first read fails, the kept copy is
// drawn as a first read draws it, with the Offline banner (artboard 06) or the Error state and its
// Retry (artboard 05) between last-updated and the filter. Every stored text is set as a text
// node, never as markup (B-03). A Reddit row (priitkustala/ai-news#44, S-07) draws artboard 09:
// the community in place of the source, the poster and the from Reddit label in place of the
// summary, and the links to the Reddit post and the external page in place of the original.
// A visitor without a session reads the same feed (priitkustala/ai-news-frontend#44, S-21b), with no
// bookmark control on any item.
import type { SupabaseClient } from '@supabase/supabase-js';
import { bookmarkControl } from '../bookmarks/control.js';
import { el, icon } from '../dom.js';
import { cardText } from './card-text.js';
import { categoryFilter } from './categories.js';
import { shownRows, sourceFilter } from './source-filter.js';
import { isSourceOff } from './source-choice.js';
import { shownDate, shownDay, shownTime } from './format.js';
import { imageSlot } from './image.js';
import { announce } from '../status.js';
import { firstRead, readFeed, type FeedResult } from './data.js';
import { ERROR, errorState, OFFLINE_FEED, offlineBanner, retryButton, type FeedCopy } from '../offline/index.js';

export interface FeedRow {
  id: string;
  source_id: string;
  title: string;
  summary: string | null;
  source_name: string;
  category: string;
  canonical_url: string;
  image_url: string | null;
  image_policy: string | null;
  published_at: string;
  // The Reddit fields of the feed view (S-07); null on a row of a news feed.
  source_type: string | null;
  community: string | null;
  post_url: string | null;
  external_url: string | null;
  author_handle: string | null;
  // The stored digest of the item (DG-2, priitkustala/ai-news-frontend#56); null while it has none.
  digest: string | null;
}

const isReddit = (row: FeedRow) => row.source_type === 'reddit';

// The last finished run: the ingestion_runs row with status completed or partial and the latest ended_at
// (a row without ended_at never outranks one with it; run_date breaks a tie).
export interface CompletedRun {
  run_date: string;
  ended_at: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// The category's colour on the metadata line (artboard 01, classes ct-rel to ct-oth).
export const CATEGORY_TEXT: Record<string, string> = {
  releases: 'text-[#1F4FD1]',
  research: 'text-[#6B3FA0]',
  policy: 'text-[#0B6E5E]',
  business: 'text-[#A5470B]',
  other: 'text-[#4A5363]',
};

export const EXTERNAL = 'M14 4h6v6M20 4l-9 9M18 14v5H5V6h5';

// Only an http or https address becomes a link; anything else, an address that does not parse
// included, is no link at all.
export function webAddress(address: string): URL | null {
  const url = URL.canParse(address) ? new URL(address) : null;
  return url && (url.protocol === 'https:' || url.protocol === 'http:') ? url : null;
}

// A source of kind page gives a day and no time, so its items show the publication day only (artboard
// 10-feed-item-anthropic-mirror.html, "17 Oct 2026"). The mirror id stays as a second condition for the
// RSS-shaped mirror fixture of AC-09 and AC-28a (priitkustala/ai-news-frontend#62); every other source
// shows date and time.
const ANTHROPIC_MIRROR = 'anthropic-news-mirror';

function showsDayOnly(row: FeedRow): boolean {
  return row.source_type === 'page' || row.source_id === ANTHROPIC_MIRROR;
}

function metaLine(row: FeedRow, categoryName: string): HTMLElement {
  const shown = showsDayOnly(row) ? shownDay(row.published_at) : shownTime(row.published_at);
  const source = isReddit(row)
    ? el('span', { class: 'font-bold text-[#1A1C21]', 'data-testid': 'feed-item-community' }, `r/${row.community ?? ''}`)
    : el('span', { 'data-testid': 'feed-item-source' }, row.source_name);
  return el(
    'p',
    { class: 'text-[13px] text-muted-foreground' },
    source,
    ' · ',
    el('span', { class: `font-semibold ${CATEGORY_TEXT[row.category] ?? CATEGORY_TEXT.other}`, 'data-testid': 'feed-item-category' }, categoryName),
    ' · ',
    el('time', { datetime: row.published_at, 'data-testid': 'feed-item-time' }, shown),
  );
}

// A link out of the app: only an http or https address, in a new tab, with no opener or referrer.
// The text is the given words, or the address's host without www.
function outLink(address: string | null, testid: string, words?: string): HTMLElement | null {
  const url = address === null ? null : webAddress(address);
  if (address === null || !url) return null;
  return el(
    'a',
    {
      class: 'inline-flex min-h-8 min-w-11 items-center gap-1 self-start px-1.5 text-sm text-primary',
      href: address,
      target: '_blank',
      rel: 'noopener noreferrer',
      'data-testid': testid,
    },
    words ?? url.hostname.replace(/^www\./, ''),
    icon(16, EXTERNAL),
  );
}

// The links of an item's last row: the original, or for a Reddit row the post and the external page.
function links(row: FeedRow): HTMLElement[] {
  const shown = isReddit(row)
    ? [outLink(row.post_url, 'feed-item-post-link', 'Reddit post'), outLink(row.external_url, 'feed-item-external-link')]
    : [outLink(row.canonical_url, 'feed-item-original')];
  return shown.filter((node): node is HTMLElement => node !== null);
}

// The Reddit row's attribution (artboard 09): Posted by u/ and the poster's bare username where
// the row has one, then the from Reddit label.
function attribution(row: FeedRow): HTMLElement {
  return el(
    'p',
    { class: 'text-[13px] text-muted-foreground' },
    ...(row.author_handle ? ['Posted by u/', el('span', { 'data-testid': 'feed-item-author' }, row.author_handle), ' '] : []),
    el(
      'span',
      { class: 'inline-block rounded-[4px] bg-[#FFE6DA] px-1.5 text-xs font-bold text-[#8A2E00]', 'data-testid': 'feed-item-reddit-label' },
      'from Reddit',
    ),
  );
}

// The compact layout (artboard 01): the slot at the item's left in a 5.5rem column, the slot's own
// size-22 (88 px at the default text size), so that at a larger text size the slot never reaches
// into the text beside it (priitkustala/ai-news-frontend#89). Document order stays metadata,
// title, summary, slot, link.
function compactLayout(item: HTMLElement, text: HTMLElement[], slot: HTMLElement, link: HTMLElement | null): void {
  const rows = text.length + (link ? 1 : 0);
  item.className = 'grid min-h-28 grid-cols-[5.5rem_minmax(0,1fr)] content-start gap-x-3 gap-y-1 border-b border-[#E3E5E9] px-4 py-3';
  for (const node of [...text, ...(link ? [link] : [])]) node.classList.add('col-start-2');
  slot.classList.add('col-start-1', 'row-start-1', rows === 4 ? 'row-span-4' : 'row-span-3');
  item.replaceChildren(...text, slot, ...(link ? [link] : []));
}

// The picture layout (artboards 01 and 08): the picture the full card width between the
// summary and the link, the credit line of a licensed image under it.
function pictureLayout(item: HTMLElement, text: HTMLElement[], picture: HTMLElement, credit: HTMLElement | null, link: HTMLElement | null): void {
  item.className = 'flex min-h-28 flex-col gap-1.5 border-b border-[#E3E5E9] px-4 py-3';
  for (const node of [...text, ...(link ? [link] : [])]) node.classList.remove('col-start-2');
  item.replaceChildren(...text, picture, ...(credit ? [credit] : []), ...(link ? [link] : []));
}

// Opens an item in the article view; the shell decides how (src/app.ts).
export type OpenArticle = (row: FeedRow, categoryName: string) => void;

// The headline: a link that holds only the title's text and opens the article view.
function headline(row: FeedRow, categoryName: string, open: OpenArticle): HTMLElement {
  const link = el('a', { class: 'block min-h-6', href: '#article', 'data-testid': 'feed-item-title' }, row.title);
  link.addEventListener('click', (event) => {
    event.preventDefault();
    open(row, categoryName);
  });
  return el('h2', { class: 'text-[17px] font-bold leading-[1.3]' }, link);
}

// The card text of a news row (priitkustala/ai-news#210): the opening of the text its story page
// shows (src/article: the digest, else the feed's own summary); no paragraph when it is empty.
function cardParagraph(row: FeedRow): HTMLElement | null {
  const card = cardText(row.digest ?? row.summary ?? '');
  return card ? el('p', { class: 'text-base leading-[1.45]', 'data-testid': 'feed-item-summary' }, card) : null;
}

// One feed-item; the Bookmarks list draws its rows with it too (priitkustala/ai-news#51). The
// last row holds the link to the original (a Reddit row: the post and external links), then the
// bookmark control at the right (artboard 14), which a visitor's feed leaves out.
export function feedItem(row: FeedRow, categoryName: string, open: OpenArticle, bookmarkable = true): HTMLElement {
  const title = headline(row, categoryName, open);
  const summary = isReddit(row) ? attribution(row) : cardParagraph(row);
  const actions = el('div', { class: 'flex flex-wrap items-center gap-1' }, ...links(row), ...(bookmarkable ? [bookmarkControl(row)] : []));
  const text = [metaLine(row, categoryName), title, summary].filter((node): node is HTMLElement => node !== null);
  const item = el('article', { 'data-testid': 'feed-item' });
  // Compact until a picture has loaded (S-09): pending, placeholder and failed keep this layout.
  const slot = imageSlot(row, (picture, credit) => pictureLayout(item, text, picture, credit, actions));
  compactLayout(item, text, slot, actions);
  return item;
}

// The last-updated element: under the app bar while the last finished run, completed or partial, is
// less than a day old (artboard 01), inside the Stale state otherwise (artboard 07).
function lastUpdated(run: CompletedRun | null, now: number): HTMLElement {
  const completed = run?.ended_at ? Date.parse(run.ended_at) : NaN;
  if (run && run.ended_at && now - completed > DAY_MS) {
    return el(
      'div',
      { class: 'bg-[#FFF1C7] px-4 py-2.5 text-[15px] font-bold text-[#5C3F00]', 'data-testid': 'stale-state' },
      el('p', { 'data-testid': 'last-updated' }, `Last updated ${shownTime(run.ended_at)}`),
      el('p', { class: 'text-[13px] font-normal' }, "More than a day ago. These are not today's headlines."),
    );
  }
  return el(
    'p',
    { class: '-mt-1 px-4 pb-2 text-[13px] text-muted-foreground', 'data-testid': 'last-updated' },
    run ? `Updated ${shownDate(run.run_date)}` : 'Not updated yet',
  );
}

// The number of sources switched off among the sources of rows (the first read), each source once: the
// number the Sources button shows (./source-filter.ts; priitkustala/ai-news#300).
export function sourcesOffCount(rows: FeedRow[]): number {
  return new Set(rows.map((row) => row.source_name).filter(isSourceOff)).size;
}

// The Empty state's line of the sources switched off (priitkustala/ai-news#300); none while off is 0.
function sourcesOffLine(off: number): HTMLElement[] {
  if (off === 0) return [];
  const words = off === 1 ? '1 source is switched off.' : `${off} sources are switched off.`;
  return [el('p', { class: 'mt-[8px]', 'data-testid': 'empty-state-sources' }, words)];
}

// The Empty state (artboard 04): no row of the feed view for the selection; no error styling. With off
// sources switched off (1 or more) it says so in one more line (priitkustala/ai-news#300).
function emptyState(categoryName: string | null, off: number): HTMLElement {
  return el(
    'div',
    { class: 'px-[24px] py-[56px] text-center text-[15px] text-[#3D424C] lg:col-span-2', 'data-testid': 'empty-state' },
    el('p', { class: 'font-bold' }, categoryName === null ? 'Nothing new today.' : `Nothing new in ${categoryName} today.`),
    ...sourcesOffLine(off),
  );
}

// The loading state (artboard 02): a static ring, drawn with CSS borders and hidden from assistive
// technology, and the words, which carry the meaning (role status).
function loadingState(words: string): HTMLElement {
  return el(
    'div',
    { class: 'flex flex-col items-center gap-[12px] px-[16px] py-[56px] text-[15px] text-[#3D424C] lg:col-span-2', 'data-testid': 'loading', role: 'status' },
    el('div', { class: 'size-[36px] rotate-45 rounded-full border-[4px] border-[#D9DCE1] border-t-[#1F4FD1]', 'aria-hidden': 'true' }),
    el('span', {}, words),
  );
}

// The feed screen: the last-updated element (or the Stale state holding it), then push, the
// subscribe card or a notification note of S-15 where there is one (artboards 18 to 20), then the
// category filter, then feed-list with one feed-item per row of the feed view, in the view's order; a title opens
// its row with open. feed-list holds the loading state (aria-busy) until the first read answers.
// A chip reads the feed again for its category (All: every row), the loading state replacing the
// rows meanwhile; only the latest request draws, so a late answer never shows under another chip.
// A failed first read is Offline or Error (./data.ts). Either draws the kept copy, if there is
// one, under the banner or the Error state, and is announced once in the one status region
// (src/status.ts). A visitor's feed (guest) draws no bookmark control.
export function feedScreen(client: SupabaseClient, open: OpenArticle, push: HTMLElement | null, guest = false): HTMLElement {
  const list = el(
    'section',
    { class: 'flex flex-col lg:grid lg:grid-cols-2', 'aria-label': 'Headlines', 'aria-busy': 'true', 'data-testid': 'feed-list' },
    loadingState('Loading headlines…'),
  );
  const screen = el('div', { class: 'flex flex-1 flex-col' }, ...(push ? [push] : []), list);
  let names = new Map<string, string>();
  let latest = 0;
  // The last-updated element, the filters and the Offline banner or Error state now drawn.
  let drawn: HTMLElement[] = [];
  // The selection now drawn, null while a category read is open; a change of the source choice draws it again.
  let selection: { rows: FeedRow[]; categoryName: string | null } | null = null;
  // The rows of the first read drawn now (fresh or kept) and the recount of its category filter
  // (priitkustala/ai-news#300); both are built anew by every draw, and nothing is counted before the first.
  let firstRows: FeedRow[] = [];
  let recount = () => {};
  // The rows of a selection (categoryName null for All) whose sources are on, or the Empty state when there are none.
  const show = (rows: FeedRow[], categoryName: string | null) => {
    selection = { rows, categoryName };
    const kept = shownRows(rows);
    list.removeAttribute('aria-busy');
    if (kept.length === 0) {
      list.replaceChildren(emptyState(categoryName, sourcesOffCount(firstRows)));
      return;
    }
    list.replaceChildren(...kept.map((row) => feedItem(row, names.get(row.category) ?? row.category, open, !guest)));
  };
  // A change of the source choice: the counts again, then the selection again.
  const redraw = () => {
    recount();
    if (selection) show(selection.rows, selection.categoryName);
  };
  const failed = () => {
    list.removeAttribute('aria-busy');
    list.replaceChildren(el('p', { class: 'px-4 py-14 text-center text-muted-foreground lg:col-span-2' }, 'The headlines could not be loaded.'));
  };
  const select = (category: string | null, name: string) => {
    const request = ++latest;
    selection = null;
    list.setAttribute('aria-busy', 'true');
    list.replaceChildren(loadingState(category === null ? 'Loading headlines…' : `Loading ${name}…`));
    readFeed(client, category).then(
      (rows) => {
        if (request === latest) show(rows, category === null ? null : name);
      },
      () => {
        if (request === latest) failed();
      },
    );
  };
  // Draws a first read, fresh or kept, with the banner or Error state (state) after last-updated.
  // last-updated goes first and the filter next to the list it narrows, so push stays between
  // them whatever it has become meanwhile (removed, or replaced by the refused note). The Sources list
  // lists the sources of the first read's rows and stands under the category row; the category counts
  // count the same rows (priitkustala/ai-news#300).
  const draw = ({ rows, categories, run }: FeedCopy, state: HTMLElement | null) => {
    for (const node of drawn) node.remove();
    names = new Map(categories.map((category) => [category.id, category.name]));
    const updated = lastUpdated(run, Date.now());
    const sources = sourceFilter(rows, redraw);
    const filter = categoryFilter(categories, rows, select, sources.button);
    firstRows = rows;
    recount = filter.recount;
    screen.prepend(updated, ...(state ? [state] : []));
    list.before(filter.element, sources.panel);
    drawn = [updated, filter.element, sources.panel, ...(state ? [state] : [])];
    show(rows, null);
  };
  const retry = retryButton();
  const error = errorState(retry);
  // Draws a first read's result (./data.ts); null (answered after sign-out) draws nothing. A failed
  // first read: the kept copy under the state, or the state over the failure text.
  const drawRead = (result: FeedResult | null) => {
    if (!result) return;
    const { state, copy } = result;
    if (state === 'online') {
      if (copy) draw(copy, null);
      return;
    }
    const offline = state === 'offline';
    const shown = offline ? offlineBanner(OFFLINE_FEED) : error;
    if (copy) draw(copy, shown);
    else {
      for (const node of drawn) node.remove();
      screen.prepend(shown);
      drawn = [shown];
      failed();
    }
    announce(offline ? OFFLINE_FEED : ERROR);
  };
  // Retry runs the first read again in place; it is disabled while that read is open.
  retry.addEventListener('click', () => {
    if (retry.disabled) return;
    retry.disabled = true;
    firstRead(client, false).then(
      (result) => {
        drawRead(result);
        retry.disabled = false;
      },
      () => {
        retry.disabled = false;
        announce(ERROR);
      },
    );
  });
  firstRead(client).then(drawRead);
  return screen;
}
