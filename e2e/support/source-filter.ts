// The Sources list of priitkustala/ai-news#299 (SFB-1) as the scenarios of tests/filter-source/
// read it: the fixture manifests of the sets source-filter and source-filter-later (ai-news-backend
// src/seed-data.ts), and the screen by its test ids (tests/README-testids.md). Text is read only as
// data, never used as a selector. Every wait is web-first: a locator assertion or expect.poll.
import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

// The two MIT sources by the name their stories show (source_name; the item's W-06).
export const MIT_NEWS = 'MIT News AI topic';
export const MIT_REVIEW = 'MIT Technology Review AI';

export type SeededStory = { id: string; title: string; source_name: string; category: string };

// The stories a manifest names under field, each with its id, title, source_name and category; a
// missing or empty list, or a story without one of those fields, fails the set-up and names it.
export function manifestStories(manifest: Record<string, unknown>, field: string): SeededStory[] {
  const list = manifest[field];
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error(`The seed manifest has no list of stories in ${field}: ${JSON.stringify(manifest)}`);
  }
  return list.map((story: Record<string, unknown>, index) => {
    for (const name of ['id', 'title', 'source_name', 'category']) {
      if (typeof story[name] !== 'string' || story[name] === '') {
        throw new Error(`The seed manifest's ${field}[${index}] has no ${name}: ${JSON.stringify(story)}`);
      }
    }
    return story as SeededStory;
  });
}

// The titles of the stories of one source; fails the set-up when the manifest names none.
export function titlesOf(stories: SeededStory[], sourceName: string): string[] {
  const titles = stories.filter((story) => story.source_name === sourceName).map((story) => story.title);
  if (titles.length === 0) throw new Error(`The seed manifest names no story of ${sourceName}`);
  return titles;
}

// The feed-item titles shown now in feed-list.
export async function shownTitles(page: Page): Promise<string[]> {
  const titles = await page.getByTestId('feed-list').getByTestId('feed-item').getByTestId('feed-item-title').allTextContents();
  return titles.map((title) => title.trim());
}

// Waits until every title of expected is shown in feed-list, then returns every title shown: the
// settled list of the selection, read once the whole seeded set has been drawn.
export async function settledTitles(page: Page, expected: string[], why: string): Promise<string[]> {
  expect(expected.length, `${why}: the expected titles`).toBeGreaterThan(0);
  await expect
    .poll(async () => {
      const shown = await shownTitles(page);
      return expected.filter((title) => !shown.includes(title));
    }, { message: `${why}: every seeded title shows in feed-list` })
    .toEqual([]);
  return shownTitles(page);
}

// Waits until the feed-item titles in feed-list are exactly titles (in any order).
export async function expectShownTitles(page: Page, titles: string[], why: string): Promise<void> {
  expect(titles.length, `${why}: the expected titles`).toBeGreaterThan(0);
  await expect
    .poll(async () => (await shownTitles(page)).sort(), { message: `${why}: the feed-item titles are exactly the expected set` })
    .toEqual([...titles].sort());
}

// The source names the feed-items in feed-list show now (feed-item-source), each once.
export async function shownSources(page: Page): Promise<string[]> {
  const names = await page.getByTestId('feed-list').getByTestId('feed-item').getByTestId('feed-item-source').allTextContents();
  return [...new Set(names.map((name) => name.trim()))];
}

// The Sources button; the scenarios of #299 fail here on main, where it does not exist.
export async function sourcesButton(page: Page): Promise<Locator> {
  const button = page.getByTestId('source-filter-button');
  await expect(button, 'first unmet step (299): the Sources button').toBeVisible();
  return button;
}

// Opens the Sources list with a tap on the Sources button and returns the list.
export async function openSources(page: Page): Promise<Locator> {
  await (await sourcesButton(page)).tap();
  const list = page.getByTestId('source-filter-list');
  await expect(list, 'first unmet step (299): the Sources list opens').toBeVisible();
  return list;
}

// The source name of each source-option in list, in screen order: the option's text without its
// source-option-state.
export async function optionNames(list: Locator): Promise<string[]> {
  return list.getByTestId('source-option').evaluateAll((options) =>
    options.map((option) => {
      const copy = option.cloneNode(true) as HTMLElement;
      copy.querySelector('[data-testid="source-option-state"]')?.remove();
      return (copy.textContent ?? '').trim();
    }),
  );
}

// The source-option of the source name in list; waits for it.
export async function sourceOption(list: Locator, name: string, why: string): Promise<Locator> {
  let index = -1;
  await expect
    .poll(async () => (index = (await optionNames(list)).indexOf(name)), { message: `${why}: a source-option for ${name}` })
    .toBeGreaterThanOrEqual(0);
  return list.getByTestId('source-option').nth(index);
}

// Expects option to read On (aria-checked true) or Off (aria-checked false).
export async function expectOptionState(option: Locator, on: boolean, why: string): Promise<void> {
  await expect(option, `${why}: the switch`).toHaveAttribute('role', 'switch');
  await expect(option, `${why}: aria-checked`).toHaveAttribute('aria-checked', String(on));
  await expect(option.getByTestId('source-option-state'), `${why}: the state reads ${on ? 'On' : 'Off'}`).toHaveText(on ? 'On' : 'Off');
}

// Switches the source name off in the Sources list, then closes the list with Done.
export async function switchOff(page: Page, name: string, why: string): Promise<void> {
  const list = await openSources(page);
  const option = await sourceOption(list, name, why);
  await expectOptionState(option, true, `${why}: ${name} before the tap`);
  await option.tap();
  await expectOptionState(option, false, `${why}: ${name} after the tap`);
  await list.getByTestId('source-filter-done').tap();
  await expect(list, `${why}: Done closes the Sources list`).toBeHidden();
}
