// How the Watch page lays the list out: one section per event, each event's matches grouped by label. Plain, so the
// tests read the layout's order in Node.
import type { ShownEntry } from './list.ts';
import { LABELS } from './page.ts';
import type { Label } from './page.ts';

export interface LabelGroup {
  label: Label;
  entries: ShownEntry[];
}

export interface EventSection {
  event: string;
  /** The first and last day (`YYYY-MM-DD`) of the event's listed matches. */
  from: string;
  to: string;
  groups: LabelGroup[];
}

/**
 * The list as the page shows it: events in the order of their best match in the list, so the list's first match
 * opens the page; in each event, its labels best first, and each label's matches in the list's own order. The order
 * says nothing the list's order doesn't (stakes, then newest, inside a label).
 */
export function eventSections(entries: ShownEntry[]): EventSection[] {
  const events = new Map<string, ShownEntry[]>();
  for (const entry of entries) events.set(entry.event, [...(events.get(entry.event) ?? []), entry]);
  return [...events].map(([event, listed]) => {
    const days = listed.map((entry) => entry.date).sort();
    return {
      event,
      from: days[0] as string,
      to: days[days.length - 1] as string,
      groups: LABELS
        .map((label) => ({ label, entries: listed.filter((entry) => entry.label === label) }))
        .filter((group) => group.entries.length),
    };
  });
}

const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const YEAR = new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: 'UTC' });
const at = (day: string) => new Date(`${day}T00:00:00Z`);

/**
 * "2 Nov 2026", "2 Nov–8 Nov 2026", "30 Dec 2026–2 Jan 2027". The month is written on both days: "1–2 Nov" would read
 * as a score, and the build check (tools/check-build.mjs) would stop it.
 */
export function dayRange(from: string, to: string): string {
  const [start, end] = [at(from), at(to)];
  const year = YEAR.format(end);
  if (from === to) return `${DAY_MONTH.format(end)} ${year}`;
  const startYear = YEAR.format(start) === year ? '' : ` ${YEAR.format(start)}`;
  return `${DAY_MONTH.format(start)}${startYear}–${DAY_MONTH.format(end)} ${year}`;
}
