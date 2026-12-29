// 214-AC-1-a (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-1, for a reader with no
// session, as Owner question 1 of the settlement answered it (option 1: a visitor's bar has Feed and Daily Debrief,
// Bookmarks stays hidden).
// Given a browser with no stored session, when the visitor opens the app, then the Feed tab is the current tab
// and the tab bar shows Feed then Daily Debrief, each at least 44 by 44, and no Bookmarks tab.
import { test, expect } from '@playwright/test';
import { useEditionSettings } from '../../support/edition-settings';

test(
  '214-AC-1-a: a visitor opens the app on the Feed tab with the tabs Feed and Daily Debrief',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page }) => {
    // Given: no stored session (a fresh browser context)
    // When: the visitor opens the app
    await useEditionSettings(page);
    await page.goto('/');

    // Then: Feed is current, the bar shows Feed then Daily Debrief, each at least 44 by 44, and no Bookmarks tab
    const feed = page.getByTestId('nav-feed');
    await expect(feed, 'first unmet step (214): the visitor tab bar with the Feed tab').toBeVisible();
    await expect(feed, 'first unmet step (214): the Feed tab is current').toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('nav-briefing'), 'first unmet step (214): the Daily Debrief tab').toBeVisible();
    await expect(page.getByTestId('nav-bookmarks'), 'first unmet step (214): no Bookmarks tab for a visitor').toHaveCount(0);
    const tabs = page.locator('[data-testid^="nav-"]');
    const order = await tabs.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
    expect(order, 'first unmet step (214): the tabs in order').toEqual(['nav-feed', 'nav-briefing']);
    for (const id of ['nav-feed', 'nav-briefing']) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box, `first unmet step (214): ${id} has a box`).not.toBeNull();
      expect(box!.width, `first unmet step (214): ${id} at least 44 wide`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `first unmet step (214): ${id} at least 44 high`).toBeGreaterThanOrEqual(44);
    }
  },
);
