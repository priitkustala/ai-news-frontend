// 299-SF-08 (scenario, @surface-app, project iphone): priitkustala/ai-news#299 (SFB-1), criterion SF-08.
// Given a signed-in reader on the iPhone web app who has switched MIT News AI topic off and has bookmarked a
// story of MIT News AI topic, when they open the Bookmarks tab, and when they open the Daily Debrief tab, then the
// bookmarked story shows in Bookmarks, and the Briefing leaves the edition story of MIT News AI topic out, the story
// of the other source first at the lead title size (LEAD_TITLE_SIZE of src/parameters.ts).
// The reader signs in through the persona helper of the bookmark scenarios (support/session.ts, the owner).
// Assumption A-1 of the item (the Briefing shows every source) held until DDB-5; priitkustala/ai-news#305 ended it (settlement D-2).
import { test, expect } from '../../support/session';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { itemWithTitle } from '../../support/feed';
import {
  MIT_NEWS, expectShownTitles, manifestStories, settledTitles, shownTitles, switchOff, titlesOf,
} from '../../support/source-filter';
import { LEAD_TITLE_SIZE } from '../../../src/parameters';

type EditionStory = { title: string; source_name: string };

// The edition stories the manifest names (title and source_name each); a missing or empty list fails the set-up.
function editionStories(manifest: Record<string, unknown>): EditionStory[] {
  const edition = manifest.edition as { stories?: unknown } | undefined;
  const stories = edition?.stories;
  if (!Array.isArray(stories) || stories.length === 0) {
    throw new Error(`The seed manifest has no edition stories: ${JSON.stringify(manifest)}`);
  }
  for (const story of stories as Record<string, unknown>[]) {
    if (typeof story.title !== 'string' || typeof story.source_name !== 'string') {
      throw new Error(`An edition story of the seed manifest has no title or source_name: ${JSON.stringify(story)}`);
    }
  }
  return stories as EditionStory[];
}

// The size in px a title class of src/parameters.ts names inside its brackets, as the computed font size reads it.
function px(size: string): string {
  const match = /\[(\d+)px\]/.exec(size);
  expect(match, `${size} names a size in px`).not.toBeNull();
  return `${match![1]}px`;
}

test(
  '299-SF-08: with MIT News AI topic off, its bookmarked story shows in Bookmarks and the Briefing leaves its source out',
  { tag: ['@journey-filter-source', '@surface-app', '@story-299'] },
  async ({ page }) => {
    // Given: a signed-in reader who has bookmarked a story of MIT News AI topic, then switched it off
    const run = runMarker();
    const manifest = seed('source-filter', run);
    const stories = manifestStories(manifest, 'stories');
    const marked = stories.find((story) => story.id === manifest.bookmark_id);
    expect(marked, 'the manifest names the story to bookmark').toBeDefined();
    expect(marked!.source_name, 'the story to bookmark is of MIT News AI topic').toBe(MIT_NEWS);
    const edition = editionStories(manifest);
    expect(edition.map((story) => story.source_name), `the edition holds a story of ${MIT_NEWS}`).toContain(MIT_NEWS);
    expect(edition.some((story) => story.source_name !== MIT_NEWS), 'and of another source').toBe(true);
    await page.goto('/');
    const mitNews = titlesOf(stories, MIT_NEWS);
    const before = await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    const retained = before.filter((title) => !mitNews.includes(title));
    expect(retained.length, 'stories of other sources are in the feed').toBeGreaterThan(0);
    const item = await itemWithTitle(page, marked!.title, 'prerequisite (51): the story to bookmark');
    const control = item.getByTestId('feed-item-bookmark');
    await expect(control, 'prerequisite (51): the bookmark control').toHaveAttribute('aria-pressed', 'false');
    await control.tap();
    await expect(control).toHaveAttribute('aria-pressed', 'true');
    await switchOff(page, MIT_NEWS, 'Given');
    // the feed shows exactly the stories of the other sources (a non-empty set) before the absence is read
    await expectShownTitles(page, retained, `Given: every story but those of ${MIT_NEWS}`);
    const shownOff = await shownTitles(page);
    expect(shownOff.length, 'Given: the feed shows stories').toBeGreaterThan(0);
    expect(shownOff, 'Given: the bookmarked story is out of the feed').not.toContain(marked!.title);

    // When: they open the Bookmarks tab
    await expect(page.getByTestId('nav-bookmarks'), 'prerequisite (51): the Bookmarks tab').toBeVisible();
    await page.getByTestId('nav-bookmarks').tap();

    // Then: the bookmarked story shows in Bookmarks
    const saved = await itemWithTitle(page.getByTestId('bookmarks-list'), marked!.title, 'Then: Bookmarks');
    await expect(saved.getByTestId('feed-item-source'), `Then: the bookmarked story of ${MIT_NEWS}`).toHaveText(MIT_NEWS);

    // When: they open the Daily Debrief tab
    await expect(page.getByTestId('nav-briefing'), 'prerequisite (214): the Daily Debrief tab').toBeVisible();
    await page.getByTestId('nav-briefing').tap();

    // Then: the Briefing leaves the edition story of MIT News AI topic out, the story of the other source first at the lead size
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'prerequisite (214): the Briefing panel').toBeVisible();
    const kept = edition.filter((story) => story.source_name !== MIT_NEWS);
    expect(kept.length, `Then: the edition stories not of ${MIT_NEWS}`).toBeGreaterThan(0);
    const shown = panel.getByTestId('briefing-story');
    await expect(shown.getByTestId('briefing-story-title'), `Then: every edition story but that of ${MIT_NEWS}, in edition order`).toHaveText(kept.map((story) => story.title));
    await expect(shown.first().getByTestId('briefing-story-title'), 'Then: the first shown title at the lead size').toHaveCSS('font-size', px(LEAD_TITLE_SIZE));
    const sources = (await shown.getByTestId('briefing-story-source').allTextContents()).map((name) => name.trim());
    expect(sources.length, 'Then: the stories show sources').toBeGreaterThan(0);
    expect(sources, `Then: the Briefing shows no story of ${MIT_NEWS}`).toEqual(kept.map((story) => story.source_name));
  },
);
