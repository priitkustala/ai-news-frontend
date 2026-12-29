// 304-DD-21 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, criterion DD-21 One edition a day for
// every reader. Given a signed-in reader and a signed-out reader, neither with a source switched off, and today's
// approved edition after the publish hour, when each opens the Daily Debrief tab, then both see the same date, the same ticker lines
// and the same stories in the same order; the two lists of story titles and ticker lines are equal and non-empty.
// Settlement D-2: today's draft of the seed debrief-day approved by approve_edition as the owner; D-4: no clock is set,
// the seed sets the run clock one hour after the publish hour of the settings row. The signed-in reader is the seeded
// persona second-user.
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the zone and the hours are
// read from the settings row (support/edition-settings.ts), and each page runs with them.
// No source can be switched off on this base (the source filter is DDB-5, priitkustala/ai-news#305).
import { test, expect, type Browser, type BrowserContextOptions } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { useEditionSettings } from '../../support/edition-settings';
import { approveEdition, signInPersona, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

type Reading = { date: string; ticker: string[]; titles: string[] };

// What a reader of a browser state reads on the Daily Debrief tab: the date, the ticker lines and the story titles.
async function readBriefing(browser: Browser, storageState: BrowserContextOptions['storageState'], who: string): Promise<Reading> {
  const context = await browser.newContext({ storageState });
  const page = await context.newPage();
  await useEditionSettings(page);
  await page.goto('/');
  const tab = page.getByTestId('nav-briefing');
  await expect(tab, `${who}: the Daily Debrief tab`).toBeVisible();
  await tab.tap();
  const panel = page.getByTestId('briefing-panel');
  await expect(panel, `${who}: the Briefing panel`).toBeVisible();
  await expect(panel.getByTestId('briefing-story'), `${who}: the 3 stories of the edition`).toHaveCount(3);
  await expect(panel.getByTestId('briefing-ticker-line'), `${who}: the 2 ticker lines`).toHaveCount(2);
  const reading = {
    date: await panel.getByTestId('briefing-date').innerText(),
    ticker: await panel.getByTestId('briefing-ticker-line').allInnerTexts(),
    titles: await panel.getByTestId('briefing-story-title').allInnerTexts(),
  };
  await context.close();
  return reading;
}

test(
  "304-DD-21: a signed-in and a signed-out reader see the same date, ticker lines and stories of today's edition",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@DD-21'] },
  async ({ browser, request }) => {
    test.setTimeout(120_000);
    // Given: today's edition of the run approved, and the persona second-user signed in
    const run = runMarker();
    seed('debrief-day', run);
    await approveEdition({ request, token: signInOwner() }, tallinnDate(0));
    const readerFile = test.info().outputPath('second-user-state.json');
    signInPersona('second-user', readerFile);

    // When: each opens the Daily Debrief tab
    const signedOut = await readBriefing(browser, { cookies: [], origins: [] }, 'the signed-out reader');
    const signedIn = await readBriefing(browser, readerFile, 'second-user');

    // Then: the same date, and equal non-empty lists of ticker lines and of story titles in the same order
    expect(signedOut.date, 'the signed-out reader sees a date').not.toBe('');
    expect(signedOut.titles.length, 'the signed-out reader sees stories').toBeGreaterThan(0);
    expect(signedOut.ticker.length, 'the signed-out reader sees ticker lines').toBeGreaterThan(0);
    expect(signedOut.titles.every((title) => title.startsWith(`${run} today story`)), "the stories are today's of the run").toBe(true);
    expect(signedIn.date, 'the same date').toBe(signedOut.date);
    expect(signedIn.ticker, 'the same ticker lines').toEqual(signedOut.ticker);
    expect(signedIn.titles, 'the same stories in the same order').toEqual(signedOut.titles);
  },
);
