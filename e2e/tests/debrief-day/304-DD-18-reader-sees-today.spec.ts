// 304-DD-18 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, criterion DD-18 The reader sees today's
// approved edition. Given a signed-out reader with no source switched off and an approved edition of today whose publish
// hour has passed, when the reader opens the Daily Debrief tab, then it shows today's date, the ticker lines with no label,
// the lead story first with its 22 px title, then the other stories in edition order, each with category, source, title
// and What happened, Why it matters and Your move under their headings in that order, and no note. Settlement D-2:
// today's draft of the seed debrief-day approved by approve_edition as the owner; D-4: no clock is set: the seed sets
// the run clock one hour after the publish hour of the settings row. No source can be switched off on this base (the source filter is DDB-5,
// priitkustala/ai-news#305).
// Changed by priitkustala/ai-news#304 owner corrections, Decisions rows 2281 and 2284, OC-1, OC-3 and OC-4: the three
// parts under their headings (OC-1), the ticker with no label (OC-3) and the tab name Daily Debrief (OC-4).
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the zone and the hours are
// read from the settings row (support/edition-settings.ts), and the page runs with them.
import { test, expect } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { hourText, useEditionSettings } from '../../support/edition-settings';
import { approveEdition, editionOf, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

test(
  "304-DD-18: a signed-out reader sees today's approved edition: date, the ticker with no label, the 22 px lead, then the stories in order",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@DD-18'] },
  async ({ page, request }) => {
    // Given: today's edition of the run approved
    const run = runMarker();
    seed('debrief-day', run);
    const settings = await useEditionSettings(page);
    const owner = { request, token: signInOwner() };
    const today = tallinnDate(0);
    await approveEdition(owner, today);
    const ticker = (await editionOf(owner, today)).ticker_lines as string[];
    expect(ticker, "the two ticker lines of today's edition").toHaveLength(2);
    const titles = (await storiesOf(owner, today)).map((story) => String(story.title));
    expect(titles, "the three stories of today's edition").toHaveLength(3);

    // When: the signed-out reader opens the Daily Debrief tab
    await page.goto('/');
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();

    // Then: today's date, and the two ticker lines in the ticker with no label
    await expect(panel.getByTestId('briefing-date'), `today's date, after the publish hour ${hourText(settings.publish_time)} in ${settings.time_zone}`).toHaveText(shown(today));
    const box = panel.getByTestId('briefing-ticker');
    await expect(box.locator(':scope > *').first(), 'the ticker opens with its first line, no label').toHaveAttribute('data-testid', 'briefing-ticker-line');
    await expect(box.getByTestId('briefing-ticker-line'), 'the ticker lines').toHaveText(ticker);
    await expect(box, 'the ticker text holds no word Live').not.toHaveText(/\bLive\b/);

    // Then: the lead story first with its 22 px title, then the others in edition order, each with every part
    const stories = panel.getByTestId('briefing-story');
    await expect(stories.getByTestId('briefing-story-title'), 'the stories in edition order, the lead first').toHaveText(titles);
    await expect(stories.first().getByTestId('briefing-story-title'), 'the lead title at 22 px').toHaveCSS('font-size', '22px');
    for (const [index] of titles.entries()) {
      const story = stories.nth(index);
      for (const part of ['briefing-story-category', 'briefing-story-source', 'briefing-story-title', 'briefing-story-summary', 'briefing-story-why', 'briefing-story-move']) {
        await expect(story.getByTestId(part), `story ${index + 1}: ${part} is not empty`).toHaveText(/\S/);
      }
      await expect(story.getByTestId('briefing-story-heading'), `story ${index + 1}: the three headings in order`).toHaveText(['What happened', 'Why it matters', 'Your move']);
    }

    // Then: no note
    await expect(panel.getByTestId('briefing-note'), 'no note').toHaveCount(0);
  },
);
