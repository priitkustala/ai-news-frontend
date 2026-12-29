// AC-1 (scenario, @surface-app, project iphone): priitkustala/ai-news#308 (RLG-1), criterion 1 (C1).
// Given a reader on the iPhone web app, signed in or not, on the Feed or Daily Debrief tab, when the app bar
// shows, then the official logo shows in place of the word Radarnik, 28 CSS px high, the heading app-name
// has the accessible name Radarnik, and the tagline app-tagline reads TAGLINE of src/parameters.ts as today.
// The seeded owner persona runs it on its page, and a visitor on a page of a new context with an empty
// storage state, each on Feed and on Daily Debrief. Changed by priitkustala/ai-news#304 (the added scope of
// 2026-12-25 on no hardcoded values): the tagline is read from the one place the app reads it from.
import type { Page } from '@playwright/test';
import { TAGLINE } from '../../../src/parameters';
import { test, expect } from '../../support/session';

// Then: the logo inside app-name, 28 CSS px high, the heading named Radarnik and the tagline's text.
async function appBarShowsLogo(page: Page, where: string): Promise<void> {
  const logo = page.getByTestId('app-name').getByTestId('app-logo');
  await expect(logo, `first unmet step (308): the logo in the app bar on ${where}`).toBeVisible();
  const box = await logo.boundingBox();
  expect(box, `the rendered box of the logo on ${where}`).not.toBeNull();
  expect(box!.height, `the logo height on ${where} (CSS px)`).toBeCloseTo(28, 0);
  await expect(page.getByRole('heading', { name: 'Radarnik' }), `the heading named Radarnik on ${where}`).toBeVisible();
  // The tagline keeps its text; it is hidden on Daily Debrief as today.
  await expect(page.getByTestId('app-tagline'), `the tagline on ${where}`).toHaveText(TAGLINE);
}

// When: the reader opens / (Feed), then taps nav-briefing (Daily Debrief).
async function feedThenBriefing(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('feed-list'), 'prerequisite: the feed').toBeVisible();
  await appBarShowsLogo(page, 'Feed');
  await page.getByTestId('nav-briefing').tap();
  await expect(page.getByTestId('briefing-panel'), 'prerequisite (214): the Briefing panel').toBeVisible();
  await appBarShowsLogo(page, 'Daily Debrief');
}

test(
  '308-AC-1: a visitor and a signed-in reader see the Radarnik logo in the app bar on Feed and Daily Debrief',
  { tag: ['@journey-read-feed', '@surface-app', '@story-308'] },
  async ({ page, browser }) => {
    // Given: the owner signed in with the seeded owner persona
    await feedThenBriefing(page);
    await expect(page.getByTestId('nav-bookmarks'), 'prerequisite (51): the signed-in tab bar').toBeVisible();

    // Given: a visitor with no stored session
    const visitorContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const visitor = await visitorContext.newPage();
    await feedThenBriefing(visitor);
    await expect(visitor.getByTestId('nav-bookmarks'), 'prerequisite (69): no Bookmarks tab for a visitor').toHaveCount(0);
    await visitorContext.close();
  },
);
