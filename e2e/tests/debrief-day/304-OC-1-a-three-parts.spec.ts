// 304-OC-1-a (scenario, @surface-app, project iphone): priitkustala/ai-news#304, the owner corrections of 2026-12-25
// (Decisions rows 2281 and 2284), criterion OC-1 The reader sees the three parts of every story.
// Given today's edition of the seed debrief-day approved by approve_edition as the owner, every story holding What
// happened, Why it matters and Your move, when a signed-out reader opens the Daily Debrief tab, then every story shows
// the headings What happened, Why it matters and Your move in that order, and under them the texts the owner's read of
// the edition holds for that story.
import { test, expect } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { approveEdition, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

const PARTS = [
  ['briefing-story-summary', 'what_happened'],
  ['briefing-story-why', 'why_it_matters'],
  ['briefing-story-move', 'your_move'],
] as const;

test(
  '304-OC-1-a: a signed-out reader sees What happened, Why it matters and Your move of every story, in that order',
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@OC-1'] },
  async ({ page, request }) => {
    // Given: today's edition of the run approved, every story holding the three parts
    const run = runMarker();
    seed('debrief-day', run);
    const owner = { request, token: signInOwner() };
    const today = tallinnDate(0);
    await approveEdition(owner, today);
    const stories = await storiesOf(owner, today);
    expect(stories.length, "today's edition holds stories").toBeGreaterThan(0);
    for (const story of stories) {
      for (const [, column] of PARTS) {
        expect(story[column], `story ${story.position}: ${column} holds text`).toEqual(expect.stringMatching(/\S/));
      }
    }

    // When: the signed-out reader opens the Daily Debrief tab
    await useEditionSettings(page);
    await page.goto('/');
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();
    const shown = panel.getByTestId('briefing-story');
    await expect(shown.getByTestId('briefing-story-title'), "today's stories in edition order").toHaveText(stories.map((story) => String(story.title)));

    // Then: every story shows the three headings in order and the text of each part
    for (const [index, story] of stories.entries()) {
      const item = shown.nth(index);
      await expect(item.getByTestId('briefing-story-heading'), `first unmet step (304 OC-1): story ${index + 1} shows the three headings in order`).toHaveText(['What happened', 'Why it matters', 'Your move']);
      for (const [testid, column] of PARTS) {
        await expect(item.getByTestId(testid), `story ${index + 1}: ${testid} holds ${column}`).toHaveText(String(story[column]));
      }
    }
  },
);
