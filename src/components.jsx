import React, { useEffect, useRef, useState } from 'react';
import { X, LoaderCircle, Check, CalendarDays, Link, Upload, Apple, ArrowRight, Trash2, Info, Download } from 'lucide-react';
import { DateTime } from 'luxon';
import { api, send, COLORS } from './lib.js';

export function Modal({ title, subtitle, children, onClose, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const focusables = () => [...ref.current.querySelectorAll('button,input,select,textarea,a[href]')].filter(e => !e.disabled && e.getClientRects().length);
    (ref.current.querySelector('input:not([type="checkbox"]):not([type="file"]), textarea') || focusables()[0])?.focus();
    const handler = event => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const list = focusables(); const first = list[0]; const last = list.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', handler);
    return () => { document.removeEventListener('keydown', handler); previous?.focus(); };
  }, [onClose]);
  return <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" ref={ref}>
      <header className="modal-head"><div><h2 id="modal-title">{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={21} /></button></header>
      {children}
    </section>
  </div>;
}
export function ErrorBox({ error }) { return error ? <div className="error-box" role="alert">{error}</div> : null; }
export function Submit({ busy, children, ...rest }) { return <button type="submit" className="button primary" disabled={busy} {...rest}>{busy ? <LoaderCircle size={18} className="spin" /> : null}{children}</button>; }
export function ColorPicker({ value, onChange }) {
  return <div className="color-picker" role="group" aria-label="Calendar color">{COLORS.map(c => <button key={c} type="button" className={`swatch ${c} ${value === c ? 'selected' : ''}`} onClick={() => onChange(c)} aria-label={c} aria-pressed={value === c}>{value === c && <Check size={18} />}</button>)}</div>;
}

export function CalendarForm({ calendar, onClose, onSaved }) {
  const [kind, setKind] = useState(calendar?.kind || 'google');
  const [name, setName] = useState(calendar?.name || '');
  const [color, setColor] = useState(calendar?.color || 'sage');
  const [url, setUrl] = useState(''); const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const feed = file ? await file.text() : undefined;
      if (kind === 'ics' && !calendar && !file) throw new Error('Choose an .ics file.');
      await send(calendar ? `/calendars/${calendar.id}` : '/calendars', calendar ? 'PUT' : 'POST', { name, color, kind, url, feed, enabled: calendar?.enabled ?? true });
      onSaved(); onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); setError('');
    try { await send(`/calendars/${calendar.id}`, 'DELETE'); onSaved(); onClose(); } catch (e) { setError(e.message); setBusy(false); }
  }
  return <Modal title={calendar ? 'Calendar settings' : 'Bring your calendars home'} subtitle={calendar ? 'Give this calendar a familiar name and color.' : 'All your plans, together in one place.'} onClose={onClose}>
    <form onSubmit={save} className="form-body">
      {!calendar && <div className="source-options">{[
        ['google', <span className="google-mark">G</span>, 'Google'], ['apple', <Apple size={21} />, 'Apple'], ['ics', <Upload size={21} />, '.ics file'], ['local', <CalendarDays size={21} />, 'Local'],
      ].map(([id, icon, label]) => <button type="button" key={id} className={kind === id ? 'selected' : ''} onClick={() => { setKind(id); setError(''); }}>{icon}<span>{label}</span></button>)}</div>}
      {!calendar && kind === 'google' && <div className="help-card"><strong>Connect Google Calendar</strong><ol><li>Open Google Calendar on a computer.</li><li>Go to Settings → your calendar → Integrate calendar.</li><li>Copy the <b>Secret address in iCal format</b>.</li></ol><p>This private link allows read-only access. Keep it secret.</p></div>}
      {!calendar && kind === 'apple' && <div className="help-card"><strong>Connect an Apple iCloud calendar</strong><ol><li>On your iPhone, open Calendar → Calendars.</li><li>Tap ⓘ beside the iCloud calendar.</li><li>Enable <b>Public Calendar</b> → Share Link → Copy.</li></ol><p>Anyone with this link can read the calendar. If you prefer not to publish it, export an .ics file from Calendar on a Mac and choose .ics file above.</p></div>}
      {!calendar && kind === 'local' && <div className="help-card"><strong>A calendar just for your home</strong><p>Create and edit events on this display or from any browser on your network. Events are stored on your server.</p></div>}
      <label>Calendar name<input autoFocus required maxLength={60} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Family, Alex, School" /></label>
      {!calendar && ['apple', 'google'].includes(kind) && <label><span><Link size={14} /> Subscription link</span><input type="text" inputMode="url" autoComplete="off" spellCheck="false" required value={url} onChange={e => setUrl(e.target.value)} placeholder={kind === 'apple' ? 'webcal://p…icloud.com/…' : 'https://calendar.google.com/calendar/ical/…'} /></label>}
      {!calendar && kind === 'ics' && <label className="file-field"><Upload size={24} /><strong>{file?.name || 'Choose a calendar file'}</strong><span>.ics format · up to 5 MB · one-time import</span><input aria-label="Calendar .ics file" type="file" accept=".ics,text/calendar" required onChange={e => { const chosen = e.target.files[0]; if (chosen?.size > 5 * 1024 * 1024) { setError('Maximum file size is 5 MB.'); e.target.value = ''; setFile(null); } else { setFile(chosen); setError(''); } }} /></label>}
      <label>Color<ColorPicker value={color} onChange={setColor} /></label>
      {calendar && <p className="muted small">{calendar.kind === 'local' ? 'Events on this calendar can be edited in Calendar App.' : 'Imported events are read-only. To change the subscription link, remove this calendar and add it again.'}</p>}
      {calendar?.lastSync && <p className="muted small">Last refreshed {DateTime.fromISO(calendar.lastSync).toRelative()}.</p>}
      <ErrorBox error={calendar?.lastError} />
      <ErrorBox error={error} />
      {confirmDelete && <div className="error-box"><p>Remove “{calendar.name}” and all its events from Calendar App?</p><button type="button" className="button danger" disabled={busy} onClick={remove}>Yes, remove calendar</button></div>}
      <footer className="form-footer">{calendar ? <button type="button" className="text-button danger-text" onClick={() => setConfirmDelete(!confirmDelete)}><Trash2 size={16} />Remove</button> : <span className="privacy-note"><Info size={14} />Stored on your server</span>}<Submit busy={busy}>{calendar ? 'Save changes' : 'Add calendar'}<ArrowRight size={17} /></Submit></footer>
    </form>
  </Modal>;
}

