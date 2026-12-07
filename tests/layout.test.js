import test from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { layoutTimedEvents, timedEventTimeLabel } from '../src/calendar-layout.js';
import { rangeFor, onDay } from '../src/lib.js';

const day = DateTime.fromISO('2026-10-20', { zone: 'America/Chicago' });
const event = (id, start, end, extra = {}) => ({ id, start: `2026-10-20T${start}:00-05:00`, end: `2026-10-20T${end}:00-05:00`, ...extra });

test('Day view requests one local calendar day, including a DST transition', () => {
  for (const date of [day, DateTime.fromISO('2026-11-01', { zone: day.zoneName })]) {
    const range = rangeFor(date, 'day', 1);
    assert.equal(range.days, 1);
    assert.equal(range.from.toISODate(), date.toISODate());
    assert.equal(range.to.toISODate(), date.plus({ days: 1 }).toISODate());
  }
  assert.equal(rangeFor(DateTime.fromISO('2026-11-01', { zone: day.zoneName }), 'day', 1).to.diff(DateTime.fromISO('2026-11-01', { zone: day.zoneName }), 'hours').hours, 25);
  assert.equal(rangeFor(day, 'week', 0).from.weekday, 7);
  assert.equal(rangeFor(day, 'week', 1).from.weekday, 1);
});

test('overlapping events occupy separate columns and later events regain full width', () => {
  const items = layoutTimedEvents([event('a', '09:00', '10:00'), event('b', '09:30', '11:00'), event('c', '10:00', '10:30'), event('d', '12:00', '13:00')], day);
  const byId = Object.fromEntries(items.map(item => [item.event.id, item]));
  assert.equal(byId.a.startMinute, 540); assert.equal(byId.a.endMinute, 600);
  assert.equal(byId.a.columns, 2); assert.equal(byId.b.columns, 2);
  assert.notEqual(byId.a.column, byId.b.column);
  assert.equal(byId.c.column, byId.a.column);
  assert.equal(byId.d.columns, 1);
});

test('three-day view starts on the selected date and includes three local days across DST', () => {
  const start = DateTime.fromISO('2026-10-31', { zone: day.zoneName });
  const range = rangeFor(start, 'three-day', 1);
  assert.equal(range.days, 3);
  assert.equal(range.from.toISODate(), '2026-10-31');
  assert.equal(range.to.toISODate(), '2026-11-03');
  assert.equal(range.to.diff(range.from, 'hours').hours, 73);
  assert.equal(rangeFor(range.to, 'three-day', 1).from.toISODate(), '2026-11-03');
});

test('minimum card height keeps visually overlapping short events in separate columns at each zoom', () => {
  const events = [event('a', '09:00', '09:05'), event('b', '09:20', '09:25'), event('c', '12:00', '12:15')];
  const zoomed = layoutTimedEvents(events, day, 15);
  assert.equal(zoomed[0].columns, 1);
  const overview = layoutTimedEvents(events, day, 60);
  assert.equal(overview[0].columns, 2);
  assert.notEqual(overview[0].column, overview[1].column);
  assert.equal(overview[2].columns, 1);
  assert.equal(overview[0].event.start, events[0].start);
});

test('overnight events are clipped at midnight without losing either day', () => {
  const overnight = { id: 'overnight', start: '2026-10-19T23:00:00-05:00', end: '2026-10-20T02:00:00-05:00' };
  const before = layoutTimedEvents([overnight], day.minus({ days: 1 }))[0];
  const after = layoutTimedEvents([overnight], day)[0];
  assert.equal(before.startMinute, 1380); assert.equal(before.endMinute, 1440);
  assert.equal(after.startMinute, 0); assert.equal(after.endMinute, 120);
  assert.equal(layoutTimedEvents([overnight], day.plus({ days: 1 })).length, 0);
});

test('all-day events stay out of the hourly grid and zero-duration events remain visible', () => {
  const allDay = { id: 'all', allDay: true, start: '2026-10-20', end: '2026-10-21' };
  const point = event('point', '00:00', '00:00');
  assert.equal(onDay(allDay, day), true);
  assert.equal(onDay(point, day), true);
  const entries = layoutTimedEvents([allDay, point], day);
  assert.equal(entries.length, 1); assert.equal(entries[0].event.id, 'point');
  assert.equal(entries[0].endMinute - entries[0].startMinute, 30);
});

test('hourly positioning uses the home timezone and handles the repeated DST hour', () => {
  const utc = { id: 'utc', start: '2026-10-20T14:00:00Z', end: '2026-10-20T15:00:00Z' };
  assert.equal(layoutTimedEvents([utc], day)[0].startMinute, 540);
  const repeated = { id: 'fall', start: '2026-11-01T01:30:00-05:00', end: '2026-11-01T01:15:00-06:00' };
  const entry = layoutTimedEvents([repeated], DateTime.fromISO('2026-11-01', { zone: day.zoneName }))[0];
  assert.equal(entry.startMinute, 90); assert.equal(entry.endMinute, 135);
});

test('timedEventTimeLabel formats single-day, overnight, and multi-day event headings per day', () => {
  const settings = { timezone: 'America/Chicago', clock24: false };
  const single = event('single', '09:00', '11:00');
  assert.equal(timedEventTimeLabel(single, day, settings), '9:00 AM');
  assert.equal(timedEventTimeLabel(single, day, { ...settings, clock24: true }), '09:00');

  const weekend = {
    id: 'weekend',
    start: '2026-12-10T08:00:00-06:00',
    end: '2026-12-13T17:00:00-06:00',
  };
  const thu = DateTime.fromISO('2026-12-10', { zone: 'America/Chicago' });
  assert.equal(timedEventTimeLabel(weekend, thu, settings), '8:00 AM – Sun 5:00 PM');
  assert.equal(timedEventTimeLabel(weekend, thu.plus({ days: 1 }), settings), 'Thu 8:00 AM – Sun 5:00 PM');
  assert.equal(timedEventTimeLabel(weekend, thu.plus({ days: 2 }), settings), 'Thu 8:00 AM – Sun 5:00 PM');
  assert.equal(timedEventTimeLabel(weekend, thu.plus({ days: 3 }), settings), 'Until 5:00 PM');

  const midnightEnd = {
    id: 'midnight-end',
    start: '2026-12-10T08:00:00-06:00',
    end: '2026-12-14T00:00:00-06:00',
  };
  assert.equal(timedEventTimeLabel(midnightEnd, thu.plus({ days: 3 }), settings), 'From Thu 8:00 AM');

  const longTrip = {
    id: 'long-trip',
    start: '2026-12-10T08:00:00-06:00',
    end: '2026-12-18T17:00:00-06:00',
  };
  assert.equal(timedEventTimeLabel(longTrip, thu.plus({ days: 2 }), settings), 'Dec 10 8:00 AM – Dec 18 5:00 PM');
});
