// 304-DD-16 (scenario, @surface-app, project iphone): priitkustala/ai-news#304, criterion DD-16 A day nobody approves,
// for the reader. Given after the publish hour today's edition still a draft and yesterday's approved, when a signed-out reader
// opens the Daily Debrief tab, then the note Today's edition is not out yet. shows above yesterday's edition with
// yesterday's date and nothing of today's draft shows. Settlement D-2: the seed debrief-day as it is seeded (today a
// draft, yesterday approved); D-3: yesterday's edition is asserted first, so the never-shown check reads a drawn
// edition; D-4: no clock is set: the seed sets the run clock one hour after the publish hour of the settings row.
// Changed by priitkustala/ai-news#304, the added scope of 2026-12-25 on no hardcoded values: the zone and the hours are
// read from the settings row (support/edition-settings.ts), and the page runs with them.
import { test, expect } from '@playwright/test';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { hourText, useEditionSettings } from '../../support/edition-settings';
import { editionOf, storiesOf, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOTE = "Today's edition is not out yet.";

// A date as the app shows it (shownDate of src/feed/format.ts): "5 Dec 2026".
function shown(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

test(
  "304-DD-16: with today's edition still a draft the reader sees the note above yesterday's edition and nothing of the draft",
  { tag: ['@journey-debrief-day', '@surface-app', '@story-304', '@DD-16'] },
  async ({ page, request }) => {
    // Given: today's edition of the run a draft, yesterday's approved
    const run = runMarker();
    seed('debrief-day', run);
    const settings = await useEditionSettings(page);
    const owner = { request, token: signInOwner() };
    const today = tallinnDate(0);
    const yesterday = tallinnDate(-1);
    expect((await editionOf(owner, today)).status, 'today holds a draft').toBe('draft');
    expect((await editionOf(owner, yesterday)).status, 'yesterday is approved').toBe('approved');
    const draftTitles = (await storiesOf(owner, today)).map((story) => String(story.title));
    const yesterdayTitles = (await storiesOf(owner, yesterday)).map((story) => String(story.title));

    // When: a signed-out reader opens the Daily Debrief tab
    await page.goto('/');
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'the Briefing panel').toBeVisible();

    // Then: the note, above yesterday's edition with yesterday's date and its stories
    const note = panel.getByTestId('briefing-note');
    const date = panel.getByTestId('briefing-date');
    await expect(note, `the note, after the publish hour ${hourText(settings.publish_time)} in ${settings.time_zone}`).toHaveText(NOTE);
    await expect(date, "yesterday's date").toHaveText(shown(yesterday));
    await expect(panel.getByTestId('briefing-story-title'), "yesterday's stories in edition order").toHaveText(yesterdayTitles);
    const noteBox = await note.boundingBox();
    const dateBox = await date.boundingBox();
    expect(noteBox, 'the note has a box').not.toBeNull();
    expect(dateBox, 'the date has a box').not.toBeNull();
    expect(noteBox!.y + noteBox!.height, 'the note stands above the edition').toBeLessThanOrEqual(dateBox!.y);

    // Then: nothing of today's draft
    const text = await page.locator('body').innerText();
    for (const title of draftTitles) expect(text, `no title of today's draft: ${title}`).not.toContain(title);
  },
);
