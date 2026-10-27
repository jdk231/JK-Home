import test from 'node:test';
import assert from 'node:assert/strict';
import { createCalendarSwipeHandlers } from '../src/calendar-swipe.js';

function tablet() {
  const navigated = [];
  let clock = 1000, prevented = false, stopped = false;
  const handlers = createCalendarSwipeHandlers(direction => navigated.push(direction), () => clock);
  const pointer = (x, y, extra = {}) => ({
    pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: x, clientY: y,
    target: { closest: () => null }, currentTarget: { setPointerCapture() {} }, ...extra,
  });
  const click = (detail = 1) => {
    prevented = false; stopped = false;
    handlers.onClickCapture({ detail, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
    return { prevented, stopped };
  };
  return { handlers, pointer, navigated, click, advance(ms) { clock += ms; } };
}

test('tablet swipes navigate once in the expected direction and consume the resulting event click', () => {
  const t = tablet();
  t.handlers.onPointerDownCapture(t.pointer(300, 200));
  t.handlers.onPointerMoveCapture(t.pointer(240, 205));
  t.handlers.onPointerUpCapture(t.pointer(180, 210));
  assert.deepEqual(t.navigated, [1]);
  assert.deepEqual(t.click(), { prevented: true, stopped: true });
  t.handlers.onPointerDownCapture(t.pointer(100, 200));
  t.handlers.onPointerMoveCapture(t.pointer(160, 195));
  t.handlers.onPointerUpCapture(t.pointer(240, 190));
  assert.deepEqual(t.navigated, [1, -1]);
});

test('taps open events normally and small horizontal drags do not change dates or open events', () => {
  const t = tablet();
  t.handlers.onPointerDownCapture(t.pointer(200, 200));
  t.handlers.onPointerUpCapture(t.pointer(205, 204));
  assert.deepEqual(t.click(), { prevented: false, stopped: false });
  t.handlers.onPointerDownCapture(t.pointer(200, 200));
  t.handlers.onPointerUpCapture(t.pointer(165, 201));
  assert.deepEqual(t.navigated, []);
  assert.equal(t.click().prevented, true);
});

test('vertical scrolling and diagonal gestures do not change dates, even if the finger turns sideways', () => {
  const t = tablet();
  t.handlers.onPointerDownCapture(t.pointer(300, 200));
  t.handlers.onPointerMoveCapture(t.pointer(295, 260));
  t.handlers.onPointerUpCapture(t.pointer(120, 265));
  assert.deepEqual(t.navigated, []);
  t.handlers.onPointerDownCapture(t.pointer(300, 200));
  t.handlers.onPointerUpCapture(t.pointer(180, 300));
  assert.deepEqual(t.navigated, []);
});

test('pinch gestures and cancelled pointers do not navigate', () => {
  const t = tablet();
  t.handlers.onPointerDownCapture(t.pointer(300, 200));
  t.handlers.onPointerMoveCapture(t.pointer(260, 200));
  t.handlers.onPointerDownCapture(t.pointer(400, 200, { pointerId: 2, isPrimary: false }));
  t.handlers.onPointerUpCapture(t.pointer(100, 200));
  assert.deepEqual(t.navigated, []);
  t.handlers.onPointerDownCapture(t.pointer(300, 200));
  t.handlers.onPointerCancelCapture(t.pointer(250, 200));
  t.handlers.onPointerUpCapture(t.pointer(100, 200));
  assert.deepEqual(t.navigated, []);
});

test('zoom controls, mouse drags and long holds do not swipe the calendar', () => {
  const t = tablet();
  t.handlers.onPointerDownCapture(t.pointer(300, 200, { target: { closest: () => ({}) } }));
  t.handlers.onPointerUpCapture(t.pointer(100, 200));
  t.handlers.onPointerDownCapture(t.pointer(300, 200, { pointerType: 'mouse' }));
  t.handlers.onPointerUpCapture(t.pointer(100, 200, { pointerType: 'mouse' }));
  t.handlers.onPointerDownCapture(t.pointer(300, 200));
  t.advance(1500);
  t.handlers.onPointerUpCapture(t.pointer(100, 200));
  assert.deepEqual(t.navigated, []);
});

test('swipe click suppression expires and never blocks keyboard activation', () => {
  const t = tablet();
  t.handlers.onPointerDownCapture(t.pointer(300, 200));
  t.handlers.onPointerUpCapture(t.pointer(100, 200));
  assert.equal(t.click(0).prevented, false);
  t.advance(401);
  assert.equal(t.click().prevented, false);
});
