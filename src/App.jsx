import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import { CalendarDays, ListTodo, ShoppingBasket, Settings, Plus, ChevronLeft, ChevronRight, RefreshCw, Maximize, Minimize, Check, ArrowUpRight, Leaf, Clock3, MapPin, Repeat2, Link, CircleCheck, WifiOff, Sparkles, MoreHorizontal, ArrowRight, Trash2, LoaderCircle, CheckCheck } from 'lucide-react';
import { api, send, rangeFor, onDay, timeLabel, demoData } from './lib.js';
import { Modal, CalendarForm, EventForm, SettingsForm, ErrorBox, Submit } from './components.jsx';

const defaults = { household: 'Our home', timezone: 'America/Chicago', clock24: false, weekStart: 1, defaultView: 'week' };
const isDemo = new URLSearchParams(window.location.search).get('demo') === '1';

function EventCard({ event, calendar, settings, compact, onClick }) {
  return <button className={`event-card ${calendar?.color || 'sage'} ${compact ? 'compact' : ''}`} onClick={onClick}>
    {!compact && <span className="event-time">{timeLabel(event, settings)}{event.recurring && <Repeat2 size={11} />}</span>}
    <span className="event-title">{compact && !event.allDay && <span className="compact-time">{DateTime.fromISO(event.start).setZone(settings.timezone).toFormat(settings.clock24 ? 'HH:mm' : 'h:mm')}</span>}{event.title}</span>
    {!compact && event.location && <span className="event-location">{event.location}</span>}
    {!compact && <span className="event-owner"><span className={`dot ${calendar?.color || 'sage'}`} />{calendar?.name}</span>}
  </button>;
}

