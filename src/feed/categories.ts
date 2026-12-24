// The category filter of priitkustala/ai-news-frontend#2 (S-13), drawn after the approved
// artboard 03 (design/ai-news-app/v1): a row of chips, All first and then the categories view's
// rows in the view's order. Each count is counted in the app from the rows of the first read whose
// source is on (priitkustala/ai-news#300, shownCounts): All counts every shown row, a chip the shown
// rows of its category; the item_count of the categories view is no longer shown. The counts are set
// again at every change of the source choice (recount). A chip with count 0 stays shown. aria-pressed
// is the only state: the pressed chip's fill comes from its aria-pressed variant. Every text is set as
// a text node (B-03). The Sources button of priitkustala/ai-news#299 (./source-filter.ts), given by the
// caller, is the row's last child, on a row of its own below the chips (priitkustala/ai-news#300).
import { el } from '../dom.js';
import type { FeedRow } from './index.js';
import { shownRows } from './source-filter.js';

export interface Category {
  id: string;
  name: string;
  item_count: number;
}

// A chip was tapped: id is the category's id, null for All; name is the chip's name.
export type SelectCategory = (id: string | null, name: string) => void;

const CHIP =
  'inline-flex min-h-[32px] min-w-[44px] items-center gap-[6px] rounded-[16px] border border-[#8A909C] bg-white px-[12px] text-[14px] text-[#1A1C21] ' +
  'aria-pressed:border-[#1F4FD1] aria-pressed:bg-[#1F4FD1] aria-pressed:text-white';

// The number of rows the feed shows (shownRows of ./source-filter.ts) per category id.
export function shownCounts(rows: FeedRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of shownRows(rows)) counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
  return counts;
}

export interface CategoryFilter {
  element: HTMLElement;
  // Sets every count again from rows and the source choice kept now.
  recount: () => void;
}

// The chips for categories, counted from rows (the first read, fresh or kept). Every tap, the pressed
// chip's included, presses that chip alone and calls select. last stands after the chips, on a row of
// its own.
export function categoryFilter(categories: Category[], rows: FeedRow[], select: SelectCategory, last: HTMLElement): CategoryFilter {
  const options = [{ id: null, name: 'All' }, ...categories.map((category) => ({ id: category.id, name: category.name }))];
  const counts = options.map(() => el('span', { class: 'font-bold', 'data-testid': 'category-count' }));
  const buttons = options.map((option, index) =>
    el(
      'button',
      { type: 'button', class: CHIP, 'data-testid': 'category-option', 'aria-pressed': String(index === 0) },
      option.name,
      ' ',
      counts[index],
    ),
  );
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      select(options[index].id, options[index].name);
    });
  });
  const recount = () => {
    const shown = shownCounts(rows);
    const total = [...shown.values()].reduce((sum, count) => sum + count, 0);
    options.forEach((option, index) => counts[index].replaceChildren(String(option.id === null ? total : (shown.get(option.id) ?? 0))));
  };
  recount();
  const element = el(
    'nav',
    { class: 'flex flex-wrap gap-[8px] border-b border-[#D9DCE1] px-[16px] pt-[6px] pb-[12px]', 'data-testid': 'category-filter', 'aria-label': 'Categories' },
    ...buttons,
    el('div', { class: 'basis-full' }, last),
  );
  return { element, recount };
}
