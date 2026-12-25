// 214-AC-2 (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-2.
// Given a reader on the app and the seed radarnik-edition (yesterday's edition, published at 07:00 Tallinn, with
// its 2 ticker lines and 6 stories), when the reader taps Daily Debrief, then the name Radarnik, yesterday's edition date,
// the ticker and the whole lead headline show without scrolling, and the 6 stories follow in edition order, each
// with its category on its metadata line.
import { test, expect } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The category names of the v1 design (design/ai-news-app/v1, Colours and contrast pairs).
const CATEGORY_NAMES: Record<string, string> = {
  releases: 'Model and product releases',
  research: 'Research',
  policy: 'Regulation and policy',
  business: 'Business and developer tools',
  other: 'Other',
};

// The day before the Europe/Tallinn date of the instant, as YYYY-MM-DD.
function tallinnYesterday(instant: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant));
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

test(
  '214-AC-2: the reader taps Daily Debrief and reads the edition of the day with its ticker and 6 stories in order',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page }) => {
    // Given: yesterday's edition of the run (radarnik-edition), the Tallinn yesterday read at the start
    const yesterday = tallinnYesterday(Date.now());
    const run = runMarker();
    seed('radarnik-edition', run);
    await page.goto('/');

    // When: the reader taps Daily Debrief
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'first unmet step (214): the Daily Debrief tab').toBeVisible();
    await tab.tap();

    // Then: the name Radarnik, yesterday's date, the ticker with its 2 lines
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'first unmet step (214): the Briefing panel').toBeVisible();
    await expect(page.getByTestId('app-name'), 'first unmet step (214): the name Radarnik').toHaveAccessibleName('Radarnik');
    await expect(panel.getByTestId('briefing-date'), 'first unmet step (214): the edition date').toHaveText(shown(yesterday));
    const ticker = panel.getByTestId('briefing-ticker');
    await expect(ticker, 'first unmet step (214): the ticker').toBeVisible();
    const lines = ticker.getByTestId('briefing-ticker-line');
    await expect(lines, 'first unmet step (214): the 2 ticker lines').toHaveCount(2);
    for (const line of await lines.allTextContents()) {
      expect(line, 'first unmet step (214): a ticker line of the run').toContain(run);
    }

    // Then: the 6 stories in edition order, each with its category on its metadata line
    const stories = panel.getByTestId('briefing-story');
    await expect(stories, 'first unmet step (214): the 6 stories').toHaveCount(6);
    const titles = await stories.getByTestId('briefing-story-title').allTextContents();
    expect(titles.length, 'first unmet step (214): the story titles').toBe(6);
    for (const [index, title] of titles.entries()) {
      const position = index + 1;
      const story = stories.nth(index);
      expect(title.trim(), `first unmet step (214): story ${position} in edition order`).toMatch(new RegExp(`^${run} yesterday story ${position}\\b`));
      await expect(story, `first unmet step (214): story ${position} carries its position`).toHaveAttribute('data-position', String(position));
      const category = /synthetic (\w+) headline/.exec(title)?.[1];
      expect(category, `first unmet step (214): story ${position} title names its category`).toBeDefined();
      expect(Object.keys(CATEGORY_NAMES), `first unmet step (214): story ${position} category is a v1 category`).toContain(category);
      await expect(story.getByTestId('briefing-story-category'), `first unmet step (214): story ${position} category on its metadata line`).toHaveText(CATEGORY_NAMES[category!]);
    }

    // Then: the whole lead headline shows without scrolling, inside the viewport and above the tab bar
    expect(await page.evaluate(() => window.scrollY), 'first unmet step (214): no scrolling').toBe(0);
    const lead = await stories.first().getByTestId('briefing-story-title').boundingBox();
    const bar = await tab.boundingBox();
    const viewport = page.viewportSize();
    expect(lead, 'first unmet step (214): the lead headline has a box').not.toBeNull();
    expect(bar, 'first unmet step (214): the tab bar has a box').not.toBeNull();
    expect(viewport, 'the viewport size').not.toBeNull();
    expect(lead!.y, 'first unmet step (214): the lead headline starts inside the viewport').toBeGreaterThanOrEqual(0);
    expect(lead!.y + lead!.height, 'first unmet step (214): the lead headline ends inside the viewport').toBeLessThanOrEqual(viewport!.height);
    expect(lead!.y + lead!.height, 'first unmet step (214): the lead headline ends above the tab bar').toBeLessThanOrEqual(bar!.y);
  },
);
