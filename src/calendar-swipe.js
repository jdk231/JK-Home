// Keep native vertical scrolling and pinch zoom; reserve horizontal drags for dates.
export function createCalendarSwipeHandlers(onNavigate, now = () => performance.now()) {
  let gesture = null;
  let suppressClickUntil = -Infinity;
  const ignored = 'input, select, textarea, a, [contenteditable]:not([contenteditable="false"]), [data-no-calendar-swipe]';

  function update(event) {
    if (!gesture || gesture.pointerId !== event.pointerId) return null;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    if (!gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 12) {
      if (Math.abs(dy) > Math.abs(dx) * 1.25) gesture.axis = 'vertical';
      else if (Math.abs(dx) > Math.abs(dy) * 1.5) {
        gesture.axis = 'horizontal';
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }
    }
    return { dx, dy };
  }

  return {
    onPointerDownCapture(event) {
      if (!['touch', 'pen'].includes(event.pointerType)) return;
      // A second finger cancels date navigation so pinch zoom stays available.
      if (!event.isPrimary || gesture) { gesture = null; return; }
      if (event.target.closest(ignored)) return;
      gesture = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, started: now(), axis: null };
    },
    onPointerMoveCapture: update,
    onPointerUpCapture(event) {
      const delta = update(event);
      if (!delta) return;
      const { dx, dy } = delta, { axis, started } = gesture;
      gesture = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 12) suppressClickUntil = now() + 400;
      if (axis === 'horizontal' && Math.abs(dx) >= 56 && Math.abs(dx) >= Math.abs(dy) * 1.5 && now() - started <= 1200) {
        onNavigate(dx < 0 ? 1 : -1);
      }
    },
    onPointerCancelCapture(event) {
      if (gesture?.pointerId === event.pointerId) gesture = null;
    },
    onClickCapture(event) {
      // Consume the compatibility click after a drag, while keeping keyboard activation.
      if (event.detail !== 0 && now() < suppressClickUntil) {
        suppressClickUntil = -Infinity;
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };
}
