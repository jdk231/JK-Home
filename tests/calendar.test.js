import test from 'node:test';
import assert from 'node:assert/strict';
import { expandFeed, validateEvent, localFeed } from '../server/calendar.js';
import { isPublicAddress, normalizeFeedUrl } from '../server/feed.js';

process.env.TZ = 'America/Chicago';
const ics = events => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events}\r\nEND:VCALENDAR`;
const event = lines => `BEGIN:VEVENT\r\n${lines}\r\nEND:VEVENT`;
test('weekly recurrence preserves home wall time across daylight saving and respects exclusions', () => {
  const feed = ics(event('UID:weekly\r\nSUMMARY:Practice\r\nDTSTART;TZID=America/Chicago:20261025T090000\r\nDTEND;TZID=America/Chicago:20261025T100000\r\nRRULE:FREQ=WEEKLY;COUNT=4\r\nEXDATE;TZID=America/Chicago:20261108T090000'));
  const events = expandFeed(feed, '2026-10-24T00:00:00-05:00', '2026-11-20T00:00:00-06:00');
  assert.deepEqual(events.map(e => e.start), ['2026-10-25T14:00:00.000Z', '2026-11-01T15:00:00.000Z', '2026-11-15T15:00:00.000Z']);
});
test('recurrence overrides replace title, time, location, notes and cancel occurrences', () => {
  const feed = ics([
    event('UID:meeting\r\nSUMMARY:Meeting\r\nDTSTART:20261019T140000Z\r\nDTEND:20261019T150000Z\r\nRRULE:FREQ=DAILY;COUNT=3\r\nLOCATION:Old room'),
    event('UID:meeting\r\nRECURRENCE-ID:20261020T140000Z\r\nDTSTART:20261020T160000Z\r\nDTEND:20261020T170000Z\r\nSUMMARY:Moved meeting\r\nLOCATION:New room\r\nDESCRIPTION:Bring notes'),
    event('UID:meeting\r\nRECURRENCE-ID:20261021T140000Z\r\nDTSTART:20261021T140000Z\r\nDTEND:20261021T150000Z\r\nSTATUS:CANCELLED'),
  ].join('\r\n'));
  const events = expandFeed(feed, '2026-10-18', '2026-10-23');
  assert.equal(events.length, 2); assert.equal(events[1].title, 'Moved meeting');
  assert.equal(events[1].start, '2026-10-20T16:00:00.000Z'); assert.equal(events[1].location, 'New room'); assert.equal(events[1].notes, 'Bring notes');
});
test('all-day recurring and multi-day events retain exclusive end dates across DST', () => {
  const feed = ics(event('UID:holiday\r\nSUMMARY:Long weekend\r\nDTSTART;VALUE=DATE:20261031\r\nDTEND;VALUE=DATE:20261103\r\nRRULE:FREQ=WEEKLY;COUNT=2'));
  const events = expandFeed(feed, '2026-10-30T00:00:00-05:00', '2026-11-14T00:00:00-06:00');
  assert.deepEqual(events.map(e => [e.start, e.end]), [['2026-10-31', '2026-11-03'], ['2026-11-07', '2026-11-10']]);
});
test('moved overrides enter a new visible range even if the original date was outside it', () => {
  const feed = ics([
    event('UID:moved\r\nSUMMARY:Original\r\nDTSTART:20261001T140000Z\r\nDTEND:20261001T150000Z\r\nRRULE:FREQ=WEEKLY;COUNT=2'),
    event('UID:moved\r\nRECURRENCE-ID:20261008T140000Z\r\nDTSTART:20261020T160000Z\r\nDTEND:20261020T170000Z\r\nSUMMARY:Rescheduled'),
  ].join('\r\n'));
  const events = expandFeed(feed, '2026-10-19', '2026-10-26');
  assert.equal(events.length, 1); assert.equal(events[0].title, 'Rescheduled');
});
test('local events export and re-import with Unicode, escaped text, timezone, and recurrence', () => {
  const data = validateEvent({ title: 'Dinner, friends; café', allDay: false, start: '2026-10-19T18:00', end: '2026-10-19T19:00', repeat: 'weekly', notes: 'Line one\nLine two', location: 'Home' }, 'America/Chicago');
  const events = expandFeed(localFeed([{ ...data, id: 'local-1' }]), '2026-10-19T00:00:00-05:00', '2026-11-03T00:00:00-06:00');
  assert.equal(events.length, 3); assert.equal(events[0].title, 'Dinner, friends; café'); assert.equal(events[0].notes, 'Line one\nLine two');
  assert.equal(events[2].start, '2026-11-03T00:00:00.000Z');
});
test('invalid ranges and feeds are rejected', () => {
  assert.throws(() => expandFeed('<html>not a feed</html>', '2026-10-01', '2026-11-01'), /valid .ics/);
  assert.throws(() => validateEvent({ title: 'Bad end', start: '2026-10-19T10:00', end: '2026-10-19T09:00' }, 'America/Chicago'), /end must be after/);
});
test('calendar fetches accept HTTPS and reject credentials and private network targets', () => {
  assert.equal(normalizeFeedUrl('webcal://example.com/calendar.ics'), 'https://example.com/calendar.ics');
  assert.throws(() => normalizeFeedUrl('http://example.com/cal.ics'));
  assert.throws(() => normalizeFeedUrl('https://user:password@example.com/cal.ics'));
  for (const ip of ['127.0.0.1', '10.0.0.1', '192.168.1.1', '172.16.0.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fc00::1', 'fe80::1']) assert.equal(isPublicAddress(ip), false, ip);
  assert.equal(isPublicAddress('8.8.8.8'), true);
});
