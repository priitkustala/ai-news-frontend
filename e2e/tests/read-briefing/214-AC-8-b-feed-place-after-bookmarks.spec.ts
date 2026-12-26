// 214-AC-8-b (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-8 (the Feed and Bookmarks
// scenarios unchanged: the feed keeps its place behind another tab), evaluation finding F-214-01 of round 1
// (SERIOUS), reproduced before its repair (regression contract, Test integrity).
// Given the owner signed in by the development sign-in, with a feed longer than two screens (seed AC-12), scrolled
// until a named item far down the feed is at the top part of the screen, when the owner taps Bookmarks, then Feed,
// then the same item is in view again and the feed's scroll position is within 2 pixels of the one read before leaving.
import type { Page } from '@playwright/test';
import { test, expect } from '../../support/session';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { itemWithTitle } from '../../support/feed';
import { useEditionSettings } from '../../support/edition-settings';

// Scrolls the feed until the first item at least one and a half screens down stands in the top part of the
// screen; returns its index, the place read there and the screen height.
async function scrollToFarItem(page: Page): Promise<{ index: number; place: number; screen: number }> {
  return page.getByTestId('feed-item').evaluateAll((nodes) => {
    const screen = window.innerHeight;
    const max = document.documentElement.scrollHeight - screen;
    const index = nodes.findIndex((node) => {
      const top = node.getBoundingClientRect().top + window.scrollY;
      return top >= screen * 1.5 && top - 80 <= max;
    });
    if (index >= 0) window.scrollTo({ top: nodes[index].getBoundingClientRect().top + window.scrollY - 80, behavior: 'instant' });
    return { index, place: window.scrollY, screen };
  });
}

test(
  '214-AC-8-b: the signed-in owner returns from Bookmarks to the feed at the same place',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page }) => {
    // Given: the owner's session (the development sign-in of support/session) and a feed longer than two screens,
    // scrolled until a named item far down is at the top part of the screen
    const run = runMarker();
    seed('AC-12', run);
    await useEditionSettings(page);
    await page.goto('/');
    await expect(page.getByTestId('signed-in'), 'prerequisite (51): the signed-in screen').toBeVisible();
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

    // When: the owner taps Bookmarks, then Feed
    await page.getByTestId('nav-bookmarks').tap();
    await expect(page.getByTestId('bookmarks-list'), 'prerequisite (51): the Bookmarks panel').toBeVisible();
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