function ItemBoard({ kind, items, calendars, onChanged, demo, notify }) {
  const [title, setTitle] = useState(''); const [calendarId, setCalendarId] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const done = items.filter(i => i.done).length;
  async function add(e) {
    e.preventDefault(); if (demo) { notify('This is a sample. Exit preview to add your own items.'); return; }
    setBusy(true); setError('');
    try { await send('/items', 'POST', { kind: kind === 'tasks' ? 'task' : 'list', title, calendarId }); setTitle(''); onChanged(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function toggle(item) {
    if (demo) { notify('This is a sample. Exit preview to use your own lists.'); return; }
    try { await send(`/items/${item.id}`, 'PUT', { done: !item.done }); onChanged(); } catch (e) { setError(e.message); }
  }
  async function remove(item) {
    if (demo) return notify('Exit preview to use your own lists.');
    try { await send(`/items/${item.id}`, 'DELETE'); onChanged(); } catch (e) { setError(e.message); }
  }
  return <div className="items-page"><div className="section-heading"><div><span className="eyebrow">THE LITTLE THINGS, TOGETHER</span><h2>{kind === 'tasks' ? 'A little help goes a long way.' : 'Good things to bring home.'}</h2><p>{kind === 'tasks' ? 'Shared tasks for a happier home.' : 'One shopping list. Everyone on the same page.'}</p></div><span className="completion"><CircleCheck size={20} />{done} of {items.length} done</span></div>
    <form className="add-item" onSubmit={add}><Plus size={21} /><input aria-label={kind === 'tasks' ? 'New task' : 'New shopping item'} required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} placeholder={kind === 'tasks' ? 'What needs a little doing?' : 'What do we need?'} />{kind === 'tasks' && <select aria-label="Assign task to calendar" value={calendarId} onChange={e => setCalendarId(e.target.value)}><option value="">Anyone</option>{calendars.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}<Submit busy={busy}>Add</Submit></form>
    <ErrorBox error={error} />
    <div className="item-list">{[...items].sort((a, b) => Number(a.done) - Number(b.done)).map(item => {
      const calendar = calendars.find(c => c.id === item.calendarId);
      return <div className={`list-item ${item.done ? 'done' : ''}`} key={item.id}><button className="item-toggle" onClick={() => toggle(item)} aria-label={`${item.done ? 'Mark incomplete' : 'Complete'}: ${item.title}`} aria-pressed={item.done}><span className="check-circle">{item.done && <Check size={16} />}</span><span>{item.title}</span></button>{calendar && <span className={`owner-chip ${calendar.color}`}>{calendar.name}</span>}<button className="icon-button" aria-label={`Remove ${item.title}`} onClick={() => remove(item)}><Trash2 size={17} /></button></div>;
    })}</div>
    {!items.length && <div className="empty-list"><Leaf size={36} strokeWidth={1.2} /><h3>A fresh start.</h3><p>{kind === 'tasks' ? 'Add your first task. A little teamwork makes a big difference.' : 'Add something above and it’ll be here for the next grocery run.'}</p></div>}
    {!!items.length && done === items.length && <div className="all-done"><Sparkles size={24} /><span>All taken care of. Take a little breather.</span></div>}
  </div>;
}

export default function App() {
  const [auth, setAuth] = useState(null); const [password, setPassword] = useState(''); const [authError, setAuthError] = useState('');
  const [state, setState] = useState(null); const [events, setEvents] = useState([]); const [eventErrors, setEventErrors] = useState([]);
  const [networkError, setNetworkError] = useState(''); const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(DateTime.now()); const [view, setView] = useState('week'); const [page, setPage] = useState('calendar');
  const [tick, setTick] = useState(0); const [now, setNow] = useState(DateTime.now()); const [hidden, setHidden] = useState([]);
  const [modal, setModal] = useState(null); const [toast, setToast] = useState(''); const [syncing, setSyncing] = useState(false); const [full, setFull] = useState(false);
  const settings = state?.settings || defaults;
  const demo = useMemo(() => demoData(settings), [settings]);
  const calendars = isDemo ? demo.calendars : state?.calendars || [];
  const allEvents = isDemo ? demo.events : events;
  const tasks = isDemo ? demo.tasks : state?.tasks || [];
  const lists = isDemo ? demo.lists : state?.lists || [];
  const homeNow = now.setZone(settings.timezone);
  const previousDay = useRef(homeNow.toISODate());
  const homeDate = date.setZone(settings.timezone, { keepLocalTime: true });
  const range = rangeFor(homeDate, view, settings.weekStart);
  const visibleEvents = allEvents.filter(e => !hidden.includes(e.calendarId) && calendars.some(c => c.id === e.calendarId && c.enabled));
  const closeModal = useCallback(() => setModal(null), []);
  const refresh = useCallback(() => setTick(t => t + 1), []);
  const notify = useCallback(message => setToast(message), []);

  const currentDay = homeNow.toISODate();
  useEffect(() => {
    const oldDay = previousDay.current;
    if (oldDay !== currentDay) {
      setDate(selected => selected.toISODate() === oldDay ? DateTime.fromISO(currentDay, { zone: settings.timezone }) : selected);
      previousDay.current = currentDay;
    }
  }, [currentDay, settings.timezone]);

  useEffect(() => { api('/auth').then(setAuth).catch(e => setAuthError(e.message)); }, []);
  useEffect(() => {
    const clock = setInterval(() => setNow(DateTime.now()), 30000);
    const polling = setInterval(() => { if (!document.hidden) refresh(); }, 60000);
    const visible = () => { if (!document.hidden) { setNow(DateTime.now()); refresh(); } };
    const fullscreen = () => setFull(!!document.fullscreenElement);
    document.addEventListener('visibilitychange', visible); document.addEventListener('fullscreenchange', fullscreen);
    return () => { clearInterval(clock); clearInterval(polling); document.removeEventListener('visibilitychange', visible); document.removeEventListener('fullscreenchange', fullscreen); };
  }, [refresh]);
  useEffect(() => { if (!toast) return; const timeout = setTimeout(() => setToast(''), 5000); return () => clearTimeout(timeout); }, [toast]);
  useEffect(() => {
    if (!auth?.authenticated) return;
    const controller = new AbortController();
    api('/state', { signal: controller.signal }).then(data => {
      setState(previous => { if (!previous) { setView(data.settings.defaultView); setDate(DateTime.now().setZone(data.settings.timezone)); } return data; });
      setNetworkError('');
    }).catch(e => { if (e.name !== 'AbortError') { setNetworkError(e.message); if (e.status === 401) setAuth({ required: true, authenticated: false }); } });
    return () => controller.abort();
  }, [tick, auth?.authenticated]);
  const rangeStart = range.from.toISODate(); const rangeEnd = range.to.toISODate();
  useEffect(() => {
    if (!state || !auth?.authenticated || isDemo) { if (isDemo) setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    api(`/events?from=${rangeStart}&to=${rangeEnd}`, { signal: controller.signal }).then(data => { setEvents(data.events); setEventErrors(data.errors); setNetworkError(''); }).catch(e => { if (e.name !== 'AbortError') setNetworkError(e.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [rangeStart, rangeEnd, tick, state?.settings.timezone, auth?.authenticated, !!state]);
  async function login(e) {
    e.preventDefault(); setAuthError('');
    try { await send('/login', 'POST', { password }); setAuth({ required: true, authenticated: true }); setPassword(''); } catch (e) { setAuthError(e.message); }
  }
  const guard = action => { if (isDemo) notify('You’re viewing a sample week. Exit preview to make it yours.'); else action(); };
  async function synchronize() {
    if (isDemo) return notify('Sample calendars are for preview. Connect your own calendars to sync.');
    setSyncing(true);
    try { const result = await send('/sync', 'POST'); refresh(); notify(result.calendars.some(c => c.lastError) ? 'Some calendars could not refresh. See calendar settings for details.' : 'Your calendars are up to date.'); } catch (e) { notify(e.message); } finally { setSyncing(false); }
  }
  async function openEvent(event) { setModal({ type: 'detail', event }); }
  async function editEvent(event) {
    try { const data = await api(`/events/${event.localId}`); setModal({ type: 'event', event: data }); } catch (e) { notify(e.message); }
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        if (navigator.wakeLock) await navigator.wakeLock.request('screen').catch(() => {});
      } else notify('Use your browser’s fullscreen or kiosk mode on this device.');
    } catch { notify('Fullscreen is unavailable. Use your browser’s kiosk setting.'); }
  }
  const navigate = direction => setDate(d => d.plus(view === 'month' ? { months: direction } : { days: direction * (view === 'week' ? 7 : 14) }));
  const newEvent = day => guard(() => setModal({ type: 'event', date: day || homeDate }));
  const todayEvents = visibleEvents.filter(e => onDay(e, homeNow.startOf('day')));
  const nextEvent = visibleEvents.filter(e => !e.allDay && DateTime.fromISO(e.start) > homeNow).sort((a, b) => a.start.localeCompare(b.start))[0];
  const syncErrors = calendars.filter(c => c.lastError).length + eventErrors.length;

  if (!auth || (auth.required && !auth.authenticated)) return <div className="welcome-screen"><div className="welcome-logo"><CalendarDays size={29} /></div><h1>Calendar App</h1><p>Your family’s plans, all together.</p>{auth ? <form onSubmit={login}><label>Home password<input type="password" required autoFocus value={password} onChange={e => setPassword(e.target.value)} /></label><ErrorBox error={authError} /><Submit>Open Calendar App<ArrowRight size={18} /></Submit></form> : <><LoaderCircle className="spin" /><ErrorBox error={authError} />{authError && <button className="button" onClick={() => location.reload()}>Try again</button>}</>}</div>;

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="Calendar App home"><span className="brand-icon"><CalendarDays size={23} strokeWidth={1.8} /></span><span className="brand-name">Calendar <span>App</span></span></a>
      <div className="household"><span className="home-dot" />{settings.household}</div>
      <nav className="main-nav" aria-label="Main navigation">{[
        ['calendar', CalendarDays, 'Calendar'], ['tasks', ListTodo, 'Tasks'], ['lists', ShoppingBasket, 'Shopping list'],
      ].map(([id, Icon, label]) => <button key={id} className={page === id ? 'active' : ''} onClick={() => setPage(id)}><Icon size={20} strokeWidth={1.7} /><span>{label}</span>{id === 'tasks' && tasks.filter(t => !t.done).length > 0 && <span className="nav-count">{tasks.filter(t => !t.done).length}</span>}</button>)}</nav>
      <div className="calendar-section"><div className="sidebar-label"><span>YOUR CALENDARS</span><button className="icon-button" aria-label="Add calendar" onClick={() => guard(() => setModal({ type: 'calendar' }))}><Plus size={17} /></button></div>
        <div className="calendar-filters">{calendars.map(c => <div className="calendar-filter-row" key={c.id}><button className={`calendar-filter ${hidden.includes(c.id) || !c.enabled ? 'is-hidden' : ''}`} onClick={() => setHidden(h => h.includes(c.id) ? h.filter(id => id !== c.id) : [...h, c.id])} aria-pressed={!hidden.includes(c.id) && c.enabled}><span className={`calendar-check ${c.color}`}>{!hidden.includes(c.id) && c.enabled && <Check size={12} strokeWidth={3} />}</span><span>{c.name}</span></button><button className="calendar-more icon-button" aria-label={`Settings for ${c.name}`} onClick={() => guard(() => setModal({ type: 'calendar', calendar: c }))}><MoreHorizontal size={16} /></button></div>)}</div>
        <button className="connect-link" onClick={() => guard(() => setModal({ type: 'calendar' }))}><Plus size={15} />Connect a calendar</button>
      </div>
      <div className="sidebar-bottom"><div className="little-note"><span className="note-illustration"><Leaf size={29} strokeWidth={1.2} /><span className="small-spark">✦</span></span><p>A little less juggling.<br /><strong>A little more together.</strong></p></div>
        <button className="sidebar-setting" onClick={() => guard(() => setModal({ type: 'settings' }))}><Settings size={18} /><span>Settings</span></button>
        <button className={`sync-status ${networkError || syncErrors ? 'has-error' : ''}`} onClick={synchronize} disabled={syncing}>{networkError ? <WifiOff size={12} /> : <span className="status-dot" />}<span>{isDemo ? 'Sample preview' : networkError ? 'Connection interrupted' : syncErrors ? 'Calendar needs attention' : 'Home, in sync'}</span><RefreshCw size={12} className={syncing ? 'spin' : ''} /></button>
      </div>
    </aside>

    <main className="main-panel">
      <header className="topbar"><div><div className="today-label">{homeNow.toFormat('cccc, LLLL d')}</div><h1>{page === 'calendar' ? 'Room for everything that matters.' : page === 'tasks' ? 'Many hands. One happy home.' : 'The next trip, made easy.'}</h1></div><div className="topbar-right"><div className="clock">{homeNow.toFormat(settings.clock24 ? 'HH:mm' : 'h:mm')}<span>{settings.clock24 ? '' : homeNow.toFormat('a')}</span></div><button className="icon-button fullscreen-button" aria-label={full ? 'Exit fullscreen' : 'Enter fullscreen'} onClick={fullscreen}>{full ? <Minimize size={18} /> : <Maximize size={18} />}</button></div></header>
      {isDemo && <div className="demo-banner"><span><Sparkles size={15} />A peek at Calendar App. These are sample plans.</span><a href="/">Use my calendar<ArrowRight size={15} /></a></div>}
      {networkError && <div className="connection-banner" role="status"><WifiOff size={16} />Showing the last loaded data. Reconnecting automatically.<button className="text-button" onClick={refresh}>Retry</button></div>}
      {!state && !isDemo ? <div className="loading-page"><LoaderCircle className="spin" />Getting your home ready…{networkError && <button className="button" onClick={refresh}>Retry</button>}</div> : page !== 'calendar' ? <ItemBoard kind={page} items={page === 'tasks' ? tasks : lists} calendars={calendars} onChanged={refresh} demo={isDemo} notify={notify} /> : <>
        <div className="calendar-toolbar"><div className="period"><h2>{homeDate.toFormat('LLLL')}<span>{homeDate.year}</span></h2><div className="period-controls"><button className="icon-button" aria-label="Previous period" onClick={() => navigate(-1)}><ChevronLeft size={20} /></button><button className="today-button" onClick={() => setDate(DateTime.now().setZone(settings.timezone))}>Today</button><button className="icon-button" aria-label="Next period" onClick={() => navigate(1)}><ChevronRight size={20} /></button></div></div><div className="toolbar-actions"><div className="view-switch" role="group" aria-label="Calendar view">{[['month', 'Month'], ['week', 'Week'], ['agenda', 'Schedule']].map(([id, label]) => <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)} aria-pressed={view === id}>{label}</button>)}</div><button className="button primary add-event" onClick={() => newEvent()}><Plus size={18} /><span>Add event</span></button></div></div>
        <div className="calendar-caption"><span>{view === 'month' ? 'The big picture, one day at a time.' : `${range.from.toFormat('LLL d')} – ${range.to.minus({ days: 1 }).toFormat('LLL d')} · ${view === 'week' ? 'Your week, at a glance' : 'A little look ahead'}`}</span><span className="caption-right">{loading && <LoaderCircle size={13} className="spin" />}{hidden.length > 0 ? `${hidden.length} calendar${hidden.length > 1 ? 's' : ''} hidden` : 'All calendars'}</span></div>
        {!allEvents.length && !loading && !isDemo && calendars.every(c => c.kind === 'local') && <div className="onboarding"><span className="onboarding-icon"><CalendarDays size={26} strokeWidth={1.5} /></span><div><strong>A home for all your plans.</strong><p>Connect Apple or Google Calendar, or add your first event.</p></div><button className="button" onClick={() => setModal({ type: 'calendar' })}>Connect calendar<ArrowUpRight size={16} /></button><a href="/?demo=1" className="sample-link">See a sample week</a></div>}
        {!!eventErrors.length && <div className="connection-banner" role="status"><InfoIcon />Some calendar events could not be loaded.<button className="text-button" onClick={synchronize}>Refresh calendars</button></div>}
        {view === 'week' ? <div className="week-grid">{Array.from({ length: 7 }, (_, i) => {
          const day = range.from.plus({ days: i }); const current = day.hasSame(homeNow, 'day'); const weekend = day.weekday >= 6;
          const dayEvents = visibleEvents.filter(e => onDay(e, day)).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
          return <section key={day.toISODate()} className={`week-day ${current ? 'is-today' : ''} ${weekend ? 'weekend' : ''}`} aria-label={day.toFormat('cccc, LLLL d')}><header className="day-heading"><div className="day-name">{day.toFormat('ccc')}{current && <span className="today-pill">TODAY</span>}</div><span className="day-number">{day.day}</span><span className="event-count">{dayEvents.length ? `${dayEvents.length} plan${dayEvents.length === 1 ? '' : 's'}` : 'A little breathing room'}</span></header><div className="day-events">{dayEvents.map(event => <EventCard key={event.id} event={event} calendar={calendars.find(c => c.id === event.calendarId)} settings={settings} onClick={() => openEvent(event)} />)}<button className="day-add" aria-label={`Add event on ${day.toFormat('LLLL d')}`} onClick={() => newEvent(day)}><Plus size={17} /><span>Add a plan</span></button></div></section>;
        })}</div> : view === 'month' ? <div className="month-view"><div className="month-weekdays">{Array.from({ length: 7 }, (_, i) => <span key={i}>{range.from.plus({ days: i }).toFormat('ccc')}</span>)}</div><div className="month-grid">{Array.from({ length: 42 }, (_, i) => {
          const day = range.from.plus({ days: i }); const current = day.hasSame(homeNow, 'day'); const dayEvents = visibleEvents.filter(e => onDay(e, day));
          return <section key={day.toISODate()} className={`month-day ${day.month !== homeDate.month ? 'outside' : ''} ${current ? 'is-today' : ''}`}><button className="month-date" aria-label={`Add event on ${day.toFormat('LLLL d')}`} onClick={() => newEvent(day)}>{day.day}</button><div className="month-events">{dayEvents.slice(0, 3).map(event => <EventCard compact key={event.id} event={event} calendar={calendars.find(c => c.id === event.calendarId)} settings={settings} onClick={() => openEvent(event)} />)}{dayEvents.length > 3 && <button className="more-events" onClick={() => setModal({ type: 'day', day, events: dayEvents })}>+{dayEvents.length - 3} more</button>}</div></section>;
        })}</div></div> : <div className="agenda-view">{Array.from({ length: 14 }, (_, i) => {
          const day = range.from.plus({ days: i }); const dayEvents = visibleEvents.filter(e => onDay(e, day));
          return <section className={`agenda-day ${day.hasSame(homeNow, 'day') ? 'is-today' : ''}`} key={i}><button className="agenda-date" aria-label={`Add event on ${day.toFormat('LLLL d')}`} onClick={() => newEvent(day)}><span>{day.toFormat('ccc')}</span><strong>{day.day}</strong><small>{day.toFormat('LLL')}</small></button><div className="agenda-events">{dayEvents.length ? dayEvents.map(event => <button className="agenda-event" key={event.id} onClick={() => openEvent(event)}><span className={`dot ${calendars.find(c => c.id === event.calendarId)?.color || 'sage'}`} /><span className="agenda-time">{timeLabel(event, settings)}</span><span className="agenda-title">{event.title}<small>{event.location}</small></span><span className="agenda-calendar">{calendars.find(c => c.id === event.calendarId)?.name}</span><ChevronRight size={16} /></button>) : <span className="agenda-empty">A little breathing room.</span>}</div></section>;
        })}</div>}
        <footer className="calendar-footer"><span className="footer-today"><span className="sun-icon">☀</span><strong>{todayEvents.length ? `${todayEvents.length} plan${todayEvents.length > 1 ? 's' : ''} for today` : 'Make a little room for today'}</strong><span className="footer-divider" />{nextEvent ? <button onClick={() => openEvent(nextEvent)}>Up next: {nextEvent.title}<span>{timeLabel(nextEvent, settings)}</span><ArrowUpRight size={13} /></button> : <span className="muted">Good days start with a little togetherness.</span>}</span><button className="footer-sync" onClick={synchronize} disabled={syncing}><RefreshCw size={13} className={syncing ? 'spin' : ''} /><span>{syncing ? 'Refreshing…' : 'Refresh calendars'}</span></button></footer>
      </>}
    </main>

    {modal?.type === 'calendar' && <CalendarForm calendar={modal.calendar} onClose={closeModal} onSaved={refresh} />}
    {modal?.type === 'event' && <EventForm event={modal.event} date={modal.date || homeDate} calendars={calendars} settings={settings} onClose={closeModal} onSaved={refresh} />}
    {modal?.type === 'settings' && <SettingsForm settings={settings} calendars={calendars} onClose={closeModal} onSaved={refresh} onEditCalendar={calendar => setModal({ type: 'calendar', calendar })} />}
    {modal?.type === 'detail' && <Modal title={modal.event.title} onClose={closeModal}><div className="event-detail"><span className={`owner-chip ${calendars.find(c => c.id === modal.event.calendarId)?.color || 'sage'}`}>{calendars.find(c => c.id === modal.event.calendarId)?.name}</span><p><CalendarDays size={18} /><span>{modal.event.allDay ? DateTime.fromISO(modal.event.start).toFormat('cccc, LLLL d, yyyy') : DateTime.fromISO(modal.event.start).setZone(settings.timezone).toFormat('cccc, LLLL d, yyyy')}{modal.event.allDay && modal.event.end > DateTime.fromISO(modal.event.start).plus({ days: 1 }).toISODate() && ` – ${DateTime.fromISO(modal.event.end).minus({ days: 1 }).toFormat('LLLL d, yyyy')}`}</span></p><p><Clock3 size={18} /><span>{modal.event.allDay ? 'All day' : `${timeLabel(modal.event, settings)} – ${DateTime.fromISO(modal.event.end).setZone(settings.timezone).toFormat(settings.clock24 ? 'HH:mm' : 'h:mm a')} · ${settings.timezone.replaceAll('_', ' ')}`}</span></p>{modal.event.location && <p><MapPin size={18} /><span>{modal.event.location}</span></p>}{modal.event.recurring && <p><Repeat2 size={18} />Repeating event</p>}{modal.event.notes && <div className="detail-notes">{modal.event.notes}</div>}{modal.event.readOnly ? <div className="help-card"><Link size={16} /><span>{isDemo ? 'This is a sample event.' : 'This event comes from an imported calendar. Edit it in the original calendar; changes appear after the next refresh.'}</span></div> : <button className="button primary" onClick={() => editEvent(modal.event)}>Edit event<ArrowRight size={16} /></button>}{!isDemo && calendars.find(c => c.id === modal.event.calendarId)?.lastError && <div className="error-box">{calendars.find(c => c.id === modal.event.calendarId).lastError}</div>}</div></Modal>}
    {modal?.type === 'day' && <Modal title={modal.day.toFormat('cccc, LLLL d')} onClose={closeModal}><div className="form-body day-modal-events">{modal.events.map(event => <EventCard key={event.id} event={event} calendar={calendars.find(c => c.id === event.calendarId)} settings={settings} onClick={() => openEvent(event)} />)}</div></Modal>}
    {toast && <div className="toast" role="status"><CheckCheck size={17} />{toast}</div>}
  </div>;
}
function InfoIcon() { return <span aria-hidden="true">ⓘ</span>; }
