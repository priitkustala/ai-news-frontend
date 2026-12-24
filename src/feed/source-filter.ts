// The Sources list of priitkustala/ai-news#299 (SFB-1), drawn after mockups 01 to 03 of the source
// filter discovery with the v1 values of the category chips (./categories.ts): a Sources button,
// below the category buttons on a row of its own and filled blue like the selected chip at all times
// (priitkustala/ai-news#300), that reads Sources, or Sources N off while N of the listed
// sources are switched off (A-3), and a list under that row, pushing the stories down, with one 44 px
// switch per source that has stories in the feed, by the name its stories show (source_name), A to Z,
// then Show all sources and Done. Done and a second tap on Sources close it. The choice is read and
// kept only through ./source-choice.ts; a switched-off source with no story now is not listed and
// stays off. Every text is set as a text node (B-03).
import { el } from '../dom.js';
import type { FeedRow } from './index.js';
import { isSourceOff, readSourcesOff, writeSourcesOff } from './source-choice.js';

export interface SourceFilter {
  // The Sources button, for the row of category buttons.
  button: HTMLElement;
  // The list, placed under that row.
  panel: HTMLElement;
}

const BUTTON =
  'inline-flex min-h-[44px] min-w-[44px] items-center gap-[6px] rounded-[16px] border border-[#1F4FD1] bg-[#1F4FD1] px-[12px] text-[14px] text-white ' +
  'data-[off=true]:font-bold';
const LINE = 'group flex min-h-[44px] w-full items-center justify-between gap-[12px] border-b border-[#E3E5E9] px-[16px] text-left text-[15px] text-[#1A1C21]';
const STATE = 'text-[14px] text-[#545A66] group-aria-checked:font-bold group-aria-checked:text-[#1F4FD1]';
const ACTION = 'inline-flex min-h-[44px] min-w-[44px] items-center rounded-[16px] px-[12px] text-[14px] font-bold text-[#1F4FD1]';

// The rows of a selection the feed shows: every row whose source is not switched off.
export function shownRows(rows: FeedRow[]): FeedRow[] {
  return rows.filter((row) => !isSourceOff(row.source_name));
}

// The source names with stories in rows, each once, A to Z.
function sourceNames(rows: FeedRow[]): string[] {
  return [...new Set(rows.map((row) => row.source_name))].sort((a, b) => a.localeCompare(b));
}

// One line of the list: a switch named by the source, reading On, or Off in grey.
function sourceOption(name: string): { line: HTMLElement; paint: () => void } {
  const state = el('span', { class: STATE, 'data-testid': 'source-option-state' });
  const line = el('button', { type: 'button', role: 'switch', class: LINE, 'data-testid': 'source-option' }, el('span', {}, name), state);
  const paint = () => {
    const on = !isSourceOff(name);
    line.setAttribute('aria-checked', String(on));
    state.replaceChildren(on ? 'On' : 'Off');
  };
  return { line, paint };
}

// The Sources button and list for the sources of rows (the feed's first read, fresh or kept). Each
// change of the choice is kept and then changed is called, so that the feed draws its rows again.
export function sourceFilter(rows: FeedRow[], changed: () => void): SourceFilter {
  const names = sourceNames(rows);
  const options = names.map((name) => ({ name, ...sourceOption(name) }));
  const button = el('button', { type: 'button', class: BUTTON, 'data-testid': 'source-filter-button', 'aria-expanded': 'false', 'aria-controls': 'source-filter-list' });
  const showAll = el('button', { type: 'button', class: ACTION, 'data-testid': 'source-filter-show-all' }, 'Show all sources');
  const done = el('button', { type: 'button', class: ACTION, 'data-testid': 'source-filter-done' }, 'Done');
  const panel = el(
    'div',
    { id: 'source-filter-list', class: 'border-b border-[#D9DCE1]', 'data-testid': 'source-filter-list', hidden: '' },
    el('p', { class: 'px-[16px] pt-[8px] pb-[4px] text-[13px] text-[#545A66]' }, 'Switch a source off to leave its stories out of the feed.'),
    el('div', {}, ...options.map((option) => option.line)),
    el('div', { class: 'flex items-center justify-between px-[4px] py-[4px]' }, showAll, done),
  );
  const paint = () => {
    for (const option of options) option.paint();
    const off = names.filter(isSourceOff).length;
    button.setAttribute('data-off', String(off > 0));
    button.replaceChildren('Sources', ...(off > 0 ? [' ', el('span', { 'data-testid': 'source-filter-off-count' }, `${off} off`)] : []));
  };
  const keep = (off: Set<string>) => {
    writeSourcesOff(off);
    paint();
    changed();
  };
  const open = (shown: boolean) => {
    panel.hidden = !shown;
    button.setAttribute('aria-expanded', String(shown));
  };
  for (const option of options) {
    option.line.addEventListener('click', () => {
      const off = readSourcesOff();
      if (!off.delete(option.name)) off.add(option.name);
      keep(off);
    });
  }
  showAll.addEventListener('click', () => keep(new Set()));
  done.addEventListener('click', () => open(false));
  button.addEventListener('click', () => open(button.getAttribute('aria-expanded') !== 'true'));
  paint();
  return { button, panel };
}
