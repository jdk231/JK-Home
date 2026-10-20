import ical from 'node-ical';
import { DateTime } from 'luxon';

export const COLORS = ['sage', 'peach', 'lavender', 'blue', 'rose', 'gold'];
export function validateFeed(text) {
  if (typeof text !== 'string' || !/^BEGIN:VCALENDAR\s*$/im.test(text) || !/^END:VCALENDAR\s*$/im.test(text)) {
    throw new Error('This is not a valid .ics calendar. Check the link or file and try again.');
  }
  if (Buffer.byteLength(text) > 5 * 1024 * 1024) throw new Error('Calendar exceeds the 5 MB limit.');
}
const plainText = value => typeof value === 'object' && value !== null ? String(value.val || '') : String(value || '');
function dayOf(date) {
  // node-ical normalizes VALUE=DATE occurrences to host-local midnight.
  // Date-only values must retain those calendar components, never shift to UTC.
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function expandFeed(text, from, to) {
  validateFeed(text);
  const parsed = ical.sync.parseICS(text);
  const output = [];
  for (const event of Object.values(parsed)) {
    if (event.type !== 'VEVENT' || !event.start || event.status === 'CANCELLED') continue;
    const options = { from: new Date(from), to: new Date(to), expandOngoing: true };
    const instances = ical.expandRecurringEvent(event, options);
    // A moved occurrence may enter this window even when its original recurrence
    // date is outside it. Include detached overrides explicitly, then deduplicate.
    for (const override of new Set(Object.values(event.recurrences || {}))) {
      if (override.start && override.status !== 'CANCELLED') instances.push(...ical.expandRecurringEvent({ ...override, rrule: undefined }, options));
    }
    for (const instance of instances) {
      const source = instance.event || event;
      if (source.status === 'CANCELLED') continue;
      const start = instance.start;
      const end = instance.end || new Date(start.getTime() + (instance.isFullDay ? 86400000 : 3600000));
      const allDay = instance.isFullDay;
      const startDay = allDay ? dayOf(start) : null;
      const daySpan = allDay && source.end ? Math.max(1, Math.round(DateTime.fromISO(dayOf(source.end), { zone: 'UTC' }).diff(DateTime.fromISO(dayOf(source.start), { zone: 'UTC' }), 'days').days)) : 1;
      output.push({
        id: `${event.uid || 'event'}:${start.toISOString()}`,
        title: plainText(instance.summary || event.summary) || 'Untitled event',
        start: allDay ? startDay : start.toISOString(),
        end: allDay ? DateTime.fromISO(startDay, { zone: 'UTC' }).plus({ days: daySpan }).toISODate() : end.toISOString(),
        allDay, location: plainText(source.location ?? event.location),
        notes: plainText(source.description ?? event.description), recurring: !!event.rrule,
      });
      if (output.length > 10000) throw new Error('Too many events in this date range.');
    }
  }
  const fromDay = DateTime.fromISO(from).toISODate();
  const toDay = DateTime.fromISO(to).toISODate();
  return [...new Map(output.map(e => [e.id, e])).values()].filter(e => e.allDay
    ? e.start < toDay && e.end > fromDay
    : new Date(e.start) < new Date(to) && (new Date(e.end) > new Date(from) || e.start === e.end && new Date(e.start) >= new Date(from)));
}

export function validateEvent(body, timezone) {
  const title = String(body.title || '').trim();
  if (!title || title.length > 200) throw new Error('Add a title of 1–200 characters.');
  const allDay = body.allDay === true;
  const start = DateTime.fromISO(String(body.start), { zone: timezone });
  const end = DateTime.fromISO(String(body.end), { zone: timezone });
  if (!start.isValid || !end.isValid || end <= start) throw new Error('The end must be after the start.');
  if (!['none', 'daily', 'weekly', 'monthly'].includes(body.repeat || 'none')) throw new Error('Choose a valid repeat option.');
  return { title, allDay, start: allDay ? start.toISODate() : start.toUTC().toISO(), end: allDay ? end.toISODate() : end.toUTC().toISO(),
    timezone, repeat: body.repeat || 'none', location: String(body.location || '').slice(0, 500), notes: String(body.notes || '').slice(0, 5000) };
}
const escapeICS = value => String(value || '').replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll(';', '\\;').replaceAll(',', '\\,').replaceAll('\r', '');
function foldICS(line) {
  let output = ''; let bytes = 0;
  for (const character of line) {
    const size = Buffer.byteLength(character);
    if (bytes + size > 75) { output += '\r\n '; bytes = 1; }
    output += character; bytes += size;
  }
  return output;
}
export function localFeed(events) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calendar App//Family Calendar//EN'];
  for (const event of events) {
    const zone = event.timezone || 'America/Chicago';
    const when = value => event.allDay ? value.replaceAll('-', '') : DateTime.fromISO(value, { zone }).toFormat("yyyyMMdd'T'HHmmss");
    const params = event.allDay ? ';VALUE=DATE' : `;TZID=${zone}`;
    const stamp = DateTime.fromISO(event.updatedAt || event.createdAt || event.start, { zone }).toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
    lines.push('BEGIN:VEVENT', `UID:${event.id}`, `DTSTAMP:${stamp}`, `SUMMARY:${escapeICS(event.title)}`, `DTSTART${params}:${when(event.start)}`, `DTEND${params}:${when(event.end)}`, `LOCATION:${escapeICS(event.location)}`, `DESCRIPTION:${escapeICS(event.notes)}`);
    if (event.repeat !== 'none') lines.push(`RRULE:FREQ=${event.repeat.toUpperCase()}`);
    lines.push('END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR'].map(foldICS).join('\r\n');
}
