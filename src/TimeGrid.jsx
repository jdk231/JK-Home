import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import { layoutTimedEvents } from './calendar-layout.js';
import { onDay, timeLabel } from './lib.js';

const HOUR_HEIGHT = 64;
const hours = Array.from({ length: 24 }, (_, hour) => hour);

export default function TimeGrid({ from, days, events, calendars, settings, now, onOpen, onAdd, onSelectDay }) {
  const scroll = useRef(null);
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => from.plus({ days: i })), [from.toISODate(), days, settings.timezone]);
  const key = `${from.toISODate()}:${days}`;
  useEffect(() => {
    const includesToday = dates.some(day => day.hasSame(now, 'day'));
    const hour = includesToday ? Math.max(0, Math.min(18, now.hour - 1)) : 7;
    scroll.current?.scrollTo({ top: hour * HOUR_HEIGHT, behavior: 'auto' });
  }, [key]);
  useEffect(() => {
    const element = scroll.current;
    const observer = new ResizeObserver(() => setScrollbarWidth(element.offsetWidth - element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const calendarFor = event => calendars.find(calendar => calendar.id === event.calendarId);
  const hourLabel = hour => settings.clock24 ? `${String(hour).padStart(2, '0')}:00` : `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;

  return <div className={`time-calendar ${days === 1 ? 'single-day' : ''}`} style={{ '--day-count': days, '--hour-height': `${HOUR_HEIGHT}px`, '--scrollbar-width': `${scrollbarWidth}px` }} aria-label={days === 1 ? 'Day calendar' : 'Week calendar'}>
    <div className="time-day-headings">
      <div className="time-zone-label" title={settings.timezone}>{now.toFormat('ZZZZ')}</div>
      {dates.map(day => <button key={day.toISODate()} className={`time-day-heading ${day.hasSame(now, 'day') ? 'is-today' : ''}`} onClick={() => onSelectDay(day)} aria-label={`Show ${day.toFormat('cccc, LLLL d')} in Day view`}>
        <span>{day.toFormat(days === 1 ? 'cccc' : 'ccc')}</span><strong>{day.day}</strong>
      </button>)}
    </div>
    <div className="all-day-row">
      <span className="all-day-label">All day</span>
      {dates.map(day => <div className={`all-day-cell ${day.hasSame(now, 'day') ? 'is-today' : ''}`} key={day.toISODate()}>
        {events.filter(event => event.allDay && onDay(event, day)).map(event => <button key={event.id} className={`all-day-event ${calendarFor(event)?.color || 'sage'}`} onClick={() => onOpen(event)} title={event.title}>{event.title}</button>)}
      </div>)}
    </div>
    <div className="time-scroll" ref={scroll} tabIndex={0} aria-label="Hourly calendar, scroll to see all 24 hours">
      <div className="time-columns">
        <div className="hour-labels" aria-hidden="true">{hours.map(hour => <span key={hour} style={{ top: hour * HOUR_HEIGHT }}>{hourLabel(hour)}</span>)}</div>
        {dates.map(day => {
          const today = day.hasSame(now, 'day');
          return <div className={`time-day-column ${today ? 'is-today' : ''}`} key={day.toISODate()} aria-label={day.toFormat('cccc, LLLL d')}>
            {hours.map(hour => <button className="hour-slot" key={hour} style={{ top: hour * HOUR_HEIGHT }} aria-label={`Add event ${day.toFormat('LLLL d')} at ${hourLabel(hour)}`} onClick={() => onAdd(day.set({ hour, minute: 0, second: 0, millisecond: 0 }))} />)}
            {layoutTimedEvents(events, day).map(({ event, startMinute, endMinute, column, columns }) => {
              const calendar = calendarFor(event);
              const short = endMinute - startMinute <= 30;
              return <button key={event.id} className={`timed-event ${short ? 'is-short' : ''} ${calendar?.color || 'sage'}`} style={{ top: startMinute / 60 * HOUR_HEIGHT, height: (endMinute - startMinute) / 60 * HOUR_HEIGHT, left: `calc(${column / columns * 100}% + 3px)`, width: `calc(${100 / columns}% - 6px)` }} onClick={() => onOpen(event)} aria-label={`${event.title}, ${timeLabel(event, settings)}, ${calendar?.name || 'Calendar'}`} title={`${event.title}\n${timeLabel(event, settings)}–${DateTime.fromISO(event.end).setZone(settings.timezone).toFormat(settings.clock24 ? 'HH:mm' : 'h:mm a')}\n${calendar?.name || ''}`}>
                <strong>{event.title}</strong>{!short && <span>{timeLabel(event, settings)}{event.location ? ` · ${event.location}` : ''}</span>}
              </button>;
            })}
            {today && <div className="current-time-line" style={{ top: (now.hour + now.minute / 60) * HOUR_HEIGHT }} aria-label={`Current time ${now.toFormat('h:mm a')}`}><span /></div>}
          </div>;
        })}
      </div>
    </div>
  </div>;
}
