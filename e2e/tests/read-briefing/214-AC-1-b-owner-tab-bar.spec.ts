// 214-AC-1-b (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-1, for the signed-in owner
// (Owner question 1 of the settlement, option 1: the owner signed in sees all three tabs).
// Given the owner signed in by the development sign-in, when the owner opens the app, then the Feed tab is the
// current tab and the tab bar shows Feed, Daily Debrief, Bookmarks in that order, each at least 44 by 44.
import { test, expect } from '../../support/session';
import { useEditionSettings } from '../../support/edition-settings';

test(
  '214-AC-1-b: the signed-in owner opens the app on the Feed tab with the tabs Feed, Daily Debrief and Bookmarks',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page }) => {
    // Given: the owner's session (the development sign-in of support/session)
    // When: the owner opens the app
    await useEditionSettings(page);
    await page.goto('/');
    await expect(page.getByTestId('signed-in'), 'prerequisite (51): the signed-in screen').toBeVisible();

    // Then: Feed is current and the bar shows Feed, Daily Debrief, Bookmarks in that order, each at least 44 by 44
    const feed = page.getByTestId('nav-feed');
    await expect(feed, 'prerequisite (51): the Feed tab').toBeVisible();
    await expect(feed, 'the Feed tab is current').toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('nav-briefing'), 'first unmet step (214): the Daily Debrief tab').toBeVisible();
    await expect(page.getByTestId('nav-bookmarks'), 'prerequisite (51): the Bookmarks tab').toBeVisible();
    const tabs = page.locator('[data-testid^="nav-"]');
    const order = await tabs.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
    expect(order, 'first unmet step (214): the tabs in order').toEqual(['nav-feed', 'nav-briefing', 'nav-bookmarks']);
    for (const id of ['nav-feed', 'nav-briefing', 'nav-bookmarks']) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box, `first unmet step (214): ${id} has a box`).not.toBeNull();
      expect(box!.width, `first unmet step (214): ${id} at least 44 wide`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `first unmet step (214): ${id} at least 44 high`).toBeGreaterThanOrEqual(44);
    }
  },
);
