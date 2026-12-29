// 214-AC-7 (scenario, @surface-app, project iphone): priitkustala/ai-news#214, row AC-7, as the artboard check
// AC-1 g of the Radarnik discovery states it.
// Given the Briefing screen with the edition of the seed radarnik-edition, when the scenario reads the computed
// styles of every visible text element of briefing-panel, then every font is the system stack of src/styles.css,
// every text colour against its nearest painted background measures 4.5:1 or better, and every colour is a v1 value.
import { test, expect } from '@playwright/test';
import { runMarker } from '../../support/env';
import { seed } from '../../support/job';
import { useEditionSettings } from '../../support/edition-settings';

// The system font stack of src/styles.css and design/ai-news-app/v1 (Type scale), compared without quotes or spaces.
const SYSTEM_STACK = '-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif';

// The v1 text and background colours (design/ai-news-app/v1, Colours and contrast pairs); the ticker pair
// #1A1C21 on #EEF2FB and #1F4FD1, the colour of the selected tab and of a link, among them.
const V1_COLOURS = [
  '#1A1C21', '#3D424C', '#545A66', '#1F4FD1', '#FFFFFF', '#6B3FA0', '#0B6E5E', '#A5470B', '#4A5363',
  '#7A1414', '#FDECEC', '#5C3F00', '#FFF1C7', '#8A2E00', '#FFE6DA', '#EEF2FB', '#F4F5F7',
];

type TextStyle = { text: string; font: string; colour: string; background: string };

const squash = (font: string) => font.replace(/["']/g, '').replace(/\s*,\s*/g, ',').trim().toLowerCase();

// An rgb() or rgba() value as #RRGGBB.
function hex(value: string): string {
  const parts = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
  expect(parts, `a computed colour: ${value}`).not.toBeNull();
  return `#${parts!.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

// WCAG relative luminance and contrast ratio.
function luminance(colour: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(colour.slice(start, start + 2), 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test(
  '214-AC-7: every text of the Briefing screen uses the system stack, 4.5:1 or better and v1 colours',
  { tag: ['@journey-read-briefing', '@surface-app', '@story-214'] },
  async ({ page }) => {
    // Given: the Briefing screen with the edition of the run
    const run = runMarker();
    seed('radarnik-edition', run);
    await useEditionSettings(page);
    await page.goto('/');
    const tab = page.getByTestId('nav-briefing');
    await expect(tab, 'first unmet step (214): the Daily Debrief tab').toBeVisible();
    await tab.tap();
    const panel = page.getByTestId('briefing-panel');
    await expect(panel, 'first unmet step (214): the Briefing panel').toBeVisible();
    await expect(panel.getByTestId('briefing-story'), 'first unmet step (214): the 6 stories').toHaveCount(6);
    await expect(panel.getByTestId('briefing-ticker'), 'first unmet step (214): the ticker').toBeVisible();

    // When: the scenario reads the computed styles of every visible text element of the panel
    const styles: TextStyle[] = await panel.evaluate((root) => {
      const painted = (node: Element | null): string => {
        for (let at = node; at; at = at.parentElement) {
          const background = getComputedStyle(at).backgroundColor;
          const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(background);
          if (background !== 'transparent' && !(alpha && Number(alpha[1]) === 0)) return background;
        }
        return 'rgb(255, 255, 255)';
      };
      // The element's own text: its direct text nodes (a Text node's data is always a string).
      const ownText = (node: Element) => Array.from(node.childNodes).filter((child): child is Text => child instanceof Text).map((child) => child.data).join('').trim();
      return Array.from(root.querySelectorAll('*'))
        .filter((node) => node.getClientRects().length > 0 && ownText(node) !== '')
        .map((node) => {
          const style = getComputedStyle(node);
          return { text: ownText(node).slice(0, 40), font: style.fontFamily, colour: style.color, background: painted(node) };
        });
    });

    // Then: the system stack, 4.5:1 or better, and v1 colours, for every text element (asserted non-empty first)
    expect(styles.length, 'first unmet step (214): visible text elements in the panel').toBeGreaterThan(0);
    for (const style of styles) {
      expect(squash(style.font), `first unmet step (214): the system stack for "${style.text}"`).toBe(squash(SYSTEM_STACK));
      const colour = hex(style.colour);
      const background = hex(style.background);
      expect(V1_COLOURS, `first unmet step (214): the text colour of "${style.text}" is a v1 value`).toContain(colour);
      expect(V1_COLOURS, `first unmet step (214): the background of "${style.text}" is a v1 value`).toContain(background);
      expect(ratio(colour, background), `first unmet step (214): "${style.text}" ${colour} on ${background} at 4.5:1 or better`).toBeGreaterThanOrEqual(4.5);
    }
  },
);
