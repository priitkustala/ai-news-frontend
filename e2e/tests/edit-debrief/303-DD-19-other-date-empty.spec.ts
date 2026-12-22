// 303-DD-19 (scenario, @surface-app, project iphone): priitkustala/ai-news#303, criterion DD-19. Given a date other
// than the next date with no edition (today, which the seed leaves without one), when the editor opens it, then the
// page shows No edition for this date. Only the next date is drafted. and no Approve control.
import { test, expect } from '../../support/session';
import { signInOwner } from '../../support/data';
import { runMarker } from '../../support/env';
import { openEditorDate, ownerEditions, tallinnDate } from '../../support/editions';
import { seed } from '../../support/job';

test(
  '303-DD-19: today with no edition shows No edition for this date and no Approve control',
  { tag: ['@journey-edit-debrief', '@surface-app', '@story-303', '@DD-19'] },
  async ({ page, request }) => {
    // Given: today has no edition, while other dates have
    seed('radarnik-edition', runMarker());
    const owner = { request, token: signInOwner() };
    const date = tallinnDate(0);
    const editions = await ownerEditions(owner);
    expect(editions.length, 'the seed holds editions').toBeGreaterThan(0);
    expect(editions.filter((row) => row.edition_date === date), 'today has no edition').toHaveLength(0);

    // When: the editor opens today
    const edition = await openEditorDate(page, date);

    // Then: the empty text of another date, and no Approve control
    await expect(edition.getByTestId('editor-empty'), 'first unmet step (303): the empty text').toHaveText(
      'No edition for this date. Only the next date is drafted.',
    );
    await expect(page.getByTestId('editor-approve'), 'first unmet step (303): no Approve control').toHaveCount(0);
  },
);
