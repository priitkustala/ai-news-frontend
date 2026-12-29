// 304-OC-4 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, the owner corrections of 2026-12-25
// (Decisions rows 2281 and 2284), criterion OC-4 The tab is called Daily Debrief (owner answer of
// 2026-12-25T12:22:37Z). Given the seed debrief-day, when a signed-out reader opens the app, then the tab nav-briefing
// reads Daily Debrief, the tab bar holds no word Briefing, and tapping the tab opens the Briefing panel with the stories
// of the edition; and the signed-in owner sees the tabs Feed, Daily Debrief and Bookmarks in that order.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { editionOf, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

test(
  '304-OC-4: the tab that read Briefing reads Daily Debrief for a reader and the owner and opens the same screen',
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@OC-4'] },
  async ({ page, request, browser }) => {
    // Given: yesterday's published edition of the run, the newest a reader has
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    const yesterday = tallinnDate(-1);
    expect((await editionOf(owner, yesterday)).status, 'yesterday is approved').toBe('approved');
    const titles = (await storiesOf(owner, yesterday)).map((story) => String(story.title));
    expect(titles.length, "yesterday's edition holds stories").toBeGreaterThan(0);

    // When: a signed-out reader opens the app
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const reader = await context.newPage();
    await useEditionSettings(reader);
    await reader.goto('/');

    // Then: the tab reads Daily Debrief and the tab bar holds no word Briefing
    const bar = reader.getByRole('navigation', { name: 'Screens' });
    await expect(bar.getByTestId('nav-feed'), "the reader's tab bar shows Feed").toHaveText('Feed');
    const tab = bar.getByTestId('nav-briefing');
    await expect(tab, 'first unmet step (304 OC-4): the tab reads Daily Debrief').toHaveText('Daily Debrief');
    await expect(bar, 'the tab bar holds no word Briefing').not.toHaveText(/\bBriefing\b/);

    // Then: tapping it opens the Briefing panel with the stories of the edition
    await tab.tap();
    const panel = reader.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();
    await expect(panel.getByTestId('briefing-story-title'), "the stories of yesterday's edition").toHaveText(titles);
    await context.close();

    // Then: the signed-in owner sees Feed, Daily Debrief and Bookmarks in that order
    await useEditionSettings(page);
    await page.goto('/');
    const tabs = page.getByRole('navigation', { name: 'Screens' }).locator('[data-testid^="nav-"]');
    await expect(page.getByTestId('nav-bookmarks'), "the owner's tab bar shows Bookmarks").toBeVisible();
    await expect(tabs, "the owner's tabs in order").toHaveText(['Feed', 'Daily Debrief', 'Bookmarks']);
  },
);
