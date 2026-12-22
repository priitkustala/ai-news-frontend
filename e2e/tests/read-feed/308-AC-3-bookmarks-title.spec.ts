// AC-3 (scenario, @surface-app, project iphone): priitkustala/ai-news#308 (RLG-1), criterion 3 (C3).
// Given a signed-in reader on the iPhone web app on the Bookmarks tab, when the app bar shows, then it
// reads Bookmarks as text, as today: app-name has the text Bookmarks and holds no app-logo, and the logo
// shows again on Feed.
import { test, expect } from '../../support/session';

test(
  '308-AC-3: the app bar reads Bookmarks as text on the Bookmarks tab',
  { tag: ['@journey-read-feed', '@surface-app', '@story-308'] },
  async ({ page }) => {
    // Given: the owner signed in, on Feed with the logo
    await page.goto('/');
    const heading = page.getByTestId('app-name');
    await expect(heading.getByTestId('app-logo'), 'first unmet step (308): the logo on Feed').toBeVisible();

    // When: the owner taps nav-bookmarks
    await page.getByTestId('nav-bookmarks').tap();

    // Then: the heading reads Bookmarks and holds no logo
    await expect(heading, 'the app name on Bookmarks').toHaveText('Bookmarks');
    await expect(heading.getByTestId('app-logo'), 'no logo on Bookmarks').toHaveCount(0);

    // When: the owner taps nav-feed
    await page.getByTestId('nav-feed').tap();

    // Then: the logo shows again
    await expect(heading.getByTestId('app-logo'), 'the logo on Feed again').toBeVisible();
  },
);
