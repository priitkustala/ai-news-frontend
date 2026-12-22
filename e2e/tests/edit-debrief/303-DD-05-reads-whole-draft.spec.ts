// 303-DD-05 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-05 The editor reads the
// whole draft. Given a draft for the next date, when the editor opens it, then the edition editor shows the state
// Draft, the ticker lines, the lead story first and the other stories in edition order, each with title, category,
// source, What happened, Why it matters, Your move and its link.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { CATEGORY_NAMES, editionOf, nextDate, openEditorDate, storiesOf, toDraft } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-05: the editor reads the whole draft of the next date in edition order',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-05'] },
  async ({ page, request }) => {
    // Given: the next date's edition of the seed, taken back to draft
    seed('radarnik-edition', runMarker());
    const owner = { request, token: signInOwner() };
    const date = nextDate();
    await toDraft(owner, date);
    const ticker = (await editionOf(owner, date)).ticker_lines as string[];
    const stories = await storiesOf(owner, date);
    expect(ticker.length, 'the seeded draft has ticker lines').toBeGreaterThan(0);
    expect(stories, 'the seeded draft has three stories').toHaveLength(3);

    // When: the editor opens it
    const edition = await openEditorDate(page, date);

    // Then: the state Draft and the ticker lines
    await expect(edition.getByTestId('editor-edition-state'), 'first unmet step (303): the state').toHaveText('Draft.');
    await expect(edition.getByTestId('editor-ticker-line'), 'first unmet step (303): the ticker lines').toHaveText(ticker);

    // Then: the stories in seed order, each with every field, the Lead mark on the first only
    const shown = edition.getByTestId('editor-story');
    await expect(shown, 'first unmet step (303): the three stories').toHaveCount(3);
    for (const [index, story] of stories.entries()) {
      const row = shown.nth(index);
      const position = index + 1;
      await expect(row.getByTestId('editor-story-title'), `story ${position} title`).toHaveText(String(story.title));
      await expect(row.getByTestId('editor-story-category'), `story ${position} category`).toHaveText(CATEGORY_NAMES[String(story.category)]);
      await expect(row.getByTestId('editor-story-source'), `story ${position} source`).toHaveText(String(story.source_name));
      await expect(row.getByTestId('editor-story-what'), `story ${position} What happened`).toHaveText(String(story.what_happened));
      await expect(row.getByTestId('editor-story-why'), `story ${position} Why it matters`).toHaveText(String(story.why_it_matters));
      await expect(row.getByTestId('editor-story-move'), `story ${position} Your move`).toHaveText(String(story.your_move));
      await expect(row.getByTestId('editor-story-original'), `story ${position} link`).toHaveAttribute('href', String(story.original_url));
      await expect(row.getByTestId('editor-story-lead'), `story ${position} Lead mark`).toHaveCount(position === 1 ? 1 : 0);
    }
    await expect(shown.first().getByTestId('editor-story-lead'), 'the Lead mark on the first story').toHaveText('Lead');
  },
);
