import { DateTime } from 'luxon';
import { onDay } from './lib.js';

// Position against local clock labels rather than elapsed hours, including DST days.
export function layoutTimedEvents(events, day, minimumMinutes = 30) {
  const startOfDay = day.startOf('day');
  const endOfDay = startOfDay.plus({ days: 1 });
  const minutes = time => time.hour * 60 + time.minute + time.second / 60;
  const entries = events.filter(event => !event.allDay && onDay(event, day)).map(event => {
    const start = DateTime.fromISO(event.start).setZone(day.zoneName);
    const end = DateTime.fromISO(event.end).setZone(day.zoneName);
    const top = start < startOfDay ? 0 : minutes(start);
    const bottom = end >= endOfDay ? 1440 : minutes(end);
    // Keep short and zero-duration events tappable. A DST rollback can make the
    // end's wall-clock value earlier than the start, so preserve its duration.
    const actualMinutes = Math.max(0, end.diff(start, 'minutes').minutes);
    const endMinute = Math.min(1440, Math.max(top + minimumMinutes, bottom < top ? top + actualMinutes : bottom));
    return { event, startMinute: top, endMinute, column: 0, columns: 1 };
  }).sort((a, b) => a.startMinute - b.startMinute || b.endMinute - a.endMinute || a.event.id.localeCompare(b.event.id));

  let group = []; let groupEnd = -1;
  function finishGroup() {
    const columnEnds = [];
    for (const entry of group) {
      let column = columnEnds.findIndex(end => end <= entry.startMinute);
      if (column < 0) column = columnEnds.length;
      columnEnds[column] = entry.endMinute;
      entry.column = column;
    }
    for (const entry of group) entry.columns = columnEnds.length;
  }
  for (const entry of entries) {
    if (entry.startMinute >= groupEnd) { finishGroup(); group = []; groupEnd = -1; }
    group.push(entry); groupEnd = Math.max(groupEnd, entry.endMinute);
  }
  finishGroup();
  return entries;
}
