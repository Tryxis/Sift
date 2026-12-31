import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const MOUSE_THRESHOLD = 5; // px a mouse moves before a press becomes a drag
const TOUCH_HOLD_MS = 350; // how long a finger rests before a press becomes a drag
const TOUCH_SLOP = 8; // px a finger may drift during the hold; more is a scroll
const EDGE = 96; // px from the top or bottom of the viewport where dragging scrolls the page

function move(list, from, to) {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Drag to reorder a list or grid of equally sized items.
 * Mouse and pen drag after a few pixels, so clicks still work; touch drags after a short
 * press-and-hold, so a swipe still scrolls the page. Escape cancels a drag.
 *
 * `onMove(from, to)` runs on drop. While dragging, `ids` is the previewed order, `draggingId`
 * is the lifted item, and `overlayRef` should be put on a fixed, pointer-events-none element
 * (sized by `overlaySize`) that follows the pointer.
 */
export function useSortable({ ids, onMove, disabled = false }) {
  const nodes = useRef(new Map());
  const overlayRef = useRef(null);
  const press = useRef(null); // the current press, before and during a drag
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState(null); // { id, from, to, width, height }
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const order = drag ? move(ids, drag.from, drag.to) : ids;

  const placeOverlay = () => {
    const p = press.current;
    if (overlayRef.current && p?.active) {
      overlayRef.current.style.transform = `translate3d(${p.clientX - p.offsetX}px, ${p.clientY - p.offsetY}px, 0) scale(1.04)`;
    }
  };

  // Nearest slot centre to the pointer, in page coordinates so it holds while the page scrolls.
  const targetIndex = () => {
    const p = press.current;
    const x = p.clientX + window.scrollX;
    const y = p.clientY + window.scrollY;
    let best = p.from;
    let bestDistance = Infinity;
    p.slots.forEach((slot, index) => {
      const distance = (slot.x - x) ** 2 + (slot.y - y) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  };

  const retarget = () => {
    const to = targetIndex();
    if (to !== press.current.to) {
      press.current.to = to;
      setDrag((current) => current && { ...current, to });
    }
  };

  const end = useCallback((commit) => {
    const p = press.current;
    if (!p) return;
    press.current = null;
    clearTimeout(p.timer);
    cancelAnimationFrame(p.frame);
    p.cleanup();
    if (!p.active) return;
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 0);
    setDrag(null);
    if (commit && p.to !== p.from) onMoveRef.current(p.from, p.to);
  }, []);

  const activate = () => {
    const p = press.current;
    const lifted = nodes.current.get(p.id);
    if (!lifted) return end(false);
    const rect = lifted.getBoundingClientRect();
    p.active = true;
    p.offsetX = p.startX - rect.left;
    p.offsetY = p.startY - rect.top;
    p.slots = ids.map((id) => {
      const box = nodes.current.get(id)?.getBoundingClientRect() ?? rect;
      return { x: box.left + box.width / 2 + window.scrollX, y: box.top + box.height / 2 + window.scrollY };
    });
    p.to = p.from;
    navigator.vibrate?.(10);
    setDrag({ id: p.id, from: p.from, to: p.from, width: rect.width, height: rect.height });

    const scroll = () => {
      const current = press.current;
      if (!current?.active) return;
      const { clientY } = current;
      const speed = clientY < EDGE ? -(EDGE - clientY) / 4 : clientY > window.innerHeight - EDGE ? (clientY - (window.innerHeight - EDGE)) / 4 : 0;
      if (speed) {
        window.scrollBy(0, speed);
        retarget();
      }
      current.frame = requestAnimationFrame(scroll);
    };
    p.frame = requestAnimationFrame(scroll);
  };

  const onPointerDown = (event, id) => {
    if (disabled || press.current || event.button !== 0 || event.target.closest("[data-no-drag]")) return;
    const from = ids.indexOf(id);
    if (from < 0) return;
    const isTouch = event.pointerType === "touch";

    const onPointerMove = (e) => {
      const p = press.current;
      if (!p || e.pointerId !== p.pointerId) return;
      p.clientX = e.clientX;
      p.clientY = e.clientY;
      const moved = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
      if (!p.active) {
        if (isTouch && moved > TOUCH_SLOP) end(false); // it's a scroll
        else if (!isTouch && moved > MOUSE_THRESHOLD) activate();
        return;
      }
      placeOverlay();
      retarget();
    };
    const onPointerUp = (e) => e.pointerId === press.current?.pointerId && end(true);
    const onPointerCancel = (e) => e.pointerId === press.current?.pointerId && end(false);
    // Once a touch drag starts, the page must not scroll under the finger.
    const onTouchMove = (e) => press.current?.active && e.cancelable && e.preventDefault();
    const onKeyDown = (e) => e.key === "Escape" && press.current?.active && (e.preventDefault(), end(false));
    const onContextMenu = (e) => press.current && e.preventDefault();

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("contextmenu", onContextMenu);

    press.current = {
      id,
      from,
      to: from,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      clientX: event.clientX,
      clientY: event.clientY,
      active: false,
      timer: isTouch ? setTimeout(() => press.current && activate(), TOUCH_HOLD_MS) : null,
      cleanup: () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
        window.removeEventListener("touchmove", onTouchMove);
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("contextmenu", onContextMenu);
      },
    };
  };

  // Overlay starts under the pointer the moment it mounts.
  useLayoutEffect(placeOverlay, [drag?.id]);

  // Items that shift to make room slide from their old slot to the new one.
  const previous = useRef(order);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = order;
    const p = press.current;
    if (!p?.active || prefersReducedMotion()) return;
    order.forEach((id, index) => {
      const from = before.indexOf(id);
      if (id === p.id || from < 0 || from === index) return;
      const a = p.slots[from];
      const b = p.slots[index];
      nodes.current.get(id)?.animate(
        [{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)` }, { transform: "none" }],
        { duration: 200, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }
      );
    });
  });

  useEffect(() => () => end(false), [end]); // end is stable: a drag outlives re-renders, not unmounts

  /** Props for each sortable item. */
  const itemProps = (id) => ({
    ref: (node) => (node ? nodes.current.set(id, node) : nodes.current.delete(id)),
    onPointerDown: (event) => onPointerDown(event, id),
    onClickCapture: (event) => {
      if (suppressClick.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    onDragStart: (event) => event.preventDefault(),
    "data-dragging": drag?.id === id ? "" : undefined,
  });

  return {
    ids: order,
    draggingId: drag?.id ?? null,
    overlaySize: drag ? { width: drag.width, height: drag.height } : null,
    overlayRef,
    itemProps,
  };
}
