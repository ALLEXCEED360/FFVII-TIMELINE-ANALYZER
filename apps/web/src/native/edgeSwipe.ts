// The iOS app's back gesture: a finger set down at the screen's left edge and drawn across. A
// round arrow follows it out from the edge, lit once far enough to count; letting go there calls
// `back`. A finger that heads up or down first is left to scroll the page.

/** How near the left edge, in CSS pixels, a back swipe starts. */
export const EDGE = 24;
/** How far across it goes to count. */
export const TRIGGER = 72;
/** How far a finger moves before its direction is judged. */
const SLOP = 10;

/** Listens on `target` for back swipes until the returned function is called. */
export function onEdgeSwipe(back: () => void, target: Window = window): () => void {
  const doc = target.document;
  const arrow = doc.createElement("div");
  arrow.className = "edge-back";
  arrow.setAttribute("aria-hidden", "true");
  doc.body.append(arrow);

  let start: { id: number; x: number; y: number } | null = null;
  let across = 0;
  let engaged = false;

  const show = (pull: number) => {
    arrow.style.setProperty("--pull", String(pull));
    arrow.toggleAttribute("data-ready", pull >= 1);
  };
  const reset = () => {
    start = null;
    across = 0;
    engaged = false;
    arrow.removeAttribute("data-dragging");
    show(0);
  };
  const ours = (event: TouchEvent) =>
    start === null ? undefined : [...event.changedTouches].find((t) => t.identifier === start?.id);

  const onStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch === undefined || touch.clientX > EDGE) {
      if (engaged) reset();
      start = null;
      return;
    }
    start = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
  };

  const onMove = (event: TouchEvent) => {
    const touch = ours(event);
    if (!start || !touch) return;
    across = touch.clientX - start.x;
    const down = Math.abs(touch.clientY - start.y);
    if (!engaged) {
      if (down > SLOP && down > across) {
        start = null;
        return;
      }
      if (across <= SLOP) return;
      engaged = true;
      arrow.setAttribute("data-dragging", "");
    }
    // The swipe is ours from here: the page neither scrolls nor sees the finger.
    event.preventDefault();
    event.stopPropagation();
    show(Math.max(0, Math.min(across / TRIGGER, 1)));
  };

  const onEnd = (event: TouchEvent) => {
    if (!ours(event)) return;
    if (engaged) {
      event.preventDefault();
      event.stopPropagation();
      if (across >= TRIGGER && event.type === "touchend") back();
    }
    reset();
  };

  const capture = { capture: true, passive: false } as const;
  target.addEventListener("touchstart", onStart, { capture: true, passive: true });
  target.addEventListener("touchmove", onMove, capture);
  target.addEventListener("touchend", onEnd, capture);
  target.addEventListener("touchcancel", onEnd, capture);

  return () => {
    target.removeEventListener("touchstart", onStart, { capture: true });
    target.removeEventListener("touchmove", onMove, { capture: true });
    target.removeEventListener("touchend", onEnd, { capture: true });
    target.removeEventListener("touchcancel", onEnd, { capture: true });
    arrow.remove();
  };
}
