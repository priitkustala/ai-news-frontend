// AC-4 (guard scenario, @surface-app, project iphone): priitkustala/ai-news#308 (RLG-1), criterion 4 (C7).
// Given a reader on the iPhone web app on a screen with the logo, when the screen shows, then every text
// pair keeps the v1 colours at 4.5 to 1 or better: the computed colours of app-tagline and of the fallback
// heading (the logo request aborted, as in AC-2) against the computed background they are painted on, by
// WCAG relative luminance. The logo's own colours are the committed file's (its SHA-256 is read in the
// pull request). Green before the build: it guards the colours the change must keep.
import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

type Pair = { name: string; colour: string; background: string };

// An rgb() or rgba() value as its three channels, 0 to 255.
function channels(value: string): number[] {
  const parts = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
  expect(parts, `a computed colour: ${value}`).not.toBeNull();
  return parts!.slice(1, 4).map(Number);
}

// WCAG relative luminance and contrast ratio.
function luminance(value: string): number {
  const [r, g, b] = channels(value)
    .map((channel) => channel / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test(
  '308-AC-4: the tagline and the fallback heading keep 4.5 to 1 or better on the page background',
  { tag: ['@journey-read-feed', '@surface-app', '@story-308'] },
  async ({ page }) => {
    // Given: a visitor whose request for the logo fails, so the heading shows its word
    await page.route('**/radarnik/logo.png', (route) => route.abort());

    // When: the visitor opens / (Feed)
    await page.goto('/');
    await expect(page.getByTestId('feed-list'), 'prerequisite: the feed').toBeVisible();
    await expect(page.getByTestId('app-name'), 'the fallback heading').toHaveText('Radarnik™');
    await expect(page.getByTestId('app-tagline'), 'the tagline').toBeVisible();

    // Then: each text pair is 4.5 to 1 or better
    const pairs: Pair[] = await page.evaluate(() => {
      // The first painted background from the element up; none painted is reported, never assumed.
      const painted = (node: Element | null): string => {
        for (let at = node; at; at = at.parentElement) {
          const background = getComputedStyle(at).backgroundColor;
          const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(background);
          if (background !== 'transparent' && !(alpha && Number(alpha[1]) === 0)) return background;
        }
        return 'none painted';
      };
      return ['app-tagline', 'app-name'].map((id) => {
        const node = document.querySelector(`[data-testid="${id}"]`);
        return { name: id, colour: node ? getComputedStyle(node).color : 'missing', background: painted(node) };
      });
    });
    expect(pairs.length, 'the text pairs read').toBeGreaterThan(0);
    for (const pair of pairs) {
      expect(ratio(pair.colour, pair.background), `the contrast of ${pair.name} (${pair.colour} on ${pair.background})`).toBeGreaterThanOrEqual(4.5);
    }
  },
);
