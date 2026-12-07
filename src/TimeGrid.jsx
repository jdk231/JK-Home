import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { layoutTimedEvents, timedEventTimeLabel } from './calendar-layout.js';
import { onDay } from './lib.js';

const hours = Array.from({ length: 24 }, (_, hour) => hour);
const zoomOptions = [3, 5, 7, 24];
const zoomKey = 'jk-home-calendar-visible-hours';
function savedZoom() {
  try { const value = Number(localStorage.getItem(zoomKey)); return zoomOptions.includes(value) ? value : 5; }
  catch { return 5; }
}
const clampHour = (hour, visibleHours) => Math.max(0, Math.min(24 - visibleHours, hour));
function clockLabel(hour, clock24) {
  const total = Math.max(0, Math.min(1440, Math.round(hour * 60)));
  if (total === 1440) return clock24 ? '24:00' : 'Midnight';
  const h = Math.floor(total / 60), m = total % 60;
  return clock24 ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` : `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

// Keep event/date formatting out of scroll-driven toolbar updates on the tablet.
const TimedColumns = memo(function TimedColumns({ layouts, hourHeight, calendars, settings, now, onOpen, onAdd }) {
  const calendarById = new Map(calendars.map(calendar => [calendar.id, calendar]));
  return <div className="time-columns">
    <div className="hour-labels" aria-hidden="true">{hours.map(hour => <span key={hour} style={{ top: hour * hourHeight }}>{clockLabel(hour, settings.clock24)}</span>)}</div>
    {layouts.map(({ day, entries }) => {
      const today = day.hasSame(now, 'day');
      return <div className={`time-day-column ${today ? 'is-today' : ''}`} key={day.toISODate()} aria-label={day.toFormat('cccc, LLLL d')}>
        {hours.map(hour => <button className="hour-slot" key={hour} style={{ top: hour * hourHeight }} aria-label={`Add event ${day.toFormat('LLLL d')} at ${clockLabel(hour, settings.clock24)}`} onClick={() => onAdd(day.set({ hour, minute: 0, second: 0, millisecond: 0 }))} />)}
        {entries.map(({ event, startMinute, endMinute, column, columns }) => {
          const calendar = calendarById.get(event.calendarId);
          const short = DateTime.fromISO(event.end).diff(DateTime.fromISO(event.start), 'minutes').minutes <= 30;
          const timeText = timedEventTimeLabel(event, day, settings);
          const fullEnd = DateTime.fromISO(event.end).setZone(settings.timezone).toFormat(settings.clock24 ? 'HH:mm' : 'h:mm a');
          const tooltipTime = timeText.includes('–') || timeText.startsWith('Until ') || timeText.startsWith('From ') ? timeText : `${timeText}–${fullEnd}`;
          return <div key={event.id} className={`timed-event ${short ? 'is-short' : ''} ${calendar?.color || 'sage'}`} style={{ top: startMinute / 60 * hourHeight, height: (endMinute - startMinute) / 60 * hourHeight, left: `calc(${column / columns * 100}% + 3px)`, width: `calc(${100 / columns}% - 6px)` }}>
            <button type="button" className="timed-event-hit" onClick={() => onOpen(event)} aria-label={`${event.title}, ${timeText}, ${calendar?.name || 'Calendar'}`} title={`${event.title}\n${tooltipTime}\n${calendar?.name || ''}`} />
            <div className="timed-event-content" aria-hidden="true">
              <strong>{event.title}</strong>{!short && <span>{timeText}{event.location ? ` · ${event.location}` : ''}</span>}
            </div>
          </div>;
        })}
        {today && <div className="current-time-line" style={{ top: (now.hour + now.minute / 60) * hourHeight }} aria-label={`Current time ${now.toFormat(settings.clock24 ? 'HH:mm' : 'h:mm a')}`}><span /></div>}
      </div>;
    })}
  </div>;
});

export default function TimeGrid({ from, days, events, calendars, settings, now, onOpen, onAdd, onSelectDay }) {
  const scroll = useRef(null);
  const [visibleHours, setVisibleHours] = useState(savedZoom);
  const [height, setHeight] = useState(0);
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  const [rangeStart, setRangeStart] = useState(7);
  const focusedHour = useRef(7), previousContext = useRef('');
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => from.plus({ days: i })), [from.toISODate(), days, settings.timezone]);
  const context = `${from.toISODate()}:${days}:${settings.timezone}`;
  const includesToday = dates.some(day => day.hasSame(now, 'day'));
  const fullDay = visibleHours === 24;
  const hourHeight = (height || 600) / visibleHours;
  const minimumPixels = fullDay ? 20 : days === 1 ? 64 : days === 3 ? 60 : 52;
  const layouts = useMemo(() => dates.map(day => ({ day, entries: layoutTimedEvents(events, day, Math.max(15, minimumPixels / hourHeight * 60)) })), [dates, events, hourHeight, minimumPixels]);
  const calendarFor = event => calendars.find(calendar => calendar.id === event.calendarId);

  useLayoutEffect(() => {
    const element = scroll.current;
    const measure = () => { setHeight(element.clientHeight); setScrollbarWidth(element.offsetWidth - element.clientWidth); };
    measure();
    const observer = new ResizeObserver(measure); observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // Clock ticks must not pull the user away from the hours they are browsing.
  useLayoutEffect(() => {
    if (previousContext.current !== context) {
      focusedHour.current = includesToday ? Math.max(0, now.hour - 1) : 7;
      previousContext.current = context;
    }
    const target = fullDay ? 0 : clampHour(focusedHour.current, visibleHours);
    if (!fullDay) focusedHour.current = target;
    scroll.current.scrollTop = target * hourHeight;
    setRangeStart(target);
  }, [context, hourHeight, visibleHours]);
  useEffect(() => { try { localStorage.setItem(zoomKey, String(visibleHours)); } catch {} }, [visibleHours]);

  function scrolled() {
    const hour = clampHour(scroll.current.scrollTop / hourHeight, visibleHours);
    if (!fullDay) focusedHour.current = hour;
    setRangeStart(Math.round(hour * 60) / 60);
  }
  function showHour(hour) {
    const target = clampHour(hour, visibleHours);
    focusedHour.current = target;
    scroll.current.scrollTop = target * hourHeight;
    setRangeStart(target);
  }
  const rangeLabel = fullDay ? 'All 24 hours' : `${clockLabel(rangeStart, settings.clock24)} – ${clockLabel(Math.min(24, rangeStart + visibleHours), settings.clock24)}`;

  return <div className={`time-calendar ${days === 1 ? 'single-day' : days === 3 ? 'three-day' : ''} ${fullDay ? 'full-day-overview' : 'focused-hours'}`} style={{ '--day-count': days, '--hour-height': `${hourHeight}px`, '--scrollbar-width': `${scrollbarWidth}px` }} aria-label={days === 1 ? 'Day calendar' : days === 3 ? 'Three-day calendar' : 'Week calendar'}>
    <div className="time-window-toolbar" data-no-calendar-swipe>
      <label className="time-zoom"><span>Time zoom</span><select aria-label="Hours visible" value={visibleHours} onChange={event => setVisibleHours(Number(event.target.value))}>
        {zoomOptions.map(value => <option value={value} key={value}>{value === 24 ? 'Full day' : `${value} hours`}</option>)}
      </select></label>
      <div className="time-window-navigation"><button className="icon-button" aria-label="Earlier hours" title="Earlier hours" disabled={fullDay || rangeStart <= 0} onClick={() => showHour(focusedHour.current - visibleHours + 1)}><ChevronLeft size={20} /></button>
        <span className="time-window-range">{rangeLabel}</span>
        <button className="icon-button" aria-label="Later hours" title="Later hours" disabled={fullDay || rangeStart + visibleHours >= 23.99} onClick={() => showHour(focusedHour.current + visibleHours - 1)}><ChevronRight size={20} /></button>
      </div>
      {includesToday && <button className="today-button time-now-button" disabled={fullDay} onClick={() => showHour(now.hour - 1)}>Now</button>}
    </div>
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
    <div className="time-scroll" ref={scroll} onScroll={scrolled} role="region" tabIndex={0} aria-label={fullDay ? 'Hourly calendar, all 24 hours visible' : `Hourly calendar, ${visibleHours} hours visible; scroll for earlier or later hours`}>
      <TimedColumns layouts={layouts} hourHeight={hourHeight} calendars={calendars} settings={settings} now={now} onOpen={onOpen} onAdd={onAdd} />
    </div>
  </div>;
}
