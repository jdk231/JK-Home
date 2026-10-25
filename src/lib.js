import { DateTime } from 'luxon';
export const COLORS = ['sage', 'peach', 'lavender', 'blue', 'rose', 'gold'];
export const PALETTE = { sage: '#5c8873', peach: '#c78257', lavender: '#9080b5', blue: '#628ba9', rose: '#b96f82', gold: '#b99a4b' };
export async function api(url, options = {}) {
  const response = await fetch(`/api/calendar${url}`, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
  const data = await response.json();
  if (response.status === 401) window.dispatchEvent(new Event('jk-home:auth-required'));
  if (!response.ok) { const error = new Error(data.error || 'Something went wrong. Please try again.'); error.status = response.status; throw error; }
  return data;
}
export const send = (url, method, body) => api(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
export function rangeFor(date, view, weekStart) {
  const week = day => day.minus({ days: (day.weekday % 7 - weekStart + 7) % 7 }).startOf('day');
  const from = view === 'month' ? week(date.startOf('month')) : view === 'week' ? week(date) : date.startOf('day');
  const days = view === 'day' ? 1 : view === 'three-day' ? 3 : view === 'month' ? 42 : view === 'week' ? 7 : 14;
  return { from, to: from.plus({ days }), days };
}
export function onDay(event, day) {
  if (event.allDay) return event.start <= day.toISODate() && event.end > day.toISODate();
  const start = DateTime.fromISO(event.start); const end = DateTime.fromISO(event.end);
  return start < day.plus({ days: 1 }).startOf('day') && (end > day.startOf('day') || +start === +end && start >= day.startOf('day'));
}
export function timeLabel(event, settings) {
  return event.allDay ? 'All day' : DateTime.fromISO(event.start).setZone(settings.timezone).toFormat(settings.clock24 ? 'HH:mm' : 'h:mm a');
}
export function demoData(settings) {
  const now = DateTime.now().setZone(settings.timezone);
  const monday = now.startOf('week');
  const calendars = [
    { id: 'family', name: 'Family', color: 'sage', kind: 'local', enabled: true },
    { id: 'alex', name: 'Alex', color: 'blue', kind: 'google', enabled: true },
    { id: 'jamie', name: 'Jamie', color: 'peach', kind: 'apple', enabled: true },
    { id: 'oliver', name: 'Oliver', color: 'lavender', kind: 'local', enabled: true },
  ];
  const entries = [
    [0, 'alex', 'Morning run', 7, 0, 'Riverside trail'], [0, 'oliver', 'School drop-off', 8, 15, 'Oakwood Elementary'],
    [0, 'jamie', 'Coffee with Sarah', 10, 0, 'The little coffee shop'], [0, 'family', 'Family dinner', 18, 30, 'At home'],
    [1, 'jamie', 'Yoga & a little reset', 7, 30, 'Studio West'], [1, 'alex', 'Team catch-up', 9, 0, 'Office'], [1, 'oliver', 'Soccer practice', 16, 0, 'Community field'],
    [2, 'family', 'Library day', 15, 30, 'Neighborhood library'], [2, 'jamie', 'Book club', 19, 0, "Sarah’s house"],
    [3, 'alex', 'Dentist', 10, 30, 'Maple Dental'], [3, 'oliver', 'Art class', 16, 0, 'The art room'], [3, 'family', 'Taco night', 18, 0, 'At home'],
    [4, 'family', 'Movie & pizza night', 18, 30, 'The living room'], [4, 'jamie', 'Pick up groceries', 16, 30, 'Market Street'],
    [5, 'family', 'Farmers market', 9, 0, 'Town square'], [5, 'oliver', 'Soccer game', 11, 0, 'Community field'],
    [6, 'family', 'A slow Sunday', 9, 30, 'Pancakes, then see where the day goes'],
  ];
  const events = entries.map(([day, calendarId, title, hour, minute, location], i) => {
    const start = monday.plus({ days: day }).set({ hour, minute });
    return { id: `demo-${i}`, calendarId, title, start: start.toISO(), end: start.plus({ hours: 1 }).toISO(), location, readOnly: true };
  });
  events.push({ id: 'demo-all', calendarId: 'family', title: 'A good week starts here', allDay: true, start: monday.toISODate(), end: monday.plus({ days: 1 }).toISODate(), readOnly: true });
  return { calendars, events, tasks: [{ id: 't1', title: 'Water the plants', done: false }, { id: 't2', title: 'Pack tomorrow’s lunches', done: false }, { id: 't3', title: 'Take out recycling', done: true }], lists: [{ id: 'l1', title: 'Fresh berries', done: false }, { id: 'l2', title: 'Oat milk', done: false }] };
}