export function EventForm({ event, date, calendars, settings, onClose, onSaved }) {
  const local = calendars.filter(c => c.kind === 'local');
  const [data, setData] = useState(() => {
    const start = event ? DateTime.fromISO(event.start).setZone(settings.timezone) : date.set({ hour: 9, minute: 0 });
    const end = event ? DateTime.fromISO(event.end).setZone(settings.timezone) : start.plus({ hours: 1 });
    return { title: event?.title || '', calendarId: event?.calendarId || local[0]?.id || '', allDay: event?.allDay || false,
      startDate: event?.allDay ? event.start : start.toISODate(), endDate: event?.allDay ? DateTime.fromISO(event.end).minus({ days: 1 }).toISODate() : end.toISODate(),
      startTime: start.toFormat('HH:mm'), endTime: end.toFormat('HH:mm'), repeat: event?.repeat || 'none', location: event?.location || '', notes: event?.notes || '' };
  });
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [remove, setRemove] = useState(false);
  const change = (key, value) => setData(d => ({ ...d, [key]: value }));
  async function save(e) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const start = data.allDay ? data.startDate : DateTime.fromISO(`${data.startDate}T${data.startTime}`, { zone: settings.timezone }).toISO();
      const end = data.allDay ? DateTime.fromISO(data.endDate).plus({ days: 1 }).toISODate() : DateTime.fromISO(`${data.endDate}T${data.endTime}`, { zone: settings.timezone }).toISO();
      await send(event ? `/events/${event.id}` : '/events', event ? 'PUT' : 'POST', { ...data, start, end });
      onSaved(); onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function deleteEvent() {
    setBusy(true);
    try { await send(`/events/${event.id}`, 'DELETE'); onSaved(); onClose(); } catch (e) { setError(e.message); setBusy(false); }
  }
  return <Modal title={event ? 'Edit your plans' : 'Something to look forward to'} subtitle={event?.repeat !== 'none' && event ? 'Changes apply to the entire recurring series.' : 'Add a little something to the calendar.'} onClose={onClose}>
    {!local.length ? <div className="form-body"><p>Add a local calendar first to create events here.</p><button className="button" onClick={onClose}>Close</button></div> : <form className="form-body" onSubmit={save}>
      <label>Event title<input autoFocus required maxLength={200} placeholder="What’s the plan?" value={data.title} onChange={e => change('title', e.target.value)} /></label>
      <label>Calendar<select value={data.calendarId} onChange={e => change('calendarId', e.target.value)}>{local.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
      <label className="checkbox-label"><input type="checkbox" checked={data.allDay} onChange={e => change('allDay', e.target.checked)} />All-day event</label>
      <div className="form-row"><label>Starts<input type="date" required value={data.startDate} onChange={e => { change('startDate', e.target.value); if (data.endDate < e.target.value) change('endDate', e.target.value); }} /></label>{!data.allDay && <label>Time<input type="time" required value={data.startTime} onChange={e => change('startTime', e.target.value)} /></label>}</div>
      <div className="form-row"><label>Ends <span className="muted small">{data.allDay ? '(inclusive)' : ''}</span><input type="date" required value={data.endDate} min={data.startDate} onChange={e => change('endDate', e.target.value)} /></label>{!data.allDay && <label>Time<input type="time" required value={data.endTime} onChange={e => change('endTime', e.target.value)} /></label>}</div>
      <div className="form-row"><label>Repeat<select value={data.repeat} onChange={e => change('repeat', e.target.value)}><option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option></select></label><label>Location<input maxLength={500} placeholder="Where?" value={data.location} onChange={e => change('location', e.target.value)} /></label></div>
      <label>Notes<textarea rows={2} maxLength={5000} placeholder="Anything to remember…" value={data.notes} onChange={e => change('notes', e.target.value)} /></label>
      <p className="muted small">Times are in {settings.timezone.replaceAll('_', ' ')}.</p>
      <ErrorBox error={error} />
      {remove && <div className="error-box"><p>Delete this event{data.repeat !== 'none' ? ' and every occurrence in its series' : ''}?</p><button type="button" className="button danger" disabled={busy} onClick={deleteEvent}>Delete event</button></div>}
      <footer className="form-footer">{event ? <button type="button" className="text-button danger-text" onClick={() => setRemove(!remove)}><Trash2 size={16} />Delete</button> : <span />}<Submit busy={busy}>{event ? 'Save changes' : 'Create event'}</Submit></footer>
    </form>}
  </Modal>;
}

export function SettingsForm({ settings, calendars, onClose, onSaved, onEditCalendar }) {
  const [data, setData] = useState(settings); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const change = (key, value) => setData(d => ({ ...d, [key]: value }));
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { await send('/settings', 'PUT', data); onSaved(); onClose(); } catch (e) { setError(e.message); setBusy(false); }
  }
  return <Modal title="Make yourself at home" subtitle="A few little things to make Calendar App yours." onClose={onClose}>
    <form className="form-body" onSubmit={save}>
      <label>Your home’s name<input required maxLength={60} value={data.household} onChange={e => change('household', e.target.value)} /></label>
      <label>Home time zone<input required list="timezones" value={data.timezone} onChange={e => change('timezone', e.target.value)} /><datalist id="timezones">{['America/Chicago', 'America/New_York', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu', 'Europe/London', 'Europe/Paris', 'Australia/Sydney', 'UTC'].map(z => <option key={z} value={z} />)}</datalist></label>
      <div className="form-row"><label>Week starts on<select value={data.weekStart} onChange={e => change('weekStart', Number(e.target.value))}><option value={1}>Monday</option><option value={0}>Sunday</option></select></label><label>Default view<select value={data.defaultView} onChange={e => change('defaultView', e.target.value)}><option value="week">Week</option><option value="month">Month</option><option value="agenda">Schedule</option></select></label></div>
      <label className="checkbox-label"><input type="checkbox" checked={data.clock24} onChange={e => change('clock24', e.target.checked)} />Use a 24-hour clock</label>
      <div className="settings-calendars"><h3>Your calendars</h3>{calendars.map(c => <button type="button" key={c.id} onClick={() => onEditCalendar(c)}><span className={`dot ${c.color}`} /><span>{c.name}</span><span className="muted small">{c.kind === 'local' ? 'Local' : c.kind === 'ics' ? 'Imported file' : c.kind === 'google' ? 'Google' : 'Apple'}</span><ArrowRight size={16} /></button>)}</div>
      <a className="text-button export-link" href="/api/export" download><Download size={16} />Export local events (.ics)</a>
      <ErrorBox error={error} /><footer className="form-footer"><span /><Submit busy={busy}>Save settings</Submit></footer>
    </form>
  </Modal>;
}
