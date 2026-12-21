// 299-SF-07 (scenario, @surface-app, project iphone): priitkustala/ai-news#299 (SFB-1), criterion SF-07.
// Given a signed-out reader on the iPhone web app who has switched MIT News AI topic off, when stories of a
// source that was not in the feed before appear in the feed, then that source shows in the Sources list reading
// On, and its stories show only where they belong to the chosen category (under All, all of them; under a
// category that holds none of them, none) (W-06, W-07). The stories appear by the set source-filter-later,
// seeded with the same run marker, and a reload.
import { test, expect } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { categoryOption } from '../../support/feed';
import {
  MIT_NEWS, expectOptionState, manifestStories, openSources, settledTitles, shownSources, shownTitles, sourceOption,
  switchOff, titlesOf,
} from '../../support/source-filter';

test(
  '299-SF-07: a source that appears later shows On in the Sources list and its stories follow the chosen category',
  { tag: ['@journey-filter-source', '@surface-app', '@story-299'] },
  async ({ page }) => {
    // Given: a signed-out reader who has switched MIT News AI topic off
    const run = runMarker();
    const stories = manifestStories(seed('source-filter', run), 'stories');
    titlesOf(stories, MIT_NEWS);
    await page.goto('/');
    await settledTitles(page, stories.map((story) => story.title), 'prerequisite (45, the feed)');
    await switchOff(page, MIT_NEWS, 'Given');

    // When: stories of a source that was not in the feed before appear in the feed
    const later = seed('source-filter-later', run);
    const laterName = later.later_source_name;
    expect(typeof laterName === 'string' && laterName !== '', 'the manifest names the later source').toBe(true);
    const laterStories = manifestStories(later, 'later_stories');
    expect(laterStories.every((story) => story.source_name === laterName), 'every later story is of the later source').toBe(true);
    expect(stories.some((story) => story.source_name === laterName), 'the later source was not in the feed before').toBe(false);
    const laterTitles = laterStories.map((story) => story.title);
    const kept = manifestStories(later, 'stories').filter((story) => story.source_name !== MIT_NEWS).map((story) => story.title);
    await page.reload();

    // Then: under All, every story of the later source shows, and still none of MIT News AI topic
    await settledTitles(page, kept, 'Then, under All');
    expect(await shownTitles(page), 'Then, under All: every story of the later source').toEqual(expect.arrayContaining(laterTitles));
    const sources = await shownSources(page);
    expect(sources, 'Then, under All: the later source shows').toContain(laterName);
    expect(sources, `Then, under All: no story of ${MIT_NEWS}`).not.toContain(MIT_NEWS);

    // Then: the later source shows in the Sources list reading On
    const list = await openSources(page);
    await expectOptionState(await sourceOption(list, String(laterName), 'Then'), true, `Then: ${laterName}`);
    await list.getByTestId('source-filter-done').tap();

    // Then: under Research, which holds none of its stories, none of them shows
    const research = stories.filter((story) => story.category === 'research' && story.source_name !== MIT_NEWS).map((story) => story.title);
    expect(laterStories.some((story) => story.category === 'research'), 'Research holds no later story').toBe(false);
    const chip = await categoryOption(page, 'Research', 'prerequisite (2): the Research category');
    await chip.tap();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    const shown = await settledTitles(page, research, 'Then, under Research');
    expect(shown.length, 'Then, under Research: the feed shows stories').toBeGreaterThan(0);
    expect(shown.filter((title) => laterTitles.includes(title)), 'Then, under Research: no story of the later source').toEqual([]);
  },
);
