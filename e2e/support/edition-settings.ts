// The settings of the debrief day as the scenarios read them (priitkustala/ai-news#304, the added scope of 2026-12-25
// on no hardcoded values; Decisions rows 2321, 2322 and 2345): the one settings row of the backend (publish_time,
// draft_time, time_zone, word_limit), read by the backend command edition-settings through the same relay as seed
// (support/backend.ts), never the database. No visitor reads that row, so the app keeps its own copy in config.js
// (scripts/build.mjs); every seed moves time_zone of the row (the run clock: the local time is one hour after the
// publish hour), so a scenario gives its page the four values of the row it read after its seed (useEditionSettings),
// and the page then runs as a build with those four values would. Every date, hour, zone and limit of the debrief
// scenarios is computed from here.
import type { Page } from '@playwright/test';
import { lastJsonObject, runBackend } from './backend';

export interface EditionSettings {
  publish_time: string;
  draft_time: string;
  time_zone: string;
  word_limit: number;
}

const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/;
const DAY = 24 * 60 * 60 * 1000;

function refuse(field: string, row: unknown): never {
  throw new Error(`edition-settings: the settings row has no valid ${field}: ${JSON.stringify(row)}`);
}

// A time of day of the row (publish_time or draft_time) as HH:MM:SS, refused by name.
function timeField(row: Record<string, unknown>, field: 'publish_time' | 'draft_time'): string {
  const value = row[field];
  if (typeof value !== 'string' || !TIME.test(value)) refuse(`${field} (HH:MM:SS)`, row);
  return value;
}

// The zone of the row, refused by name; a zone the date format does not know is refused with its error as the cause.
function zoneField(row: Record<string, unknown>): string {
  const value = row.time_zone;
  if (typeof value !== 'string' || value === '') refuse('time_zone', row);
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
  } catch (error) {
    throw new Error(`edition-settings: time_zone ${value} is not a time zone.`, { cause: error });
  }
  return value;
}

// The word limit of the row as a positive whole number, refused by name.
function limitField(row: Record<string, unknown>): number {
  const value = row.word_limit;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) refuse('word_limit (a positive whole number)', row);
  return value;
}

// The one schema of the row (code-quality rule 1): each field required, a missing or malformed one refused by name,
// one helper per kind of field.
export function parseEditionSettings(row: Record<string, unknown> | undefined): EditionSettings {
  if (row === undefined) throw new Error('edition-settings: the command printed no settings row as its last line.');
  return { publish_time: timeField(row, 'publish_time'), draft_time: timeField(row, 'draft_time'), time_zone: zoneField(row), word_limit: limitField(row) };
}

// The command edition-settings with flags (none: the row as it stands; --reset; --publish HH:MM and the others of the
// backend command); a refusal fails the set-up with the command's message. Returns the row it printed.
export function editionSettingsCommand(flags: string[] = []): EditionSettings {
  const result = runBackend(['edition-settings', ...flags]);
  if (result.exitCode !== 0) {
    throw new Error(`edition-settings ${flags.join(' ')} failed (exit ${result.exitCode}): ${result.stderr.trim()}`);
  }
  return parseEditionSettings(lastJsonObject(result.stdout));
}

// The settings row as it stands.
export function readEditionSettings(): EditionSettings {
  return editionSettingsCommand();
}

// The date in time_zone of an instant moved by whole days (1 is tomorrow), as YYYY-MM-DD.
export function zoneDate(settings: EditionSettings, days: number, instant: number = Date.now()): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: settings.time_zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instant));
  return new Date(Date.parse(`${today}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

// An hour of the row (HH:MM:SS) as the screens show it: HH:MM.
export function hourText(time: string): string {
  return time.slice(0, 5);
}

// The wall clock of time_zone at an instant, read as if it were UTC (epoch milliseconds).
function wallClock(zone: string, instant: number): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(instant))
      .map((part) => [part.type, part.value]),
  );
  return Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
}

// The instant of an hour (HH:MM or HH:MM:SS) of a date in time_zone, in epoch milliseconds.
export function instantOf(settings: EditionSettings, date: string, time: string): number {
  const guess = Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`);
  const first = guess - (wallClock(settings.time_zone, guess) - guess);
  return guess - (wallClock(settings.time_zone, first) - first);
}

// The override: before the page's own scripts run, the four edition keys of window.AI_NEWS_CONFIG take the values of
// the row whatever config.js sets (an init script in the form of support/platform.ts; page.route is not used, WebKit
// requests bypass it, S-09 finding B2). Every other key of config.js stays as built and is never read here.
export async function overrideEditionSettings(page: Page, settings: EditionSettings): Promise<void> {
  await page.addInitScript((values) => {
    let binding: unknown;
    Object.defineProperty(window, 'AI_NEWS_CONFIG', {
      configurable: true,
      get: () => binding,
      set: (built: unknown) => {
        binding = { ...(built as object), ...values };
      },
    });
  }, { ...settings });
}

const applied = new WeakMap<Page, EditionSettings>();

// The row read after the seed and given to the page before its first navigation, once per page; returns the row the
// page runs with. A scenario that changes the row gives the new row to a fresh page.
export async function useEditionSettings(page: Page): Promise<EditionSettings> {
  const known = applied.get(page);
  if (known) return known;
  const settings = readEditionSettings();
  await overrideEditionSettings(page, settings);
  applied.set(page, settings);
  return settings;
}
