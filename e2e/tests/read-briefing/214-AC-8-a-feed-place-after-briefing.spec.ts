// 214-AC-8-a (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-8 (the Feed scenarios
// unchanged: the feed keeps its place behind another tab), evaluation finding F-214-01 of round 1 (SERIOUS),
// reproduced before its repair (regression contract, Test integrity).
// Given a visitor's feed longer than two screens (seed AC-12), scrolled until a named item far down the feed is at
// the top part of the screen, when the visitor taps Daily Debrief, then Feed, then the same item is in view again and the
// feed's scroll position is within 2 pixels of the one read before leaving.
import { test, expect, type Page } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { itemWithTitle } from '../../support/feed';
import { useEditionSettings } from '../../support/edition-settings';

// Scrolls the feed until the farthest item that can stand in the top part of the screen stands there; returns its
// index (-1 when none), the place read there and the screen height. The visitor's feed cards are shorter than the
// owner's (no bookmark control), so the item is the farthest one, not one at a fixed depth.
async function scrollToFarItem(page: Page): Promise<{ index: number; place: number; screen: number }> {
  return page.getByTestId('feed-item').evaluateAll((nodes) => {
    const screen = window.innerHeight;
    const max = document.documentElement.scrollHeight - screen;
    let index = -1;
    nodes.forEach((node, at) => {
      if (node.getBoundingClientRect().top + window.scrollY - 80 <= max) index = at;
    });
    if (index >= 0) window.scrollTo({ top: nodes[index].getBoundingClientRect().top + window.scrollY - 80, behavior: 'instant' });
    return { index, place: window.scrollY, screen };
  });
}

test(
  '214-AC-8-a: a visitor returns from Daily Debrief to the feed at the same place',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page }) => {
    // Given: a feed longer than two screens, scrolled until a named item far down is at the top part of the screen
    const run = runMarker();
    seed('AC-12', run);
    await useEditionSettings(page);
    await page.goto('/');
    await itemWithTitle(page, run, 'prerequisite (45, the feed)');
    const length = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
    expect(length, 'prerequisite: the feed is longer than two screens').toBeGreaterThan(2);
    const { index, place, screen } = await scrollToFarItem(page);
    expect(index, 'prerequisite: an item far down the feed').toBeGreaterThanOrEqual(0);
    expect(place, 'prerequisite: the place read before leaving is more than one screen down').toBeGreaterThan(screen);
    const item = page.getByTestId('feed-item').nth(index);
    const name = (await item.getByTestId('feed-item-title').textContent())?.trim();
    expect(name, 'prerequisite: the far item has a title').toBeTruthy();
    const before = await item.boundingBox();
    expect(before, 'prerequisite: the far item has a box').not.toBeNull();
    expect(before!.y, 'prerequisite: the far item stands in the top part of the screen').toBeGreaterThanOrEqual(0);
    expect(before!.y, 'prerequisite: the far item stands in the top part of the screen').toBeLessThan(screen / 2);

    // When: the visitor taps Daily Debrief, then Feed
    await page.getByTestId('nav-briefing').tap();
    await expect(page.getByTestId('briefing-panel'), 'prerequisite (214): the Briefing panel').toBeVisible();
    await page.getByTestId('nav-feed').tap();

    // Then: the feed at the place read before leaving, within 2 pixels, and the same named item in view
    const named = item.getByTestId('feed-item-title');
    await expect(named, 'first unmet step (214, F-214-01): the named item is shown again').toBeVisible();
    await expect(named, 'first unmet step (214, F-214-01): the same named item').toHaveText(name!);
    await expect
      .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - place), {
        message: 'first unmet step (214, F-214-01): the feed returns within 2 pixels of the place read before leaving',
      })
      .toBeLessThanOrEqual(2);
    const after = await named.boundingBox();
    expect(after, 'first unmet step (214, F-214-01): the named item has a box').not.toBeNull();
    expect(after!.y, 'first unmet step (214, F-214-01): the named item is in view').toBeGreaterThanOrEqual(0);
    expect(after!.y + after!.height, 'first unmet step (214, F-214-01): the named item is in view').toBeLessThanOrEqual(screen);
  },
);
